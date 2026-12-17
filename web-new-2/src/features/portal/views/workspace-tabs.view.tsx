import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ProjectRow } from '@/components/ui/project-layout'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'
import type { WorkspacePage } from '../utils/portal-route'

// The menus opened in this workspace, one tab each. The bar is h-11 (2.75rem); editors that fill the page subtract it from their height.
export function WorkspaceTabs({
  tabs,
  active,
  onSelect,
  onClose,
}: {
  tabs: { tab: WorkspacePage; title: string }[]
  active: string
  onSelect: (tab: WorkspacePage) => void
  onClose: (tab: WorkspacePage) => void
}) {
  const { t } = useTranslation()
  return (
    <ScrollArea className="h-11 w-full shrink-0 border-b border-border bg-card">
      <ProjectRow role="tablist" className="h-11 items-center gap-6 px-6" data-testid="workspace-tabs">
        {tabs.map(({ tab, title }) => {
          const isActive = tab === active
          return (
            <ProjectRow
              key={tab}
              className={
                isActive
                  ? 'h-11 shrink-0 items-center gap-1 border-b-2 border-primary'
                  : 'h-11 shrink-0 items-center gap-1 border-b-2 border-transparent'
              }
              data-testid={`workspace-tab-${tab}`}
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                role="tab"
                aria-selected={isActive}
                className={`h-auto max-w-56 truncate p-0 text-sm font-medium hover:bg-transparent ${isActive ? 'text-foreground' : 'text-muted-foreground'}`}
                onClick={() => onSelect(tab)}
              >
                {title}
              </Button>
              {tabs.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="text-muted-foreground"
                  aria-label={t('shell.closeTab', { title })}
                  onClick={() => onClose(tab)}
                  data-testid={`workspace-tab-close-${tab}`}
                >
                  <X />
                </Button>
              )}
            </ProjectRow>
          )
        })}
      </ProjectRow>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  )
}
