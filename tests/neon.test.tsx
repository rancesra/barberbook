import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { BOOKING_STEPS, NeonProgress, neonPercent } from '@/components/booking/NeonProgress'
import { BookingSuccess, ticketParts } from '@/components/booking/BookingSuccess'
import { ServiceSelector } from '@/components/booking/ServiceSelector'
import type { Barber, Barbershop, Service, TimeSlot } from '@/types'

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

describe('Barra de neón al agendar', () => {
  it('son los 4 pasos reales: el barbero no es un paso (siempre es Andrés)', () => {
    expect(BOOKING_STEPS).toEqual(['Servicio', 'Día', 'Hora', 'Datos'])
  })

  it('el tubo llega al paso actual y se llena en el último', () => {
    expect([1, 2, 3, 4].map((step) => Math.round(neonPercent(step)))).toEqual([0, 33, 67, 100])
  })

  it('en el primer paso se ve igual: ancho mínimo de 6 px', () => {
    expect(renderToStaticMarkup(<NeonProgress step={1} />)).toContain('width:max(6px, 0%)')
  })

  it('prende las etiquetas hasta el paso actual', () => {
    const html = renderToStaticMarkup(<NeonProgress step={3} />)
    expect(html.match(/neon-label-on/g)).toHaveLength(3)
    expect(html).toContain('aria-valuenow="3"')
  })
})

describe('Confirmación como boleto de neón', () => {
  it('parte la fecha y la hora en piezas grandes', () => {
    expect(ticketParts('2026-10-06', '3:00 pm')).toEqual({
      weekday: 'martes',
      day: '6',
      month: 'octubre',
      time: '3:00',
      period: 'p. m.',
    })
    expect(ticketParts('2026-10-06', '8:30 am').period).toBe('a. m.')
  })

  const props = {
    barbershop: { name: 'Barbería Artist Studio', whatsapp: null, address: 'Cra 26 #32 - 25', google_maps_url: null } as unknown as Barbershop,
    barber: { name: 'Andrés', phone: null } as unknown as Barber,
    service: { name: 'Corte + Barba', price: 45000 } as unknown as Service,
    selectedDate: '2026-10-06',
    selectedSlot: { label: '3:00 pm' } as TimeSlot,
    customerName: 'Juan Pérez',
    onBookAnother: () => {},
    cancellationCode: '4821',
  }

  it('lleva servicio, barbero, precio y el código en grande', () => {
    const html = renderToStaticMarkup(<BookingSuccess {...props} />)
    expect(html).toContain('neon-ticket')
    expect(html).toContain('Corte + Barba')
    expect(html).toContain('Andrés')
    expect(html).toContain('$45.000')
    expect(html).toContain('p. m.')
    for (const digit of ['4', '8', '2', '1']) expect(html).toContain(`>${digit}</span>`)
  })

  it('sin código no dibuja la parte perforada', () => {
    const html = renderToStaticMarkup(<BookingSuccess {...props} cancellationCode={null} />)
    expect(html).not.toContain('border-dashed')
  })
})

describe('Servicios con foto y descripción', () => {
  const services = [
    { id: 'a', name: 'Corte', description: 'Una descripción larga', duration_minutes: 60, price: 33000, image_url: '/servicios/corte.webp' },
    { id: 'b', name: 'Barba', description: null, duration_minutes: 60, price: 20000, image_url: null },
  ] as unknown as Service[]

  it('muestra la foto redonda y, sin foto, unas tijeras', () => {
    const html = renderToStaticMarkup(<ServiceSelector services={services} selectedServiceId={null} onSelect={() => {}} />)
    expect(html).toContain('src="/servicios/corte.webp"')
    expect(html.match(/rounded-full overflow-hidden/g)).toHaveLength(2)
    expect(html).toContain('lucide-scissors')
  })

  it('la descripción ocupa máximo 2 líneas', () => {
    const html = renderToStaticMarkup(<ServiceSelector services={services} selectedServiceId={null} onSelect={() => {}} />)
    expect(html).toContain('line-clamp-2')
  })
})
