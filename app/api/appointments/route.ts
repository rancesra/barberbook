import { NextRequest, NextResponse } from 'next/server'
import { addMinutes, parseISO, format } from 'date-fns'
import { es } from 'date-fns/locale'
import { toZonedTime } from 'date-fns-tz'
import { createAdminClient } from '@/lib/supabase/server'
import { calculateAvailability } from '@/lib/availability'
import { bookingDaysAhead } from '@/lib/days-off'
import { sendWhatsAppReminder } from '@/lib/sent'
import { sendPushToAdmin } from '@/lib/push'
import { generateCancellationCode } from '@/lib/utils'
import { z } from 'zod'

/** Mismo nombre ignorando mayúsculas y espacios de más ("juan  uribe" = "Juan Uribe"). */
function sameName(a: string, b: string): boolean {
  const normalize = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()
  return normalize(a) === normalize(b)
}

/**
 * Genera un código de 4 dígitos que no colisione con el de otra cita futura
 * sin cancelar (si colisionara, no sabríamos cuál cita cancelar).
 */
async function generateUniqueCancellationCode(
  supabase: ReturnType<typeof createAdminClient>
): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = generateCancellationCode()
    const { data } = await supabase
      .from('appointments')
      .select('id')
      .eq('cancellation_code', code)
      .neq('status', 'cancelled')
      .gte('start_time', new Date().toISOString())
      .limit(1)
    if (!data || data.length === 0) return code
  }
  return generateCancellationCode()
}

const CreateAppointmentSchema = z.object({
  barbershop_id: z.string().uuid(),
  barber_id: z.string().uuid(),
  service_id: z.string().uuid(),
  customer: z.object({
    name: z.string().min(2).max(255),
    phone: z.string().min(7).max(30),
  }),
  start_time: z.string().datetime(),
  notes: z.string().max(500).optional(),
})

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = CreateAppointmentSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Datos inválidos: ' + parsed.error.errors[0]?.message },
        { status: 400 }
      )
    }

    const { barbershop_id, barber_id, service_id, customer, start_time, notes } = parsed.data
    const supabase = createAdminClient()

    // 1. Cargar datos necesarios
    const [barbershopRes, serviceRes, barberRes] = await Promise.all([
      supabase.from('barbershops').select('*').eq('id', barbershop_id).single(),
      supabase.from('services').select('*').eq('id', service_id).single(),
      supabase.from('barbers').select('*').eq('id', barber_id).single(),
    ])

    if (!barbershopRes.data || !serviceRes.data || !barberRes.data) {
      return NextResponse.json(
        { success: false, error: 'Datos de la barbería no encontrados' },
        { status: 404 }
      )
    }

    const barbershop = barbershopRes.data
    const service = serviceRes.data
    const barber = barberRes.data

    // Un servicio oculto no se puede agendar (su historial sí se conserva)
    if (service.is_active === false) {
      return NextResponse.json(
        { success: false, error: 'Ese servicio ya no está disponible. Por favor elige otro.' },
        { status: 409 }
      )
    }

    const end_time = addMinutes(parseISO(start_time), service.duration_minutes).toISOString()

    // 2. Verificar disponibilidad (doble check)
    const [whRes, brRes, apptRes, blkRes] = await Promise.all([
      supabase.from('barber_working_hours').select('*').eq('barber_id', barber_id),
      supabase.from('barber_breaks').select('*').eq('barber_id', barber_id).eq('is_active', true),
      supabase
        .from('appointments')
        .select('*')
        .eq('barber_id', barber_id)
        .neq('status', 'cancelled')
        .gte('start_time', new Date(new Date().setHours(0, 0, 0, 0)).toISOString()),
      supabase.from('blocked_dates').select('*').eq('barber_id', barber_id),
    ])

    const availability = calculateAvailability({
      barberId: barber_id,
      durationMinutes: service.duration_minutes,
      workingHours: whRes.data ?? [],
      breaks: brRes.data ?? [],
      existingAppointments: apptRes.data ?? [],
      blockedDates: blkRes.data ?? [],
      timezone: barbershop.timezone,
      // Los mismos días que vio el cliente: si no, una hora del día 20 se
      // ofrecería pero al confirmar diría "ya no está disponible"
      daysAhead: bookingDaysAhead(barbershop),
    })

    const startTimestamp = parseISO(start_time).getTime()
    const isSlotAvailable = availability.some((day) =>
      day.slots.some(
        (slot) => slot.available && parseISO(slot.startTime).getTime() === startTimestamp
      )
    )

    if (!isSlotAvailable) {
      return NextResponse.json(
        { success: false, error: 'Lo sentimos, ese horario ya no está disponible. Por favor elige otro.' },
        { status: 409 }
      )
    }

    // 3. Crear o buscar cliente por teléfono + nombre.
    // Varias personas pueden agendar con el mismo celular (un papá para sus
    // hijos). Antes se buscaba solo por teléfono y se le cambiaba el nombre
    // al cliente, así que todas las citas de ese número terminaban mostrando
    // el último nombre que se escribió.
    let customerId: string
    const { data: samePhoneCustomers } = await supabase
      .from('customers')
      .select('id, name')
      .eq('phone', customer.phone)

    const existingCustomer = (samePhoneCustomers ?? []).find((c: { id: string; name: string }) =>
      sameName(c.name, customer.name)
    )

    if (existingCustomer) {
      customerId = existingCustomer.id
    } else {
      const { data: newCustomer, error: customerError } = await supabase
        .from('customers')
        .insert({ name: customer.name.trim(), phone: customer.phone })
        .select('id')
        .single()

      if (customerError || !newCustomer) {
        return NextResponse.json(
          { success: false, error: 'Error creando perfil de cliente' },
          { status: 500 }
        )
      }
      customerId = newCustomer.id
    }

    // 4. Crear la cita
    const cancellationCode = await generateUniqueCancellationCode(supabase)
    const { data: appointment, error: apptError } = await supabase
      .from('appointments')
      .insert({
        barbershop_id,
        barber_id,
        service_id,
        customer_id: customerId,
        start_time,
        end_time,
        status: 'sync_pending',
        notes: notes ?? null,
        cancellation_code: cancellationCode,
        // Lo que vale hoy: si el precio del servicio cambia después, esta cita no cambia
        price: service.price,
      })
      .select('*')
      .single()

    if (apptError || !appointment) {
      // 23P01: la regla no_overlap de la base de datos (dos citas a la vez)
      if (apptError?.code === '23P01' || apptError?.code === 'P0001' || apptError?.message?.includes('overlap')) {
        return NextResponse.json(
          { success: false, error: 'Ese horario fue tomado en este momento. Por favor elige otro.' },
          { status: 409 }
        )
      }
      return NextResponse.json(
        { success: false, error: 'Error creando la cita. Por favor intenta de nuevo.' },
        { status: 500 }
      )
    }

    // 5. Enviar confirmación por WhatsApp vía Sent
    // En hora de la barbería: el servidor de Vercel corre en UTC y sin esto
    // los mensajes salían 5 horas corridos (2:30 pm → 7:30 PM).
    const appointmentDate = toZonedTime(parseISO(start_time), barbershop.timezone)
    const timeLabel = format(appointmentDate, 'h:mm a').replace('AM', 'am').replace('PM', 'pm')
    sendWhatsAppReminder({
      phone: customer.phone,
      customerName: customer.name,
      date: format(appointmentDate, "EEEE d 'de' MMMM", { locale: es }),
      time: timeLabel,
      barberName: barber.name,
    }).catch((err) => console.error('[Sent] Error en background:', err))

    // 6. Notificar al admin/barbero (push)
    await sendPushToAdmin({
      title: 'Nueva cita reservada',
      body: `${customer.name} — ${service.name}, ${format(appointmentDate, 'd MMM', { locale: es })} ${timeLabel}`,
      url: '/admin/reservas',
    })

    return NextResponse.json({ success: true, appointment }, { status: 201 })
  } catch (error) {
    console.error('Create appointment error:', error)
    return NextResponse.json(
      { success: false, error: 'Error interno del servidor' },
      { status: 500 }
    )
  }
}
