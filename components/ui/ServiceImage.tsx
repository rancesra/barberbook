import { Scissors } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ServiceImageProps {
  src: string | null | undefined
  className?: string
}

/** Miniatura redonda del servicio (56 px); si aún no tiene foto, unas tijeras. */
export function ServiceImage({ src, className }: ServiceImageProps) {
  return (
    <div
      className={cn(
        'w-14 h-14 rounded-full overflow-hidden flex-shrink-0 bg-white/5 border border-gold/20 flex items-center justify-center',
        className
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" />
      ) : (
        <Scissors size={20} className="text-gold/70" />
      )}
    </div>
  )
}
