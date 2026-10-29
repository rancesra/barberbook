import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase, params, type Op, type Result } from './helpers/fake-supabase'
import { DELETE, PATCH } from '@/app/api/appointments/[id]/route'
import { deleteAppointment, setAppointmentStatus } from '@/lib/appointment-actions'

const session = vi.hoisted(() => ({ user: null as { id: string } | null, db: null as unknown }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: session.user } }) } }),
  createAdminClient: () => session.db,
}))
vi.mock('@/lib/google-calendar', () => ({ deleteCalendarEvent: vi.fn(async () => {}) }))

const CITA = '0acd2d26-9c91-4ef1-b7d1-82007dcc7b88'

/** Base de datos donde la cita existe (o no, o falla). */
function database(cita: 'existe' | 'no existe' | 'falla' = 'existe') {
  return fakeSupabase((op: Op): Result | undefined => {
    if (op.table !== 'appointments') return
    if (cita === 'falla') return { error: { message: 'timeout' } }
    if (op.action === 'delete' || op.action === 'update') {
      return { data: cita === 'existe' ? [{ id: op.filters.id, ...op.values }] : [] }
    }
    return { data: null }
  })
}

const request = (method: string, body?: unknown) =>
  new NextRequest(`http://localhost/api/appointments/${CITA}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

beforeEach(() => {
  session.user = { id: 'andres' }
})

describe('Eliminar una cita desde el panel', () => {
  it('la borra por el servidor', async () => {
    const db = database()
    session.db = db.client

    const res = await DELETE(request('DELETE'), params(CITA))

    expect(res.status).toBe(200)
    expect(db.calls).toEqual([expect.objectContaining({ action: 'delete', filters: { id: CITA } })])
  })

  it('si no borró nada, avisa en vez de fingir que funcionó', async () => {
    session.db = database('no existe').client

    const res = await DELETE(request('DELETE'), params(CITA))

    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('La cita ya no existe')
  })

  it('si la base de datos falla, avisa', async () => {
    session.db = database('falla').client
    expect((await DELETE(request('DELETE'), params(CITA))).status).toBe(500)
  })

  it('sin sesión no deja borrar', async () => {
    session.user = null
    const db = database()
    session.db = db.client

    expect((await DELETE(request('DELETE'), params(CITA))).status).toBe(401)
    expect(db.calls).toEqual([])
  })
})

describe('Completar o confirmar una cita desde el panel', () => {
  it('cambia el estado por el servidor', async () => {
    const db = database()
    session.db = db.client

    const res = await PATCH(request('PATCH', { status: 'completed' }), params(CITA))

    expect(res.status).toBe(200)
    expect(db.calls.find((c) => c.action === 'update')?.values).toEqual({ status: 'completed' })
  })

  it('acepta el estado "No confirmada" (sync_pending) que usa esta barbería', async () => {
    session.db = database().client
    expect((await PATCH(request('PATCH', { status: 'sync_pending' }), params(CITA))).status).toBe(200)
  })

  it('si la cita no existe, responde 404', async () => {
    session.db = database('no existe').client
    expect((await PATCH(request('PATCH', { status: 'completed' }), params(CITA))).status).toBe(404)
  })

  it('rechaza estados que no existen', async () => {
    session.db = database().client
    expect((await PATCH(request('PATCH', { status: 'borrada' }), params(CITA))).status).toBe(400)
  })
})

describe('Lo que ve el barbero si algo falla', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('el mensaje del servidor llega al alert', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'La cita ya no existe' }), { status: 404 })))
    await expect(deleteAppointment(CITA)).rejects.toThrow('La cita ya no existe')
  })

  it('sin mensaje del servidor, uno claro en español', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('caído', { status: 502 })))
    await expect(setAppointmentStatus(CITA, 'completed')).rejects.toThrow('No se pudo actualizar la cita. Intenta de nuevo.')
  })

  it('si todo sale bien, no lanza nada', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true })))
    vi.stubGlobal('fetch', fetchMock)

    await expect(deleteAppointment(CITA)).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith(`/api/appointments/${CITA}`, { method: 'DELETE' })
  })
})
