import { addDays, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { fromZonedTime, toZonedTime } from 'date-fns-tz'

// Días libres y horas bloqueadas del barbero (tabla blocked_dates).
// Un bloqueo sin horas es el día completo; con horas, solo ese rato del día.

export interface DayOff {
  id: string
  date: string // YYYY-MM-DD
  start_time?: string | null // HH:MM(:SS)
  end_time?: string | null
  reason?: string | null
}

/** Días que ven los clientes si la barbería no dice otra cosa (lo de siempre). */
export const DEFAULT_DAYS_AHEAD = 7
export const MAX_DAYS_AHEAD = 90

/** Opciones del panel para "los clientes pueden agendar los próximos…". */
export const DAYS_AHEAD_OPTIONS = [7, 15, 30, 60] as const

/** Cuántos días adelante se puede agendar, según la barbería. */
export function bookingDaysAhead(shop: { booking_days_ahead?: number | null } | null | undefined): number {
  const days = Math.round(Number(shop?.booking_days_ahead))
  return Number.isFinite(days) && days >= 1 ? Math.min(days, MAX_DAYS_AHEAD) : DEFAULT_DAYS_AHEAD
}

/** Sin horas = el día completo. Los bloqueos viejos no tienen horas. */
export function isWholeDay(block: Pick<DayOff, 'start_time' | 'end_time'>): boolean {
  return !block.start_time || !block.end_time
}

/** "08:00:00" → "8:00 am" */
export function timeLabel(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const hour = hours % 12 === 0 ? 12 : hours % 12
  return `${hour}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'am' : 'pm'}`
}

/** "sábado 12 de diciembre" */
export function dayOffDate(date: string): string {
  return format(parseISO(date), "EEEE d 'de' MMMM", { locale: es })
}

/** "Todo el día" o "2:00 pm – 5:00 pm" */
export function dayOffHours(block: Pick<DayOff, 'start_time' | 'end_time'>): string {
  return isWholeDay(block) ? 'Todo el día' : `${timeLabel(block.start_time!)} – ${timeLabel(block.end_time!)}`
}

/** El rato que bloquea, en instantes reales, para buscar citas que choquen. */
export function dayOffRange(block: DayOff, timezone: string): { from: Date; to: Date } {
  if (isWholeDay(block)) {
    const nextDay = format(addDays(parseISO(block.date), 1), 'yyyy-MM-dd')
    return {
      from: fromZonedTime(`${block.date}T00:00:00`, timezone),
      to: fromZonedTime(`${nextDay}T00:00:00`, timezone),
    }
  }
  return {
    from: fromZonedTime(`${block.date}T${block.start_time!.slice(0, 5)}:00`, timezone),
    to: fromZonedTime(`${block.date}T${block.end_time!.slice(0, 5)}:00`, timezone),
  }
}

/** Fecha de hoy (YYYY-MM-DD) en la hora de la barbería. */
export function todayIn(timezone: string, now = new Date()): string {
  return format(toZonedTime(now, timezone), 'yyyy-MM-dd')
}

/** Último día que un cliente puede agendar: hoy cuenta como el primero. */
export function lastBookableDate(daysAhead: number, timezone: string, now = new Date()): string {
  return format(addDays(parseISO(todayIn(timezone, now)), daysAhead - 1), 'yyyy-MM-dd')
}
