import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toast'
import { planningApi } from '../stitchkit.portal'

// Links the selected screen to an epic of RestriFlow planning. The epic gets the screen's link as its UI design.
export function EpicDialog({
  open,
  onOpenChange,
  workspaceId,
  projectId,
  screen,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  projectId: string
  screen: { id: string; name: string }
}) {
  const { t } = useTranslation()
  const [planningProject, setPlanningProject] = useState('')
  const [epicKey, setEpicKey] = useState('')
  const [title, setTitle] = useState(screen.name)
  const [note, setNote] = useState('')

  const projects = useQuery({ queryKey: ['stitchkit', 'planning-projects', workspaceId], queryFn: () => planningApi.projects(workspaceId) })
  const epics = useQuery({
    queryKey: ['stitchkit', 'planning-epics', workspaceId, planningProject],
    queryFn: () => planningApi.epics(workspaceId, planningProject),
    enabled: planningProject !== '',
  })

  const attach = useMutation({
    mutationFn: () =>
      planningApi.attachScreen(workspaceId, planningProject, epicKey, {
        title: title.trim(),
        url: screenUrl(workspaceId, projectId, screen.id),
        note: note.trim() || undefined,
      }),
    onSuccess: async () => {
      toast.success(t('stitchkit.epic.attached'))
      onOpenChange(false)
    },
  })

  const ready = planningProject !== '' && epicKey !== '' && title.trim() !== ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="stitchkit-epic-dialog">
        <DialogHeader>
          <DialogTitle>{t('stitchkit.epic.title', { name: screen.name })}</DialogTitle>
          <DialogDescription>{t('stitchkit.epic.description')}</DialogDescription>
        </DialogHeader>
        <ProjectStack className="gap-4">
          <Field>
            <FieldLabel>{t('stitchkit.epic.planningProject')}</FieldLabel>
            <Select
              value={planningProject}
              onValueChange={(value) => {
                setPlanningProject(value)
                setEpicKey('')
              }}
            >
              <SelectTrigger aria-label={t('stitchkit.epic.planningProject')} data-testid="stitchkit-epic-project">
                <SelectValue placeholder={t('stitchkit.epic.pickProject')} />
              </SelectTrigger>
              <SelectContent>
                {projects.data?.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>{t('stitchkit.epic.epic')}</FieldLabel>
            <Select value={epicKey} onValueChange={setEpicKey} disabled={planningProject === ''}>
              <SelectTrigger aria-label={t('stitchkit.epic.epic')} data-testid="stitchkit-epic-pick">
                <SelectValue placeholder={t('stitchkit.epic.pickEpic')} />
              </SelectTrigger>
              <SelectContent>
                {epics.data?.map((e) => (
                  <SelectItem key={e.key} value={e.key}>
                    {e.key} · {e.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {epics.data?.length === 0 && (
              <ProjectText className="text-xs/4 text-muted-foreground">{t('stitchkit.epic.noEpics')}</ProjectText>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="stitchkit-epic-title">{t('stitchkit.epic.linkTitle')}</FieldLabel>
            <Input id="stitchkit-epic-title" value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="stitchkit-epic-note">{t('stitchkit.epic.note')}</FieldLabel>
            <Textarea id="stitchkit-epic-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
          {attach.error && <FieldError>{attach.error.message}</FieldError>}
        </ProjectStack>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('stitchkit.common.cancel')}
          </Button>
          <Button type="button" disabled={!ready || attach.isPending} onClick={() => attach.mutate()} data-testid="stitchkit-epic-submit">
            {t('stitchkit.epic.attach')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// The address of the screen inside the portal's Design › UI, so the epic opens it.
function screenUrl(workspaceId: string, projectId: string, screenId: string): string {
  const path = `/w/${encodeURIComponent(workspaceId)}/design/ui/${encodeURIComponent(projectId)}`
  return `${window.location.origin}${path}?screen=${encodeURIComponent(screenId)}`
}
