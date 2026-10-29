import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/** 7 días, en segundos. */
const SESSION_MAX_AGE = 60 * 60 * 24 * 7

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value)
            // 7 días y sameSite lax: la app del panel instalada en el iPhone no
            // vuelve a pedir la contraseña cada vez que se abre.
            response.cookies.set(name, value, {
              ...(options as Parameters<typeof response.cookies.set>[2]),
              maxAge: SESSION_MAX_AGE,
              sameSite: 'lax',
            })
          })
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Redirigir /barbero/* → /admin (fusionado en un solo panel)
  if (pathname.startsWith('/barbero')) {
    return NextResponse.redirect(new URL('/admin', request.url))
  }

  if (pathname.startsWith('/admin') && pathname !== '/admin/login') {
    if (!user) {
      return NextResponse.redirect(new URL('/admin/login', request.url))
    }
  }

  return response
}

export const config = {
  matcher: ['/admin/:path*', '/barbero/:path*'],
}
