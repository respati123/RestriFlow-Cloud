import { cn } from 'cn'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { ProjectGrid, ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { Skeleton } from '@/components/ui/skeleton'
import { isStackRole, type KitRole, type KitScope } from '../kit.model'
import { useKitBundle, useKitDrafts, useKitStacks } from '../kit.queries'
import { KitDownload } from './kit-download'
import { KitFileBrowser } from './kit-file-browser'
import { KitFlow } from './kit-flow'
import { KitStackPicker } from './kit-stack-picker'
import { KitVersionHistory } from './kit-version-history'

// Everything one role has, on its tab: a download for a workspace, its files, and the workflows as flows.
// An owner sees the drafts in place of the published workflows, and the files that differ are marked.
export function RoleKit({ scope, role }: { scope: KitScope; role: KitRole }) {
  const { t } = useTranslation()
  const bundle = useKitBundle(scope, role)
  const canManage = bundle.data?.canManage === true && scope !== null
  const drafts = useKitDrafts(scope ?? '', role, canManage)
  // The workspace's stack picks, as the owner has them in draft, so the tree follows a pick at once.
  const stackPicks = useKitStacks(scope, role, scope !== null && isStackRole(role))
  if (bundle.isPending) return <Skeleton className="h-64 w-full" />
  if (bundle.error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{bundle.error.message}</AlertDescription>
      </Alert>
    )
  }
  const items = bundle.data.items
  const shown = canManage && drafts.data ? [...drafts.data, ...items.filter((item) => item.role === 'common')] : items
  const own = shown.filter((item) => item.role === role)
  const workflows = own.filter((item) => item.kind === 'workflow')
  const roleFiles = shown.filter((item) => item.role === role || item.role === 'common')
  const treeStacks = scope !== null && isStackRole(role) ? (stackPicks.data?.pickedStacks ?? []) : (bundle.data.stacks ?? [])

  const pickInCard = scope !== null && canManage && isStackRole(role)

  return (
    <ProjectStack className="gap-6">
      {scope !== null && (
        <ProjectStack className="gap-5 rounded-lg border border-border bg-card p-5">
          <ProjectRow className="items-center justify-between gap-3">
            {bundle.data.version !== null && (
              <FieldDescription className="text-xs/4">{t('kit.version', { version: bundle.data.version })}</FieldDescription>
            )}
            <KitVersionHistory workspaceId={scope} role={role} current={{ version: bundle.data.version, items }} />
          </ProjectRow>
          <ProjectGrid className={cn('gap-8', pickInCard && 'md:grid-cols-2')}>
            <KitDownload workspaceId={scope} role={role} items={items} />
            {isStackRole(role) && <KitStackPicker scope={scope} role={role} />}
          </ProjectGrid>
        </ProjectStack>
      )}

      <ProjectStack className="gap-3">
        <FieldTitle>{t('kit.files.title')}</FieldTitle>
        <FieldDescription className="text-xs/4">{t('kit.files.description')}</FieldDescription>
        <KitFileBrowser key={role} items={roleFiles} stacks={treeStacks} role={role} />
      </ProjectStack>

      <ProjectStack className="gap-3">
        <FieldTitle>{t('kit.workflows.title')}</FieldTitle>
        <FieldDescription className="text-xs/4">{t('kit.workflows.description')}</FieldDescription>
        {workflows.length === 0 && <FieldDescription>{t('kit.workflows.empty')}</FieldDescription>}
        {workflows.map((workflow) => (
          <KitFlow key={workflow.name} workflow={workflow} />
        ))}
      </ProjectStack>
    </ProjectStack>
  )
}
