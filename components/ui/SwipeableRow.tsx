'use client'
import { useRef, useState } from 'react'
import { haptic } from '@/lib/haptics'

interface SwipeAction {
  label: string
  icon: React.ReactNode
  onClick: () => void
  variant?: 'default' | 'destructive'
}

interface SwipeableRowProps {
  actions: SwipeAction[]
  children: React.ReactNode
}

const ACTION_WIDTH = 78

/**
 * Un toque con el dedo siempre se mueve un poco. Con 4 px un toque normal
 * contaba como arrastre y se descartaba; 10 px es el margen que usa iOS.
 */
export const TAP_SLOP = 10

/**
 * ¿El clic solo cierra la fila (y no llega a lo que se tocó)?
 * Los botones de acción van dentro de la misma capa que se desliza, así que
 * su clic pasa por aquí primero: esos siempre tienen que llegar. Antes se
 * descartaban con la fila abierta y "Eliminar"/"Completar" nunca hacían nada.
 */
export function swallowsClick({ onAction, moved, open }: { onAction: boolean; moved: boolean; open: boolean }) {
  if (onAction) return false
  return moved || open
}

/**
 * Fila que se desliza a la izquierda para revelar acciones, como en iOS.
 *
 * Las acciones NO van detrás de la tarjeta: van justo afuera del borde
 * derecho y entran deslizándose junto con ella. Si fueran detrás se verían
 * a través del vidrio, que es translúcido.
 */
export function SwipeableRow({ actions, children }: SwipeableRowProps) {
  const maxOffset = actions.length * ACTION_WIDTH
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const startX = useRef(0)
  const startOffset = useRef(0)
  const moved = useRef(false)
  const actionsRef = useRef<HTMLDivElement>(null)

  const slide = {
    transform: `translateX(-${offset}px)`,
    transition: dragging ? 'none' : 'transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)',
  }

  const onPointerDown = (e: React.PointerEvent) => {
    startX.current = e.clientX
    startOffset.current = offset
    moved.current = false
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging) return
    const delta = startX.current - e.clientX
    if (Math.abs(delta) > TAP_SLOP) moved.current = true
    setOffset(Math.min(maxOffset, Math.max(0, startOffset.current + delta)))
  }

  const endDrag = () => {
    if (!dragging) return
    setDragging(false)
    const opens = offset > maxOffset * 0.4
    // Vibra al abrirse, como cuando iOS deja ver las acciones
    if (opens && startOffset.current === 0) haptic('light')
    setOffset(opens ? maxOffset : 0)
  }

  const close = () => setOffset(0)

  return (
    <div className="relative overflow-hidden rounded-3xl">
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={(e) => {
          // Si venía de un arrastre, o está abierta, el toque solo cierra
          const onAction = !!actionsRef.current?.contains(e.target as Node)
          if (swallowsClick({ onAction, moved: moved.current, open: offset > 0 })) {
            e.preventDefault()
            e.stopPropagation()
            close()
          }
        }}
        style={{ ...slide, touchAction: 'pan-y' }}
        className="relative"
      >
        {children}

        {/* Acciones: fuera del borde derecho, entran con el mismo deslizamiento */}
        <div
          ref={actionsRef}
          className="absolute top-0 bottom-0 left-full flex rounded-r-3xl overflow-hidden"
          style={{ width: maxOffset }}
        >
          {actions.map((action) => (
            <button
              key={action.label}
              onClick={() => {
                haptic('medium')
                close()
                action.onClick()
              }}
              tabIndex={offset > 0 ? 0 : -1}
              aria-hidden={offset === 0}
              style={{ width: ACTION_WIDTH }}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                action.variant === 'destructive'
                  ? 'bg-red-600 text-white hover:bg-red-500'
                  : 'bg-white/20 text-text-primary hover:bg-white/30'
              }`}
            >
              {action.icon}
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
