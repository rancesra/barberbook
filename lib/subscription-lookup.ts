/**
 * Búsqueda pública de "Mi suscripción". Aquí las suscripciones se crean desde
 * el panel solo con el celular (el correo queda vacío), así que se busca por
 * celular y no por correo.
 */

/** Las formas en que puede estar guardado un celular colombiano, o null si no es válido. */
export function phoneVariants(input: string): string[] | null {
  const digits = input.replace(/\D/g, '')
  const local = digits.length === 12 && digits.startsWith('57') ? digits.slice(2) : digits
  if (!/^3\d{9}$/.test(local)) return null
  return [`+57${local}`, local, `57${local}`]
}

/**
 * Lo único que ve el cliente: el plan, los cortes y las fechas. Nada de
 * nombre, correo, teléfono ni la nota interna del panel.
 */
export const PUBLIC_SUBSCRIPTION_FIELDS =
  'id, status, cuts_used, cuts_total, starts_at, expires_at, plan:plans(name, subtitle, color, benefits)'
