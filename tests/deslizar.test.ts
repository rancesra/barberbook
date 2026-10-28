import { describe, expect, it } from 'vitest'
import { swallowsClick, TAP_SLOP } from '@/components/ui/SwipeableRow'

describe('Deslizar una cita para Eliminar o Completar', () => {
  it('con la fila abierta, tocar "Eliminar" o "Completar" sí llega al botón', () => {
    expect(swallowsClick({ onAction: true, moved: false, open: true })).toBe(false)
  })

  it('aunque el dedo se haya movido un poco al tocar el botón, llega igual', () => {
    expect(swallowsClick({ onAction: true, moved: true, open: true })).toBe(false)
  })

  it('con la fila abierta, tocar la tarjeta solo la cierra', () => {
    expect(swallowsClick({ onAction: false, moved: false, open: true })).toBe(true)
  })

  it('soltar después de arrastrar no abre lo que había debajo del dedo', () => {
    expect(swallowsClick({ onAction: false, moved: true, open: false })).toBe(true)
  })

  it('un toque normal con la fila cerrada llega (ej. el bote de basura)', () => {
    expect(swallowsClick({ onAction: false, moved: false, open: false })).toBe(false)
  })

  it('un toque que se mueve hasta 10 px sigue siendo toque, como en iOS', () => {
    expect(TAP_SLOP).toBe(10)
  })
})
