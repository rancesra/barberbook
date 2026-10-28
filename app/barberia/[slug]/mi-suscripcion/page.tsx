'use client'
import { useState } from 'react'
import { useParams } from 'next/navigation'
import { Crown, Calendar, Scissors, AlertCircle, Phone } from 'lucide-react'
import { format, parseISO, differenceInDays } from 'date-fns'
import { es } from 'date-fns/locale'
import { Button } from '@/components/ui/Button'
import Link from 'next/link'

interface Subscription {
  id: string
  status: string
  cuts_used: number
  cuts_total: number
  starts_at: string
  expires_at: string
  plan: {
    name: string
    subtitle: string
    color: string
    benefits: string[]
  }
}

export default function MiSuscripcionPage() {
  const params = useParams()
  const slug = params.slug as string
  const [phone, setPhone] = useState('')
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Se consulta por el servidor: la tabla de suscriptores ya no se puede
  // leer desde el navegador.
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/subscription?phone=${encodeURIComponent(phone)}`)
      const result = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(result.error ?? 'No pudimos consultar tu plan. Intenta de nuevo.')
        return
      }
      setSubscription(result.subscription)
      setSearched(true)
    } catch {
      setError('Error de conexión. Verifica tu internet e intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  const searchAgain = () => {
    setSearched(false)
    setSubscription(null)
  }

  // Formulario: el celular con el que se activó el plan
  if (!searched) {
    return (
      <div className="min-h-screen bg-bg-primary flex items-center justify-center px-4">
        <div className="text-center max-w-sm w-full">
          <div className="w-16 h-16 rounded-full bg-gold/10 flex items-center justify-center mx-auto mb-4">
            <Crown size={28} className="text-gold" />
          </div>
          <h1 className="text-xl font-bold text-text-primary mb-2">Ver mi suscripción</h1>
          <p className="text-text-secondary text-sm mb-6">
            Escribe el celular con el que activaste tu plan para ver tus cortes y la fecha de vencimiento.
          </p>
          <form onSubmit={handleSearch} className="space-y-3">
            <div className="relative">
              <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value.replace(/\D/g, '').slice(-10))
                  setError(null)
                }}
                placeholder="3001234567"
                aria-label="Celular"
                required
                className="input-field pl-11"
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <Button type="submit" fullWidth loading={loading} disabled={phone.length !== 10}>
              Consultar mi plan
            </Button>
          </form>
          <Link
            href={`/barberia/${slug}`}
            className="block mt-4 text-text-muted text-sm hover:text-text-secondary transition-colors"
          >
            ← Volver a la barbería
          </Link>
        </div>
      </div>
    )
  }

  // Sin suscripción activa
  if (!subscription) {
    return (
      <div className="min-h-screen bg-bg-primary flex items-center justify-center px-4">
        <div className="text-center max-w-sm">
          <div className="w-16 h-16 rounded-full bg-bg-secondary flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={28} className="text-text-muted" />
          </div>
          <h1 className="text-xl font-bold text-text-primary mb-2">Sin plan activo</h1>
          <p className="text-text-secondary text-sm mb-6">
            No encontramos un plan activo con ese celular. ¡Adquiere un plan y empieza a ahorrar!
          </p>
          <Link href={`/barberia/${slug}#planes`}>
            <Button fullWidth>
              <Crown size={16} className="mr-2" />
              Ver planes disponibles
            </Button>
          </Link>
          <button
            onClick={searchAgain}
            className="block w-full mt-4 text-gold text-sm font-medium hover:text-gold-light transition-colors"
          >
            Buscar con otro celular
          </button>
          <Link
            href={`/barberia/${slug}`}
            className="block mt-2 text-text-muted text-sm hover:text-text-secondary transition-colors"
          >
            ← Volver a la barbería
          </Link>
        </div>
      </div>
    )
  }

  const daysLeft = differenceInDays(parseISO(subscription.expires_at), new Date())
  const cutsLeft = subscription.cuts_total - subscription.cuts_used
  const cutsPercent = Math.round((subscription.cuts_used / subscription.cuts_total) * 100)
  const isUnlimited = subscription.cuts_total >= 99

  return (
    <div className="min-h-screen bg-bg-primary">
      <div className="max-w-lg mx-auto px-4 py-8">
        {/* Back */}
        <Link
          href={`/barberia/${slug}`}
          className="text-text-muted text-sm hover:text-text-secondary transition-colors mb-6 block"
        >
          ← Volver
        </Link>

        <h1 className="text-2xl font-bold text-text-primary mb-6">Mi suscripción</h1>

        {/* Plan card */}
        <div
          className="rounded-2xl p-6 mb-4 border"
          style={{
            backgroundColor: `${subscription.plan.color}15`,
            borderColor: `${subscription.plan.color}40`,
          }}
        >
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-xs font-medium mb-0.5" style={{ color: subscription.plan.color }}>
                Plan activo
              </p>
              <h2 className="text-2xl font-bold text-text-primary">{subscription.plan.name}</h2>
              <p className="text-text-secondary text-sm">{subscription.plan.subtitle}</p>
            </div>
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: `${subscription.plan.color}25` }}
            >
              <Crown size={22} style={{ color: subscription.plan.color }} />
            </div>
          </div>

          {/* Vencimiento */}
          <div className="bg-bg-primary/40 rounded-xl p-3 mb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar size={14} className="text-text-muted" />
                <span className="text-text-muted text-xs">Vence el</span>
              </div>
              <span
                className={`text-xs font-bold ${daysLeft <= 5 ? 'text-red-400' : daysLeft <= 10 ? 'text-yellow-400' : 'text-green-400'}`}
              >
                {daysLeft <= 0 ? 'Vencido' : `${daysLeft} días restantes`}
              </span>
            </div>
            <p className="text-text-primary font-medium mt-1 text-sm">
              {format(parseISO(subscription.expires_at), "d 'de' MMMM, yyyy", { locale: es })}
            </p>
          </div>

          {/* Cortes */}
          {!isUnlimited && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Scissors size={14} className="text-text-muted" />
                  <span className="text-text-muted text-xs">Cortes este mes</span>
                </div>
                <span className="text-text-primary text-xs font-bold">
                  {subscription.cuts_used} / {subscription.cuts_total} usados
                </span>
              </div>
              <div className="w-full bg-bg-primary/40 rounded-full h-2">
                <div
                  className="h-2 rounded-full transition-all"
                  style={{
                    width: `${cutsPercent}%`,
                    backgroundColor: subscription.plan.color,
                  }}
                />
              </div>
              <p className="text-xs mt-1.5" style={{ color: subscription.plan.color }}>
                {cutsLeft > 0 ? `Te quedan ${cutsLeft} corte${cutsLeft !== 1 ? 's' : ''}` : 'Cortes agotados este mes'}
              </p>
            </div>
          )}

          {isUnlimited && (
            <div className="flex items-center gap-2">
              <Scissors size={14} style={{ color: subscription.plan.color }} />
              <span className="text-sm font-medium" style={{ color: subscription.plan.color }}>
                Cortes ilimitados incluidos ✓
              </span>
            </div>
          )}
        </div>

        {/* Agendar cita */}
        <Link href={`/barberia/${slug}/agendar`}>
          <Button fullWidth>
            <Scissors size={16} className="mr-2" />
            Agendar mi próxima cita
          </Button>
        </Link>

        {/* Renovar */}
        {daysLeft <= 7 && (
          <div className="mt-4 p-4 rounded-xl border border-yellow-800/30 bg-yellow-900/10">
            <p className="text-yellow-400 text-sm font-medium mb-1">⚠️ Tu plan vence pronto</p>
            <p className="text-text-secondary text-xs">
              Contáctanos para renovar y no perder tu descuento.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
