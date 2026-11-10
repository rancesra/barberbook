import { NextResponse } from 'next/server'
import { getAdminClient, getBarbershopId, jsonError, readJson, unauthorized } from '@/lib/admin-auth'
import { firstIssue, serviceSchema } from '@/lib/admin-validation'
import { uploadBarberPhoto } from '@/lib/barber-photo'

// Todos los servicios, también los ocultos, con cuántas citas tiene cada uno.
export async function GET() {
  const supabase = await getAdminClient()
  if (!supabase) return unauthorized()

  const barbershopId = await getBarbershopId(supabase)
  if (!barbershopId) return jsonError('Barbería no encontrada', 404)

  const { data: services, error } = await supabase
    .from('services')
    .select('*')
    .eq('barbershop_id', barbershopId)
    .order('sort_order')

  if (error) return jsonError(`No se pudieron cargar los servicios: ${error.message}`, 500)

  const counts = await Promise.all(
    (services ?? []).map((service) =>
      supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('service_id', service.id)
    )
  )

  return NextResponse.json({
    services: (services ?? []).map((service, i) => ({ ...service, appointments: counts[i].count ?? 0 })),
  })
}

// Crea un servicio, con su foto si viene.
export async function POST(req: Request) {
  const supabase = await getAdminClient()
  if (!supabase) return unauthorized()

  const body = await readJson(req)
  if (!body) return jsonError('Datos inválidos')

  const parsed = serviceSchema.safeParse(body)
  if (!parsed.success) return jsonError(firstIssue(parsed.error))

  const barbershopId = await getBarbershopId(supabase)
  if (!barbershopId) return jsonError('Barbería no encontrada', 404)

  const { photoBase64, ...fields } = parsed.data
  const insert: Record<string, unknown> = { ...fields, barbershop_id: barbershopId }

  if (photoBase64) {
    const upload = await uploadBarberPhoto(supabase, photoBase64, `servicio-${fields.name}`)
    if ('error' in upload) return jsonError(upload.error, 400)
    insert.image_url = upload.url
  }

  const { data, error } = await supabase.from('services').insert(insert).select()

  if (error) return jsonError(`No se pudo crear el servicio: ${error.message}`, 500)
  if (!data?.length) return jsonError('No se creó el servicio. Intenta de nuevo.', 500)

  return NextResponse.json({ service: data[0] }, { status: 201 })
}
