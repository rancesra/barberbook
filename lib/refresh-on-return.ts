// Cuánto tiempo fuera del panel para que, al volver, se pidan los datos otra vez.
// Un vistazo rápido a WhatsApp no recarga nada; volver después de un rato sí.
export const AWAY_MS = 60_000

export function cameBackAfterAWhile(hiddenAt: number | null, now: number): boolean {
  return hiddenAt !== null && now - hiddenAt >= AWAY_MS
}
