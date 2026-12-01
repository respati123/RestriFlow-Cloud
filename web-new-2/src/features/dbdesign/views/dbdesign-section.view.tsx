import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { ProjectStack } from '@/components/ui/project-layout'
import { Skeleton } from '@/components/ui/skeleton'
import { DatabaseDialog } from '../components/database-dialog'
import { useCreateWorkspaceDbdesign, useTrashWorkspaceDbdesign, useWorkspaceDbdesign } from '../dbdesign.queries'
import { DbdesignEditor } from './dbdesign-editor.view'

// The Database · DBDesign section of a workspace. A workspace has one DBDesign holding all its databases, so the section opens
// it straight away. Before it exists the owner can create it; while it is in the trash the owner can restore it.
export function DbdesignSection({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation()
  const summary = useWorkspaceDbdesign(workspaceId)
  const create = useCreateWorkspaceDbdesign(workspaceId)
  const restore = useTrashWorkspaceDbdesign(workspaceId)
  const [creating, setCreating] = useState(false)
  const dbdesign = summary.data?.dbdesign
  const canManage = summary.data?.canManage ?? false

  if (dbdesign && !dbdesign.trashed) return <DbdesignEditor workspaceId={workspaceId} canManage={canManage} />

  return (
    <ProjectStack className="gap-6 py-6">
      {summary.isPending && <Skeleton className="h-48 w-full" />}
      {summary.error && (
        <Alert variant="destructive">
          <AlertTitle>{t('dbdesign.workspace.loadFailed')}</AlertTitle>
          <AlertDescription>{summary.error.message}</AlertDescription>
        </Alert>
      )}
      {summary.data && (
        <Empty data-testid="dbdesign-workspace-empty">
          <EmptyHeader>
            <EmptyTitle>
              {dbdesign ? t('dbdesign.workspace.trashedTitle', { name: dbdesign.name }) : t('dbdesign.workspace.emptyTitle')}
            </EmptyTitle>
            <EmptyDescription>
              {dbdesign
                ? canManage
                  ? t('dbdesign.workspace.trashedOwner')
                  : t('dbdesign.workspace.trashedMember')
                : canManage
                  ? t('dbdesign.workspace.emptyOwner')
                  : t('dbdesign.workspace.emptyMember')}
            </EmptyDescription>
          </EmptyHeader>
          {canManage && (
            <EmptyContent>
              {dbdesign ? (
                <Button type="button" disabled={restore.isPending} onClick={() => restore.mutate(true)}>
                  {t('dbdesign.workspace.restore')}
                </Button>
              ) : (
                <Button type="button" onClick={() => setCreating(true)}>
                  {t('dbdesign.workspace.create')}
                </Button>
              )}
              {restore.error && (
                <Alert variant="destructive">
                  <AlertDescription>{restore.error.message}</AlertDescription>
                </Alert>
              )}
            </EmptyContent>
          )}
        </Empty>
      )}

      <DatabaseDialog
        open={creating}
        onOpenChange={setCreating}
        title={t('dbdesign.create.title')}
        description={t('dbdesign.create.description')}
        submitLabel={t('dbdesign.create.submit')}
        nameLabel={t('dbdesign.create.name')}
        initial={{ name: '', dialect: 'postgresql' }}
        pending={create.isPending}
        error={create.error}
        onSubmit={(name, dialect) => create.mutate({ name, dialect }, { onSuccess: () => setCreating(false) })}
      />
    </ProjectStack>
  )
}
