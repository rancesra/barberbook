import { NextResponse } from 'next/server'
import { getAdminClient, jsonError, unauthorized } from '@/lib/admin-auth'

// DELETE /api/admin/days-off/[id] — vuelve a abrir ese día (o esas horas).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await getAdminClient()
  if (!supabase) return unauthorized()

  const { id } = await params
  const { data, error } = await supabase.from('blocked_dates').delete().eq('id', id).select('id')

  if (error) return jsonError(`No se pudo quitar: ${error.message}`, 500)
  if (!data?.length) return jsonError('Ese bloqueo ya no existe', 404)
  return NextResponse.json({ deleted: true })
}
