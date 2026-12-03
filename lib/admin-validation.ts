import { z } from 'zod'
import { format, isValid, parseISO } from 'date-fns'
import { MAX_DAYS_AHEAD } from '@/lib/days-off'

// Reglas de lo que el panel admin puede guardar. Viven aparte de las rutas
// para poder probarlas sin servidor ni base de datos (ver tests/).

/** Texto opcional: se recorta y, si queda vacío, se guarda como null. */
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label}: máximo ${max} caracteres`)
    .nullish()
    .transform((value) => (value ? value : null))

export const announcementSchema = z
  .object({
    announcement_text: optionalText(500, 'El aviso'),
    announcement_active: z.boolean(),
  })
  .refine((v) => !v.announcement_active || v.announcement_text !== null, {
    message: 'Escribe el texto del aviso antes de activarlo',
    path: ['announcement_text'],
  })

export const barbershopSettingsSchema = z.object({
  name: z.string().trim().min(1, 'La barbería necesita un nombre').max(255),
  description: optionalText(1000, 'La descripción'),
  whatsapp: optionalText(30, 'El WhatsApp'),
  instagram: optionalText(100, 'El Instagram'),
  address: optionalText(500, 'La dirección'),
  google_maps_url: optionalText(1000, 'El link de Google Maps'),
})

/** Cuántos días adelante pueden agendar los clientes. */
export const bookingWindowSchema = z.object({
  booking_days_ahead: z
    .number({ invalid_type_error: 'Escoge cuántos días' })
    .int()
    .min(1, 'Mínimo 1 día')
    .max(MAX_DAYS_AHEAD, `Máximo ${MAX_DAYS_AHEAD} días`),
})

const timeOfDay = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Hora inválida')
  .transform((value) => value.slice(0, 5))

/** Un día libre (sin horas) o unas horas bloqueadas de un día. */
export const dayOffSchema = z
  .object({
    barber_id: z.string().uuid('Barbero inválido'),
    date: z
      .string({ required_error: 'Escoge la fecha' })
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Escoge la fecha')
      .refine((value) => isValid(parseISO(value)) && format(parseISO(value), 'yyyy-MM-dd') === value, 'Fecha inválida'),
    start_time: timeOfDay.nullish().transform((value) => value ?? null),
    end_time: timeOfDay.nullish().transform((value) => value ?? null),
    reason: optionalText(255, 'El motivo'),
  })
  .refine((v) => (v.start_time === null) === (v.end_time === null), {
    message: 'Pon la hora de inicio y la de fin, o marca "Todo el día"',
    path: ['end_time'],
  })
  .refine((v) => v.start_time === null || v.end_time === null || v.start_time < v.end_time, {
    message: 'La hora de fin debe ser después de la de inicio',
    path: ['end_time'],
  })

/** 99 cortes al mes = ilimitados (así lo leen la página y las suscripciones). */
export const UNLIMITED_CUTS = 99

export const planSchema = z.object({
  name: z.string().trim().min(1, 'El plan necesita un nombre').max(60, 'El nombre: máximo 60 caracteres'),
  subtitle: optionalText(100, 'La frase corta'),
  price: z.coerce
    .number({ invalid_type_error: 'El precio debe ser un número' })
    .int('El precio va sin decimales')
    .min(1, 'Pon un precio mayor a 0')
    .max(100_000_000, 'El precio es demasiado alto'),
  cuts_per_month: z.coerce
    .number({ invalid_type_error: 'Los cortes deben ser un número' })
    .int('Los cortes van sin decimales')
    .min(1, 'Mínimo 1 corte al mes')
    .max(UNLIMITED_CUTS, 'Para más de 98 cortes, activa "Ilimitados"'),
  benefits: z
    .array(z.string().trim().max(120, 'Cada beneficio: máximo 120 caracteres'))
    .max(30, 'Máximo 30 beneficios')
    .transform((list) => list.filter(Boolean)),
  is_popular: z.boolean(),
  badge_text: optionalText(30, 'La etiqueta'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color inválido'),
  is_active: z.boolean(),
})

export type PlanInput = z.infer<typeof planSchema>

export const planOrderSchema = z.object({
  order: z.array(z.string().uuid()).min(1),
})

export const serviceSchema = z.object({
  name: z.string().trim().min(1, 'El servicio necesita un nombre').max(100, 'El nombre: máximo 100 caracteres'),
  description: optionalText(500, 'La descripción'),
  duration_minutes: z.coerce
    .number({ invalid_type_error: 'La duración debe ser un número' })
    .int('La duración va en minutos enteros')
    .min(5, 'Mínimo 5 minutos')
    .max(480, 'Máximo 8 horas'),
  price: z.coerce
    .number({ invalid_type_error: 'El precio debe ser un número' })
    .int('El precio va sin decimales')
    .min(0, 'El precio no puede ser negativo')
    .max(100_000_000, 'El precio es demasiado alto'),
  sort_order: z.coerce.number({ invalid_type_error: 'El orden debe ser un número' }).int().min(0).max(999),
  is_active: z.boolean(),
  /** Foto nueva desde el panel (data URL); se sube por el servidor */
  photoBase64: z.string().nullish(),
})

export const barberUpdateSchema = z.object({
  name: z.string().trim().min(1, 'El barbero necesita un nombre').max(255),
  specialty: optionalText(255, 'La especialidad'),
  description: optionalText(1000, 'La descripción'),
  phone: optionalText(30, 'El teléfono'),
  sort_order: z.coerce.number().int().min(0, 'El orden no puede ser negativo').max(999),
  is_active: z.boolean(),
  photoBase64: z.string().nullish(),
})

/** Mensaje legible del primer error de validación. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Datos inválidos'
}

// ── Fotos ──────────────────────────────────────────────────────────────

const PHOTO_EXTENSIONS: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}

export const MAX_PHOTO_BYTES = 3 * 1024 * 1024

type ParsedPhoto =
  | { ok: true; buffer: Buffer; contentType: string; extension: string }
  | { ok: false; error: string }

/**
 * Convierte el data URL que manda el navegador en un archivo listo para subir.
 *
 * Acepta WebP, JPEG y PNG: Safari en iPhone no sabe exportar WebP desde un
 * canvas y entrega JPEG/PNG, y antes eso se subía como un WebP roto.
 */
export function parsePhotoDataUrl(dataUrl: string): ParsedPhoto {
  const match = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!match) return { ok: false, error: 'La foto no tiene un formato válido' }

  const [, contentType, base64] = match
  const extension = PHOTO_EXTENSIONS[contentType]
  if (!extension) return { ok: false, error: 'La foto debe ser JPG, PNG o WebP' }

  const buffer = Buffer.from(base64, 'base64')
  if (buffer.length === 0) return { ok: false, error: 'La foto está vacía' }
  if (buffer.length > MAX_PHOTO_BYTES) return { ok: false, error: 'La foto pesa más de 3 MB' }

  return { ok: true, buffer, contentType, extension }
}
