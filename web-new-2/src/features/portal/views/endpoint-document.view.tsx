import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Copy } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldDescription, FieldGroup, FieldTitle } from '@/components/ui/field'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import type { ApiNode, RequestBodyField, ResponseExample } from '../models/portal.model'
import {
  authenticationLabel,
  requestBodyMode,
  requestBodyModeLabel,
  responseStatusBadgeClass,
  visibleKeyValueRows,
} from '../utils/request-documentation.utils'
import { isSensitiveName, MASKED_VALUE, redactText } from '../utils/documentation-redaction'
import { parseDocumentation } from '../utils/documentation-format'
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

export function EndpointDocumentView({ request }: { request: ApiNode }) {
  const { t } = useTranslation()
  const responses = request.responses ?? []
  const pathParams = visibleKeyValueRows(request.pathParams)
  const queryParams = visibleKeyValueRows(request.params, true)
  const headers = visibleKeyValueRows(request.headers, true)
  const bodyMode = requestBodyMode(request)
  const auth = request.auth ?? { type: 'none' as const }

  const [selectedResponseIdx, setSelectedResponseIdx] = useState(0)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const copyText = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value)
    setCopiedKey(key)
    window.setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 1500)
  }

  const activeResponse: ResponseExample | undefined = responses[selectedResponseIdx] ?? responses[0]
  const displayUrl = redactText(request.url ?? t('endpoint.noUrl'))

  return (
    <Card
      key={request.id}
      data-testid="collection-detail-container"
      className="w-full min-w-0 gap-5 rounded-lg p-6 shadow-none"
    >
      <CardHeader className="gap-3 px-0 py-0">
        <CardContent className="flex flex-wrap items-center justify-between gap-2 px-0">
          <CardTitle role="heading" aria-level={2} className="min-w-0 break-words text-lg">
            {request.name}
          </CardTitle>
          {request.deprecated && <Badge variant="destructive">{t('endpoint.deprecated')}</Badge>}
        </CardContent>

        <CardContent className="flex min-w-0 items-center gap-2.5 rounded-md border border-border bg-background px-3 py-2">
          <Badge variant="outline" className={`shrink-0 font-mono ${methodPillClass(request.method ?? 'GET')}`}>
            {request.method ?? 'GET'}
          </Badge>
          <CardDescription className="min-w-0 flex-1 break-all font-mono text-xs text-foreground">
            {displayUrl}
          </CardDescription>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 cursor-pointer gap-1.5 text-xs"
            onClick={() => copyText('url', displayUrl)}
            data-testid="endpoint-copy-url"
          >
            <Copy className="size-3.5" />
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
            {request.deprecationReason?.trim()
              ? redactText(request.deprecationReason)
              : t('endpoint.deprecatedDefault')}
          </AlertDescription>
        </Alert>
      )}

      {request.documentation?.trim() && (
        <DocumentationBlock text={redactText(request.documentation)} />
      )}

      <FieldGroup className="min-w-0 gap-5" data-testid="collection-request-content">
        {auth.type !== 'none' && (
          <DocSection title={t('endpoint.authentication')}>
            <CardDescription className="font-medium text-foreground">
              {authenticationLabel(t, auth)}
            </CardDescription>
            <CardDescription className="text-xs">
              {t('endpoint.authHidden')}
            </CardDescription>
          </DocSection>
        )}

        {pathParams.length > 0 && <ContractTableSection title={t('endpoint.pathParams')} rows={pathParams} />}
        {queryParams.length > 0 && <ContractTableSection title={t('endpoint.queryParams')} rows={queryParams} />}
        {headers.length > 0 && <ContractTableSection title={t('endpoint.headers')} rows={headers} />}

        {bodyMode !== 'none' && (
          <DocSection
            title={t('endpoint.requestBody')}
            right={
              request.body?.trim() ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 shrink-0 cursor-pointer gap-1.5 text-xs"
                  onClick={() => copyText('body', redactText(request.body ?? ''))}
                  data-testid="endpoint-copy-body"
                >
                  <Copy className="size-3.5" />
                  {copiedKey === 'body' ? t('common.copied') : t('common.copy')}
                </Button>
              ) : (
                <CardDescription className="text-xs">{requestBodyModeLabel(t, bodyMode)}</CardDescription>
              )
            }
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
          <ActiveResponseView
            response={activeResponse}
            copiedKey={copiedKey}
            onCopy={copyText}
          />
        ) : (
          <EmptyView
            title={t('endpoint.noResponses')}
            description={t('endpoint.noResponsesDescription')}
          />
        )}
      </FieldGroup>
    </Card>
  )
}

function DocumentationBlock({ text }: { text: string }) {
  const parsed = parseDocumentation(text)
  return (
    <CardContent className="space-y-3 rounded-md border border-border bg-muted/40 px-4 py-3.5" data-testid="collection-documentation-content">
      {parsed.lead && (
        <FieldTitle className="w-full text-sm leading-relaxed font-medium text-foreground">
          {parsed.lead}
        </FieldTitle>
      )}

      {parsed.paragraphs.length > 0 && (
        <FieldGroup className="gap-1.5">
          {parsed.paragraphs.map((line, index) => (
            <FieldDescription key={index} className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
              {line}
            </FieldDescription>
          ))}
        </FieldGroup>
      )}

      {parsed.entries.length > 0 && (
        <FieldGroup className="grid gap-x-6 gap-y-2.5 border-t border-border/70 pt-3 sm:grid-cols-2">
          {parsed.entries.map(entry => (
            <FieldGroup key={entry.label} className="min-w-0 gap-0.5">
              <FieldTitle className="text-xs font-medium text-muted-foreground">
                {entry.label}
              </FieldTitle>
              <FieldDescription className="break-words text-xs leading-relaxed text-foreground">
                {entry.value}
              </FieldDescription>
            </FieldGroup>
          ))}
        </FieldGroup>
      )}
    </CardContent>
  )
}

function DocSection({
  title,
  count,
  right,
  children,
}: {
  title: string
  count?: number
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <FieldGroup className="min-w-0 gap-2.5">
      <CardContent className="flex items-center justify-between gap-2 px-0">
        <FieldTitle className="text-sm">{title}</FieldTitle>
        {right ?? (count !== undefined ? <Badge variant="outline">{count}</Badge> : null)}
      </CardContent>
      {children}
    </FieldGroup>
  )
}

function ContractTableSection({
  title,
  rows,
}: {
  title: string
  rows: ReturnType<typeof visibleKeyValueRows>
}) {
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
            {rows.map(row => (
              <TableRow key={row.id}>
                <TableCell className="max-w-48 whitespace-normal break-words px-3 font-mono text-xs">
                  {row.name}
                </TableCell>
                <TableCell className="max-w-64 whitespace-normal break-all font-mono text-xs">
                  {isSensitiveName(row.name) ? MASKED_VALUE : row.value || t('endpoint.notSet')}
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
        {t('body.file')}{request.bodyMimeType ? ` · ${request.bodyMimeType}` : ''}
      </FieldDescription>
    )
  }

  if (mode === 'form-data' || mode === 'multipart/form-data' || mode === 'urlencoded' || mode === 'x-www-form-urlencoded') {
    const fields = (request.bodyFields ?? []).filter(field => field.enabled && field.name.trim())
    return fields.length ? (
      <BodyFieldsTable fields={fields} />
    ) : (
      <FieldDescription role="status">{t('endpoint.noBodyFields')}</FieldDescription>
    )
  }

  if (mode === 'graphql') {
    return (
      <FieldGroup className="gap-3">
        <CodePanel label={t('endpoint.graphqlQuery')} value={request.body ?? ''} testId="collection-body-input" />
        <CodePanel label={t('endpoint.variables')} value={request.bodyVariables || '{}'} testId="collection-body-variables-input" />
      </FieldGroup>
    )
  }

  return (
    <CodePanel
      label={request.bodyMimeType || t('endpoint.modeExample', { mode: requestBodyModeLabel(t, mode) })}
      value={request.body ?? ''}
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
          {fields.map(field => (
            <TableRow key={field.id}>
              <TableCell className="whitespace-normal break-words px-3 font-mono text-xs">{field.name}</TableCell>
              <TableCell className="whitespace-normal break-all font-mono text-xs">
                {isSensitiveName(field.name)
                  ? MASKED_VALUE
                  : field.type === 'file'
                    ? field.fileName || t('body.file')
                    : field.value || t('endpoint.notSet')}
              </TableCell>
              <TableCell className="text-muted-foreground">{field.type}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </CardContent>
  )
}

function ActiveResponseView({
  response,
  copiedKey,
  onCopy,
}: {
  response: ResponseExample
  copiedKey: string | null
  onCopy: (key: string, value: string) => void
}) {
  const { t } = useTranslation()
  const content = response.content ?? []

  return (
    <FieldGroup className="min-w-0 gap-3">
      {response.description && (
        <FieldDescription className="text-sm text-foreground">{response.description}</FieldDescription>
      )}

      {content.length ? content.map(item => {
        const hasExample = Boolean(item.example.trim())
        const hasSchema = Boolean(item.schema.trim())
        const both = hasExample && hasSchema
        return (
          <FieldGroup key={item.id} className="min-w-0 gap-2.5">
            {item.mediaType && (
              <FieldDescription className="font-mono text-xs">{item.mediaType}</FieldDescription>
            )}
            {both ? (
              <FieldGroup className="grid min-w-0 gap-4 xl:grid-cols-2">
                <CodePanel
                  label={t('endpoint.example')}
                  value={item.example}
                  testId={`collection-response-example-${item.id}`}
                  copied={copiedKey === `ex-${item.id}`}
                  onCopy={() => onCopy(`ex-${item.id}`, redactText(item.example))}
                />
                <CodePanel
                  label={t('endpoint.schema')}
                  value={item.schema}
                  copied={copiedKey === `sc-${item.id}`}
                  onCopy={() => onCopy(`sc-${item.id}`, redactText(item.schema))}
                />
              </FieldGroup>
            ) : hasExample ? (
              <CodePanel
                label={t('endpoint.example')}
                value={item.example}
                testId={`collection-response-example-${item.id}`}
                copied={copiedKey === `ex-${item.id}`}
                onCopy={() => onCopy(`ex-${item.id}`, redactText(item.example))}
              />
            ) : hasSchema ? (
              <CodePanel
                label={t('endpoint.schema')}
                value={item.schema}
                copied={copiedKey === `sc-${item.id}`}
                onCopy={() => onCopy(`sc-${item.id}`, redactText(item.schema))}
              />
            ) : (
              <FieldDescription>{t('endpoint.noSchemaExample')}</FieldDescription>
            )}
          </FieldGroup>
        )
      }) : (
        <FieldDescription role="status">{t('endpoint.noBodyExample')}</FieldDescription>
      )}
    </FieldGroup>
  )
}

function CodePanel({
  label,
  value,
  testId,
  copied,
  onCopy,
}: {
  label: string
  value: string
  testId?: string
  copied?: boolean
  onCopy?: () => void
}) {
  const { t } = useTranslation()
  return (
    <FieldGroup className="min-w-0 gap-1.5">
      <CardContent className="flex items-center justify-between gap-2 px-0">
        <FieldTitle className="text-xs font-medium text-muted-foreground">{label}</FieldTitle>
        {onCopy && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 shrink-0 cursor-pointer gap-1 px-2 text-xs"
            onClick={onCopy}
          >
            <Copy className="size-3" />
            {copied ? t('common.copied') : t('common.copy')}
          </Button>
        )}
      </CardContent>
      <ScrollArea viewportClassName="max-h-96 rounded-md">
        <Textarea
          aria-label={label}
          data-testid={testId}
          readOnly
          spellCheck={false}
          value={redactText(value)}
          className="min-h-24 resize-none bg-background font-mono text-xs leading-relaxed"
        />
      </ScrollArea>
    </FieldGroup>
  )
}
