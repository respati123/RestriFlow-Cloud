import { cn } from 'cn'
import type * as React from 'react'
import { personTone, toneChip } from '@/components/ui/tone'

// A member's initials in a circle tinted with their own stable tone. The name falls back to the email's local part.
function initialsOf(name: string): string {
  const words = name
    .replace(/@.*/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
  const letters = words.length > 1 ? `${words[0][0]}${words[1][0]}` : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

function Avatar({ name, size = 'md', className, ...props }: React.ComponentProps<'span'> & { name: string; size?: 'sm' | 'md' }) {
  return (
    <span
      data-slot="avatar"
      aria-hidden
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium',
        toneChip[personTone(name)],
        size === 'sm' ? 'size-7 text-xs' : 'size-8 text-xs',
        className,
      )}
      {...props}
    >
      {initialsOf(name)}
    </span>
  )
}

export { Avatar, initialsOf }
