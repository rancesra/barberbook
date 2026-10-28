import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

export function formatDate(isoString: string, tz?: string): string {
  return format(parseISO(isoString), "EEEE d 'de' MMMM, yyyy", { locale: es })
}

export function formatTime(isoString: string): string {
  return format(parseISO(isoString), 'h:mm a').replace('AM', 'am').replace('PM', 'pm')
}

export function formatPhone(phone: string): string {
  return phone.replace(/\s/g, '').replace(/[^0-9+]/g, '')
}

/**
 * Mismo celular comparando los últimos 10 dígitos: ignora el +57, espacios
 * y guiones. Con menos de 10 dígitos no hay coincidencia.
 */
export function samePhone(a: string, b: string): boolean {
  const last10 = (value: string) => value.replace(/\D/g, '').slice(-10)
  const x = last10(a)
  return x.length === 10 && x === last10(b)
}

export function buildWhatsAppLink(phone: string, message: string): string {
  let clean = formatPhone(phone).replace('+', '')
  // Si no tiene el código de país de Colombia (+57), agregarlo automáticamente
  if (!clean.startsWith('57')) {
    clean = '57' + clean
  }
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`
}

export function buildBookingWhatsAppMessage(params: {
  customerName: string
  barberName: string
  serviceName: string
  date: string
  time: string
  barbershopName: string
  cancellationCode?: string | null
}): string {
  const base = `Hola, soy *${params.customerName}*. Confirmo mi cita en *${params.barbershopName}* con ${params.barberName} para el dia *${params.date}* a las *${params.time}*. Servicio: ${params.serviceName}.`
  if (!params.cancellationCode) return base
  return `${base}\n\nMi codigo de cancelacion es *${params.cancellationCode}*.`
}

/** Mensaje que el barbero le manda al cliente cuando agenda por él desde el panel. */
export function buildClientConfirmationMessage(params: {
  customerName: string
  barberName: string
  serviceName: string
  date: string
  time: string
  barbershopName: string
  cancellationCode?: string | null
}): string {
  const codeLine = params.cancellationCode
    ? `\n\nSu codigo de cancelacion es *${params.cancellationCode}*. Si necesita cancelar, ingreselo en la pagina principal junto con su numero de celular.`
    : ''
  return `Hola, *${params.customerName}*.\n\nSu cita en *${params.barbershopName}* ha sido confirmada:\n\nFecha: *${params.date}*\nHora: *${params.time}*\nServicio: ${params.serviceName}\nBarbero: ${params.barberName}${codeLine}\n\nLe esperamos.`
}

/** Código de 4 dígitos (1000–9999) que el cliente usa para cancelar su cita. */
export function generateCancellationCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000))
}

export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

/**
 * Lo que se cobró en una cita: el precio que quedó guardado al agendarla.
 * Si una cita no lo tiene, se usa el precio actual del servicio.
 */
export function appointmentPrice(row: {
  price?: number | string | null
  service?: { price?: number | string | null } | null
}): number {
  return Number(row.price ?? row.service?.price ?? 0)
}

export function formatPrice(price: number | null): string {
  if (price === null) return ''
  return `$${price.toLocaleString('es-CO')}`
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (m === 0) return `${h}h`
  return `${h}h ${m}min`
}
