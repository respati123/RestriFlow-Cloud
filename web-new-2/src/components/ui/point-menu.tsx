import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type PointMenuEntry =
  | { kind: 'separator' }
  | { label: string; shortcut?: string; disabled?: boolean; danger?: boolean; onSelect?: () => void; children?: PointMenuEntry[] }

// A menu opened at a screen point, such as a right-click on the canvas. The point comes from a message of the
// sandboxed frame, so the menu hangs on an invisible trigger placed there.
export function PointMenu({
  point,
  items,
  onClose,
  label,
}: {
  point: { x: number; y: number } | null
  items: PointMenuEntry[]
  onClose: () => void
  label: string
}) {
  if (!point) return null
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={label}
          className="fixed size-px p-0 opacity-0"
          style={{ left: point.x, top: point.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={0} className="w-56" data-testid="stitchkit-context-menu">
        <Entries items={items} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Entries({ items }: { items: PointMenuEntry[] }) {
  let separators = 0
  return items.map((entry) => {
    if ('kind' in entry) return <DropdownMenuSeparator key={`separator-${++separators}`} />
    if (entry.children) {
      return (
        <DropdownMenuSub key={entry.label}>
          <DropdownMenuSubTrigger disabled={entry.disabled}>
            {entry.label}
            <ChevronRight className="size-4" />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <Entries items={entry.children} />
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )
    }
    return (
      <DropdownMenuItem
        key={entry.label}
        disabled={entry.disabled}
        variant={entry.danger ? 'destructive' : 'default'}
        onSelect={entry.onSelect}
      >
        <span className="flex-1">{entry.label}</span>
        {entry.shortcut && <span className="text-xs/4 text-muted-foreground">{entry.shortcut}</span>}
      </DropdownMenuItem>
    )
  })
}
