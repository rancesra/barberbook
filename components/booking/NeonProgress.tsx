import { cn } from '@/lib/utils'

/** Los pasos de la agenda. El barbero no es un paso: siempre es Andrés. */
export const BOOKING_STEPS = ['Servicio', 'Día', 'Hora', 'Datos'] as const

interface NeonProgressProps {
  /** Paso en el que va el cliente, de 1 (servicio) a 4 (datos). */
  step: number
}

/** Hasta dónde llega el tubo: el centro del paso actual, en %. */
export function neonPercent(step: number): number {
  const current = Math.min(Math.max(step, 1), BOOKING_STEPS.length)
  return ((current - 1) / (BOOKING_STEPS.length - 1)) * 100
}

/**
 * Progreso de la agenda como un tubo de neón dorado que se va llenando:
 * cada paso completado enciende un tramo más. En el último queda lleno.
 */
export function NeonProgress({ step }: NeonProgressProps) {
  const current = Math.min(Math.max(step, 1), BOOKING_STEPS.length)

  return (
    <div
      className="px-1"
      role="progressbar"
      aria-label={`Paso ${current} de ${BOOKING_STEPS.length}: ${BOOKING_STEPS[current - 1]}`}
      aria-valuemin={1}
      aria-valuemax={BOOKING_STEPS.length}
      aria-valuenow={current}
    >
      <div className="neon-track relative h-1.5 rounded-full">
        {/* `key` reinicia el titileo cada vez que avanza un paso */}
        <div
          key={current}
          className="neon-fill neon-flicker absolute inset-y-0 left-0 rounded-full"
          style={{ width: `max(6px, ${neonPercent(current)}%)` }}
        />
      </div>
      <div className="flex justify-between mt-1.5">
        {BOOKING_STEPS.map((label, i) => (
          <span
            key={label}
            className={cn(
              'text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors duration-500',
              i + 1 <= current ? 'neon-label-on' : 'text-text-muted'
            )}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}
