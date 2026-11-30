import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { STORY_POINTS } from '../models/portal.model'
import type {
  IssuePriority,
  IssueStatus,
  IssueType,
  StoryPoints,
} from '../models/portal.model'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'

const PRIORITIES: IssuePriority[] = ['low', 'medium', 'high', 'urgent']
const STORY_STATUSES: IssueStatus[] = ['draft', 'in_design', 'ready', 'in_progress', 'in_qa', 'done']
const WORK_STATUSES: IssueStatus[] = ['todo', 'in_progress', 'in_review', 'done']

export function statusesForType(type: IssueType): IssueStatus[] {
  if (type === 'epic') return []
  return type === 'story' ? STORY_STATUSES : WORK_STATUSES
}

export function CreateIssueDialog({ vm }: { vm: ProjectsViewModel }) {
  return (
    <Dialog
      open={vm.createIssueOpen}
      onOpenChange={open => {
        if (!open) vm.createIssue.reset()
        vm.setCreateIssueOpen(open)
      }}
    >
      {vm.createIssueOpen && <CreateIssueDialogContent vm={vm} />}
    </Dialog>
  )
}

function CreateIssueDialogContent({ vm }: { vm: ProjectsViewModel }) {
  const { t } = useTranslation()
  const [type, setType] = useState<IssueType>(() => (vm.createIssueDefaultType === 'story' ? 'task' : vm.createIssueDefaultType))
  const [title, setTitle] = useState('')
  const [featurePrefix, setFeaturePrefix] = useState('')
  const [description, setDescription] = useState('')
  const [acceptanceCriteria, setAcceptanceCriteria] = useState('')
  const [points, setPoints] = useState<string>('none')
  const [priority, setPriority] = useState<IssuePriority>('medium')
  const [parentId, setParentId] = useState<string>(() => vm.createIssueDefaults?.parentId ?? 'none')

  const submit = () => {
    if (!title.trim()) return
    vm.createIssue.mutate({
      type,
      title: title.trim(),
      featurePrefix: type === 'epic' && featurePrefix.trim() ? featurePrefix.trim().toUpperCase() : undefined,
      description: description.trim() || undefined,
      acceptanceCriteria: acceptanceCriteria.trim() || undefined,
      points: type === 'epic' || type === 'subtask' || points === 'none' ? undefined : (Number(points) as StoryPoints),
      priority,
      parentId: type === 'epic' || parentId === 'none' ? null : parentId,
      initialStatus: vm.createIssueDefaults?.status,
      sprintId: vm.createIssueDefaults?.sprintId ?? undefined,
    })
  }

  return (
      <DialogContent data-testid="project-create-issue-dialog">
        <DialogHeader>
          <DialogTitle>{type === 'epic' ? t('projects.newEpic') : t('projects.createIssueTitle')}</DialogTitle>
          <DialogDescription>{t('projects.createIssueDescription')}</DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-3">
          <FieldGroup className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel>{t('projects.issueType')}</FieldLabel>
              <Select value={type} onValueChange={value => setType(value as IssueType)}>
                <SelectTrigger data-testid="project-create-issue-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="epic">{t('projects.type.epic')}</SelectItem>
                  <SelectItem value="task">{t('projects.type.task')}</SelectItem>
                  <SelectItem value="bug">{t('projects.type.bug')}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel>{t('projects.priorityLabel')}</FieldLabel>
              <Select value={priority} onValueChange={value => setPriority(value as IssuePriority)}>
                <SelectTrigger data-testid="project-create-issue-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map(item => (
                    <SelectItem key={item} value={item}>{t(`projects.priority.${item}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>

          <Field>
            <FieldLabel>{t('projects.issueTitleLabel')}</FieldLabel>
            <Input
              autoFocus
              value={title}
              onChange={event => setTitle(event.target.value)}
              placeholder={t('projects.issueTitlePlaceholder')}
              data-testid="project-create-issue-title"
            />
          </Field>

          {type === 'epic' && (
            <Field>
              <FieldLabel>{t('projects.featurePrefixLabel')}</FieldLabel>
              <Input
                value={featurePrefix}
                onChange={event => setFeaturePrefix(event.target.value.toUpperCase())}
                placeholder="AUTH"
                data-testid="project-create-issue-prefix"
              />
            </Field>
          )}

          {type !== 'epic' && (
            <FieldGroup className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel>{t('projects.epicLabel')}</FieldLabel>
                <Select value={parentId} onValueChange={setParentId}>
                  <SelectTrigger data-testid="project-create-issue-epic">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t('projects.noEpic')}</SelectItem>
                    {vm.epicList.map(epic => (
                      <SelectItem key={epic.id} value={epic.id}>
                        {`${epic.featureCode ?? epic.key} · ${epic.title}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>{t('projects.pointsLabel')}</FieldLabel>
                <Select value={points} onValueChange={setPoints}>
                  <SelectTrigger data-testid="project-create-issue-points">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t('projects.noPoints')}</SelectItem>
                    {STORY_POINTS.map(point => (
                      <SelectItem key={point} value={String(point)}>{point}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>
          )}

          <Field>
            <FieldLabel>{t('projects.descriptionLabel')}</FieldLabel>
            <Textarea
              value={description}
              onChange={event => setDescription(event.target.value)}
              placeholder={t('projects.descriptionPlaceholder')}
              rows={3}
              data-testid="project-create-issue-description"
            />
          </Field>

          {type === 'story' && (
            <Field>
              <FieldLabel>{t('projects.acceptanceCriteriaLabel')}</FieldLabel>
              <Textarea
                value={acceptanceCriteria}
                onChange={event => setAcceptanceCriteria(event.target.value)}
                placeholder={t('projects.acceptanceCriteriaPlaceholder')}
                rows={2}
                data-testid="project-create-issue-ac"
              />
            </Field>
          )}

          {vm.createIssue.error && (
            <FieldError>{vm.createIssue.error.message}</FieldError>
          )}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => vm.setCreateIssueOpen(false)} data-testid="project-create-issue-cancel">
            {t('common.cancel')}
          </Button>
          <Button
            className="cursor-pointer"
            disabled={!title.trim() || vm.createIssue.isPending}
            onClick={submit}
            data-testid="project-create-issue-submit"
          >
            {vm.createIssue.isPending ? t('common.saving') : t('projects.createIssueAction')}
          </Button>
        </DialogFooter>
      </DialogContent>
  )
}

export function CreateSprintDialog({ vm }: { vm: ProjectsViewModel }) {
  return (
    <Dialog
      open={vm.createSprintOpen}
      onOpenChange={open => {
        if (!open) vm.createSprint.reset()
        vm.setCreateSprintOpen(open)
      }}
    >
      {vm.createSprintOpen && <CreateSprintDialogContent vm={vm} />}
    </Dialog>
  )
}

function CreateSprintDialogContent({ vm }: { vm: ProjectsViewModel }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [startsOn, setStartsOn] = useState(() => new Date().toISOString().slice(0, 10))
  const [endsOn, setEndsOn] = useState(() => new Date(Date.now() + 13 * 86400000).toISOString().slice(0, 10))

  const submit = () => {
    if (!name.trim() || !startsOn || !endsOn) return
    vm.createSprint.mutate({
      name: name.trim(),
      goal: goal.trim() || undefined,
      startsOn,
      endsOn,
    })
  }

  return (
      <DialogContent data-testid="project-create-sprint-dialog">
        <DialogHeader>
          <DialogTitle>{t('projects.createSprintTitle')}</DialogTitle>
          <DialogDescription>{t('projects.createSprintDescription')}</DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel>{t('projects.sprintNameLabel')}</FieldLabel>
            <Input
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder={t('projects.sprintNamePlaceholder')}
              data-testid="project-create-sprint-name"
            />
          </Field>
          <Field>
            <FieldLabel>{t('projects.sprintGoalLabel')}</FieldLabel>
            <Textarea
              value={goal}
              onChange={event => setGoal(event.target.value)}
              placeholder={t('projects.sprintGoalPlaceholder')}
              rows={2}
              data-testid="project-create-sprint-goal"
            />
          </Field>
          <FieldGroup className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel>{t('projects.startsOn')}</FieldLabel>
              <Input type="date" value={startsOn} onChange={event => setStartsOn(event.target.value)} data-testid="project-create-sprint-start" />
            </Field>
            <Field>
              <FieldLabel>{t('projects.endsOn')}</FieldLabel>
              <Input type="date" value={endsOn} onChange={event => setEndsOn(event.target.value)} data-testid="project-create-sprint-end" />
            </Field>
          </FieldGroup>
          {vm.createSprint.error && <FieldError>{vm.createSprint.error.message}</FieldError>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => vm.setCreateSprintOpen(false)} data-testid="project-create-sprint-cancel">
            {t('common.cancel')}
          </Button>
          <Button
            className="cursor-pointer"
            disabled={!name.trim() || !startsOn || !endsOn || vm.createSprint.isPending}
            onClick={submit}
            data-testid="project-create-sprint-submit"
          >
            {vm.createSprint.isPending ? t('common.saving') : t('projects.createSprintAction')}
          </Button>
        </DialogFooter>
      </DialogContent>
  )
}

export function CloseSprintDialog({ vm }: { vm: ProjectsViewModel }) {
  const closingSprintId = vm.closingSprintId
  return (
    <Dialog
      open={!!closingSprintId}
      onOpenChange={open => {
        if (!open) {
          vm.closeSprint.reset()
          vm.setClosingSprintId(null)
        }
      }}
    >
      {closingSprintId && <CloseSprintDialogContent key={closingSprintId} vm={vm} closingSprintId={closingSprintId} />}
    </Dialog>
  )
}

function CloseSprintDialogContent({ vm, closingSprintId }: { vm: ProjectsViewModel; closingSprintId: string }) {
  const { t } = useTranslation()
  const [carryTo, setCarryTo] = useState('backlog')

  const sprint = vm.sprints.find(item => item.id === closingSprintId) ?? null
  const openCount = sprint ? sprint.issues.filter(issue => issue.status !== 'done').length : 0

  return (
      <DialogContent data-testid="project-close-sprint-dialog">
        <DialogHeader>
          <DialogTitle>{t('projects.closeSprintTitle', { name: sprint?.name ?? '' })}</DialogTitle>
          <DialogDescription>{t('projects.closeSprintDescription', { count: openCount })}</DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel>{t('projects.carryIncompleteTo')}</FieldLabel>
            <Select value={carryTo} onValueChange={setCarryTo}>
              <SelectTrigger data-testid="project-close-sprint-carry-to">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="backlog">{t('projects.backlogLabel')}</SelectItem>
                {vm.plannedSprints.map(planned => (
                  <SelectItem key={planned.id} value={planned.id}>{planned.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {vm.closeSprint.error && <FieldError>{vm.closeSprint.error.message}</FieldError>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => vm.setClosingSprintId(null)} data-testid="project-close-sprint-cancel">
            {t('common.cancel')}
          </Button>
          <Button
            className="cursor-pointer"
            disabled={!closingSprintId || vm.closeSprint.isPending}
            onClick={() => vm.closeSprint.mutate({ sprintId: closingSprintId, carryTo })}
            data-testid="project-close-sprint-submit"
          >
            {vm.closeSprint.isPending ? t('common.saving') : t('projects.closeSprintAction')}
          </Button>
        </DialogFooter>
      </DialogContent>
  )
}
