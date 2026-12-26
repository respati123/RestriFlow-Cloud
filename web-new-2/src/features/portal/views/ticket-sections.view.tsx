import { cn } from 'cn'
import { ChevronRight, Link2, ListTodo, Plus, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldDescription, FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { IssueTypeIcon, ProgressRing } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { statusTone, toneChip } from '@/components/ui/tone'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import type { Issue, IssueLink, LinkKind, MemberOption, Ticket } from '../models/portal.model'

const LIST = 'gap-0 divide-y divide-border rounded-lg border border-border bg-card'
const HEADING = 'text-sm/5 font-medium text-foreground'

function Trigger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <CollapsibleTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        className={cn(
          'group h-auto w-full cursor-pointer justify-start gap-2 px-3 py-2 text-left font-normal whitespace-normal',
          className,
        )}
      >
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90" />
        {children}
      </Button>
    </CollapsibleTrigger>
  )
}

function Clause({ label, text }: { label: string; text: string }) {
  return (
    <>
      <ProjectText className="text-muted-foreground">{label}</ProjectText>
      <ProjectText>{text}</ProjectText>
    </>
  )
}

function Scenario({ given, when, then }: { given: string; when: string; then: string[] }) {
  const { t } = useTranslation()
  return (
    <ProjectPane className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2 gap-y-1">
      <Clause label={t('projects.detail.given')} text={given} />
      <Clause label={t('projects.detail.when')} text={when} />
      {then.map((line, index) => (
        <Clause key={line} label={index === 0 ? t('projects.detail.then') : ''} text={line} />
      ))}
    </ProjectPane>
  )
}

// What has to be true for the work to be done: the epic criteria this issue delivers, and the checks written on the ticket.
export function DoneSection({ vm, ticket }: { vm: ProjectsViewModel; ticket: Ticket | undefined }) {
  const { t } = useTranslation()
  const query = vm.selectedIssueCriteria
  const criteria = query.data ?? []
  const checks = ticket?.details.ticketAcs ?? []
  const required = ticket?.details.requiredTests ?? []
  if (!ticket && criteria.length === 0) return null
  const tests = criteria.reduce((total, item) => total + item.testCases.length, 0) + required.length

  return (
    <ProjectStack className="gap-2" data-testid="project-detail-done">
      <ProjectRow className="justify-between gap-2">
        <ProjectText className={HEADING}>{t('projects.detail.done')}</ProjectText>
        <ProjectText className="text-xs/4 text-muted-foreground">
          {`${t('projects.detail.criteriaCount', { count: criteria.length + checks.length })} · ${t('projects.detail.testCount', { count: tests })}`}
        </ProjectText>
      </ProjectRow>
      {query.error && <FieldError>{query.error.message}</FieldError>}
      {query.isLoading && <Skeleton className="h-10 w-full" />}
      {!query.isLoading && criteria.length + checks.length + required.length === 0 && (
        <FieldDescription>{t('projects.detail.doneEmpty')}</FieldDescription>
      )}
      {criteria.length + checks.length > 0 && (
        <ProjectStack className={LIST}>
          {criteria.map((item, index) => (
            <Collapsible key={item.id} defaultOpen={index === 0}>
              <Trigger>
                <ProjectText className="shrink-0 font-mono text-xs/4 text-muted-foreground">{item.code}</ProjectText>
                <ProjectText className={cn('min-w-0 flex-1', item.status === 'struck' && 'text-muted-foreground line-through')}>
                  {item.title}
                </ProjectText>
              </Trigger>
              <CollapsibleContent>
                <ProjectStack className="gap-2 px-3 pb-3 pl-9 text-sm/5">
                  <Scenario given={item.given} when={item.when} then={item.then} />
                  {item.testCases.map((testCase) => (
                    <ProjectText key={testCase.id} className="text-xs/4 text-muted-foreground">
                      {testCase.kind ? `${t(`projects.testCaseKind.${testCase.kind}`)}: ${testCase.title}` : testCase.title}
                    </ProjectText>
                  ))}
                </ProjectStack>
              </CollapsibleContent>
            </Collapsible>
          ))}
          {checks.map((check, index) => (
            <Collapsible key={`${check.given}:${check.when}`} defaultOpen={criteria.length === 0 && index === 0}>
              <Trigger>
                <ProjectText className="min-w-0 flex-1">{t('projects.detail.ticketCheck', { number: index + 1 })}</ProjectText>
              </Trigger>
              <CollapsibleContent>
                <ProjectPane className="px-3 pb-3 pl-9 text-sm/5">
                  <Scenario given={check.given} when={check.when} then={check.then} />
                </ProjectPane>
              </CollapsibleContent>
            </Collapsible>
          ))}
        </ProjectStack>
      )}
      {required.map((test) => (
        <ProjectText key={test.case} className="text-xs/4 text-muted-foreground">
          {test.unhappy ? `${t('projects.testCaseKind.negative')}: ${test.case}` : test.case}
        </ProjectText>
      ))}
    </ProjectStack>
  )
}

export function SubtasksSection({ vm, issue, members }: { vm: ProjectsViewModel; issue: Issue; members: MemberOption[] }) {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const items = (vm.allIssues.data ?? []).filter((item) => item.type === 'subtask' && item.parentId === issue.id)
  if (items.length === 0 && !vm.canAddSubtask) return null
  const done = items.filter((item) => item.status === 'done').length
  const submit = () => {
    const title = draft.trim()
    if (!title || vm.addSubtask.isPending) return
    vm.addSubtask.mutate({ parent: issue, title }, { onSuccess: () => setDraft('') })
  }

  return (
    <ProjectStack className="gap-2" data-testid="project-detail-subtasks">
      <ProjectRow className="justify-between gap-2">
        <ProjectRow className="gap-2">
          <ListTodo className="size-3.5 text-muted-foreground" />
          <ProjectText className={HEADING}>{t('projects.detail.subtasks')}</ProjectText>
          {items.length > 0 && (
            <ProjectRow className="gap-1.5">
              <ProgressRing value={Math.round((done / items.length) * 100)} />
              <ProjectText className="font-mono text-xs/4 text-muted-foreground">{`${done}/${items.length}`}</ProjectText>
            </ProjectRow>
          )}
        </ProjectRow>
        {vm.canAddSubtask && !adding && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setAdding(true)}
            data-testid="project-detail-add-subtask"
          >
            <Plus className="size-3.5" />
            {t('projects.detail.addSubtask')}
          </Button>
        )}
      </ProjectRow>
      {items.length === 0 &&
        !adding &&
        (vm.canAddSubtask ? (
          <Button
            type="button"
            variant="ghost"
            className="h-9 w-full cursor-pointer justify-start gap-2 rounded-lg border border-dashed border-border px-3 text-xs font-normal text-muted-foreground hover:border-ring/50 hover:bg-card hover:text-foreground"
            onClick={() => setAdding(true)}
          >
            <Plus className="size-3.5" />
            {t('projects.detail.subtasksEmpty')}
          </Button>
        ) : (
          <FieldDescription>{t('projects.detail.subtasksEmpty')}</FieldDescription>
        ))}
      {items.length > 0 && (
        <ProjectStack className={LIST}>
          {items.map((item) => {
            const assignee = members.find((member) => member.id === item.assigneeId)?.email ?? item.assigneeEmail
            return (
              <ProjectRow key={item.id} className="gap-2 px-3 py-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto min-w-0 flex-1 cursor-pointer justify-start px-0 py-1 text-left font-normal whitespace-normal"
                  onClick={() => vm.setSelectedIssueId(item.id)}
                >
                  {item.title}
                </Button>
                {assignee && <Avatar name={assignee} size="sm" />}
                {item.status && (
                  <Badge variant="secondary" className={cn('font-normal', toneChip[statusTone(item.status)])}>
                    {t(`projects.status.${item.status}`)}
                  </Badge>
                )}
              </ProjectRow>
            )
          })}
        </ProjectStack>
      )}
      {adding && (
        <ProjectRow className="gap-2 rounded-lg border border-ring/50 bg-card p-1.5">
          <Input
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                submit()
              } else if (event.key === 'Escape') {
                setAdding(false)
              }
            }}
            placeholder={t('projects.detail.subtaskPlaceholder')}
            aria-label={t('projects.detail.addSubtask')}
            className="h-7 border-0 bg-transparent px-2 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
            data-testid="project-detail-subtask-input"
          />
          <Button size="sm" className="h-7 cursor-pointer text-xs" disabled={!draft.trim() || vm.addSubtask.isPending} onClick={submit}>
            {t('projects.detail.add')}
          </Button>
          <Button size="sm" variant="ghost" className="h-7 cursor-pointer px-2 text-xs" onClick={() => setAdding(false)}>
            {t('common.cancel')}
          </Button>
        </ProjectRow>
      )}
      {vm.addSubtask.error && <FieldError>{vm.addSubtask.error.message}</FieldError>}
    </ProjectStack>
  )
}

function RelatedRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ProjectRow className="min-h-10 gap-2 px-3 py-1">
      <ProjectText className="w-20 shrink-0 text-xs/4 text-muted-foreground">{label}</ProjectText>
      {children}
    </ProjectRow>
  )
}

function RelatedLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button
      type="button"
      variant="link"
      className="h-auto min-w-0 flex-1 cursor-pointer justify-start px-0 py-1 text-left font-normal whitespace-normal"
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

const LINKABLE_TYPES = ['task', 'subtask', 'bug'] as const

// Everything the work depends on or touches, in one list.
export function RelatedSection({ vm, issue, parentEpic }: { vm: ProjectsViewModel; issue: Issue; parentEpic: Issue | null }) {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const [target, setTarget] = useState('')
  const [kind, setKind] = useState<LinkKind>('relates')
  const contract = parentEpic ? vm.parentEpicDocuments.data?.documents.find((item) => item.kind === 'contract') : undefined
  const designs = parentEpic ? (vm.parentEpicUiDesigns.data?.designs ?? []) : []
  const flows = vm.selectedTicketFlows.data ?? []
  const links = vm.selectedIssueLinks.data ?? []
  const rows = (contract ? 1 : 0) + designs.length + flows.length + links.length
  if (rows === 0 && !vm.canLinkSelected) return null

  const candidates = (vm.allIssues.data ?? []).filter(
    (item) =>
      item.id !== issue.id &&
      (item.type === 'task' || item.type === 'subtask' || item.type === 'bug') &&
      !(kind === 'blocks' && item.type === 'task' && !vm.isPm) &&
      !links.some((link) => link.issueId === item.id && link.kind === kind && link.direction === 'out'),
  )
  const selectedTarget = candidates.some((item) => item.id === target) ? target : ''

  const close = () => vm.setSelectedIssueId(null)
  const submit = () => {
    if (!selectedTarget || vm.addIssueLink.isPending) return
    vm.addIssueLink.mutate(
      { ref: issue.id, toId: selectedTarget, kind },
      {
        onSuccess: () => {
          setTarget('')
          setAdding(false)
        },
      },
    )
  }
  const relation = (link: IssueLink) => t(`projects.detail.relation.${link.kind}_${link.direction}`)
  const statusOf = (id: string) => vm.allIssues.data?.find((item) => item.id === id)?.status
  const error = vm.addIssueLink.error ?? vm.removeIssueLink.error ?? vm.selectedIssueLinks.error ?? vm.selectedTicketFlows.error

  return (
    <ProjectStack className="gap-2" data-testid="project-detail-related">
      <ProjectRow className="justify-between gap-2">
        <ProjectRow className="gap-2">
          <Link2 className="size-3.5 text-muted-foreground" />
          <ProjectText className={HEADING}>{t('projects.detail.related')}</ProjectText>
          {rows > 0 && (
            <Badge variant="secondary" className="font-mono text-xs font-normal">
              {rows}
            </Badge>
          )}
        </ProjectRow>
        {vm.canLinkSelected && !adding && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setAdding(true)}
            data-testid="project-detail-add-link"
          >
            <Plus className="size-3.5" />
            {t('projects.detail.addLink')}
          </Button>
        )}
      </ProjectRow>
      {rows === 0 && !adding && <FieldDescription>{t('projects.detail.relatedEmpty')}</FieldDescription>}
      {rows > 0 && (
        <ProjectStack className={LIST}>
          {contract && parentEpic && (
            <RelatedRow label={t('projects.docKind.contract')}>
              <RelatedLink
                onClick={() => {
                  close()
                  vm.openEpicWorkspace(parentEpic.id, 'contract')
                }}
              >
                {`${contract.title} v${contract.version}`}
              </RelatedLink>
              <Badge variant="secondary" className={cn('font-normal', toneChip[contract.status === 'approved' ? 'green' : 'slate'])}>
                {t(`projects.docStatus.${contract.status}`)}
              </Badge>
            </RelatedRow>
          )}
          {designs.map((design) => (
            <RelatedRow key={design.id} label={t('projects.detail.uiDesign')}>
              <RelatedLink onClick={() => window.open(design.url, '_blank', 'noopener,noreferrer')}>{design.title}</RelatedLink>
            </RelatedRow>
          ))}
          {flows.map((flow) => (
            <RelatedRow key={flow.id} label={t('projects.detail.flow')}>
              <RelatedLink
                onClick={() => {
                  close()
                  vm.selectProductFlow(flow.id)
                  vm.setSubTab('productFlow')
                }}
              >
                {flow.name}
              </RelatedLink>
            </RelatedRow>
          ))}
          {links.map((link) => {
            const status = statusOf(link.issueId)
            return (
              <RelatedRow key={link.id} label={relation(link)}>
                <RelatedLink onClick={() => vm.setSelectedIssueId(link.issueId)}>{`${link.issueKey} ${link.issueTitle}`}</RelatedLink>
                {status && (
                  <Badge variant="secondary" className={cn('font-normal', toneChip[statusTone(status)])}>
                    {t(`projects.status.${status}`)}
                  </Badge>
                )}
                {vm.canLinkSelected && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 shrink-0 cursor-pointer text-muted-foreground"
                    aria-label={t('projects.detail.removeLink', { key: link.issueKey })}
                    onClick={() => vm.removeIssueLink.mutate({ ref: issue.id, linkId: link.id })}
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </RelatedRow>
            )
          })}
        </ProjectStack>
      )}
      {adding && (
        <ProjectRow className="flex-wrap gap-2 rounded-lg border border-ring/50 bg-card p-2">
          <Select value={kind} onValueChange={(value) => setKind(value as LinkKind)}>
            <SelectTrigger className="w-36" aria-label={t('projects.detail.relationLabel')} data-testid="project-detail-link-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="relates">{t('projects.detail.relation.relates_out')}</SelectItem>
              <SelectItem value="blocks">{t('projects.detail.relation.blocks_out')}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={selectedTarget} onValueChange={setTarget} disabled={candidates.length === 0}>
            <SelectTrigger
              aria-label={t('projects.detail.linkTarget')}
              className="min-w-0 basis-full sm:flex-1 sm:basis-0"
              data-testid="project-detail-link-input"
            >
              <SelectValue
                placeholder={candidates.length === 0 ? t('projects.detail.noLinkCandidates') : t('projects.detail.linkPlaceholder')}
              />
            </SelectTrigger>
            <SelectContent>
              {LINKABLE_TYPES.map((type) => {
                const items = candidates.filter((item) => item.type === type)
                if (items.length === 0) return null
                return (
                  <SelectGroup key={type}>
                    <SelectLabel>{t(`projects.type.${type}`)}</SelectLabel>
                    {items.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        <ProjectRow className="min-w-0 gap-2">
                          <IssueTypeIcon type={item.type} />
                          <ProjectText className="shrink-0 font-mono text-xs text-muted-foreground">
                            {item.ticketCode ?? item.key}
                          </ProjectText>
                          <ProjectText className="truncate">{item.title}</ProjectText>
                        </ProjectRow>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )
              })}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            className="cursor-pointer"
            disabled={!selectedTarget || vm.addIssueLink.isPending}
            onClick={submit}
            data-testid="project-detail-link-save"
          >
            {t('projects.detail.add')}
          </Button>
          <Button size="sm" variant="ghost" className="cursor-pointer" onClick={() => setAdding(false)}>
            {t('common.cancel')}
          </Button>
        </ProjectRow>
      )}
      {error && <FieldError>{error.message}</FieldError>}
    </ProjectStack>
  )
}
