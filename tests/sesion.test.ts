import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { middleware } from '@/middleware'

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }))

// Supabase renueva la sesión escribiendo cookies mientras revisa el usuario
vi.mock('@supabase/ssr', () => ({
  createServerClient: (
    _url: string,
    _key: string,
    { cookies }: { cookies: { setAll: (c: { name: string; value: string; options?: Record<string, unknown> }[]) => void } }
  ) => ({
    auth: {
      getUser: async () => {
        cookies.setAll([{ name: 'sb-token', value: 'sesion', options: { path: '/', httpOnly: true, maxAge: 3600 } }])
        return { data: { user: auth.user } }
      },
    },
  }),
}))

beforeEach(() => {
  auth.user = { id: 'andres' }
})

describe('Sesión del panel en el iPhone', () => {
  it('la cookie de sesión dura 7 días', async () => {
    const res = await middleware(new NextRequest('http://localhost/admin'))
    expect(res.cookies.get('sb-token')?.maxAge).toBe(60 * 60 * 24 * 7)
  })

  it('usa sameSite lax y conserva lo demás que pone Supabase', async () => {
    const cookie = (await middleware(new NextRequest('http://localhost/admin'))).cookies.get('sb-token')
    expect(cookie?.sameSite).toBe('lax')
    expect(cookie?.httpOnly).toBe(true)
    expect(cookie?.path).toBe('/')
  })

  it('sin sesión, el panel sigue mandando a iniciar sesión', async () => {
    auth.user = null
    const res = await middleware(new NextRequest('http://localhost/admin/reservas'))
    expect(res.headers.get('location')).toBe('http://localhost/admin/login')
  })
})
