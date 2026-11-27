import { createServerClient, type CookieMethodsServer } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

// Next.js 14 guarda en caché las respuestas de fetch del servidor, aunque la
// página diga force-dynamic. Las consultas que piden siempre la misma URL
// (las citas "de hoy" o "de esta semana", con el mismo inicio y fin) se
// quedaban con el resultado de la primera vez: el dashboard decía 0 citas hoy
// con 3 en la agenda. Supabase siempre debe leer la base de datos en vivo.
export const noStoreFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: 'no-store' })

export async function createClient() {
  const cookieStore = await cookies()

  const cookieMethods: CookieMethodsServer = {
    getAll() {
      return cookieStore.getAll()
    },
    setAll(cookiesToSet) {
      try {
        cookiesToSet.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        )
      } catch {
        // Ignorar en Server Components (read-only)
      }
    },
  }

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: cookieMethods, global: { fetch: noStoreFetch } }
  )
}

// Cliente admin con service role (solo server-side, sin RLS)
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: { fetch: noStoreFetch },
    }
  )
}
