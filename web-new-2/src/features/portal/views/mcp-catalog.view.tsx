import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { FieldDescription, FieldGroup, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Skeleton } from '@/components/ui/skeleton'
import { useMcpCatalog } from '../hooks/use-mcp-catalog'
import {
  type Access,
  type AccessFilter,
  accessOf,
  type CatalogParameter,
  type CatalogTool,
  countsOf,
  filterTools,
  groupByCategory,
  parametersOf,
} from '../utils/mcp-catalog'

const ACCESS_FILTERS: AccessFilter[] = ['all', 'read', 'write', 'destructive']
const ACCESS_TONE: Record<Access, string> = {
  read: 'text-success',
  write: 'text-info',
  destructive: 'text-destructive',
}

// Every MCP tool the portal serves, per app and per group, with its access, the roles that get it, and its parameters.
// Only administrators see this page; the server refuses anyone else.
export function McpCatalogView({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useTranslation()
  const catalog = useMcpCatalog(isAdmin)
  const [appId, setAppId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [access, setAccess] = useState<AccessFilter>('all')
  const [category, setCategory] = useState<string>('all')
  const [openName, setOpenName] = useState<string | null>(null)

  if (!isAdmin) return <FieldDescription className="text-sm/6 text-muted-foreground">{t('mcpCatalog.adminOnly')}</FieldDescription>

  const apps = catalog.data?.apps ?? []
  const app = apps.find((item) => item.id === (appId ?? apps[0]?.id)) ?? apps[0]
  const appTools = (catalog.data?.tools ?? []).filter((tool) => tool.app === app?.id)
  const counts = countsOf(appTools)
  const visible = filterTools(appTools, query, access, category)
  const groups = groupByCategory(visible, catalog.data?.categories ?? [])

  return (
    <FieldGroup className="gap-6">
      <FieldDescription className="text-sm/6 text-muted-foreground">{t('mcpCatalog.intro')}</FieldDescription>

      {catalog.error && (
        <Alert variant="destructive">
          <AlertTitle>{t('mcpCatalog.loadFailed')}</AlertTitle>
          <AlertDescription>{catalog.error.message}</AlertDescription>
        </Alert>
      )}

      {catalog.isPending && <Skeleton className="h-64 w-full" />}

      {catalog.data && (
        <>
          <ProjectRow className="flex-wrap gap-2">
            {apps.map((item) => (
              <Button
                key={item.id}
                type="button"
                variant={item.id === app?.id ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={item.id === app?.id}
                onClick={() => {
                  setAppId(item.id)
                  setCategory('all')
                  setOpenName(null)
                }}
              >
                {item.name}
                <ProjectText className="font-mono text-xs/4 text-muted-foreground">
                  {(catalog.data?.tools ?? []).filter((tool) => tool.app === item.id).length}
                </ProjectText>
              </Button>
            ))}
          </ProjectRow>
          {app && <FieldDescription className="font-mono text-xs/4 text-muted-foreground">{app.endpoint}</FieldDescription>}

          <FieldDescription className="text-sm/5 text-muted-foreground">
            {t('mcpCatalog.countsLine', { count: counts.total, read: counts.read, write: counts.write, destructive: counts.destructive })}
          </FieldDescription>

          {appTools.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>{t('mcpCatalog.notSynced')}</EmptyTitle>
                <EmptyDescription>{t('mcpCatalog.notSyncedHint')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <ProjectRow className="flex-wrap items-center gap-3">
                <Input
                  aria-label={t('mcpCatalog.search')}
                  placeholder={t('mcpCatalog.search')}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="h-9 max-w-sm"
                />
                <ProjectRow className="flex-wrap gap-1">
                  {ACCESS_FILTERS.map((filter) => (
                    <Button
                      key={filter}
                      type="button"
                      variant={filter === access ? 'secondary' : 'ghost'}
                      size="sm"
                      aria-pressed={filter === access}
                      onClick={() => setAccess(filter)}
                    >
                      {t(`mcpCatalog.filter.${filter}`)}
                    </Button>
                  ))}
                </ProjectRow>
              </ProjectRow>

              <ProjectRow className="flex-wrap gap-1">
                <Button
                  type="button"
                  variant={category === 'all' ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={category === 'all'}
                  onClick={() => setCategory('all')}
                >
                  {t('mcpCatalog.filter.allGroups')}
                </Button>
                {(catalog.data.categories ?? []).map((item) => {
                  const inGroup = appTools.filter((tool) => tool.category === item.id).length
                  if (inGroup === 0) return null
                  return (
                    <Button
                      key={item.id}
                      type="button"
                      variant={category === item.id ? 'secondary' : 'ghost'}
                      size="sm"
                      aria-pressed={category === item.id}
                      onClick={() => setCategory(item.id)}
                    >
                      {t(`mcpCatalog.categories.${item.id}`, { defaultValue: item.title })}
                      <ProjectText className="font-mono text-xs/4 text-muted-foreground">{inGroup}</ProjectText>
                    </Button>
                  )
                })}
              </ProjectRow>

              {groups.length === 0 && (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>{t('mcpCatalog.noResults')}</EmptyTitle>
                    <EmptyDescription>{t('mcpCatalog.noResultsHint')}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}

              {groups.map((group) => (
                <ProjectStack key={group.category.id} className="gap-2">
                  <ProjectRow className="items-baseline justify-between gap-3">
                    <FieldTitle role="heading" aria-level={3} className="text-sm/5 font-medium text-foreground">
                      {t(`mcpCatalog.categories.${group.category.id}`, { defaultValue: group.category.title })}
                    </FieldTitle>
                    <ProjectText className="font-mono text-xs/4 text-muted-foreground">{group.tools.length}</ProjectText>
                  </ProjectRow>
                  <ProjectStack className="gap-0 divide-y divide-border border-y border-border">
                    {group.tools.map((item) => (
                      <ToolRow
                        key={`${item.app}:${item.name}`}
                        tool={item}
                        open={openName === item.name}
                        onToggle={() => setOpenName(openName === item.name ? null : item.name)}
                      />
                    ))}
                  </ProjectStack>
                </ProjectStack>
              ))}
            </>
          )}
        </>
      )}
    </FieldGroup>
  )
}

function ToolRow({ tool, open, onToggle }: { tool: CatalogTool; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation()
  const kind = accessOf(tool)
  const parameters = parametersOf(tool)
  const required = parameters.filter((parameter) => parameter.required)
  const optional = parameters.filter((parameter) => !parameter.required)
  const panelId = `mcp-tool-${tool.app}-${tool.name}`

  return (
    <FieldGroup className="gap-3 py-3">
      <Button
        type="button"
        variant="ghost"
        className="h-auto w-full justify-start gap-3 px-0 py-1 text-left"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <ProjectStack className="min-w-0 flex-1 gap-0.5">
          <ProjectText className="truncate font-mono text-sm/5 text-foreground">{tool.name}</ProjectText>
          {tool.title !== tool.name && <ProjectText className="truncate text-xs/4 text-muted-foreground">{tool.title}</ProjectText>}
        </ProjectStack>
        <Badge variant="outline" className={`shrink-0 ${ACCESS_TONE[kind]}`}>
          {t(`mcpCatalog.access.${kind}`)}
        </Badge>
        <ChevronDown
          aria-hidden="true"
          className={
            open ? 'size-4 shrink-0 rotate-180 transition-transform duration-150' : 'size-4 shrink-0 transition-transform duration-150'
          }
        />
      </Button>

      {open && (
        <FieldGroup id={panelId} className="gap-4">
          <FieldDescription className="text-sm/6 text-foreground">{tool.description}</FieldDescription>
          {tool.roles && tool.roles.length > 0 && (
            <ProjectRow className="flex-wrap items-center gap-1.5">
              <FieldDescription className="text-xs/4 text-muted-foreground">{t('mcpCatalog.roles')}</FieldDescription>
              {tool.roles.map((role) => (
                <Badge key={role} variant="outline" className="text-xs/4">
                  {t(`mcpCatalog.roleNames.${role}`, { defaultValue: role })}
                </Badge>
              ))}
            </ProjectRow>
          )}
          <ProjectStack className="gap-2">
            <FieldDescription className="text-xs/4 font-medium text-muted-foreground">{t('mcpCatalog.parameters')}</FieldDescription>
            {parameters.length === 0 && (
              <FieldDescription className="text-sm/5 text-muted-foreground">{t('mcpCatalog.noParameters')}</FieldDescription>
            )}
            {required.length > 0 && <ParameterGrid parameters={required} />}
            {optional.length > 0 && <OptionalParameters parameters={optional} />}
          </ProjectStack>
        </FieldGroup>
      )}
    </FieldGroup>
  )
}

// Optional parameters are behind a disclosure, so a tool with many of them stays scannable.
function OptionalParameters({ parameters }: { parameters: CatalogParameter[] }) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  return (
    <FieldGroup className="gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-auto justify-start px-0 text-xs/4"
        aria-expanded={shown}
        onClick={() => setShown((value) => !value)}
      >
        {shown ? t('mcpCatalog.hideOptional') : t('mcpCatalog.showOptional', { count: parameters.length })}
        <ChevronDown
          aria-hidden="true"
          className={shown ? 'size-3.5 rotate-180 transition-transform duration-150' : 'size-3.5 transition-transform duration-150'}
        />
      </Button>
      {shown && <ParameterGrid parameters={parameters} />}
    </FieldGroup>
  )
}

function ParameterGrid({ parameters }: { parameters: CatalogParameter[] }) {
  return (
    <FieldGroup className="grid gap-2 md:grid-cols-2">
      {parameters.map((parameter) => (
        <ParameterCard key={parameter.name} parameter={parameter} />
      ))}
    </FieldGroup>
  )
}

function ParameterCard({ parameter }: { parameter: CatalogParameter }) {
  const { t } = useTranslation()
  return (
    <ProjectStack className="min-w-0 gap-1 rounded-md bg-secondary px-3 py-2">
      <ProjectRow className="min-w-0 flex-wrap items-center gap-2">
        <ProjectText className="break-all font-mono text-xs/4 text-foreground">{parameter.name}</ProjectText>
        <ProjectText className="font-mono text-xs/4 text-muted-foreground">{parameter.type}</ProjectText>
        {parameter.required && (
          <Badge variant="outline" className="text-xs/4">
            {t('mcpCatalog.required')}
          </Badge>
        )}
      </ProjectRow>
      {parameter.description && <FieldDescription className="text-xs/5 text-muted-foreground">{parameter.description}</FieldDescription>}
      {parameter.values && (
        <FieldDescription className="break-words font-mono text-xs/4 text-muted-foreground">
          {parameter.values.join(' | ')}
        </FieldDescription>
      )}
    </ProjectStack>
  )
}
