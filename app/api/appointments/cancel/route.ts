import { NextRequest, NextResponse } from 'next/server'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { toZonedTime } from 'date-fns-tz'
import { createAdminClient } from '@/lib/supabase/server'
import { sendPushToAdmin } from '@/lib/push'
import { samePhone } from '@/lib/utils'
import { z } from 'zod'

const TZ = 'America/Bogota'

// Código + celular: con el código solo, probando números al azar se podían
// cancelar citas de otros clientes.
const CancelSchema = z.object({
  code: z.string().regex(/^\d{4}$/, 'El código debe tener 4 dígitos.'),
  phone: z.string().min(10, 'Escribe tu celular de 10 dígitos.').max(30),
})

/** Citas que todavía se pueden cancelar. Aquí nacen "No confirmada" (sync_pending). */
const ACTIVE_STATUSES = ['confirmed', 'sync_pending']

/** Solo hasta 1 hora antes de la cita. */
const MIN_MINUTES_BEFORE = 60

const NOT_FOUND =
  'No encontramos una cita próxima con ese código y ese celular. Verifica los datos o escríbenos por WhatsApp.'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const parsed = CancelSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' },
        { status: 400 }
      )
    }

    const { code, phone } = parsed.data
    const supabase = createAdminClient()

    // Citas futuras y activas con ese código (podría haber más de una)
    const { data: candidates } = await supabase
      .from('appointments')
      .select('id, start_time, status, service:services(name), customer:customers(name, phone)')
      .eq('cancellation_code', code)
      .in('status', ACTIVE_STATUSES)
      .gte('start_time', new Date().toISOString())
      .order('start_time', { ascending: true })

    // El celular tiene que ser el de la cita
    const appointment = (candidates ?? []).find((a) =>
      samePhone((a.customer as unknown as { phone?: string } | null)?.phone ?? '', phone)
    )

    if (!appointment) {
      // Mismo mensaje si falla el código o el celular: no se revela cuál de los dos
      return NextResponse.json({ success: false, error: NOT_FOUND }, { status: 404 })
    }

    const start = new Date(appointment.start_time).getTime()
    if (start <= Date.now() + MIN_MINUTES_BEFORE * 60 * 1000) {
      return NextResponse.json(
        {
          success: false,
          error: 'Solo puedes cancelar hasta 1 hora antes de tu cita. Para cancelar ahora, escríbenos por WhatsApp.',
        },
        { status: 409 }
      )
    }

    const { data: updated, error: updateError } = await supabase
      .from('appointments')
      .update({ status: 'cancelled' })
      .eq('id', appointment.id)
      .select('id')

    if (updateError || !updated?.length) {
      return NextResponse.json(
        { success: false, error: 'No pudimos cancelar la cita. Intenta de nuevo.' },
        { status: 500 }
      )
    }

    const startInTz = toZonedTime(parseISO(appointment.start_time), TZ)
    const dateLabel = format(startInTz, "EEEE d 'de' MMMM", { locale: es })
    const timeLabel = format(startInTz, 'h:mm a').replace('AM', 'am').replace('PM', 'pm')

    const customer = appointment.customer as unknown as { name: string; phone: string } | null
    const service = appointment.service as unknown as { name: string } | null

    await sendPushToAdmin({
      title: 'Cita cancelada por el cliente',
      body: `${customer?.name ?? 'Un cliente'} canceló su cita de ${dateLabel} a las ${timeLabel}.`,
      url: '/admin/reservas',
    })

    return NextResponse.json({
      success: true,
      appointment: {
        customerName: customer?.name ?? '',
        serviceName: service?.name ?? '',
        date: dateLabel,
        time: timeLabel,
      },
    })
  } catch (error) {
    console.error('Cancel appointment error:', error)
    return NextResponse.json(
      { success: false, error: 'Error interno del servidor' },
      { status: 500 }
    )
  }
}
