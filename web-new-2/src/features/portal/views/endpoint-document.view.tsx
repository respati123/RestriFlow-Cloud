import { useQuery } from '@tanstack/react-query'
import { Check, Copy, FileText, GitBranch, Layers } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CodeBlock } from '@/components/ui/code-block'
import { FieldDescription, FieldGroup, FieldTitle } from '@/components/ui/field'
import { MarkdownPreview } from '@/components/ui/markdown-preview'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { issueTypeTone, toneChip } from '@/components/ui/tone'
import { portalKeys } from '../hooks/portal.keys'
import type { ApiNode, RequestBacklinks, RequestBodyField, ResponseExample } from '../models/portal.model'
import { portalService } from '../services/portal.service'
import { isSensitiveName, MASKED_VALUE, redactText, shownValue } from '../utils/documentation-redaction'
import { buildProjectUrlSearch, readProjectUrlState } from '../utils/project-url.utils'
import {
  authenticationLabel,
  requestBodyMode,
  requestBodyModeLabel,
  responseStatusBadgeClass,
  visibleKeyValueRows,
} from '../utils/request-documentation.utils'
import { buildRequestSnippet, type SnippetLanguage } from '../utils/request-snippets'
import { EmptyView } from './state.view'

function methodPillClass(method?: string): string {
  switch (method?.toUpperCase()) {
    case 'GET':
      return 'border-success/25 bg-success/10 text-success'
    case 'POST':
      return 'border-info/25 bg-info/10 text-info'
    case 'PUT':
    case 'PATCH':
      return 'border-warning/25 bg-warning/10 text-warning'
    case 'DELETE':
      return 'border-destructive/25 bg-destructive/10 text-destructive'
    default:
      return 'border-border bg-secondary text-secondary-foreground'
  }
}

function codeLanguageFor(modeOrMedia?: string): string {
  const value = modeOrMedia?.trim().toLowerCase() ?? ''
  if (value.includes('json')) return 'json'
  if (value.includes('graphql')) return 'graphql'
  if (value.includes('xml')) return 'xml'
  if (value.includes('html')) return 'html'
  return value || 'text'
}

export function EndpointDocumentView({
  request,
  workspaceId,
  isPreview = false,
  onOpenProjectLink,
}: {
  request: ApiNode
  workspaceId?: string
  isPreview?: boolean
  onOpenProjectLink?: (search: string) => void
}) {
  const { t } = useTranslation()
  const responses = request.responses ?? []
  const pathParams = visibleKeyValueRows(request.pathParams)
  const queryParams = visibleKeyValueRows(request.params, true)
  const headers = visibleKeyValueRows(request.headers, true)
  const bodyMode = requestBodyMode(request)
  const auth = request.auth ?? { type: 'none' as const }

  const [selectedResponseIdx, setSelectedResponseIdx] = useState(0)
  const [snippetLang, setSnippetLang] = useState<SnippetLanguage>('curl')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const backlinksQuery = useQuery({
    queryKey: portalKeys.requestBacklinks(workspaceId ?? '', request.id),
    queryFn: () => portalService.requestBacklinks(workspaceId ?? '', request.id),
    enabled: Boolean(!isPreview && workspaceId && request.id),
    staleTime: 30000,
  })
  const backlinks = backlinksQuery.data
  const backlinkEpics = Array.isArray(backlinks?.epics) ? backlinks.epics : []
  const backlinkStories = Array.isArray(backlinks?.stories) ? backlinks.stories : []
  const backlinkFlows = Array.isArray(backlinks?.flows) ? backlinks.flows : []
  const backlinksCount = backlinkEpics.length + backlinkStories.length + backlinkFlows.length

  const copyText = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value)
    setCopiedKey(key)
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500)
  }

  const activeResponse: ResponseExample | undefined = responses[selectedResponseIdx] ?? responses[0]
  const displayUrl = redactText(request.url ?? t('endpoint.noUrl'))
  const snippetCode = useMemo(() => buildRequestSnippet(request, snippetLang), [request, snippetLang])

  return (
    <Card key={request.id} data-testid="collection-detail-container" className="w-full min-w-0 gap-5 rounded-lg p-6 shadow-none">
      <CardHeader className="gap-3 px-0 py-0">
        <CardContent className="flex flex-wrap items-center justify-between gap-2 px-0">
          <CardTitle role="heading" aria-level={2} className="min-w-0 break-words text-lg">
            {request.name}
          </CardTitle>
          {request.deprecated && <Badge variant="destructive">{t('endpoint.deprecated')}</Badge>}
        </CardContent>

        <CardContent className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-background px-3 py-2">
          <Badge variant="outline" className={`shrink-0 font-mono ${methodPillClass(request.method ?? 'GET')}`}>
            {request.method ?? 'GET'}
          </Badge>
          <CardDescription className="min-w-0 flex-1 break-all font-mono text-xs text-foreground">{displayUrl}</CardDescription>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 cursor-pointer gap-1.5 text-xs"
            onClick={() => copyText('url', displayUrl)}
            data-testid="endpoint-copy-url"
          >
            {copiedKey === 'url' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copiedKey === 'url' ? t('common.copied') : t('common.copy')}
          </Button>
        </CardContent>

        <CardDescription className="break-words text-xs leading-5">
          {t('endpoint.summary', {
            auth: authenticationLabel(t, auth),
            path: pathParams.length,
            query: queryParams.length,
            headers: headers.length,
            body: requestBodyModeLabel(t, bodyMode),
            responses: responses.length,
          })}
        </CardDescription>
      </CardHeader>

      {request.deprecated && (
        <Alert variant="destructive" data-testid="endpoint-deprecation-alert">
          <AlertTitle>{t('endpoint.deprecationNotice')}</AlertTitle>
          <AlertDescription>
            {request.deprecationReason?.trim() ? redactText(request.deprecationReason) : t('endpoint.deprecatedDefault')}
          </AlertDescription>
        </Alert>
      )}

      {request.documentation?.trim() && (
        <CardContent className="rounded-md border border-border bg-muted/30 px-4 py-4" data-testid="collection-documentation-content">
          <MarkdownPreview text={redactText(request.documentation)} copyLabel={t('common.copy')} copiedLabel={t('common.copied')} />
        </CardContent>
      )}

      <FieldGroup className="min-w-0 gap-5" data-testid="collection-request-content">
        <DocSection title={t('endpoint.codeExamples')}>
          <Tabs value={snippetLang} onValueChange={(value) => setSnippetLang(value as SnippetLanguage)} className="w-full min-w-0 gap-2">
            <TabsList className="h-8">
              <TabsTrigger value="curl" className="cursor-pointer px-2.5 text-xs" data-testid="endpoint-snippet-curl">
                {t('endpoint.snippetCurl')}
              </TabsTrigger>
              <TabsTrigger value="fetch" className="cursor-pointer px-2.5 text-xs" data-testid="endpoint-snippet-fetch">
                {t('endpoint.snippetFetch')}
              </TabsTrigger>
              <TabsTrigger value="axios" className="cursor-pointer px-2.5 text-xs" data-testid="endpoint-snippet-axios">
                {t('endpoint.snippetAxios')}
              </TabsTrigger>
            </TabsList>
            <TabsContent value={snippetLang} className="min-w-0">
              <CodeBlock
                code={snippetCode}
                language={snippetLang === 'curl' ? 'bash' : 'javascript'}
                copyLabel={t('common.copy')}
                copiedLabel={t('common.copied')}
                testId="endpoint-snippet-code"
              />
            </TabsContent>
          </Tabs>
        </DocSection>

        {auth.type !== 'none' && (
          <DocSection title={t('endpoint.authentication')}>
            <CardDescription className="font-medium text-foreground">{authenticationLabel(t, auth)}</CardDescription>
            <CardDescription className="text-xs">{t('endpoint.authHidden')}</CardDescription>
          </DocSection>
        )}

        {pathParams.length > 0 && <ContractTableSection title={t('endpoint.pathParams')} rows={pathParams} />}
        {queryParams.length > 0 && <ContractTableSection title={t('endpoint.queryParams')} rows={queryParams} />}
        {headers.length > 0 && <ContractTableSection title={t('endpoint.headers')} rows={headers} />}

        {bodyMode !== 'none' && (
          <DocSection
            title={t('endpoint.requestBody')}
            right={<CardDescription className="text-xs">{requestBodyModeLabel(t, bodyMode)}</CardDescription>}
          >
            <RequestBody request={request} mode={bodyMode} />
          </DocSection>
        )}
      </FieldGroup>

      <Separator />

      <FieldGroup className="min-w-0 gap-4" data-testid="collection-responses-content">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 px-0">
          <FieldTitle className="text-base">{t('endpoint.tabResponses', { count: responses.length })}</FieldTitle>
          {responses.length > 0 && (
            <CardContent className="flex flex-wrap items-center gap-1.5 px-0">
              {responses.map((res, idx) => {
                const active = idx === selectedResponseIdx
                return (
                  <Button
                    key={res.id}
                    type="button"
                    variant="outline"
                    size="sm"
                    className={`h-7 cursor-pointer rounded-full px-3 font-mono text-xs ${
                      active ? responseStatusBadgeClass(res.statusCode) : 'text-muted-foreground'
                    }`}
                    onClick={() => setSelectedResponseIdx(idx)}
                    data-testid={`endpoint-response-tab-${res.statusCode || idx}`}
                  >
                    {res.statusCode || t('endpoint.statusNotSet')}
                  </Button>
                )
              })}
            </CardContent>
          )}
        </CardContent>

        {activeResponse ? (
          <ActiveResponseView response={activeResponse} />
        ) : (
          <EmptyView title={t('endpoint.noResponses')} description={t('endpoint.noResponsesDescription')} />
        )}
      </FieldGroup>

      {backlinksCount > 0 && (
        <>
          <Separator />
          <BacklinksSection
            backlinks={{ epics: backlinkEpics, stories: backlinkStories, flows: backlinkFlows }}
            count={backlinksCount}
            onOpenProjectLink={onOpenProjectLink}
          />
        </>
      )}
    </Card>
  )
}

function BacklinksSection({
  backlinks,
  count,
  onOpenProjectLink,
}: {
  backlinks: RequestBacklinks
  count: number
  onOpenProjectLink?: (search: string) => void
}) {
  const { t } = useTranslation()
  const openEpic = (projectId: string, epicRef: string) => {
    onOpenProjectLink?.(buildProjectUrlSearch({ ...readProjectUrlState(''), projectId, view: 'specs', epicRef }))
  }
  const openIssue = (projectId: string, issueId: string) => {
    onOpenProjectLink?.(buildProjectUrlSearch({ ...readProjectUrlState(''), projectId, issueId }))
  }
  const openFlow = (projectId: string, flowId: string) => {
    onOpenProjectLink?.(buildProjectUrlSearch({ ...readProjectUrlState(''), projectId, view: 'productFlow', flowId }))
  }

  return (
    <DocSection title={t('endpoint.usedIn')} count={count}>
      <FieldGroup className="gap-3" data-testid="endpoint-backlinks-content">
        {backlinks.epics.length > 0 && (
          <FieldGroup className="gap-1.5">
            <FieldDescription className="text-xs font-medium">{t('endpoint.backlinksEpics')}</FieldDescription>
            <CardContent className="flex flex-wrap gap-1.5 px-0">
              {backlinks.epics.map((epic) => (
                <Button
                  key={epic.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-8 max-w-full cursor-pointer justify-start gap-2 px-2.5 py-1.5 text-left font-normal"
                  onClick={() => openEpic(epic.projectId, epic.featureCode || epic.key)}
                  data-testid={`endpoint-backlink-epic-${epic.id}`}
                >
                  <Layers className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <Badge variant="outline" className={`shrink-0 font-mono text-[11px] ${toneChip[issueTypeTone('epic')]}`}>
                    {epic.featureCode || epic.key}
                  </Badge>
                  <FieldTitle className="min-w-0 truncate text-xs font-medium text-foreground">{epic.title}</FieldTitle>
                  <FieldDescription className="shrink-0 text-[11px]">{epic.projectName}</FieldDescription>
                </Button>
              ))}
            </CardContent>
          </FieldGroup>
        )}

        {backlinks.stories.length > 0 && (
          <FieldGroup className="gap-1.5">
            <FieldDescription className="text-xs font-medium">{t('endpoint.backlinksStories')}</FieldDescription>
            <CardContent className="flex flex-wrap gap-1.5 px-0">
              {backlinks.stories.map((story) => (
                <Button
                  key={story.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-8 max-w-full cursor-pointer justify-start gap-2 px-2.5 py-1.5 text-left font-normal"
                  onClick={() => openIssue(story.projectId, story.id)}
                  data-testid={`endpoint-backlink-story-${story.id}`}
                >
                  <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <Badge variant="outline" className={`shrink-0 font-mono text-[11px] ${toneChip[issueTypeTone(story.type)]}`}>
                    {story.key}
                  </Badge>
                  <FieldTitle className="min-w-0 truncate text-xs font-medium text-foreground">{story.title}</FieldTitle>
                  <FieldDescription className="shrink-0 text-[11px]">
                    {story.epicFeatureCode || story.epicKey || story.projectName}
                  </FieldDescription>
                </Button>
              ))}
            </CardContent>
          </FieldGroup>
        )}

        {backlinks.flows.length > 0 && (
          <FieldGroup className="gap-1.5">
            <FieldDescription className="text-xs font-medium">{t('endpoint.backlinksFlows')}</FieldDescription>
            <CardContent className="flex flex-wrap gap-1.5 px-0">
              {backlinks.flows.map((flow) => (
                <Button
                  key={flow.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-8 max-w-full cursor-pointer justify-start gap-2 px-2.5 py-1.5 text-left font-normal"
                  onClick={() => openFlow(flow.projectId, flow.id)}
                  data-testid={`endpoint-backlink-flow-${flow.id}`}
                >
                  <GitBranch className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <FieldTitle className="min-w-0 truncate text-xs font-medium text-foreground">{flow.name}</FieldTitle>
                  {flow.matchedLabels.length > 0 && (
                    <FieldDescription className="min-w-0 truncate text-[11px]">{flow.matchedLabels.join(', ')}</FieldDescription>
                  )}
                </Button>
              ))}
            </CardContent>
          </FieldGroup>
        )}
      </FieldGroup>
    </DocSection>
  )
}

function DocSection({ title, count, right, children }: { title: string; count?: number; right?: ReactNode; children: ReactNode }) {
  return (
    <FieldGroup className="min-w-0 gap-2">
      <CardContent className="flex items-center justify-between gap-2 px-0">
        <FieldTitle className="text-sm">{title}</FieldTitle>
        {right ?? (count !== undefined ? <Badge variant="outline">{count}</Badge> : null)}
      </CardContent>
      {children}
    </FieldGroup>
  )
}

function ContractTableSection({ title, rows }: { title: string; rows: ReturnType<typeof visibleKeyValueRows> }) {
  const { t } = useTranslation()
  return (
    <DocSection title={title} count={rows.length}>
      <CardContent className="overflow-hidden rounded-md border border-border px-0 py-0">
        <Table aria-label={title}>
          <TableHeader>
            <TableRow>
              <TableHead className="px-3">{t('endpoint.colName')}</TableHead>
              <TableHead>{t('endpoint.colExample')}</TableHead>
              <TableHead>{t('endpoint.description')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-48 whitespace-normal break-words px-3 font-mono text-xs">{row.name}</TableCell>
                <TableCell className="max-w-64 whitespace-normal break-all font-mono text-xs">
                  {shownValue(row.name, row.value) || t('endpoint.notSet')}
                </TableCell>
                <TableCell className="min-w-32 whitespace-normal break-words text-muted-foreground">
                  {row.description || t('endpoint.noDescription')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </DocSection>
  )
}

function RequestBody({ request, mode }: { request: ApiNode; mode: string }) {
  const { t } = useTranslation()
  if (mode === 'file') {
    return (
      <FieldDescription>
        {t('body.file')}
        {request.bodyMimeType ? ` · ${request.bodyMimeType}` : ''}
      </FieldDescription>
    )
  }

  if (mode === 'form-data' || mode === 'multipart/form-data' || mode === 'urlencoded' || mode === 'x-www-form-urlencoded') {
    const fields = (request.bodyFields ?? []).filter((field) => field.enabled && field.name.trim())
    return fields.length ? (
      <BodyFieldsTable fields={fields} />
    ) : (
      <FieldDescription role="status">{t('endpoint.noBodyFields')}</FieldDescription>
    )
  }

  if (mode === 'graphql') {
    return (
      <FieldGroup className="gap-3">
        <CodePanel label={t('endpoint.graphqlQuery')} value={request.body ?? ''} language="graphql" testId="collection-body-input" />
        <CodePanel
          label={t('endpoint.variables')}
          value={request.bodyVariables || '{}'}
          language="json"
          testId="collection-body-variables-input"
        />
      </FieldGroup>
    )
  }

  return (
    <CodePanel
      label={request.bodyMimeType || t('endpoint.modeExample', { mode: requestBodyModeLabel(t, mode) })}
      value={request.body ?? ''}
      language={codeLanguageFor(request.bodyMimeType || mode)}
      testId="collection-body-input"
    />
  )
}

function BodyFieldsTable({ fields }: { fields: RequestBodyField[] }) {
  const { t } = useTranslation()
  return (
    <CardContent className="overflow-hidden rounded-md border border-border px-0 py-0">
      <Table aria-label={t('endpoint.bodyFieldsAria')}>
        <TableHeader>
          <TableRow>
            <TableHead className="px-3">{t('endpoint.colName')}</TableHead>
            <TableHead>{t('endpoint.colExample')}</TableHead>
            <TableHead>{t('endpoint.colType')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {fields.map((field) => (
            <TableRow key={field.id}>
              <TableCell className="whitespace-normal break-words px-3 font-mono text-xs">{field.name}</TableCell>
              <TableCell className="whitespace-normal break-all font-mono text-xs">
                {isSensitiveName(field.name)
                  ? MASKED_VALUE
                  : field.type === 'file'
                    ? field.fileName || t('body.file')
                    : shownValue(field.name, field.value) || t('endpoint.notSet')}
              </TableCell>
              <TableCell className="text-muted-foreground">{field.type}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </CardContent>
  )
}

function ActiveResponseView({ response }: { response: ResponseExample }) {
  const { t } = useTranslation()
  const content = response.content ?? []

  return (
    <FieldGroup className="min-w-0 gap-3">
      {response.description && <FieldDescription className="text-sm text-foreground">{response.description}</FieldDescription>}

      {content.length ? (
        content.map((item) => {
          const hasExample = Boolean(item.example.trim())
          const hasSchema = Boolean(item.schema.trim())
          const both = hasExample && hasSchema
          const language = codeLanguageFor(item.mediaType)
          return (
            <FieldGroup key={item.id} className="min-w-0 gap-2">
              {item.mediaType && <FieldDescription className="font-mono text-xs">{item.mediaType}</FieldDescription>}
              {both ? (
                <FieldGroup className="grid min-w-0 gap-4 xl:grid-cols-2">
                  <CodePanel
                    label={t('endpoint.example')}
                    value={item.example}
                    language={language}
                    testId={`collection-response-example-${item.id}`}
                  />
                  <CodePanel label={t('endpoint.schema')} value={item.schema} language="json" />
                </FieldGroup>
              ) : hasExample ? (
                <CodePanel
                  label={t('endpoint.example')}
                  value={item.example}
                  language={language}
                  testId={`collection-response-example-${item.id}`}
                />
              ) : hasSchema ? (
                <CodePanel label={t('endpoint.schema')} value={item.schema} language="json" />
              ) : (
                <FieldDescription>{t('endpoint.noSchemaExample')}</FieldDescription>
              )}
            </FieldGroup>
          )
        })
      ) : (
        <FieldDescription role="status">{t('endpoint.noBodyExample')}</FieldDescription>
      )}
    </FieldGroup>
  )
}

function CodePanel({ label, value, language, testId }: { label: string; value: string; language?: string; testId?: string }) {
  const { t } = useTranslation()
  return (
    <FieldGroup className="min-w-0 gap-1.5">
      <FieldTitle className="text-xs font-medium text-muted-foreground">{label}</FieldTitle>
      <CodeBlock
        code={redactText(value)}
        language={language}
        copyLabel={t('common.copy')}
        copiedLabel={t('common.copied')}
        testId={testId}
      />
    </FieldGroup>
  )
}
