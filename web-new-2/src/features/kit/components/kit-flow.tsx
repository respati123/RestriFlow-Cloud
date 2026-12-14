import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import type { KitItem, KitStep } from '../kit.model'

// One workflow as its steps run, top to bottom: one line per step, with when it runs and its note behind the line.
// A gate step waits for the person before the agent goes on.
export function KitFlow({ workflow }: { workflow: KitItem }) {
  const { t } = useTranslation()
  return (
    <ProjectStack data-testid={`kit-flow-${workflow.name}`} className="gap-3 rounded-md border border-border p-4">
      <ProjectStack className="gap-0.5">
        <FieldTitle className="font-mono text-sm font-medium break-all">/{workflow.name}</FieldTitle>
        <FieldDescription className="text-xs/4">{workflow.description}</FieldDescription>
        {workflow.uses.length > 0 && (
          <FieldDescription className="text-xs/4">{t('kit.workflows.uses', { skills: workflow.uses.join(', ') })}</FieldDescription>
        )}
      </ProjectStack>
      <ProjectStack role="list" className="border-t border-border">
        {workflow.steps.map((step, index) => (
          <FlowStep key={step.title} step={step} index={index} />
        ))}
      </ProjectStack>
    </ProjectStack>
  )
}

function FlowStep({ step, index }: { step: KitStep; index: number }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const expandable = Boolean(step.skill || step.when || step.note || step.gate)
  const line = (
    <>
      <ProjectText className="w-5 shrink-0 text-right text-xs/4 tabular-nums text-muted-foreground">{index + 1}</ProjectText>
      <ProjectText className="min-w-0 flex-1 text-left text-sm/5">{step.title}</ProjectText>
      {step.skill && <ProjectText className="hidden font-mono text-xs/4 text-muted-foreground sm:inline">{step.skill}</ProjectText>}
      {step.gate && (
        <Badge variant="outline" className="shrink-0 text-xs font-normal">
          {t('kit.steps.gateLabel')}
        </Badge>
      )}
    </>
  )

  if (!expandable) {
    return (
      <ProjectRow role="listitem" className="gap-3 border-b border-border py-2 last:border-b-0">
        {line}
      </ProjectRow>
    )
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} role="listitem" className="border-b border-border last:border-b-0">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="h-auto w-full justify-start gap-3 rounded-none px-0 py-2 font-normal">
          {line}
          <ChevronRight
            aria-hidden="true"
            className={`size-4 shrink-0 text-muted-foreground transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
        <ProjectStack className="gap-1 pb-3 pl-8 text-sm/5">
          {step.skill && <ProjectText className="font-mono text-xs/4 sm:hidden">{step.skill}</ProjectText>}
          {step.when && <FieldDescription className="text-xs/4">{t('kit.steps.when', { when: step.when })}</FieldDescription>}
          {step.note && <FieldDescription className="text-xs/4">{step.note}</FieldDescription>}
          {step.gate && <FieldDescription className="text-xs/4 text-warning">{t('kit.steps.gate')}</FieldDescription>}
        </ProjectStack>
      </CollapsibleContent>
    </Collapsible>
  )
}
