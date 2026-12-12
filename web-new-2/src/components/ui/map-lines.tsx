import { cn } from 'cn'

export interface MapLine {
  key: string
  d: string
  hot: boolean
}

// Curves drawn over a layout. The caller measures the points, so this only paints the paths.
export function MapLines({ lines, className }: { lines: MapLine[]; className?: string }) {
  return (
    <svg aria-hidden="true" className={cn('pointer-events-none absolute inset-0 size-full overflow-visible', className)}>
      {lines.map((line) => (
        <path
          key={line.key}
          d={line.d}
          fill="none"
          strokeWidth={line.hot ? 2 : 1.5}
          strokeLinecap="round"
          className={cn('transition-[stroke] duration-150 ease-out', line.hot ? 'stroke-primary' : 'stroke-muted-foreground')}
        />
      ))}
    </svg>
  )
}
