import { MoreHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DataCellText, DataTable } from '@/components/ui/data-table'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '../components/confirm-dialog'
import { NameDialog } from '../components/name-dialog'
import { isUnavailable, type ProjectSummary } from '../stitchkit.api'
import {
  useCreateStitchkitProject,
  useDeleteStitchkitProject,
  useDuplicateStitchkitProject,
  useStitchkitAccess,
  useStitchkitProjects,
} from '../stitchkit.queries'
import { StitchkitEditor } from './stitchkit-editor.view'

// UI · Stitchkit: the workspace's design projects, or the editor of the one in the URL.
export function StitchkitSection({
  workspaceId,
  projectId,
  screenId,
  onOpen,
}: {
  workspaceId: string
  projectId?: string
  screenId?: string
  onOpen: (projectId: string | undefined, screenId?: string, replace?: boolean) => void
}) {
  const access = useStitchkitAccess(workspaceId)
  if (projectId) {
    return (
      <StitchkitEditor
        key={projectId}
        workspaceId={workspaceId}
        projectId={projectId}
        initialScreenId={screenId ?? null}
        canWrite={access.data?.canWrite ?? false}
        isOwner={access.data?.isOwner ?? false}
        onSelectScreen={(id) => onOpen(projectId, id ?? undefined, true)}
        onClose={() => onOpen(undefined)}
      />
    )
  }
  return <ProjectList workspaceId={workspaceId} canWrite={access.data?.canWrite ?? false} onOpen={(id) => onOpen(id)} />
}

export function UnavailableAlert({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation()
  const down = isUnavailable(error)
  return (
    <Alert variant="destructive" data-testid={down ? 'stitchkit-unavailable' : 'stitchkit-load-failed'}>
      <AlertTitle>{down ? t('stitchkit.unavailable.title') : t('stitchkit.projects.loadFailed')}</AlertTitle>
      <AlertDescription>
        {down ? t('stitchkit.unavailable.description') : error instanceof Error ? error.message : null}
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={onRetry}>
          {t('stitchkit.common.retry')}
        </Button>
      </AlertDescription>
    </Alert>
  )
}

function ProjectList({ workspaceId, canWrite, onOpen }: { workspaceId: string; canWrite: boolean; onOpen: (id: string) => void }) {
  const { t, i18n } = useTranslation()
  const projects = useStitchkitProjects(workspaceId)
  const create = useCreateStitchkitProject(workspaceId)
  const duplicate = useDuplicateStitchkitProject(workspaceId)
  const remove = useDeleteStitchkitProject(workspaceId)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null)
  const date = new Intl.DateTimeFormat(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })
  const rows = projects.data ?? []

  return (
    <ProjectStack className="gap-4 py-6" data-testid="stitchkit-projects">
      <ProjectRow className="justify-between gap-3">
        <ProjectText className="text-muted-foreground">{t('stitchkit.projects.intro')}</ProjectText>
        {canWrite && (
          <Button type="button" onClick={() => setCreating(true)} data-testid="stitchkit-create-project">
            {t('stitchkit.projects.create')}
          </Button>
        )}
      </ProjectRow>

      {projects.isPending && <Skeleton className="h-40 w-full" />}
      {projects.error && <UnavailableAlert error={projects.error} onRetry={() => void projects.refetch()} />}
      {projects.data && rows.length === 0 && (
        <Empty data-testid="stitchkit-projects-empty">
          <EmptyHeader>
            <EmptyTitle>{t('stitchkit.projects.emptyTitle')}</EmptyTitle>
            <EmptyDescription>{canWrite ? t('stitchkit.projects.emptyEditor') : t('stitchkit.projects.emptyMember')}</EmptyDescription>
          </EmptyHeader>
          {canWrite && (
            <EmptyContent>
              <Button type="button" onClick={() => setCreating(true)}>
                {t('stitchkit.projects.create')}
              </Button>
            </EmptyContent>
          )}
        </Empty>
      )}
      {rows.length > 0 && (
        <DataTable
          testId="stitchkit-project-table"
          rows={rows}
          getRowKey={(row) => row.id}
          getRowTestId={(row) => `stitchkit-project-${row.id}`}
          columns={[
            {
              key: 'name',
              header: t('stitchkit.projects.name'),
              cell: (row) => (
                <Button type="button" variant="link" className="h-auto p-0" onClick={() => onOpen(row.id)}>
                  <DataCellText title={row.name} detail={row.description ?? undefined} />
                </Button>
              ),
            },
            {
              key: 'counts',
              header: t('stitchkit.projects.contents'),
              cell: (row) => t('stitchkit.projects.counts', { screens: row.screenCount, components: row.componentCount }),
            },
            { key: 'updated', header: t('stitchkit.projects.updated'), cell: (row) => date.format(new Date(row.updatedAt)) },
            {
              key: 'actions',
              header: '',
              align: 'end',
              cell: (row) =>
                canWrite && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={t('stitchkit.projects.actions', { name: row.name })}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => duplicate.mutate(row.id)}>{t('stitchkit.projects.duplicate')}</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(row)}>
                        {t('stitchkit.projects.delete')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ),
            },
          ]}
        />
      )}
      {duplicate.error && (
        <Alert variant="destructive">
          <AlertDescription>{duplicate.error.message}</AlertDescription>
        </Alert>
      )}

      <NameDialog
        open={creating}
        onOpenChange={setCreating}
        title={t('stitchkit.projects.createTitle')}
        description={t('stitchkit.projects.createDescription')}
        label={t('stitchkit.projects.name')}
        submitLabel={t('stitchkit.projects.create')}
        pending={create.isPending}
        error={create.error}
        onSubmit={(name) => create.mutate({ name }, { onSuccess: (project) => onOpen(project.id) })}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('stitchkit.projects.deleteTitle', { name: deleting?.name ?? '' })}
        description={t('stitchkit.projects.deleteDescription')}
        confirmLabel={t('stitchkit.projects.delete')}
        destructive
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </ProjectStack>
  )
}
