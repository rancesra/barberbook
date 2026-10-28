import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase, type Op, type Result } from './helpers/fake-supabase'
import { bogota, NOW } from './helpers/agenda'
import { POST } from '@/app/api/appointments/cancel/route'
import { sendPushToAdmin } from '@/lib/push'
import { samePhone } from '@/lib/utils'

const state = vi.hoisted(() => ({ db: null as unknown }))

vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => state.db }))
vi.mock('@/lib/push', () => ({ sendPushToAdmin: vi.fn(async () => {}) }))

const cita = (id: string, name: string, phone: string, start = bogota('2026-10-06', '15:00'), status = 'sync_pending') => ({
  id,
  start_time: start,
  status,
  service: { name: 'Corte + Barba' },
  customer: { name, phone },
})

const JUAN = cita('cita-de-juan', 'Juan Pérez', '3001234567')

/** Base de datos que devuelve estas citas cuando se busca el código 4821. */
function database(citas = [JUAN]) {
  return fakeSupabase((op: Op): Result | undefined => {
    if (op.table !== 'appointments') return
    if (op.action === 'select') return { data: op.filters.cancellation_code === '4821' ? citas : [] }
    if (op.action === 'update') return { data: [{ id: op.filters.id }] }
  })
}

const cancel = (body: Record<string, unknown>) =>
  POST(
    new NextRequest('http://localhost/api/appointments/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  )

const updates = (db: ReturnType<typeof database>) => db.calls.filter((c) => c.action === 'update')

const originalTz = process.env.TZ
beforeAll(() => {
  process.env.TZ = 'UTC' // como en Vercel
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(NOW)) // lunes 5 de octubre, 10:05 am
})
afterAll(() => {
  vi.useRealTimers()
  process.env.TZ = originalTz
})
beforeEach(() => vi.clearAllMocks())

describe('Cancelar con celular y código', () => {
  it('con el celular y el código correctos cancela esa cita y solo esa', async () => {
    const db = database()
    state.db = db.client

    const res = await cancel({ phone: '3001234567', code: '4821' })

    expect(res.status).toBe(200)
    expect(updates(db)).toHaveLength(1)
    expect(updates(db)[0].values).toEqual({ status: 'cancelled' })
    expect(updates(db)[0].filters).toEqual({ id: 'cita-de-juan' })
  })

  it('el código correcto con el celular de otra persona no cancela nada', async () => {
    const db = database()
    state.db = db.client

    const res = await cancel({ phone: '3119998888', code: '4821' })

    expect(res.status).toBe(404)
    expect(updates(db)).toEqual([])
    expect(sendPushToAdmin).not.toHaveBeenCalled()
  })

  it('código o celular equivocado dan el mismo mensaje (no revela cuál falló)', async () => {
    state.db = database().client
    const otroCelular = await (await cancel({ phone: '3119998888', code: '4821' })).json()
    const otroCodigo = await (await cancel({ phone: '3001234567', code: '1111' })).json()
    expect(otroCelular.error).toBe(otroCodigo.error)
  })

  it('acepta el celular escrito con +57 y espacios', async () => {
    state.db = database().client
    expect((await cancel({ phone: '+57 300 123 4567', code: '4821' })).status).toBe(200)
  })

  it('si dos citas tienen el mismo código, cancela la del celular que coincide', async () => {
    const db = database([cita('cita-de-ana', 'Ana Gómez', '3110000000'), JUAN])
    state.db = db.client

    await cancel({ phone: '3001234567', code: '4821' })

    expect(updates(db)[0].filters).toEqual({ id: 'cita-de-juan' })
  })

  it('no deja cancelar a menos de 1 hora de la cita', async () => {
    const db = database([cita('ya-casi', 'Juan Pérez', '3001234567', bogota('2026-10-05', '10:50'))])
    state.db = db.client

    const res = await cancel({ phone: '3001234567', code: '4821' })

    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/1 hora antes/)
    expect(updates(db)).toEqual([])
  })

  it('busca citas futuras confirmadas Y no confirmadas (aquí nacen "No confirmada")', async () => {
    const db = database()
    state.db = db.client

    await cancel({ phone: '3001234567', code: '4821' })

    expect(db.calls[0].filters).toEqual({
      cancellation_code: '4821',
      'status in': ['confirmed', 'sync_pending'],
      'start_time >=': NOW,
    })
  })

  it('sin celular no busca nada', async () => {
    const db = database()
    state.db = db.client

    expect((await cancel({ code: '4821' })).status).toBe(400)
    expect(db.calls).toEqual([])
  })

  it.each(['12a4', '123', '12345', '', 4821])('rechaza el código %j sin buscar nada', async (code) => {
    const db = database()
    state.db = db.client

    expect((await cancel({ phone: '3001234567', code })).status).toBe(400)
    expect(db.calls).toEqual([])
  })

  it('le confirma al cliente qué cita canceló, en hora de Colombia', async () => {
    state.db = database().client

    const { appointment } = await (await cancel({ phone: '3001234567', code: '4821' })).json()

    expect(appointment).toEqual({
      customerName: 'Juan Pérez',
      serviceName: 'Corte + Barba',
      date: 'martes 6 de octubre',
      time: '3:00 pm',
    })
  })

  it('le avisa a Andrés que el cliente canceló', async () => {
    state.db = database().client

    await cancel({ phone: '3001234567', code: '4821' })

    expect(sendPushToAdmin).toHaveBeenCalledWith({
      title: 'Cita cancelada por el cliente',
      body: 'Juan Pérez canceló su cita de martes 6 de octubre a las 3:00 pm.',
      url: '/admin/reservas',
    })
  })
})

describe('Comparar celulares', () => {
  it('ignora +57, espacios y guiones', () => {
    expect(samePhone('+57 300-123-4567', '3001234567')).toBe(true)
  })

  it('números distintos no coinciden', () => {
    expect(samePhone('3001234567', '3001234568')).toBe(false)
  })

  it('un pedazo del número no basta', () => {
    expect(samePhone('3001234567', '1234567')).toBe(false)
    expect(samePhone('', '')).toBe(false)
  })
})
