import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  KNOWLEDGE_AREAS,
  KNOWLEDGE_CATEGORIES,
  type KnowledgeArea,
  type KnowledgeCategory,
  type KnowledgeDraft,
  type KnowledgeRights,
  slugOf,
} from '../knowledge.model'
import { useSaveKnowledge } from '../knowledge.queries'

const NO_AREA = 'none'

// slug is null for a new page. takenSlugs stops a new page from being aimed at an existing one.
export function KnowledgeEditor({
  workspaceId,
  slug,
  initial,
  rights,
  takenSlugs,
  onSaved,
  onCancel,
}: {
  workspaceId: string
  slug: string | null
  initial: KnowledgeDraft
  rights: KnowledgeRights
  takenSlugs: string[]
  onSaved: (slug: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(initial)
  const [typedSlug, setTypedSlug] = useState('')
  const save = useSaveKnowledge(workspaceId)
  const target = slug ?? (typedSlug || slugOf(draft.title))
  const taken = slug === null && takenSlugs.includes(target)
  const complete = draft.title.trim() !== '' && draft.summary.trim() !== '' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(target)
  const set = (patch: Partial<KnowledgeDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const areas = rights.all ? KNOWLEDGE_AREAS : rights.areas

  const submit = () => save.mutate({ slug: target, draft }, { onSuccess: (page) => onSaved(page.slug) })

  return (
    <ProjectStack className="gap-4" data-testid="knowledge-editor">
      <Field>
        <FieldLabel htmlFor="knowledge-title">{t('knowledge.title')}</FieldLabel>
        <Input id="knowledge-title" required maxLength={180} value={draft.title} onChange={(event) => set({ title: event.target.value })} />
      </Field>
      {slug === null && (
        <Field data-invalid={taken}>
          <FieldLabel htmlFor="knowledge-slug">{t('knowledge.slug')}</FieldLabel>
          <Input
            id="knowledge-slug"
            maxLength={80}
            placeholder={slugOf(draft.title)}
            value={typedSlug || slugOf(draft.title)}
            onChange={(event) => setTypedSlug(event.target.value)}
            aria-invalid={taken}
          />
          {taken ? <FieldError>{t('knowledge.slugTaken')}</FieldError> : <FieldDescription>{t('knowledge.slugHint')}</FieldDescription>}
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor="knowledge-summary">{t('knowledge.summary')}</FieldLabel>
        <Input
          id="knowledge-summary"
          required
          maxLength={300}
          value={draft.summary}
          onChange={(event) => set({ summary: event.target.value })}
        />
        <FieldDescription>{t('knowledge.summaryHint')}</FieldDescription>
      </Field>
      <ProjectRow className="flex-wrap gap-4">
        <Field className="w-52">
          <FieldLabel htmlFor="knowledge-category">{t('knowledge.category')}</FieldLabel>
          <Select
            value={draft.category}
            disabled={!rights.all}
            onValueChange={(value) => set({ category: value as KnowledgeCategory, area: value === 'architecture' ? draft.area : null })}
          >
            <SelectTrigger id="knowledge-category" data-testid="knowledge-category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KNOWLEDGE_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {t(`knowledge.categories.${category}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {draft.category === 'architecture' && (
          <Field className="w-52">
            <FieldLabel htmlFor="knowledge-area">{t('knowledge.area')}</FieldLabel>
            <Select
              value={draft.area ?? NO_AREA}
              onValueChange={(value) => set({ area: value === NO_AREA ? null : (value as KnowledgeArea) })}
            >
              <SelectTrigger id="knowledge-area" data-testid="knowledge-area">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {rights.all && <SelectItem value={NO_AREA}>{t('knowledge.wholeSystem')}</SelectItem>}
                {areas.map((area) => (
                  <SelectItem key={area} value={area}>
                    {t(`knowledge.areas.${area}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      </ProjectRow>
      <Field>
        <FieldLabel htmlFor="knowledge-body">{t('knowledge.body')}</FieldLabel>
        <Textarea
          id="knowledge-body"
          className="min-h-80 font-mono"
          maxLength={50000}
          value={draft.body}
          onChange={(event) => set({ body: event.target.value })}
        />
        <FieldDescription>{t('knowledge.bodyHint')}</FieldDescription>
      </Field>
      {save.error && <FieldError role="alert">{save.error.message}</FieldError>}
      <ProjectRow className="gap-2">
        <Button type="button" size="sm" disabled={save.isPending || taken || !complete} onClick={submit} data-testid="knowledge-save">
          {t('knowledge.publish')}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          {t('knowledge.cancel')}
        </Button>
      </ProjectRow>
    </ProjectStack>
  )
}
