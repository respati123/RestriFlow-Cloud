import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import type { EpicWorkspaceViewModel } from '../hooks/use-epic-workspace.viewmodel'
import {
  type AcceptanceCriterion,
  type EpicTicket,
  type RequiredTest,
  TICKET_ROLES,
  type TicketCheck,
  type TicketRole,
  type TicketSize,
} from '../models/portal.model'
import { ReadinessBadge } from './epic-tickets.view'

export function TicketContractDialog({
  open,
  onOpenChange,
  ticket,
  allTickets,
  epicCriteria,
  vm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ticket: EpicTicket | null
  allTickets: EpicTicket[]
  epicCriteria: AcceptanceCriterion[]
  vm: EpicWorkspaceViewModel
}) {
  return (
    <Dialog
      open={open && !!ticket}
      onOpenChange={(next) => {
        if (!next) vm.saveTicket.reset()
        onOpenChange(next)
      }}
    >
      {open && ticket && (
        <TicketContractDialogContent
          key={ticket.issue.id}
          ticket={ticket}
          allTickets={allTickets}
          epicCriteria={epicCriteria}
          vm={vm}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  )
}

function TicketContractDialogContent({
  ticket,
  allTickets,
  epicCriteria,
  vm,
  onClose,
}: {
  ticket: EpicTicket
  allTickets: EpicTicket[]
  epicCriteria: AcceptanceCriterion[]
  vm: EpicWorkspaceViewModel
  onClose: () => void
}) {
  const { t } = useTranslation()
  const d = ticket.details
  const [role, setRole] = useState<TicketRole>(() => (ticket.issue.role as TicketRole) || 'backend')
  const [size, setSize] = useState<string>(() => d.size ?? 'none')
  const [repo, setRepo] = useState(() => d.repo)
  const [usesApi, setUsesApi] = useState(() => d.usesApi)
  const [goal, setGoal] = useState(() => d.goal)
  const [scope, setScope] = useState(() => d.scope)
  const [outOfScope, setOutOfScope] = useState(() => d.outOfScope)
  const [designNotes, setDesignNotes] = useState(() => d.designNotes)
  const [codeFollow, setCodeFollow] = useState(() => d.codeFollow)
  const [codeTouch, setCodeTouch] = useState(() => d.codeTouch)
  const [skillsText, setSkillsText] = useState(() => d.skills.join(', '))
  const [openQuestions, setOpenQuestions] = useState(() => d.openQuestions)
  const [checksText, setChecksText] = useState(() => d.ticketAcs.map((c) => `${c.given} | ${c.when} | ${c.then.join('; ')}`).join('\n'))
  const [tests, setTests] = useState<RequiredTest[]>(() => d.requiredTests)
  const [newTestCase, setNewTestCase] = useState('')
  const [newTestUnhappy, setNewTestUnhappy] = useState(false)
  const [selectedCriteria, setSelectedCriteria] = useState<number[]>(() =>
    epicCriteria.filter((ac) => ac.issues.some((item) => item.id === ticket.issue.id)).map((ac) => ac.number),
  )
  const [selectedDeps, setSelectedDeps] = useState<string[]>(() => ticket.dependsOn)

  const parseChecks = (): TicketCheck[] =>
    checksText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split('|').map((part) => part.trim())
        return {
          given: parts[0] || line,
          when: parts[1] || 'action runs',
          // biome-ignore lint/suspicious/noThenProperty: then is the Given/When/Then field of the ticket contract the API stores
          then: (parts[2] || 'expected outcome')
            .split(';')
            .map((item) => item.trim())
            .filter(Boolean),
        }
      })

  const submit = () => {
    const skills = skillsText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
    vm.saveTicket.mutate(
      {
        ref: ticket.issue.id,
        ticketPatch: {
          role,
          size: size === 'none' ? null : (size as TicketSize),
          repo: repo.trim(),
          usesApi,
          goal: goal.trim(),
          scope: scope.trim(),
          outOfScope: outOfScope.trim(),
          designNotes: designNotes.trim(),
          codeFollow: codeFollow.trim(),
          codeTouch: codeTouch.trim(),
          skills,
          openQuestions: openQuestions.trim(),
          ticketAcs: parseChecks(),
          requiredTests: tests,
        },
        criteriaNumbers: selectedCriteria,
        dependencyRefs: selectedDeps,
      },
      { onSuccess: onClose },
    )
  }

  const toggleCriterion = (num: number, checked: boolean) => {
    setSelectedCriteria((prev) => (checked ? [...new Set([...prev, num])] : prev.filter((item) => item !== num)))
  }

  const toggleDep = (id: string, checked: boolean) => {
    setSelectedDeps((prev) => (checked ? [...new Set([...prev, id])] : prev.filter((item) => item !== id)))
  }

  const otherTickets = allTickets.filter((item) => item.issue.id !== ticket.issue.id)

  return (
    <DialogContent className="sm:max-w-2xl" data-testid="ticket-contract-dialog">
      {ticket && (
        <>
          <DialogHeader>
            <FieldGroup className="flex-row items-center gap-2">
              <DialogTitle>{`${ticket.issue.ticketCode ?? ticket.issue.key} · ${t('projects.ticketContractTitle')}`}</DialogTitle>
              <ReadinessBadge readiness={ticket.readiness} />
            </FieldGroup>
            <DialogDescription>{ticket.issue.title}</DialogDescription>
          </DialogHeader>

          <ScrollArea viewportClassName="max-h-[68vh] pr-3">
            <FieldGroup className="gap-4 pb-2">
              <FieldGroup className="grid grid-cols-3 gap-3">
                <Field>
                  <FieldLabel>{t('projects.ticketRoleLabel')}</FieldLabel>
                  <Select value={role} onValueChange={(value) => setRole(value as TicketRole)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TICKET_ROLES.map((item) => (
                        <SelectItem key={item} value={item}>
                          {t(`projects.discipline.${item}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel>{t('projects.sizeLabel')}</FieldLabel>
                  <Select value={size} onValueChange={setSize}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('projects.noPoints')}</SelectItem>
                      <SelectItem value="S">S (1 pt)</SelectItem>
                      <SelectItem value="M">M (3 pts)</SelectItem>
                      <SelectItem value="L">L (5 pts)</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel>{t('projects.repoLabel')}</FieldLabel>
                  <Input value={repo} onChange={(event) => setRepo(event.target.value)} placeholder="cloud/server" />
                </Field>
              </FieldGroup>

              <Field orientation="horizontal" className="items-center gap-2">
                <Checkbox checked={usesApi} onCheckedChange={(checked) => setUsesApi(checked === true)} />
                <FieldDescription className="text-xs text-foreground">{t('projects.usesApiLabel')}</FieldDescription>
              </Field>

              <Field>
                <FieldLabel>{t('projects.goalLabel')}</FieldLabel>
                <Textarea value={goal} onChange={(event) => setGoal(event.target.value)} rows={2} />
              </Field>
              <Field>
                <FieldLabel>{t('projects.scopeLabel')}</FieldLabel>
                <Textarea value={scope} onChange={(event) => setScope(event.target.value)} rows={2} />
              </Field>
              <Field>
                <FieldLabel>{t('projects.outOfScopeLabel')}</FieldLabel>
                <Textarea value={outOfScope} onChange={(event) => setOutOfScope(event.target.value)} rows={2} />
              </Field>
              <Field>
                <FieldLabel>{t('projects.designNotesLabel')}</FieldLabel>
                <Textarea value={designNotes} onChange={(event) => setDesignNotes(event.target.value)} rows={2} />
              </Field>

              <FieldGroup className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel>{t('projects.codeFollowLabel')}</FieldLabel>
                  <Input value={codeFollow} onChange={(event) => setCodeFollow(event.target.value)} />
                </Field>
                <Field>
                  <FieldLabel>{t('projects.codeTouchLabel')}</FieldLabel>
                  <Input value={codeTouch} onChange={(event) => setCodeTouch(event.target.value)} />
                </Field>
              </FieldGroup>

              <FieldGroup className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel>{t('projects.skillsLabel')}</FieldLabel>
                  <Input value={skillsText} onChange={(event) => setSkillsText(event.target.value)} placeholder="typescript, bun" />
                </Field>
                <Field>
                  <FieldLabel>{t('projects.openQuestionsLabel')}</FieldLabel>
                  <Input value={openQuestions} onChange={(event) => setOpenQuestions(event.target.value)} />
                </Field>
              </FieldGroup>

              <Field>
                <FieldLabel>{t('projects.ticketChecksLabel')}</FieldLabel>
                <Textarea
                  value={checksText}
                  onChange={(event) => setChecksText(event.target.value)}
                  placeholder="Given ... | When ... | Then ..."
                  rows={2}
                />
              </Field>

              <Separator />

              <FieldGroup className="gap-2">
                <FieldTitle className="text-sm">{t('projects.requiredTestsLabel')}</FieldTitle>
                {tests.map((item, idx) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed list of items in order
                  <Field key={`${item.case}-${idx}`} orientation="horizontal" className="items-center justify-between gap-2">
                    <FieldDescription className="text-xs text-foreground">
                      {`[${item.unhappy ? 'unhappy' : 'happy'}] ${item.case}`}
                    </FieldDescription>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="cursor-pointer"
                      onClick={() => setTests(tests.filter((_, i) => i !== idx))}
                    >
                      {t('common.remove')}
                    </Button>
                  </Field>
                ))}
                <FieldGroup className="flex-row items-center gap-2">
                  <Input
                    value={newTestCase}
                    onChange={(event) => setNewTestCase(event.target.value)}
                    placeholder={t('projects.addTestPlaceholder')}
                  />
                  <Field orientation="horizontal" className="w-auto shrink-0 items-center gap-1.5">
                    <Checkbox checked={newTestUnhappy} onCheckedChange={(checked) => setNewTestUnhappy(checked === true)} />
                    <FieldDescription className="text-xs text-foreground">{t('projects.unhappyLabel')}</FieldDescription>
                  </Field>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 cursor-pointer"
                    disabled={!newTestCase.trim()}
                    onClick={() => {
                      if (!newTestCase.trim()) return
                      setTests([...tests, { case: newTestCase.trim(), unhappy: newTestUnhappy }])
                      setNewTestCase('')
                      setNewTestUnhappy(false)
                    }}
                  >
                    {t('projects.addChecklistItem')}
                  </Button>
                </FieldGroup>
              </FieldGroup>

              {epicCriteria.length > 0 && (
                <>
                  <Separator />
                  <FieldGroup className="gap-2">
                    <FieldTitle className="text-sm">{t('projects.deliversCriteriaLabel')}</FieldTitle>
                    {epicCriteria
                      .filter((ac) => ac.status === 'active')
                      .map((ac) => (
                        <Field key={ac.id} orientation="horizontal" className="items-center gap-2">
                          <Checkbox
                            checked={selectedCriteria.includes(ac.number)}
                            onCheckedChange={(checked) => toggleCriterion(ac.number, checked === true)}
                          />
                          <FieldDescription className="text-xs text-foreground">{`${ac.code} · ${ac.title}`}</FieldDescription>
                        </Field>
                      ))}
                  </FieldGroup>
                </>
              )}

              {otherTickets.length > 0 && (
                <>
                  <Separator />
                  <FieldGroup className="gap-2">
                    <FieldTitle className="text-sm">{t('projects.dependsOnLabel')}</FieldTitle>
                    {otherTickets.map((other) => (
                      <Field key={other.issue.id} orientation="horizontal" className="items-center gap-2">
                        <Checkbox
                          checked={selectedDeps.includes(other.issue.id)}
                          onCheckedChange={(checked) => toggleDep(other.issue.id, checked === true)}
                        />
                        <FieldDescription className="text-xs text-foreground">
                          {`${other.issue.ticketCode ?? other.issue.key} · ${other.issue.title}`}
                        </FieldDescription>
                      </Field>
                    ))}
                  </FieldGroup>
                </>
              )}

              {vm.saveTicket.error && <FieldError>{vm.saveTicket.error.message}</FieldError>}
            </FieldGroup>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" className="cursor-pointer" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button className="cursor-pointer" disabled={vm.saveTicket.isPending} onClick={submit} data-testid="ticket-contract-save">
              {vm.saveTicket.isPending ? t('common.saving') : t('projects.saveChanges')}
            </Button>
          </DialogFooter>
        </>
      )}
    </DialogContent>
  )
}
