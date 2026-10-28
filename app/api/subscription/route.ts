import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { phoneVariants, PUBLIC_SUBSCRIPTION_FIELDS } from '@/lib/subscription-lookup'

// "Mi suscripción": busca el plan activo de un celular. Va por el servidor
// con service role para que la tabla de suscriptores no se pueda leer con la
// anon key, que es pública (viene dentro de la página).
export async function GET(request: NextRequest) {
  const variants = phoneVariants(request.nextUrl.searchParams.get('phone') ?? '')
  if (!variants) {
    return NextResponse.json({ error: 'Escribe tu celular de 10 dígitos' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('subscriptions')
    .select(PUBLIC_SUBSCRIPTION_FIELDS)
    .in('customer_phone', variants)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: 'No pudimos consultar tu plan. Intenta de nuevo.' }, { status: 500 })
  }

  return NextResponse.json({ subscription: data ?? null })
}
