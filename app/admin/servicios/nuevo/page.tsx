'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { PhotoPicker } from '@/components/admin/PhotoPicker'
import Link from 'next/link'

export default function NuevoServicioPage() {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [photoBase64, setPhotoBase64] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: '', description: '', duration_minutes: 30, price: 0, sort_order: 0,
  })

  // Por el servidor: así se puede subir la foto y se sabe si de verdad se creó
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    const res = await fetch('/api/admin/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, is_active: true, photoBase64 }),
    })
    if (!res.ok) {
      const result = await res.json().catch(() => ({}))
      setError(result.error ?? 'No se pudo crear el servicio. Intenta de nuevo.')
      setSaving(false)
      return
    }
    router.push('/admin/servicios')
  }

  return (
    <div className="p-6 max-w-2xl ios-push">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/admin/servicios" className="text-text-muted hover:text-text-secondary text-sm">← Volver</Link>
        <h1 className="text-2xl font-bold text-text-primary">Nuevo servicio</h1>
      </div>
      <form onSubmit={handleSubmit} className="card p-6 space-y-4">
        {error && (
          <div className="bg-red-900/30 border border-red-800 rounded-2xl p-3" role="alert">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}
        <div>
          <label className="label">Foto</label>
          <PhotoPicker onChange={setPhotoBase64} onError={setError} />
        </div>
        <div>
          <label className="label">Nombre *</label>
          <input className="input-field" placeholder="Ej: Corte clásico" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
        </div>
        <div>
          <label className="label">Descripción</label>
          <textarea className="input-field resize-none" rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Duración (minutos) *</label>
            <input type="number" className="input-field" min={5} step={5} value={form.duration_minutes} onChange={e => setForm(f => ({ ...f, duration_minutes: parseInt(e.target.value) }))} required />
          </div>
          <div>
            <label className="label">Precio *</label>
            <input type="number" className="input-field" min={0} value={form.price} onChange={e => setForm(f => ({ ...f, price: parseInt(e.target.value) }))} required />
          </div>
        </div>
        <div>
          <label className="label">Orden de aparición</label>
          <input type="number" className="input-field" value={form.sort_order} onChange={e => setForm(f => ({ ...f, sort_order: parseInt(e.target.value) }))} />
        </div>
        <Button type="submit" loading={saving} fullWidth>Crear servicio</Button>
      </form>
    </div>
  )
}
