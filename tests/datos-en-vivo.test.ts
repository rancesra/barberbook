import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Next.js 14 guardaba en caché las consultas a Supabase que piden siempre la
// misma URL. El dashboard decía "Citas hoy: 0" y "Esta semana: 5" con 3 citas
// ese día y 27 en la semana: eran los números de la primera vez que se abrió.

const options = vi.hoisted(() => ({ admin: null as any, session: null as any }))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, _key: string, opts: unknown) => {
    options.admin = opts
    return {}
  },
}))
vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, opts: unknown) => {
    options.session = opts
    return {}
  },
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }))

import { createAdminClient, createClient, noStoreFetch } from '@/lib/supabase/server'
import { AWAY_MS, cameBackAfterAWhile } from '@/lib/refresh-on-return'
import nextConfig from '../next.config.mjs'

afterEach(() => vi.unstubAllGlobals())

describe('Supabase lee la base de datos en vivo, no lo guardado por Next.js', () => {
  it('cada consulta sale con cache: no-store y conserva lo demás', async () => {
    const fetchMock = vi.fn(async () => new Response('[]'))
    vi.stubGlobal('fetch', fetchMock)
    const url = 'https://demo.supabase.co/rest/v1/appointments?select=id'
    const init = { method: 'GET', headers: { Authorization: 'Bearer clave' } }

    await noStoreFetch(url, init)

    expect(fetchMock).toHaveBeenCalledWith(url, { ...init, cache: 'no-store' })
  })

  it('el cliente del panel (service role) la usa', () => {
    createAdminClient()
    expect(options.admin.global.fetch).toBe(noStoreFetch)
  })

  it('el cliente con la sesión del barbero la usa', async () => {
    await createClient()
    expect(options.session.global.fetch).toBe(noStoreFetch)
  })

  it('nadie crea su propio cliente de Supabase en el servidor (se saltaría el arreglo)', () => {
    const files = execSync("git ls-files 'app/**/*.ts' 'app/**/*.tsx' 'lib/**/*.ts' 'components/**/*.tsx'", { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
      .filter((file) => !file.startsWith('lib/supabase/'))
    for (const file of files) {
      // Importar solo el tipo (import type) está bien: no crea nada
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/import \{[^}]*\} from '@supabase\/(supabase-js|ssr)'/)
    }
  })
})

describe('El panel en el celular no se queda con números viejos', () => {
  it('al cambiar de pestaña no reusa la página de hace 30 segundos', () => {
    expect(nextConfig.experimental?.staleTimes?.dynamic).toBe(0)
  })

  it('al volver a la app después de un rato pide los datos otra vez', () => {
    const left = Date.UTC(2026, 10, 25, 13, 0)
    expect(cameBackAfterAWhile(left, left + AWAY_MS)).toBe(true)
    expect(cameBackAfterAWhile(left, left + 5 * 60 * 60 * 1000)).toBe(true)
  })

  it('un vistazo rápido a otra app no recarga nada', () => {
    const left = Date.UTC(2026, 10, 25, 13, 0)
    expect(cameBackAfterAWhile(left, left + 10_000)).toBe(false)
    expect(cameBackAfterAWhile(null, left)).toBe(false)
  })

  it('el panel tiene puesto el que recarga al volver', () => {
    expect(readFileSync('app/admin/layout.tsx', 'utf8')).toMatch(/<RefreshOnReturn \/>/)
  })
})
