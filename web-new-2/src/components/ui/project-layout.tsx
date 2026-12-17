import { cn } from 'cn'
import type * as React from 'react'

function ProjectShell({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="project-shell"
      className={cn('flex min-h-[calc(100vh-3.5rem)] w-full min-w-0 flex-col lg:flex-row', className)}
      {...props}
    />
  )
}

function ProjectPane({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="project-pane" className={cn('min-w-0', className)} {...props} />
}

function ProjectRow({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="project-row" className={cn('flex items-center', className)} {...props} />
}

function ProjectStack({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="project-stack" className={cn('flex flex-col', className)} {...props} />
}

function ProjectGrid({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="project-grid" className={cn('grid', className)} {...props} />
}

function ProjectText({ className, ...props }: React.ComponentProps<'span'>) {
  return <span data-slot="project-text" className={cn('text-sm', className)} {...props} />
}

function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'inline-flex h-5 items-center rounded-sm border border-border bg-muted px-1.5 font-mono text-xs text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}

export { Kbd, ProjectGrid, ProjectPane, ProjectRow, ProjectShell, ProjectStack, ProjectText }
