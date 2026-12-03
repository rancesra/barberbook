import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { fakeSupabase, jsonRequest, params, type Op, type Result } from './helpers/fake-supabase'
import { appointment, BARBER_ID, bogota, BREAKS, NOW, SERVICE_ID, SHOP_ID, TIMEZONE, WORKING_HOURS } from './helpers/agenda'
import { calculateAvailability } from '@/lib/availability'
import {
  bookingDaysAhead,
  dayOffDate,
  dayOffHours,
  dayOffRange,
  lastBookableDate,
  timeLabel,
} from '@/lib/days-off'
import { dayOffSchema } from '@/lib/admin-validation'
import { DateSelector, monthMark } from '@/components/booking/DateSelector'
import { GET as LIST_DAYS_OFF, POST as BLOCK } from '@/app/api/admin/days-off/route'
import { DELETE as UNBLOCK } from '@/app/api/admin/days-off/[id]/route'
import { PATCH as SAVE_SHOP } from '@/app/api/admin/barbershop/route'
import { GET as AVAILABILITY } from '@/app/api/availability/route'
import { POST as BOOK } from '@/app/api/appointments/route'
import type { BlockedDate, DayAvailability } from '@/types'

const session = vi.hoisted(() => ({ user: null as { id: string } | null, db: null as unknown }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: session.user } }) } }),
  createAdminClient: () => session.db,
}))
vi.mock('@/lib/sent', () => ({ sendWhatsAppReminder: vi.fn(async () => {}) }))
vi.mock('@/lib/push', () => ({ sendPushToAdmin: vi.fn(async () => {}) }))

const block = (date: string, start_time: string | null = null, end_time: string | null = null) =>
  ({ id: `b-${date}-${start_time}`, barber_id: BARBER_ID, date, start_time, end_time, reason: null }) as BlockedDate

function agenda(blocked: BlockedDate[] = [], daysAhead?: number) {
  return calculateAvailability({
    barberId: BARBER_ID,
    durationMinutes: 60,
    workingHours: WORKING_HOURS,
    breaks: BREAKS,
    existingAppointments: [],
    blockedDates: blocked,
    timezone: TIMEZONE,
    daysAhead,
  })
}

const hours = (days: DayAvailability[], date: string) => days.find((d) => d.date === date)?.slots.map((s) => s.label)

// Las mismas horas en Vercel (UTC) y en el computador (Colombia)
describe.each(['UTC', 'America/Bogota'])('Días libres y horas bloqueadas (servidor en %s)', (tz) => {
  const originalTz = process.env.TZ
  beforeAll(() => {
    process.env.TZ = tz
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(NOW)) // lunes 5 de octubre, 10:05 am
  })
  afterAll(() => {
    vi.useRealTimers()
    process.env.TZ = originalTz
  })

  it('un día libre completo queda cerrado y sin horas', () => {
    const wednesday = agenda([block('2026-10-07')]).find((d) => d.date === '2026-10-07')!
    expect(wednesday.status).toBe('closed')
    expect(wednesday.slots).toEqual([])
  })

  it('unas horas bloqueadas quitan solo los turnos que tocan ese rato', () => {
    const days = agenda([block('2026-10-07', '14:00:00', '17:00:00')])
    expect(hours(days, '2026-10-07')).toEqual([
      '8:30 am', '9:30 am', '10:30 am', '11:30 am',
      // 12:30 almuerzo · 1:30 a 4:30 pm tocan el bloqueo de 2:00 a 5:00
      '5:30 pm', '6:30 pm', '7:30 pm',
    ])
    expect(hours(days, '2026-10-08')).toContain('2:30 pm') // el jueves no se toca
  })

  it('bloquear la tarde deja la mañana disponible', () => {
    const wednesday = agenda([block('2026-10-07', '12:30:00', '20:30:00')]).find((d) => d.date === '2026-10-07')!
    expect(wednesday.available).toBe(true)
    expect(wednesday.slots.at(-1)!.label).toBe('11:30 am')
  })

  it('con 30 días de agenda se pueden ver y agendar días de dentro de 3 semanas', () => {
    const days = agenda([], 30)
    expect(days).toHaveLength(30)
    expect(days.at(-1)!.date).toBe('2026-11-03')
    expect(hours(days, '2026-10-26')).toContain('8:30 am')
  })

  it('sin decir nada siguen siendo 7 días', () => {
    expect(agenda()).toHaveLength(7)
  })

  it('el rato bloqueado en hora real: el día completo va de medianoche a medianoche de Colombia', () => {
    const whole = dayOffRange(block('2026-12-12'), TIMEZONE)
    expect(whole.from.toISOString()).toBe('2026-12-12T05:00:00.000Z')
    expect(whole.to.toISOString()).toBe('2026-12-13T05:00:00.000Z')
    const afternoon = dayOffRange(block('2026-12-09', '14:00:00', '17:00:00'), TIMEZONE)
    expect(afternoon.from.toISOString()).toBe(bogota('2026-12-09', '14:00'))
    expect(afternoon.to.toISOString()).toBe(bogota('2026-12-09', '17:00'))
  })
})

describe('Cuántos días adelante y cómo se leen', () => {
  it('toma los días de la barbería, y 7 si no hay nada o algo raro', () => {
    expect(bookingDaysAhead({ booking_days_ahead: 30 })).toBe(30)
    expect(bookingDaysAhead({})).toBe(7)
    expect(bookingDaysAhead(null)).toBe(7)
    expect(bookingDaysAhead({ booking_days_ahead: 0 })).toBe(7)
    expect(bookingDaysAhead({ booking_days_ahead: 500 })).toBe(90)
  })

  it('con 30 días desde el 3 de diciembre llega al 1 de enero; con 29, al 31', () => {
    const now = new Date(bogota('2026-12-03', '09:00'))
    expect(lastBookableDate(30, TIMEZONE, now)).toBe('2027-01-01')
    expect(lastBookableDate(29, TIMEZONE, now)).toBe('2026-12-31')
  })

  it('las fechas y horas se leen como en Colombia', () => {
    expect(dayOffDate('2026-12-12')).toBe('sábado 12 de diciembre')
    expect(dayOffHours({ start_time: null, end_time: null })).toBe('Todo el día')
    expect(dayOffHours({ start_time: '14:00:00', end_time: '17:30:00' })).toBe('2:00 pm – 5:30 pm')
    expect(timeLabel('00:30')).toBe('12:30 am')
    expect(timeLabel('12:00')).toBe('12:00 pm')
  })

  it('el selector de días marca el mes al empezar y en cada día 1', () => {
    expect(monthMark('2026-12-03', 0)).toBe('dic')
    expect(monthMark('2026-12-15', 12)).toBeNull()
    expect(monthMark('2027-01-01', 29)).toBe('ene')
    const days = [
      { date: '2026-12-31', label: 'Jue 31', dayOfWeek: 4, available: true, slotsCount: 5, slots: [], status: 'open' },
      { date: '2027-01-01', label: 'Vie 1', dayOfWeek: 5, available: true, slotsCount: 5, slots: [], status: 'open' },
    ] as DayAvailability[]
    const html = renderToStaticMarkup(createElement(DateSelector, { days, selectedDate: null, onSelect: () => {} }))
    expect(html).toContain('>dic<')
    expect(html).toContain('>ene<')
  })
})

describe('Formulario de días libres', () => {
  const base = { barber_id: BARBER_ID, date: '2026-12-12' }

  it('un día completo va sin horas y el motivo vacío no se guarda', () => {
    expect(dayOffSchema.parse({ ...base, reason: '  ' })).toEqual({ ...base, start_time: null, end_time: null, reason: null })
  })

  it('unas horas: guarda hora de inicio y fin', () => {
    expect(dayOffSchema.parse({ ...base, start_time: '14:00', end_time: '17:00:00', reason: ' Viaje ' })).toMatchObject({
      start_time: '14:00',
      end_time: '17:00',
      reason: 'Viaje',
    })
  })

  const error = (body: object) => dayOffSchema.safeParse({ ...base, ...body }).error?.issues[0].message

  it('explica lo que falta o está mal', () => {
    expect(error({ start_time: '14:00' })).toBe('Pon la hora de inicio y la de fin, o marca "Todo el día"')
    expect(error({ start_time: '17:00', end_time: '14:00' })).toBe('La hora de fin debe ser después de la de inicio')
    expect(error({ start_time: '14:00', end_time: '14:00' })).toBe('La hora de fin debe ser después de la de inicio')
    expect(error({ date: '2026-02-30' })).toBe('Fecha inválida')
    expect(error({ date: '' })).toBe('Escoge la fecha')
    expect(error({ start_time: '25:00', end_time: '26:00' })).toBe('Hora inválida')
  })
})

describe('Rutas del panel para días libres', () => {
  const originalTz = process.env.TZ
  beforeAll(() => {
    process.env.TZ = 'UTC'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(bogota('2026-12-03', '09:00')))
  })
  afterAll(() => {
    vi.useRealTimers()
    process.env.TZ = originalTz
  })
  beforeEach(() => {
    session.user = { id: 'andres' }
  })

  function database(conflicts: unknown[] = []) {
    return fakeSupabase((op: Op): Result | undefined => {
      if (op.table === 'barbershops') return { data: { id: SHOP_ID, timezone: TIMEZONE, booking_days_ahead: 30 } }
      if (op.table === 'blocked_dates' && op.action === 'insert') return { data: { id: 'bloqueo-1', ...op.values } }
      if (op.table === 'blocked_dates' && op.action === 'delete') return { data: op.filters.id === 'existe' ? [{ id: 'existe' }] : [] }
      if (op.table === 'blocked_dates') return { data: [block('2026-12-12')] }
      if (op.table === 'appointments') return { data: conflicts }
    })
  }

  it('bloquear el 24 de diciembre completo', async () => {
    const db = database()
    session.db = db.client

    const res = await BLOCK(jsonRequest('POST', { barber_id: BARBER_ID, date: '2026-12-24', reason: 'Navidad' }))

    expect(res.status).toBe(201)
    expect(db.calls.find((c) => c.action === 'insert')?.values).toEqual({
      barber_id: BARBER_ID,
      date: '2026-12-24',
      start_time: null,
      end_time: null,
      reason: 'Navidad',
    })
  })

  it('si ese día ya tenía citas, no las cancela: las devuelve para avisarles', async () => {
    const cita = { id: 'c1', start_time: bogota('2026-12-24', '15:00'), customer: { name: 'Juan Pérez' } }
    const db = database([cita])
    session.db = db.client

    const result = await (await BLOCK(jsonRequest('POST', { barber_id: BARBER_ID, date: '2026-12-24' }))).json()

    expect(result.conflicts).toEqual([cita])
    expect(db.calls.find((c) => c.table === 'appointments')?.filters).toEqual({
      barber_id: BARBER_ID,
      'status !=': 'cancelled',
      'start_time <': '2026-12-25T05:00:00.000Z',
      'end_time >': '2026-12-24T05:00:00.000Z',
    })
    expect(db.calls.some((c) => c.table === 'appointments' && c.action !== 'select')).toBe(false)
  })

  it('unas horas: busca citas solo en ese rato', async () => {
    const db = database()
    session.db = db.client

    await BLOCK(jsonRequest('POST', { barber_id: BARBER_ID, date: '2026-12-09', start_time: '14:00', end_time: '17:00' }))

    const filters = db.calls.find((c) => c.table === 'appointments')?.filters
    expect(filters?.['start_time <']).toBe(bogota('2026-12-09', '17:00'))
    expect(filters?.['end_time >']).toBe(bogota('2026-12-09', '14:00'))
  })

  it('no deja bloquear un día que ya pasó', async () => {
    session.db = database().client
    const res = await BLOCK(jsonRequest('POST', { barber_id: BARBER_ID, date: '2026-12-02' }))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Esa fecha ya pasó')
  })

  it('la lista trae de hoy en adelante y los días de agenda', async () => {
    const db = database()
    session.db = db.client

    const res = await LIST_DAYS_OFF(new Request(`http://localhost/api/admin/days-off?barberId=${BARBER_ID}`))
    const result = await res.json()

    expect(result.daysAhead).toBe(30)
    expect(result.blocks).toHaveLength(1)
    expect(db.calls.find((c) => c.table === 'blocked_dates')?.filters).toEqual({ barber_id: BARBER_ID, 'date >=': '2026-12-03' })
  })

  it('quitar un bloqueo; si ya no existe, lo dice', async () => {
    session.db = database().client
    expect((await UNBLOCK(jsonRequest('DELETE'), params('existe'))).status).toBe(200)
    expect((await UNBLOCK(jsonRequest('DELETE'), params('otro'))).status).toBe(404)
  })

  it('sin sesión no deja ver, bloquear ni quitar', async () => {
    session.user = null
    session.db = database().client
    expect((await LIST_DAYS_OFF(new Request(`http://localhost/api/admin/days-off?barberId=${BARBER_ID}`))).status).toBe(401)
    expect((await BLOCK(jsonRequest('POST', { barber_id: BARBER_ID, date: '2026-12-24' }))).status).toBe(401)
    expect((await UNBLOCK(jsonRequest('DELETE'), params('existe'))).status).toBe(401)
  })

  it('guardar los días de agenda: 30 sí, 120 no', async () => {
    const db = fakeSupabase((op: Op): Result | undefined => {
      if (op.table === 'barbershops' && op.action === 'update') return { data: [{ id: SHOP_ID, ...op.values }] }
      if (op.table === 'barbershops') return { data: { id: SHOP_ID } }
    })
    session.db = db.client

    expect((await SAVE_SHOP(jsonRequest('PATCH', { booking_days_ahead: 30 }))).status).toBe(200)
    expect(db.calls.find((c) => c.action === 'update')?.values).toEqual({ booking_days_ahead: 30 })

    const res = await SAVE_SHOP(jsonRequest('PATCH', { booking_days_ahead: 120 }))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Máximo 90 días')
  })
})

describe('El cliente agenda con los días que dice la barbería', () => {
  const originalTz = process.env.TZ
  beforeAll(() => {
    process.env.TZ = 'UTC'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(NOW)) // lunes 5 de octubre
  })
  afterAll(() => {
    vi.useRealTimers()
    process.env.TZ = originalTz
  })
  afterEach(() => vi.clearAllMocks())

  function shop(daysAhead: number | undefined, blocked: BlockedDate[] = []) {
    return fakeSupabase((op: Op): Result | undefined => {
      switch (op.table) {
        case 'barbershops':
          return { data: { id: SHOP_ID, name: 'Barbería Artist Studio', timezone: TIMEZONE, booking_days_ahead: daysAhead } }
        case 'services':
          return { data: { id: SERVICE_ID, name: 'Corte', duration_minutes: 60, price: 33000 } }
        case 'barbers':
          return { data: { id: BARBER_ID, name: 'Andrés' } }
        case 'barber_working_hours':
          return { data: WORKING_HOURS }
        case 'barber_breaks':
          return { data: BREAKS.filter((b) => b.is_active) }
        case 'blocked_dates':
          return { data: blocked }
        case 'customers':
          return op.action === 'insert' ? { data: { id: 'cliente-nuevo' } } : { data: [] }
        case 'appointments':
          if (op.action === 'insert') return { data: { id: 'cita-nueva', ...op.values } }
          return { data: [] }
      }
    }).client
  }

  const days = async () => {
    const url = `http://localhost/api/availability?barberId=${BARBER_ID}&serviceId=${SERVICE_ID}&barbershopId=${SHOP_ID}`
    return (await (await AVAILABILITY(new NextRequest(url))).json()).days as DayAvailability[]
  }

  const book = (startTime: string) =>
    BOOK(
      new NextRequest('http://localhost/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barbershop_id: SHOP_ID,
          barber_id: BARBER_ID,
          service_id: SERVICE_ID,
          customer: { name: 'Juan Pérez', phone: '3001234567' },
          start_time: startTime,
        }),
      })
    )

  it('la página muestra los 30 días que puso Andrés', async () => {
    session.db = shop(30)
    expect(await days()).toHaveLength(30)
  })

  it('si la columna aún no existe en la base de datos, siguen los 7 días', async () => {
    session.db = shop(undefined)
    expect(await days()).toHaveLength(7)
  })

  it('una hora de dentro de 3 semanas se puede agendar con 30 días, y con 7 no', async () => {
    const in3Weeks = bogota('2026-10-26', '08:30')

    session.db = shop(30)
    expect((await book(in3Weeks)).status).toBe(201)

    session.db = shop(7)
    expect((await book(in3Weeks)).status).toBe(409)
  })

  it('en un día libre no se puede agendar aunque alguien mande la hora a mano', async () => {
    session.db = shop(30, [block('2026-10-26')])
    expect((await book(bogota('2026-10-26', '08:30'))).status).toBe(409)
  })

  it('en unas horas bloqueadas tampoco, pero sí fuera de ellas', async () => {
    session.db = shop(30, [block('2026-10-26', '08:00:00', '12:00:00')])
    expect((await book(bogota('2026-10-26', '09:30'))).status).toBe(409)
    session.db = shop(30, [block('2026-10-26', '08:00:00', '12:00:00')])
    expect((await book(bogota('2026-10-26', '13:30'))).status).toBe(201)
  })
})

describe('Pantalla del panel', () => {
  it('Mi horario tiene la agenda abierta y los días libres', () => {
    expect(readFileSync('app/admin/horarios/[id]/page.tsx', 'utf8')).toMatch(/<AgendaSettings barberId=\{barberId\} \/>/)
  })
})
