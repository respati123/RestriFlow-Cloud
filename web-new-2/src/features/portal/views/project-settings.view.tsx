import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectPane, ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  PROJECT_DISCIPLINES,
  type MemberOption,
  type Project,
  type ProjectDiscipline,
  type ProjectMode,
} from '../models/portal.model'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'

const WIP_STATUSES = ['todo', 'in_progress', 'in_review'] as const

export function ProjectSettingsView({
  vm,
  project,
  members,
}: {
  vm: ProjectsViewModel
  project: Project
  members: MemberOption[]
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<{
    projectId: string
    key: string
    mode: ProjectMode
    productGoal: string
  } | null>(null)
  const [wipOverrides, setWipOverrides] = useState<{
    projectId: string
    values: Record<string, string>
  }>({ projectId: project.id, values: {} })

  const activeDraft = draft?.projectId === project.id ? draft : null
  const key = activeDraft?.key ?? project.key
  const mode = activeDraft?.mode ?? project.mode
  const productGoal = activeDraft?.productGoal ?? project.productGoal

  const serverWip: Record<string, string> = {}
  for (const status of WIP_STATUSES) {
    const found = vm.wipLimits.data?.find(item => item.status === status)
    serverWip[status] = found ? String(found.limit) : ''
  }
  const wipDrafts = {
    ...serverWip,
    ...(wipOverrides.projectId === project.id ? wipOverrides.values : {}),
  }

  const updateDraft = (patch: Partial<{ key: string; mode: ProjectMode; productGoal: string }>) => {
    setDraft({
      projectId: project.id,
      key,
      mode,
      productGoal,
      ...patch,
    })
  }

  const disciplinesByUser = new Map(
    (vm.projectMembers.data ?? []).map(member => [member.userId, member.disciplines]),
  )

  const toggleDiscipline = (userId: string, discipline: ProjectDiscipline, checked: boolean) => {
    const current = disciplinesByUser.get(userId) ?? []
    const next = checked
      ? [...new Set([...current, discipline])]
      : current.filter(item => item !== discipline)
    vm.assignProjectMember.mutate({ userId, disciplines: next })
  }

  const saveWip = (status: string) => {
    const raw = (wipDrafts[status] ?? '').trim()
    const limit = raw === '' ? null : Number(raw)
    if (limit !== null && (!Number.isInteger(limit) || limit < 1)) return
    vm.setWipLimit.mutate(
      { status, limit },
      {
        onSuccess: () =>
          setWipOverrides(prev => {
            if (prev.projectId !== project.id) return prev
            const rest = { ...prev.values }
            delete rest[status]
            return { projectId: project.id, values: rest }
          }),
      },
    )
  }

  return (
    <ProjectStack className="gap-5">
      <ProjectPane className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className="rounded-lg shadow-none" data-testid="project-settings-card">
          <CardHeader>
            <CardTitle>{t('projects.settingsTitle')}</CardTitle>
            <CardDescription>{t('projects.settingsDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel>{t('projects.settingsKeyLabel')}</FieldLabel>
                <Input
                  value={key}
                  disabled={!vm.isApprover}
                  onChange={event => updateDraft({ key: event.target.value.toUpperCase() })}
                  data-testid="project-settings-key"
                />
              </Field>
              <Field>
                <FieldLabel>{t('projects.settingsModeLabel')}</FieldLabel>
                <Select value={mode} disabled={!vm.isApprover} onValueChange={value => updateDraft({ mode: value as ProjectMode })}>
                  <SelectTrigger data-testid="project-settings-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="scrum">{t('projects.mode.scrum')}</SelectItem>
                    <SelectItem value="kanban">{t('projects.mode.kanban')}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>{t('projects.settingsGoalLabel')}</FieldLabel>
                <Textarea
                  value={productGoal}
                  disabled={!vm.isApprover}
                  onChange={event => updateDraft({ productGoal: event.target.value })}
                  rows={3}
                  data-testid="project-settings-goal"
                />
              </Field>
              {vm.updateSettings.error && <FieldError>{vm.updateSettings.error.message}</FieldError>}
              {vm.isApprover && (
                <Button
                  className="w-fit cursor-pointer"
                  disabled={vm.updateSettings.isPending || !key.trim()}
                  onClick={() => vm.updateSettings.mutate({ key: key.trim(), mode, productGoal }, { onSuccess: () => setDraft(null) })}
                  data-testid="project-settings-save"
                >
                  {vm.updateSettings.isPending ? t('common.saving') : t('projects.saveChanges')}
                </Button>
              )}
            </FieldGroup>
          </CardContent>
        </Card>

        <Card className="rounded-lg shadow-none" data-testid="project-wip-settings-card">
          <CardHeader>
            <CardTitle>{t('projects.wipTitle')}</CardTitle>
            <CardDescription>{t('projects.wipDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup className="gap-3">
              {WIP_STATUSES.map(status => (
                <Field key={status} orientation="horizontal" className="items-center justify-between gap-3">
                  <FieldLabel className="min-w-28">{t(`projects.columns.${status}`)}</FieldLabel>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    className="w-28"
                    disabled={!vm.isApprover}
                    value={wipDrafts[status] ?? ''}
                    placeholder={t('projects.wipUnlimited')}
                    onChange={event =>
                      setWipOverrides(prev => ({
                        projectId: project.id,
                        values: {
                          ...(prev.projectId === project.id ? prev.values : {}),
                          [status]: event.target.value,
                        },
                      }))
                    }
                    data-testid={`project-wip-input-${status}`}
                  />
                  {vm.isApprover && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 cursor-pointer"
                      disabled={vm.setWipLimit.isPending}
                      onClick={() => saveWip(status)}
                      data-testid={`project-wip-save-${status}`}
                    >
                      {t('projects.saveChanges')}
                    </Button>
                  )}
                </Field>
              ))}
              {vm.setWipLimit.error && <FieldError>{vm.setWipLimit.error.message}</FieldError>}
            </FieldGroup>
          </CardContent>
        </Card>
      </ProjectPane>

      <Card className="rounded-lg shadow-none" data-testid="project-disciplines-card">
        <CardHeader>
          <CardTitle>{t('projects.disciplinesTitle')}</CardTitle>
          <CardDescription>{t('projects.disciplinesDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <CardDescription>{t('workspace.noMembers')}</CardDescription>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('admin.colEmail')}</TableHead>
                  <TableHead>{t('projects.disciplinesColumn')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map(member => {
                  const held = disciplinesByUser.get(member.id) ?? []
                  return (
                    <TableRow key={member.id} data-testid={`project-member-disciplines-${member.id}`}>
                      <TableCell className="font-medium">{member.email}</TableCell>
                      <TableCell>
                        <ProjectRow className="flex-wrap gap-3">
                          {PROJECT_DISCIPLINES.slice(0, 7).map(discipline => (
                            <ProjectRow key={discipline} className="gap-1.5">
                              <Checkbox
                                checked={held.includes(discipline)}
                                disabled={!vm.isOwner || vm.assignProjectMember.isPending}
                                onCheckedChange={checked => toggleDiscipline(member.id, discipline, checked === true)}
                                data-testid={`project-discipline-${member.id}-${discipline}`}
                              />
                              <FieldDescription className="text-xs text-foreground">
                                {t(`projects.discipline.${discipline}`)}
                              </FieldDescription>
                            </ProjectRow>
                          ))}
                        </ProjectRow>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
          {vm.assignProjectMember.error && <FieldError className="pt-2">{vm.assignProjectMember.error.message}</FieldError>}
        </CardContent>
      </Card>
    </ProjectStack>
  )
}
