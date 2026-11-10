'use client'
import Link from 'next/link'
import Image from 'next/image'
import { MessageCircle, Instagram, MapPin, KeyRound } from 'lucide-react'
import { buildWhatsAppLink } from '@/lib/utils'
import type { Barbershop } from '@/types'

interface PublicHeaderProps {
  barbershop: Barbershop
}

/** Íconos discretos: en el celular solo el ícono, en computador con texto. */
const iconLink =
  'flex items-center gap-1.5 text-white/60 hover:text-white transition-colors text-xs font-medium p-2 sm:py-1.5 sm:px-2.5 rounded-full hover:bg-white/10'

export function PublicHeader({ barbershop }: PublicHeaderProps) {
  const waLink = barbershop.whatsapp
    ? buildWhatsAppLink(barbershop.whatsapp, `Hola, me gustaría información sobre ${barbershop.name}`)
    : null

  const mapsUrl = barbershop.google_maps_url ?? null
  const instagramUrl = barbershop.instagram
    ? `https://instagram.com/${barbershop.instagram.replace('@', '')}`
    : null

  return (
    <header className="sticky top-0 z-50 pt-[calc(env(safe-area-inset-top)+10px)] px-3 pb-2">
      <div className="glass-dark max-w-5xl mx-auto rounded-full pl-2 pr-2 sm:pl-3 h-14 flex items-center justify-between gap-2">

        {/* Logo + nombre */}
        <Link href="/" className="flex items-center gap-2.5 flex-shrink-0">
          <Image
            src={barbershop.logo_url || '/logo.webp'}
            alt={barbershop.name}
            width={44}
            height={44}
            className="rounded-lg object-contain w-10 h-10 sm:w-11 sm:h-11"
          />
          <span className="font-bold text-text-primary text-sm leading-tight hidden sm:block">
            {barbershop.name}
          </span>
        </Link>

        {/* Acciones. "Agendar" no va aquí: el botón grande del centro ya lo hace. */}
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
          {instagramUrl && (
            <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className={iconLink} aria-label="Instagram">
              <Instagram size={16} strokeWidth={1.75} />
              <span className="hidden sm:inline">Instagram</span>
            </a>
          )}

          {waLink && (
            <a href={waLink} target="_blank" rel="noopener noreferrer" className={iconLink} aria-label="WhatsApp">
              <MessageCircle size={16} strokeWidth={1.75} />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
          )}

          {/* Cancelar está en una sección de esta misma página */}
          <a href="#cancelar" className={iconLink} aria-label="Cancelar cita">
            <KeyRound size={16} strokeWidth={1.75} />
            <span className="hidden sm:inline">Cancelar</span>
          </a>

          {/* Destacado: cómo llegar a la barbería */}
          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-gold ml-1 inline-flex items-center gap-1.5 text-xs font-bold tracking-wide px-4 h-10 rounded-full text-bg-primary hover:brightness-110 transition-all active:scale-95 flex-shrink-0"
            >
              <MapPin size={15} strokeWidth={2.2} />
              Cómo llegar
            </a>
          )}
        </div>
      </div>
    </header>
  )
}
