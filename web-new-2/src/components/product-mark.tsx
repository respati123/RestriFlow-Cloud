import { cn } from 'cn'

// The RestriFlow mark: three bars of falling length and a dot. Colors come from the theme tokens, so it follows light and dark.
export function ProductMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground', className)}
    >
      <svg viewBox="0 0 512 512" className="size-[70%]" fill="currentColor">
        <rect x="128" y="150" width="256" height="60" rx="30" />
        <rect x="128" y="226" width="192" height="60" rx="30" />
        <rect x="128" y="302" width="128" height="60" rx="30" />
        <circle cx="384" cy="332" r="30" fillOpacity="0.6" />
      </svg>
    </span>
  )
}
