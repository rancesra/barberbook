import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Pantallas que borran o cambian citas con las funciones del servidor
// (lib/appointment-actions). Si una de ellas declara su propia función con
// el mismo nombre, tapa la del servidor: la cita desaparece de la lista
// pero nunca se borra. Así pasó en Reservas.
const SCREENS = [
  'app/admin/reservas/page.tsx',
  'components/admin/UpcomingAppointments.tsx',
  'app/barbero/page.tsx',
]

function importedActions(source: string): string[] {
  const match = /import\s*\{([^}]+)\}\s*from\s*'@\/lib\/appointment-actions'/.exec(source)
  return match ? match[1].split(',').map((name) => name.trim()).filter(Boolean) : []
}

describe('Las pantallas sí llaman al servidor al borrar o cambiar una cita', () => {
  it.each(SCREENS)('%s usa las funciones del servidor', (file) => {
    const actions = importedActions(readFileSync(file, 'utf8'))
    expect(actions).toEqual(expect.arrayContaining(['deleteAppointment']))
  })

  it.each(SCREENS)('%s no las tapa con una función propia del mismo nombre', (file) => {
    const source = readFileSync(file, 'utf8')
    for (const name of importedActions(source)) {
      expect(source).not.toMatch(new RegExp(`(const|let|var|function)\\s+${name}\\b`))
    }
  })
})
