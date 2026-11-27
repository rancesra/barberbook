'use client'
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { cameBackAfterAWhile } from '@/lib/refresh-on-return'

// El panel instalado en la pantalla de inicio del iPhone no se recarga al
// volver a abrirlo: muestra la pantalla como quedó, aunque hayan pasado horas.
// Al volver después de un rato, se piden los datos otra vez (sin perder lo
// que esté escrito en un formulario).
export function RefreshOnReturn() {
  const router = useRouter()
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now()
        return
      }
      if (cameBackAfterAWhile(hiddenAt.current, Date.now())) router.refresh()
      hiddenAt.current = null
    }
    // Safari también puede devolver la página guardada entera al volver
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) router.refresh()
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [router])

  return null
}
