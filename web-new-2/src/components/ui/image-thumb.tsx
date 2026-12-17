import { cn } from 'cn'

// A picture from the design server. The feature files cannot use a bare img tag, so it lives here.
export function ImageThumb({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <img src={src} alt={alt} loading="lazy" className={cn('size-10 shrink-0 rounded-md border border-border object-cover', className)} />
  )
}
