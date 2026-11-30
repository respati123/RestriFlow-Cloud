import { Copy, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldDescription, FieldError, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PriorityIcon, StatusIcon } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { roleTone, toneChip } from '@/components/ui/tone'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { EpicWorkspaceViewModel } from '../hooks/use-epic-workspace.viewmodel'
import {
  type EpicTicket,
  type Issue,
  type MemberOption,
  type Readiness,
  TICKET_ROLES,
  type TicketRole,
  type TicketSize,
} from '../models/portal.model'
import { agentBrief } from '../utils/agent-brief.utils'
import { EmptyView, ErrorView, RowsSkeleton } from './state.view'

function shortHandle(email: string | null | undefined, fallback: string): string {
  if (!email) return fallback
  const at = email.indexOf('@')
  return at > 0 ? email.slice(0, at) : email
}

export function ReadinessBadge({ readiness }: { readiness: Readiness }) {
  const { t } = useTranslation()
  const label = readiness.ready
    ? t('projects.readiness.ready')
    : readiness.override
      ? t('projects.readiness.override')
      : t('projects.readiness.missing', { count: readiness.failing.length })

  const tone = readiness.ready
    ? 'border-success/25 bg-success/10 text-success'
    : readiness.override
      ? 'border-warning/25 bg-warning/10 text-warning'
      : 'border-destructive/25 bg-destructive/10 text-destructive'

  if (readiness.ready) {
    return (
      <Badge variant="outline" className={tone}>
        {label}
      </Badge>
    )
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className={`cursor-help ${tone}`}>
            {label}
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          <FieldGroup className="gap-1">
            {readiness.override && (
              <FieldDescription className="text-xs text-primary-foreground">
                {t('projects.readiness.overrideReason', { reason: readiness.override.reason })}
              </FieldDescription>
            )}
            {readiness.failing.map((miss) => (
              <FieldDescription key={miss.item} className="text-xs text-primary-foreground">
                {`${miss.item}. ${miss.reason}`}
              </FieldDescription>
            ))}
          </FieldGroup>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

export function EpicTicketsView({
  vm,
  epic,
  workspaceId,
  members,
  isTechLead,
  onSelectIssue,
  onEditTicket,
}: {
  vm: EpicWorkspaceViewModel
  epic: Issue
  workspaceId: string
  members: MemberOption[]
  isTechLead: boolean
  onSelectIssue: (issueId: string) => void
  onEditTicket: (ticket: EpicTicket) => void
}) {
  const { t } = useTranslation()
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [roleFilter, setRoleFilter] = useState<'all' | TicketRole>('all')
  const [readinessFilter, setReadinessFilter] = useState<'all' | 'ready' | 'unready'>('all')
  const [splitTitle, setSplitTitle] = useState('')
  const [splitRole, setSplitRole] = useState<TicketRole>('backend')
  const [splitSize, setSplitSize] = useState<string>('M')

  const tickets = vm.tickets.data?.tickets ?? []
  const load = vm.tickets.data?.load ?? []
  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member.email])), [members])
  const ticketCodeById = useMemo(
    () => new Map(tickets.map((ticket) => [ticket.issue.id, ticket.issue.ticketCode ?? ticket.issue.key])),
    [tickets],
  )

  const filteredTickets = useMemo(
    () =>
      tickets.filter((ticket) => {
        if (roleFilter !== 'all' && ticket.issue.role !== roleFilter) return false
        if (readinessFilter === 'ready' && !ticket.readiness.startable) return false
        if (readinessFilter === 'unready' && ticket.readiness.startable) return false
        return true
      }),
    [tickets, roleFilter, readinessFilter],
  )

  const copyBrief = (ticket: EpicTicket) => {
    void navigator.clipboard?.writeText(agentBrief(ticket, epic, workspaceId))
    setCopiedId(ticket.issue.id)
    window.setTimeout(() => setCopiedId((prev) => (prev === ticket.issue.id ? null : prev)), 1500)
  }

  const submitSplit = () => {
    if (!splitTitle.trim()) return
    vm.createTicketTask.mutate(
      {
        title: splitTitle.trim(),
        role: splitRole,
        size: splitSize === 'none' ? null : (splitSize as TicketSize),
      },
      { onSuccess: () => setSplitTitle('') },
    )
  }

  return (
    <ProjectStack className="gap-4" data-testid="epic-tickets-view">
      {load.length > 0 && (
        <ProjectRow className="flex-wrap gap-2 rounded-lg border border-border bg-card px-4 py-2.5" data-testid="epic-member-load-strip">
          <ProjectText className="text-xs font-medium text-muted-foreground">{t('projects.memberLoadLabel')}</ProjectText>
          {load.map((entry) => (
            <Badge key={entry.userId} variant="secondary" className="font-mono text-xs font-normal">
              {`${shortHandle(memberById.get(entry.userId), entry.userId)} · ${entry.points} pts · ${entry.count}`}
            </Badge>
          ))}
        </ProjectRow>
      )}

      <ProjectStack className="overflow-hidden rounded-lg border border-border bg-card">
        <ProjectRow className="flex-wrap justify-between gap-3 border-b border-border bg-muted/35 px-4 py-2.5">
          <ProjectRow className="gap-2">
            <ProjectText className="text-sm font-medium text-foreground">
              {t('projects.ticketsTitle', { count: filteredTickets.length })}
            </ProjectText>
          </ProjectRow>

          <ProjectRow className="flex-wrap gap-2">
            <Select value={roleFilter} onValueChange={(value) => setRoleFilter(value as 'all' | TicketRole)}>
              <SelectTrigger className="h-7 w-32 bg-card text-xs" data-testid="epic-tickets-role-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('projects.allRoles')}</SelectItem>
                {TICKET_ROLES.map((role) => (
                  <SelectItem key={role} value={role}>
                    {t(`projects.discipline.${role}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={readinessFilter} onValueChange={(value) => setReadinessFilter(value as typeof readinessFilter)}>
              <SelectTrigger className="h-7 w-36 bg-card text-xs" data-testid="epic-tickets-readiness-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('projects.ticketsFilter.all')}</SelectItem>
                <SelectItem value="ready">{t('projects.ticketsFilter.ready')}</SelectItem>
                <SelectItem value="unready">{t('projects.ticketsFilter.unready')}</SelectItem>
              </SelectContent>
            </Select>
          </ProjectRow>
        </ProjectRow>

        {vm.tickets.isPending ? (
          <ProjectPane className="p-3">
            <RowsSkeleton rows={4} />
          </ProjectPane>
        ) : vm.tickets.error ? (
          <ProjectPane className="p-3">
            <ErrorView error={vm.tickets.error} retry={() => void vm.tickets.refetch()} />
          </ProjectPane>
        ) : filteredTickets.length === 0 ? (
          <ProjectPane className="p-6">
            <EmptyView title={t('projects.noTicketsTitle')} description={t('projects.noTicketsDescription')} />
          </ProjectPane>
        ) : (
          <ProjectStack>
            {filteredTickets.map((ticket) => {
              const deps = ticket.dependsOn.map((id) => ticketCodeById.get(id) ?? id)
              return (
                <ProjectRow
                  key={ticket.issue.id}
                  onClick={() => onSelectIssue(ticket.issue.id)}
                  data-testid={`epic-ticket-row-${ticket.issue.ticketCode ?? ticket.issue.key}`}
                  className="cursor-pointer flex-wrap justify-between gap-3 border-b border-border/70 px-4 py-2.5 transition-colors duration-150 last:border-b-0 hover:bg-accent/50"
                >
                  <ProjectRow className="min-w-0 flex-1 gap-2.5">
                    <PriorityIcon priority={ticket.issue.priority} />
                    <ProjectText className="w-28 shrink-0 truncate font-mono text-xs text-muted-foreground">
                      {ticket.issue.ticketCode ?? ticket.issue.key}
                    </ProjectText>
                    <StatusIcon status={ticket.issue.status} />
                    <ProjectStack className="min-w-0 flex-1 gap-0.5">
                      <ProjectText className="truncate text-sm font-medium text-foreground">{ticket.issue.title}</ProjectText>
                      {(ticket.details.repo || deps.length > 0) && (
                        <ProjectRow className="flex-wrap gap-2">
                          {ticket.details.repo && (
                            <ProjectText className="font-mono text-xs text-muted-foreground">{ticket.details.repo}</ProjectText>
                          )}
                          {deps.length > 0 && (
                            <ProjectText className="font-mono text-xs text-muted-foreground">{`↳ ${deps.join(', ')}`}</ProjectText>
                          )}
                        </ProjectRow>
                      )}
                    </ProjectStack>
                  </ProjectRow>

                  <ProjectRow className="shrink-0 flex-wrap gap-2" onClick={(event) => event.stopPropagation()}>
                    {ticket.issue.role && (
                      <Badge variant="secondary" className={`text-xs font-normal ${toneChip[roleTone(ticket.issue.role)]}`}>
                        {t(`projects.discipline.${ticket.issue.role}`)}
                      </Badge>
                    )}
                    {ticket.details.size && (
                      <Badge variant="outline" className="font-mono text-xs font-normal">
                        {ticket.details.size}
                      </Badge>
                    )}
                    <ReadinessBadge readiness={ticket.readiness} />
                    <ProjectText className="min-w-16 text-right text-xs text-muted-foreground">
                      {shortHandle(ticket.issue.assigneeEmail, t('projects.unassigned'))}
                    </ProjectText>
                    {isTechLead && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 cursor-pointer text-xs"
                        onClick={() => onEditTicket(ticket)}
                        data-testid={`epic-ticket-edit-${ticket.issue.id}`}
                      >
                        {t('projects.editContractAction')}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground"
                      onClick={() => copyBrief(ticket)}
                      data-testid={`epic-ticket-brief-${ticket.issue.id}`}
                    >
                      <Copy className="size-3" />
                      <ProjectText className="text-xs">
                        {copiedId === ticket.issue.id ? t('common.copied') : t('projects.copyBriefShort')}
                      </ProjectText>
                    </Button>
                  </ProjectRow>
                </ProjectRow>
              )
            })}
          </ProjectStack>
        )}

        {isTechLead && (
          <ProjectStack className="gap-2 border-t border-border bg-muted/20 px-3 py-2.5">
            <ProjectRow className="flex-wrap gap-2">
              <Plus className="size-3.5 shrink-0 text-muted-foreground" />
              <Select value={splitRole} onValueChange={(value) => setSplitRole(value as TicketRole)}>
                <SelectTrigger className="h-7 w-28 bg-card text-xs" data-testid="epic-split-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TICKET_ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      {t(`projects.discipline.${role}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={splitSize} onValueChange={setSplitSize}>
                <SelectTrigger className="h-7 w-24 bg-card text-xs" data-testid="epic-split-size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t('projects.noPoints')}</SelectItem>
                  <SelectItem value="S">S (1)</SelectItem>
                  <SelectItem value="M">M (3)</SelectItem>
                  <SelectItem value="L">L (5)</SelectItem>
                </SelectContent>
              </Select>
              <Input
                value={splitTitle}
                onChange={(event) => setSplitTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    submitSplit()
                  }
                }}
                placeholder={t('projects.quickSplitPlaceholder')}
                className="h-7 min-w-44 flex-1 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-0"
                data-testid="epic-split-title"
              />
              <Button
                size="sm"
                className="h-7 cursor-pointer text-xs"
                disabled={!splitTitle.trim() || vm.createTicketTask.isPending}
                onClick={submitSplit}
                data-testid="epic-split-submit"
              >
                {vm.createTicketTask.isPending ? t('common.saving') : t('projects.splitTicketAction')}
              </Button>
            </ProjectRow>
            {vm.createTicketTask.error && <FieldError>{vm.createTicketTask.error.message}</FieldError>}
          </ProjectStack>
        )}
      </ProjectStack>
    </ProjectStack>
  )
}
