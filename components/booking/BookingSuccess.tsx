'use client'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { CheckCircle, MapPin, MessageCircle, RefreshCw, LayoutDashboard, Home, KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { buildWhatsAppLink, buildBookingWhatsAppMessage, buildClientConfirmationMessage, formatPrice } from '@/lib/utils'
import Link from 'next/link'
import type { Barber, Service, TimeSlot, Barbershop } from '@/types'

interface BookingSuccessProps {
  barbershop: Barbershop
  barber: Barber
  service: Service
  selectedDate: string
  selectedSlot: TimeSlot
  customerName: string
  customerPhone?: string
  onBookAnother: () => void
  returnToAdmin?: boolean
  appointmentId?: string | null
  cancellationCode?: string | null
}

export function BookingSuccess({
  barbershop,
  barber,
  service,
  selectedDate,
  selectedSlot,
  customerName,
  customerPhone,
  onBookAnother,
  returnToAdmin,
  appointmentId,
  cancellationCode,
}: BookingSuccessProps) {
  const dateFormatted = format(
    parseISO(selectedDate + 'T00:00:00'),
    "EEEE d 'de' MMMM",
    { locale: es }
  )

  const whatsappMessage = buildBookingWhatsAppMessage({
    customerName,
    barberName: barber.name,
    serviceName: service.name,
    date: dateFormatted,
    time: selectedSlot.label,
    barbershopName: barbershop.name,
    cancellationCode,
  })

  const whatsappNumber = barber.phone || barbershop.whatsapp
  const whatsappLink = whatsappNumber
    ? buildWhatsAppLink(whatsappNumber, whatsappMessage)
    : null

  // Mensaje de notificación al cliente (para cuando Andrés agenda desde el panel)
  const clientNotifMessage = customerPhone
    ? buildWhatsAppLink(
        customerPhone,
        buildClientConfirmationMessage({
          customerName,
          barberName: barber.name,
          serviceName: service.name,
          date: dateFormatted,
          time: selectedSlot.label,
          barbershopName: barbershop.name,
          cancellationCode,
        })
      )
    : null

  const mapsLink = barbershop.google_maps_url || null
  const ticket = ticketParts(selectedDate, selectedSlot.label)

  return (
    <div className="ios-step flex flex-col items-center text-center">
      <div className="w-20 h-20 rounded-full bg-green-500/15 border border-green-400/30 flex items-center justify-center mb-6 mt-2 ios-pop">
        <CheckCircle size={44} className="text-green-400 ios-draw" strokeWidth={1.5} />
      </div>

      <h2 className="text-2xl font-bold text-text-primary mb-2">
        ¡Cita agendada!
      </h2>
      <p className="text-text-secondary mb-8">
        {returnToAdmin ? 'La cita fue registrada correctamente.' : (
          <>Te esperamos en{' '}<span className="text-text-primary font-medium">{barbershop.name}</span></>
        )}
      </p>

      {/* Boleto de la cita: fecha, hora y código en grande, para guardarlo o tomarle captura */}
      <div className="w-full mb-6 ios-reveal" style={{ animationDelay: '0.2s' }}>
        <div className="neon-ticket relative rounded-[28px] bg-white/[0.03] text-left">
          <div className="px-6 pt-5 pb-6">
            <div className="flex items-center justify-between gap-3 mb-5">
              <p className="text-[10px] font-bold tracking-[0.22em] text-text-muted uppercase truncate">
                {barbershop.name}
              </p>
              <p className="text-[10px] font-bold tracking-[0.22em] text-gold uppercase flex-shrink-0">
                Tu cita
              </p>
            </div>

            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-[0.18em] text-text-secondary uppercase">
                  {ticket.weekday}
                </p>
                <p className="neon-text text-6xl font-bold leading-none mt-1">{ticket.day}</p>
                <p className="text-xs font-semibold tracking-[0.18em] text-text-secondary uppercase mt-1.5">
                  {ticket.month}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xs font-semibold tracking-[0.18em] text-text-secondary uppercase">Hora</p>
                <p className="neon-text text-4xl font-bold leading-none mt-1">{ticket.time}</p>
                <p className="text-xs font-semibold tracking-[0.18em] text-text-secondary mt-1.5">
                  {ticket.period}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-1.5">
              <TicketRow label="Servicio" value={service.name} />
              <TicketRow label="Barbero" value={barber.name} />
              {service.price !== null && <TicketRow label="Precio" value={formatPrice(service.price)} />}
              <TicketRow label="Cliente" value={customerName} />
              {!returnToAdmin && barbershop.address && (
                <TicketRow label="Dirección" value={barbershop.address} />
              )}
            </div>
          </div>

          {cancellationCode && (
            <>
              {/* Perforación del boleto */}
              <div className="relative h-0" aria-hidden="true">
                <span className="absolute -left-3 -top-3 w-6 h-6 rounded-full bg-bg-primary border border-gold/50" style={{ clipPath: 'inset(0 0 0 50%)' }} />
                <span className="absolute -right-3 -top-3 w-6 h-6 rounded-full bg-bg-primary border border-gold/50" style={{ clipPath: 'inset(0 50% 0 0)' }} />
                <div className="mx-5 border-t-2 border-dashed border-gold/30" />
              </div>

              <div className="px-6 pt-5 pb-6 text-center">
                <div className="flex items-center justify-center gap-2 mb-2">
                  <KeyRound size={14} className="text-gold" />
                  <p className="text-[11px] font-bold tracking-[0.18em] text-text-secondary uppercase">
                    {returnToAdmin ? 'Código de cancelación del cliente' : 'Tu código de cancelación'}
                  </p>
                </div>
                <p className="neon-text text-6xl font-bold tracking-[0.3em] pl-[0.3em] leading-none my-3">
                  {cancellationCode.split('').map((digit, i) => (
                    <span
                      key={i}
                      className="ios-digit"
                      style={{ animationDelay: `${0.9 + i * 0.12}s` }}
                    >
                      {digit}
                    </span>
                  ))}
                </p>
                <p className="text-text-muted text-xs leading-relaxed">
                  {returnToAdmin
                    ? 'Va incluido en el mensaje de confirmación que le envíes al cliente.'
                    : 'Tómale captura. Si no puedes venir, ingrésalo en la página principal junto con tu celular para cancelar tu cita (hasta 1 hora antes).'}
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="w-full flex flex-col gap-3 ios-reveal" style={{ animationDelay: '0.5s' }}>
        {returnToAdmin ? (
          <>
            {clientNotifMessage && (
              <a href={clientNotifMessage} target="_blank" rel="noopener noreferrer" className="w-full">
                <button className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold py-3 px-4 rounded-2xl transition-colors text-sm">
                  <MessageCircle size={17} />
                  Enviar confirmación al cliente
                </button>
              </a>
            )}
            <Link href="/admin/reservas" className="w-full">
              <Button fullWidth>
                <LayoutDashboard size={16} className="mr-2" />
                Ver mis reservas
              </Button>
            </Link>
            <Button variant="ghost" onClick={onBookAnother} fullWidth>
              <RefreshCw size={16} className="mr-2" />
              Agendar otra cita
            </Button>
          </>
        ) : (
          <>
            {whatsappLink && (
              <div className="w-full">
                <p className="text-red-400 text-xs text-center mb-2 font-medium">
                  ⚠️ Dale al botón para que Andrés reciba tu confirmación de cita
                </p>
                <button
                  onClick={async () => {
                    if (appointmentId) {
                      await fetch(`/api/appointments/${appointmentId}/confirm`, { method: 'POST' }).catch(() => {})
                    }
                    window.open(whatsappLink, '_blank')
                  }}
                  className="w-full flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba58] text-white font-bold py-3.5 px-4 rounded-2xl transition-colors text-sm"
                >
                  <MessageCircle size={18} />
                  Confirmar por WhatsApp
                </button>
              </div>
            )}
            {mapsLink && (
              <a href={mapsLink} target="_blank" rel="noopener noreferrer" className="w-full">
                <Button variant="secondary" fullWidth>
                  <MapPin size={18} className="mr-1" />
                  Ver ubicación
                </Button>
              </a>
            )}
            <Button variant="ghost" onClick={onBookAnother} fullWidth>
              <RefreshCw size={16} className="mr-2" />
              Agendar otra cita
            </Button>
            <Link href="/" className="w-full">
              <Button variant="ghost" fullWidth>
                <Home size={16} className="mr-2" />
                Volver a la página principal
              </Button>
            </Link>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * Las piezas grandes del boleto: "martes" / "6" / "octubre" y la hora
 * partida en "3:00" + "p. m.".
 */
export function ticketParts(selectedDate: string, timeLabel: string) {
  const date = parseISO(selectedDate + 'T00:00:00')
  const [time, rawPeriod = ''] = timeLabel.split(' ')
  const period = rawPeriod.toLowerCase() === 'am' ? 'a. m.' : rawPeriod.toLowerCase() === 'pm' ? 'p. m.' : rawPeriod
  return {
    weekday: format(date, 'EEEE', { locale: es }),
    day: format(date, 'd'),
    month: format(date, 'MMMM', { locale: es }),
    time,
    period,
  }
}

function TicketRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-start gap-3">
      <span className="text-text-muted text-xs uppercase tracking-[0.12em] flex-shrink-0 pt-0.5">{label}</span>
      <span className="text-text-primary text-sm font-medium text-right">{value}</span>
    </div>
  )
}
