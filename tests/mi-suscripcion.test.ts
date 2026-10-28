import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase, type Op, type Result } from './helpers/fake-supabase'
import { phoneVariants, PUBLIC_SUBSCRIPTION_FIELDS } from '@/lib/subscription-lookup'
import { GET } from '@/app/api/subscription/route'

const state = vi.hoisted(() => ({ db: null as unknown }))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => state.db }))

const PLAN_ACTIVO = {
  id: 'sub-1',
  status: 'active',
  cuts_used: 1,
  cuts_total: 4,
  starts_at: '2026-10-01',
  expires_at: '2026-11-01',
  plan: { name: 'Premium', subtitle: 'El más popular', color: '#A855F7', benefits: ['4 cortes al mes'] },
}

function database(found: unknown = PLAN_ACTIVO) {
  return fakeSupabase((op: Op): Result | undefined => {
    if (op.table === 'subscriptions') return { data: found }
  })
}

const lookup = (phone: string) =>
  GET(new NextRequest(`http://localhost/api/subscription?phone=${encodeURIComponent(phone)}`))

beforeEach(() => {
  state.db = database().client
})

describe('Mi suscripción: el celular', () => {
  it('acepta el celular con o sin +57 y con espacios', () => {
    const esperado = ['+573001234567', '3001234567', '573001234567']
    expect(phoneVariants('3001234567')).toEqual(esperado)
    expect(phoneVariants('+57 300 123 4567')).toEqual(esperado)
    expect(phoneVariants('57 3001234567')).toEqual(esperado)
  })

  it('rechaza lo que no es un celular colombiano', () => {
    expect(phoneVariants('')).toBeNull()
    expect(phoneVariants('12345')).toBeNull()
    expect(phoneVariants('6011234567')).toBeNull() // fijo, no celular
  })
})

describe('Mi suscripción: la consulta por el servidor', () => {
  it('busca solo el plan activo de ese celular', async () => {
    const db = database()
    state.db = db.client

    const res = await lookup('3001234567')

    expect(res.status).toBe(200)
    expect(db.calls[0].filters).toEqual({
      'customer_phone in': ['+573001234567', '3001234567', '573001234567'],
      status: 'active',
    })
    expect((await res.json()).subscription).toEqual(PLAN_ACTIVO)
  })

  it('no devuelve datos personales ni la nota interna del panel', () => {
    for (const campo of ['customer_name', 'customer_email', 'customer_phone', 'notes', '*']) {
      expect(PUBLIC_SUBSCRIPTION_FIELDS).not.toContain(campo)
    }
  })

  it('sin plan activo responde null, no un error', async () => {
    state.db = database(null).client
    expect(await (await lookup('3001234567')).json()).toEqual({ subscription: null })
  })

  it('un celular inválido no consulta nada', async () => {
    const db = database()
    state.db = db.client

    const res = await lookup('123')

    expect(res.status).toBe(400)
    expect(db.calls).toEqual([])
  })
})
