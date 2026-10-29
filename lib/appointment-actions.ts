import type { AppointmentStatus } from '@/types'

// Cambios a citas desde el panel. Pasan por /api/appointments/[id] y no van
// directo del navegador a Supabase: si RLS descartaba la escritura, no daba
// ningún error y el panel no se enteraba.
// Si algo falla, lanzan un Error con un mensaje para mostrarle al barbero.

async function failure(res: Response, fallback: string): Promise<Error> {
  const result = await res.json().catch(() => ({}))
  return new Error(result.error ?? fallback)
}

export async function deleteAppointment(id: string): Promise<void> {
  const res = await fetch(`/api/appointments/${id}`, { method: 'DELETE' })
  if (!res.ok) throw await failure(res, 'No se pudo eliminar la cita. Intenta de nuevo.')
}

export async function setAppointmentStatus(id: string, status: AppointmentStatus): Promise<void> {
  const res = await fetch(`/api/appointments/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
  if (!res.ok) throw await failure(res, 'No se pudo actualizar la cita. Intenta de nuevo.')
}
