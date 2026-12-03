import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdminClient, jsonError, readJson, unauthorized } from '@/lib/admin-auth'
import { dayOffSchema, firstIssue } from '@/lib/admin-validation'
import { bookingDaysAhead, dayOffRange, todayIn } from '@/lib/days-off'

const FALLBACK_TZ = 'America/Bogota'

async function shopSettings(supabase: SupabaseClient) {
  const { data } = await supabase.from('barbershops').select('*').single()
  return { timezone: (data?.timezone as string) ?? FALLBACK_TZ, daysAhead: bookingDaysAhead(data) }
}

// GET /api/admin/days-off?barberId=… — días libres de hoy en adelante y
// cuántos días adelante pueden agendar los clientes.
export async function GET(req: Request) {
  const supabase = await getAdminClient()
  if (!supabase) return unauthorized()

  const barberId = new URL(req.url).searchParams.get('barberId')
  if (!barberId) return jsonError('Falta el barbero')

  const { timezone, daysAhead } = await shopSettings(supabase)
  const { data, error } = await supabase
    .from('blocked_dates')
    .select('*')
    .eq('barber_id', barberId)
    .gte('date', todayIn(timezone))
    .order('date', { ascending: true })

  if (error) return jsonError(`No se pudieron cargar los días libres: ${error.message}`, 500)
  return NextResponse.json({ daysAhead, timezone, blocks: data ?? [] })
}

// POST /api/admin/days-off — bloquea un día completo o unas horas de un día.
// Si ese rato ya tenía citas, no las cancela: las devuelve para avisarles.
export async function POST(req: Request) {
  const supabase = await getAdminClient()
  if (!supabase) return unauthorized()

  const body = await readJson(req)
  if (!body) return jsonError('Datos inválidos')

  const parsed = dayOffSchema.safeParse(body)
  if (!parsed.success) return jsonError(firstIssue(parsed.error))
  const block = parsed.data

  const { timezone } = await shopSettings(supabase)
  if (block.date < todayIn(timezone)) return jsonError('Esa fecha ya pasó')

  const { data, error } = await supabase.from('blocked_dates').insert(block).select().single()
  if (error) return jsonError(`No se pudo bloquear: ${error.message}`, 500)

  const { from, to } = dayOffRange({ id: data.id, ...block }, timezone)
  const { data: conflicts } = await supabase
    .from('appointments')
    .select('id, start_time, status, customer:customers(name, phone)')
    .eq('barber_id', block.barber_id)
    .neq('status', 'cancelled')
    .lt('start_time', to.toISOString())
    .gt('end_time', from.toISOString())
    .order('start_time', { ascending: true })

  return NextResponse.json({ block: data, conflicts: conflicts ?? [] }, { status: 201 })
}
