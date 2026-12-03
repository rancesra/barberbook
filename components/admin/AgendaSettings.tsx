'use client'
import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { toZonedTime } from 'date-fns-tz'
import { CalendarX2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Switch'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { useConfirm } from '@/components/ui/ConfirmSheet'
import { haptic } from '@/lib/haptics'
import {
  DAYS_AHEAD_OPTIONS,
  dayOffDate,
  dayOffHours,
  lastBookableDate,
  timeLabel,
  todayIn,
  type DayOff,
} from '@/lib/days-off'

interface Conflict {
  id: string
  start_time: string
  customer: { name: string } | null
}

const EMPTY_FORM = { date: '', wholeDay: true, start: '', end: '', reason: '' }

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const byDateAndTime = (a: DayOff, b: DayOff) =>
  a.date.localeCompare(b.date) || (a.start_time ?? '').localeCompare(b.start_time ?? '')

/**
 * Hasta cuándo pueden agendar los clientes, y los días u horas en que el
 * barbero no atiende. Cada parte se guarda sola, aparte del horario semanal.
 */
export function AgendaSettings({ barberId }: { barberId: string }) {
  const { confirm, sheet } = useConfirm()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [timezone, setTimezone] = useState('America/Bogota')

  const [daysAhead, setDaysAhead] = useState(7)
  const [windowSaved, setWindowSaved] = useState(false)
  const [windowError, setWindowError] = useState<string | null>(null)

  const [blocks, setBlocks] = useState<DayOff[]>([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<Conflict[]>([])

  useEffect(() => {
    fetch(`/api/admin/days-off?barberId=${barberId}`)
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) {
          setLoadError(result.error ?? 'No se pudieron cargar los días libres')
          return
        }
        setTimezone(result.timezone)
        setDaysAhead(result.daysAhead)
        setBlocks(result.blocks)
      })
      .catch(() => setLoadError('Error de conexión'))
      .finally(() => setLoading(false))
  }, [barberId])

  const changeDaysAhead = async (value: string) => {
    const previous = daysAhead
    setDaysAhead(Number(value))
    setWindowSaved(false)
    setWindowError(null)
    const res = await fetch('/api/admin/barbershop', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ booking_days_ahead: Number(value) }),
    }).catch(() => null)
    if (!res?.ok) {
      const result = await res?.json().catch(() => ({}))
      setDaysAhead(previous)
      setWindowError(result?.error ?? 'No se pudo guardar. Intenta de nuevo.')
      return
    }
    setWindowSaved(true)
  }

  const addBlock = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setConflicts([])
    setSaving(true)
    const res = await fetch('/api/admin/days-off', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        barber_id: barberId,
        date: form.date,
        start_time: form.wholeDay ? null : form.start || null,
        end_time: form.wholeDay ? null : form.end || null,
        reason: form.reason,
      }),
    }).catch(() => null)
    const result = await res?.json().catch(() => ({}))
    setSaving(false)
    if (!res?.ok) {
      setFormError(result?.error ?? 'No se pudo bloquear. Intenta de nuevo.')
      return
    }
    haptic('success')
    setBlocks((prev) => [...prev, result.block].sort(byDateAndTime))
    setForm(EMPTY_FORM)
    setConflicts(result.conflicts ?? [])
  }

  const removeBlock = (block: DayOff) => {
    confirm(
      {
        title: '¿Volver a abrir este día?',
        message: `${capitalize(dayOffDate(block.date))} · ${dayOffHours(block)}. Los clientes podrán agendar otra vez.`,
        confirmLabel: 'Quitar bloqueo',
        destructive: true,
      },
      async () => {
        const res = await fetch(`/api/admin/days-off/${block.id}`, { method: 'DELETE' }).catch(() => null)
        // 404 = ya no estaba: igual se quita de la lista
        if (!res || (!res.ok && res.status !== 404)) {
          const result = await res?.json().catch(() => ({}))
          alert(result?.error ?? 'No se pudo quitar. Intenta de nuevo.')
          return
        }
        setBlocks((prev) => prev.filter((b) => b.id !== block.id))
      }
    )
  }

  if (loading) return <p className="text-text-muted text-sm mb-6">Cargando agenda...</p>
  if (loadError) {
    return (
      <div className="mb-6 p-3 bg-red-900/30 border border-red-800 rounded-xl text-red-400 text-sm" role="alert">
        {loadError}
      </div>
    )
  }

  const options = Array.from(new Set<number>([...DAYS_AHEAD_OPTIONS, daysAhead]))
    .sort((a, b) => a - b)
    .map((days) => ({ value: String(days), label: `${days} días` }))

  const conflictTime = (iso: string) => timeLabel(format(toZonedTime(parseISO(iso), timezone), 'HH:mm'))

  return (
    <>
      {/* Hasta cuándo pueden agendar */}
      <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3">Agenda abierta</h2>
      <div className="card p-4 mb-6">
        <p className="text-sm text-text-secondary mb-3">¿Cuántos días adelante pueden agendar tus clientes?</p>
        <SegmentedControl
          options={options}
          value={String(daysAhead)}
          onChange={changeDaysAhead}
          ariaLabel="Días que pueden agendar"
        />
        <p className="text-xs text-text-muted mt-3">
          Pueden agendar hasta el{' '}
          <span className="text-text-primary font-medium">{dayOffDate(lastBookableDate(daysAhead, timezone))}</span>.
          {windowSaved && <span className="text-green-400"> Guardado.</span>}
        </p>
        {windowError && (
          <p className="text-xs text-red-400 mt-2" role="alert">
            {windowError}
          </p>
        )}
      </div>

      {/* Días u horas en que no atiende */}
      <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3">Días libres y horas bloqueadas</h2>
      <div className="card overflow-hidden mb-6">
        {blocks.length === 0 ? (
          <p className="px-4 py-4 text-sm text-text-muted">
            No tienes días bloqueados: tus clientes ven todos tus turnos.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {blocks.map((block) => (
              <li key={block.id} className="flex items-center gap-3 px-4 py-3">
                <CalendarX2 size={18} className="text-gold flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-text-primary">{capitalize(dayOffDate(block.date))}</p>
                  <p className="text-xs text-text-muted truncate">
                    {dayOffHours(block)}
                    {block.reason ? ` · ${block.reason}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeBlock(block)}
                  className="p-2 rounded-lg text-text-muted hover:text-red-400 hover:bg-red-900/20 transition-colors"
                  aria-label={`Quitar bloqueo del ${dayOffDate(block.date)}`}
                  title="Quitar bloqueo"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Al cambiar cualquier dato, el error de antes ya no aplica */}
        <form onSubmit={addBlock} onChange={() => setFormError(null)} className="border-t border-border p-4 space-y-3">
          <p className="text-sm font-medium text-text-primary">Bloquear un día u horas</p>
          <div>
            <label className="label" htmlFor="dayoff-date">Fecha</label>
            <input
              id="dayoff-date"
              type="date"
              className="input-field"
              min={todayIn(timezone)}
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              required
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm text-text-primary">Todo el día</p>
              <p className="text-xs text-text-muted">
                {form.wholeDay ? 'Ese día nadie puede agendar.' : 'Solo se bloquean las horas que escojas.'}
              </p>
            </div>
            <Switch checked={form.wholeDay} onChange={(v) => setForm((f) => ({ ...f, wholeDay: v }))} label="Todo el día" />
          </div>
          {!form.wholeDay && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="dayoff-start">Desde</label>
                <input
                  id="dayoff-start"
                  type="time"
                  className="input-field"
                  value={form.start}
                  onChange={(e) => setForm((f) => ({ ...f, start: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="dayoff-end">Hasta</label>
                <input
                  id="dayoff-end"
                  type="time"
                  className="input-field"
                  value={form.end}
                  onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
                  required
                />
              </div>
            </div>
          )}
          <div>
            <label className="label" htmlFor="dayoff-reason">Motivo (opcional)</label>
            <input
              id="dayoff-reason"
              className="input-field"
              placeholder="Ej: festivo, viaje"
              maxLength={255}
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            />
          </div>
          {formError && (
            <p className="text-sm text-red-400" role="alert">
              {formError}
            </p>
          )}
          <Button type="submit" variant="secondary" loading={saving} fullWidth>
            Bloquear
          </Button>

          {conflicts.length > 0 && (
            <div className="rounded-2xl border border-yellow-500/30 bg-yellow-900/20 p-3" role="status">
              <p className="text-sm font-medium text-yellow-400">
                Ojo: ya tenías {conflicts.length === 1 ? '1 cita' : `${conflicts.length} citas`} en ese rato
              </p>
              <p className="text-xs text-text-secondary mt-0.5">No se cancelan solas. Avísales o cancélalas en Reservas.</p>
              <ul className="mt-2 space-y-0.5">
                {conflicts.map((c) => (
                  <li key={c.id} className="text-sm text-text-primary">
                    {conflictTime(c.start_time)} · {c.customer?.name ?? 'Cliente'}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </form>
      </div>

      {sheet}
    </>
  )
}
