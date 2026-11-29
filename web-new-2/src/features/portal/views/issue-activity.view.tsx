import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { FieldDescription, FieldError } from '@/components/ui/field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { toneChip } from '@/components/ui/tone'
import type { MemberOption } from '../models/portal.model'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import { describeActivity, type ActivityLookups } from '../utils/activity.utils'
import { formatRelativeTime } from '../utils/comments.utils'
import { RowsSkeleton } from './state.view'

// The audit trail of the selected issue: who changed what and when, newest first. Changes made through an MCP key say so.
export function IssueActivityView({ vm, members }: { vm: ProjectsViewModel; members: MemberOption[] }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'id' ? 'id-ID' : 'en-US'
  const query = vm.selectedIssueActivity

  const look = useMemo<ActivityLookups>(() => {
    const sprints = [...(vm.timelineSprints.data ?? []), ...vm.sprints]
    return {
      member: id => members.find(member => member.id === id)?.email ?? null,
      epic: id => {
        const epic = vm.epicList.find(item => item.id === id)
        return epic ? `${epic.featureCode ?? epic.key} · ${epic.title}` : null
      },
      sprint: id => sprints.find(sprint => sprint.id === id)?.name ?? null,
      status: status => t(`projects.status.${status}`, { defaultValue: status }),
      priority: priority => t(`projects.priority.${priority}`, { defaultValue: priority }),
      field: field => t(`projects.activity.field.${field}`, { defaultValue: field }),
    }
  }, [members, vm.epicList, vm.sprints, vm.timelineSprints.data, t])

  if (query.isPending) return <RowsSkeleton rows={4} testId="project-issue-activity-loading" />
  if (query.error) return <FieldError>{query.error.message}</FieldError>
  const events = query.data ?? []
  if (events.length === 0) return <FieldDescription>{t('projects.activity.empty')}</FieldDescription>

  return (
    <ProjectStack className="gap-4" data-testid="project-issue-activity">
      {events.map(event => {
        const actor = event.actor.name?.trim() || event.actor.email || t('projects.activity.someone')
        const lines = describeActivity(event, look)
        return (
          <ProjectRow key={event.id} className="items-start gap-3" data-testid={`project-activity-${event.id}`}>
            <Avatar name={actor} size="sm" />
            <ProjectStack className="min-w-0 flex-1 gap-0.5">
              <ProjectRow className="flex-wrap gap-x-2 gap-y-1">
                <ProjectText className="font-medium text-foreground">{actor}</ProjectText>
                {event.agentKeyName && (
                  <Badge variant="outline" className={`text-xs font-normal ${toneChip.violet}`}>
                    {t('projects.activity.viaAgent', { key: event.agentKeyName })}
                  </Badge>
                )}
                <ProjectText className="text-xs text-muted-foreground" title={new Date(event.createdAt).toLocaleString(locale)}>
                  {formatRelativeTime(event.createdAt, locale)}
                </ProjectText>
              </ProjectRow>
              {lines.map((line, index) => (
                <ProjectText key={index} className="text-foreground/75">
                  {t(line.key, line.values)}
                </ProjectText>
              ))}
            </ProjectStack>
          </ProjectRow>
        )
      })}
    </ProjectStack>
  )
}
