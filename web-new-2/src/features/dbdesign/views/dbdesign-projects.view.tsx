import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataCellText, DataTable } from '@/components/ui/data-table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { DIALECT_LABELS, DIALECTS, type Dialect, type ProjectSummary } from '../dbdesign.model'
import { useCreateDbdesignProject, useDbdesignProjects } from '../dbdesign.queries'

// The member's diagrams. Opening one goes to its editor; a new diagram starts empty in the chosen dialect.
export function DbdesignProjects({ onOpen }: { onOpen: (projectId: string) => void }) {
  const { t, i18n } = useTranslation()
  const projects = useDbdesignProjects()
  const create = useCreateDbdesignProject()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [dialect, setDialect] = useState<Dialect>('postgresql')

  function submit() {
    const trimmed = name.trim()
    if (!trimmed) return
    create.mutate(
      { name: trimmed, dialect },
      {
        onSuccess: (project) => {
          setOpen(false)
          setName('')
          onOpen(project.id)
        },
      },
    )
  }

  return (
    <ProjectStack className="gap-6">
      <ProjectRow className="items-center justify-between gap-4">
        <ProjectStack className="gap-1">
          <FieldTitle role="heading" aria-level={2} className="text-lg/7 font-medium tracking-tight text-foreground">
            {t('dbdesign.projects.title')}
          </FieldTitle>
          <FieldDescription className="text-sm/6 text-muted-foreground">{t('dbdesign.projects.description')}</FieldDescription>
        </ProjectStack>
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden="true" />
          {t('dbdesign.projects.new')}
        </Button>
      </ProjectRow>

      {projects.isPending && <Skeleton className="h-40 w-full" />}
      {projects.error && (
        <Alert variant="destructive">
          <AlertTitle>{t('dbdesign.projects.loadFailed')}</AlertTitle>
          <AlertDescription>{projects.error.message}</AlertDescription>
        </Alert>
      )}
      {projects.data && projects.data.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t('dbdesign.projects.empty')}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      {projects.data && projects.data.length > 0 && (
        <DataTable<ProjectSummary>
          testId="dbdesign-projects-table"
          rows={projects.data}
          getRowKey={(row) => row.id}
          getRowTestId={(row) => `dbdesign-project-${row.id}`}
          columns={[
            {
              key: 'name',
              header: t('dbdesign.projects.columns.name'),
              cell: (row) => (
                <Button type="button" variant="link" className="h-auto p-0 font-medium" onClick={() => onOpen(row.id)}>
                  {row.name}
                </Button>
              ),
            },
            {
              key: 'dialect',
              header: t('dbdesign.projects.columns.dialect'),
              cell: (row) => <Badge variant="outline">{DIALECT_LABELS[row.dialect]}</Badge>,
            },
            {
              key: 'updated',
              header: t('dbdesign.projects.columns.updated'),
              cell: (row) => (
                <DataCellText
                  title={new Date(row.updated_at).toLocaleDateString(i18n.language)}
                  detail={new Date(row.updated_at).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })}
                />
              ),
            },
          ]}
        />
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="dbdesign-create-dialog">
          <DialogHeader>
            <DialogTitle>{t('dbdesign.create.title')}</DialogTitle>
            <DialogDescription>{t('dbdesign.create.description')}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="dbdesign-create-name">{t('dbdesign.create.name')}</FieldLabel>
              <Input id="dbdesign-create-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field>
              <FieldLabel>{t('dbdesign.create.dialect')}</FieldLabel>
              <Select value={dialect} onValueChange={(value) => setDialect(value as Dialect)}>
                <SelectTrigger aria-label={t('dbdesign.create.dialect')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIALECTS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {DIALECT_LABELS[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {create.error && (
              <Alert variant="destructive">
                <AlertDescription>{create.error.message}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t('dbdesign.create.cancel')}
            </Button>
            <Button type="button" disabled={!name.trim() || create.isPending} onClick={submit}>
              {t('dbdesign.create.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ProjectStack>
  )
}
