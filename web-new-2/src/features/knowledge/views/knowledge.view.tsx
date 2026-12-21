import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CodeBlock } from '@/components/ui/code-block'
import { FieldDescription, FieldError } from '@/components/ui/field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Skeleton } from '@/components/ui/skeleton'
import { KnowledgeEditor } from '../components/knowledge-editor'
import { KnowledgeReader } from '../components/knowledge-reader'
import { canWriteAny, emptyDraft, KNOWLEDGE_CATEGORIES, type KnowledgeDraft } from '../knowledge.model'
import { useKnowledgeIndex, useKnowledgeList } from '../knowledge.queries'

type Selection = { kind: 'page'; slug: string } | { kind: 'edit'; slug: string | null; draft: KnowledgeDraft } | { kind: 'index' }

function IndexPreview({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation()
  const index = useKnowledgeIndex(workspaceId)
  if (index.error) return <FieldError role="alert">{index.error.message}</FieldError>
  if (index.data === undefined) return <Skeleton className="h-64 w-full" />
  return (
    <ProjectStack className="gap-3" data-testid="knowledge-index-preview">
      <FieldDescription>{t('knowledge.indexHint')}</FieldDescription>
      <CodeBlock code={index.data} language="markdown" copyLabel={t('knowledge.copy')} copiedLabel={t('knowledge.copied')} />
    </ProjectStack>
  )
}

// The knowledge every agent of the workspace works from: the pages on the left, one of them on the right.
export function KnowledgeView({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation()
  const list = useKnowledgeList(workspaceId)
  const [picked, setPicked] = useState<Selection>()
  const pages = list.data?.pages ?? []
  const rights = list.data?.canWrite ?? { all: false, areas: [] }
  const selected: Selection | undefined = picked ?? (pages[0] ? { kind: 'page', slug: pages[0].slug } : undefined)
  const openSlug = selected && selected.kind !== 'index' ? selected.slug : null
  const item = (active: boolean) =>
    `h-auto w-full justify-start whitespace-normal py-2 text-left ${active ? 'bg-selected text-selected-foreground' : ''}`

  return (
    <ProjectStack className="gap-4">
      <ProjectRow className="flex-wrap items-center justify-end gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setPicked({ kind: 'index' })} data-testid="knowledge-index">
          {t('knowledge.previewIndex')}
        </Button>
        {canWriteAny(rights) && (
          <Button
            type="button"
            size="sm"
            onClick={() => setPicked({ kind: 'edit', slug: null, draft: emptyDraft(rights) })}
            data-testid="knowledge-new"
          >
            {t('knowledge.newPage')}
          </Button>
        )}
      </ProjectRow>
      <ProjectStack className="gap-4 lg:flex-row lg:items-start">
        <Card className="lg:w-72 lg:shrink-0">
          <CardContent>
            <ProjectStack role="navigation" aria-label={t('knowledge.pages')} className="gap-3">
              {list.isPending && <Skeleton className="h-40 w-full" />}
              {list.error && <FieldError role="alert">{list.error.message}</FieldError>}
              {list.data && pages.length === 0 && <FieldDescription>{t('knowledge.empty')}</FieldDescription>}
              {KNOWLEDGE_CATEGORIES.map((category) => {
                const inCategory = pages.filter((page) => page.category === category)
                if (inCategory.length === 0) return null
                return (
                  <ProjectStack key={category} className="gap-1">
                    <ProjectText className="text-xs/4 font-medium text-muted-foreground">
                      {t(`knowledge.categories.${category}`)}
                    </ProjectText>
                    {inCategory.map((page) => (
                      <Button
                        key={page.slug}
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-current={openSlug === page.slug ? 'page' : undefined}
                        className={item(openSlug === page.slug)}
                        onClick={() => setPicked({ kind: 'page', slug: page.slug })}
                        data-testid={`knowledge-item-${page.slug}`}
                      >
                        {page.title}
                      </Button>
                    ))}
                  </ProjectStack>
                )
              })}
            </ProjectStack>
          </CardContent>
        </Card>
        <Card className="min-w-0 flex-1">
          <CardContent>
            {selected?.kind === 'index' && <IndexPreview workspaceId={workspaceId} />}
            {selected?.kind === 'page' && (
              <KnowledgeReader
                key={selected.slug}
                workspaceId={workspaceId}
                slug={selected.slug}
                rights={rights}
                onEdit={(page) =>
                  setPicked({
                    kind: 'edit',
                    slug: page.slug,
                    draft: {
                      title: page.title,
                      summary: page.summary,
                      category: page.category,
                      area: page.area,
                      body: page.body,
                      expectedVersion: page.version,
                    },
                  })
                }
                onDeleted={() => setPicked(undefined)}
              />
            )}
            {selected?.kind === 'edit' && (
              <KnowledgeEditor
                key={selected.slug ?? ''}
                workspaceId={workspaceId}
                slug={selected.slug}
                initial={selected.draft}
                rights={rights}
                takenSlugs={pages.map((page) => page.slug)}
                onSaved={(slug) => setPicked({ kind: 'page', slug })}
                onCancel={() => setPicked(selected.slug ? { kind: 'page', slug: selected.slug } : undefined)}
              />
            )}
            {list.data && !selected && <FieldDescription>{t('knowledge.emptyHint')}</FieldDescription>}
          </CardContent>
        </Card>
      </ProjectStack>
    </ProjectStack>
  )
}
