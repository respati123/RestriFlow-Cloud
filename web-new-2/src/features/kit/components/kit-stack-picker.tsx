import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { isStackRole, type KitRole, type KitScope } from '../kit.model'
import { useKitStacks, useSaveKitStacks } from '../kit.queries'

const NO_STACK = 'none'

// The role's stacks in the header row, read-only: the app defaults for the admin, the workspace's picks for everyone else.
export function KitStackChips({ scope, role }: { scope: KitScope; role: KitRole }) {
  const { t } = useTranslation()
  const stacks = useKitStacks(scope, role, true)
  if (!isStackRole(role) || stacks.isPending || stacks.error) return null
  const items = scope === null ? stacks.data.stacks : stacks.data.picks
  return (
    <ProjectRow className="flex-wrap items-center gap-2">
      <FieldTitle>{t('kit.stacks.title')}</FieldTitle>
      {items.length === 0 ? (
        <FieldDescription className="text-xs/4">{scope === null ? t('kit.stacks.empty') : t('kit.stacks.activeEmpty')}</FieldDescription>
      ) : (
        items.map((name) => (
          <Badge key={name} variant="secondary" className="font-mono text-xs font-normal">
            {name}
          </Badge>
        ))
      )}
    </ProjectRow>
  )
}

// The owner's stack pick for one role (backend, frontend, mobile): one stack or none. Everyone else sees it in the header row.
export function KitStackPicker({ scope, role }: { scope: KitScope; role: KitRole }) {
  const stacks = useKitStacks(scope, role, true)
  const save = useSaveKitStacks(scope ?? '', role)
  if (scope === null) return null
  if (stacks.isPending) return <Skeleton className="h-16 w-full" />
  if (stacks.error) return <FieldDescription className="text-destructive">{stacks.error.message}</FieldDescription>
  if (!stacks.data.canManage) return null
  return (
    <StackForm
      key={`${role}:${stacks.data.picks.join('|')}`}
      names={stacks.data.stacks}
      picked={stacks.data.picks[0] ?? NO_STACK}
      save={save}
    />
  )
}

// Re-keyed on the saved pick, so the form starts from what the server holds after each save.
function StackForm({ names, picked, save }: { names: string[]; picked: string; save: ReturnType<typeof useSaveKitStacks> }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState(picked)
  const changed = selected !== picked
  return (
    <ProjectStack className="gap-3">
      <FieldTitle>{t('kit.stacks.title')}</FieldTitle>
      <FieldDescription className="text-xs/4">{t('kit.stacks.description')}</FieldDescription>
      {names.length === 0 && <FieldDescription>{t('kit.stacks.empty')}</FieldDescription>}
      <Select value={selected} onValueChange={setSelected}>
        <SelectTrigger className="w-64" aria-label={t('kit.stacks.title')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_STACK}>{t('kit.stacks.none')}</SelectItem>
          {names.map((name) => (
            <SelectItem key={name} value={name} className="font-mono">
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ProjectRow className="items-center gap-3">
        <Button
          type="button"
          size="sm"
          disabled={!changed || save.isPending}
          onClick={() => save.mutate(selected === NO_STACK ? [] : [selected])}
        >
          {t('kit.stacks.save')}
        </Button>
        {save.isSuccess && !changed && <FieldDescription className="text-xs/4">{t('kit.stacks.saved')}</FieldDescription>}
        {save.error && <FieldDescription className="text-xs/4 text-destructive">{save.error.message}</FieldDescription>}
      </ProjectRow>
    </ProjectStack>
  )
}
