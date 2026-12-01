import { cn } from 'cn'
import { Pause, Play } from 'lucide-react'
import { useEffect, useState } from 'react'

type HttpMethod = 'GET' | 'POST' | 'PATCH'
type PreviewTab = 'contract' | 'diff'

interface EndpointPreview {
  id: string
  method: HttpMethod
  name: string
  path: string
  status: string
  commitHash: string
  commitMessage: string
  author: string
  requestLabel: string
  requestLines: string[]
  responseLines: string[]
  diffLines: Array<{ type: 'ctx' | 'del' | 'add'; text: string }>
}

const ENDPOINTS: EndpointPreview[] = [
  {
    id: 'create-invoice',
    method: 'POST',
    name: 'Create invoice',
    path: '/v1/invoices',
    status: '201 Created',
    commitHash: 'c84a19d',
    commitMessage: 'add taxExempt flag to invoice payload',
    author: 'hana@company.com',
    requestLabel: 'Request body',
    requestLines: ['{', '  "customerId": "cus_892",', '  "currency": "IDR",', '  "taxExempt": false', '}'],
    responseLines: ['{', '  "id": "inv_2041",', '  "status": "draft",', '  "total": 450000', '}'],
    diffLines: [
      { type: 'ctx', text: '  "customerId": "cus_892",' },
      { type: 'del', text: '- "currency": "USD"' },
      { type: 'add', text: '+ "currency": "IDR",' },
      { type: 'add', text: '+ "taxExempt": false' },
    ],
  },
  {
    id: 'list-invoices',
    method: 'GET',
    name: 'List invoices',
    path: '/v1/invoices?limit=20',
    status: '200 OK',
    commitHash: '9f12e04',
    commitMessage: 'document cursor pagination fields',
    author: 'reza@company.com',
    requestLabel: 'Query parameters',
    requestLines: ['limit   20', 'status  open | draft | paid'],
    responseLines: ['{', '  "items": [{ "id": "inv_2041", "status": "draft" }],', '  "nextCursor": "cur_01J9K"', '}'],
    diffLines: [
      { type: 'ctx', text: '  "items": [{ "id": "inv_2041" }],' },
      { type: 'del', text: '- "page": 1' },
      { type: 'add', text: '+ "nextCursor": "cur_01J9K"' },
    ],
  },
  {
    id: 'finalize-draft',
    method: 'PATCH',
    name: 'Finalize draft',
    path: '/v1/invoices/:id/finalize',
    status: '200 OK',
    commitHash: '71b04c2',
    commitMessage: 'return issuedAt timestamp on finalize',
    author: 'hana@company.com',
    requestLabel: 'Path parameter',
    requestLines: ['id      inv_2041'],
    responseLines: ['{', '  "id": "inv_2041",', '  "status": "issued",', '  "issuedAt": "2026-11-30T08:15:00Z"', '}'],
    diffLines: [
      { type: 'ctx', text: '  "status": "issued",' },
      { type: 'add', text: '+ "issuedAt": "2026-11-30T08:15:00Z"' },
    ],
  },
]

// Each endpoint shows its contract and its commit diff, so the loop has two steps per endpoint.
const ADVANCE_MS = 3500
const STEP_COUNT = ENDPOINTS.length * 2

const METHOD_COLOR: Record<HttpMethod, string> = {
  GET: 'text-success',
  POST: 'text-info',
  PATCH: 'text-warning',
}

export interface AuthWorkbenchPreviewProps {
  title: string
  subtitle: string
  tabContractLabel: string
  tabDiffLabel: string
  features: Array<{ title: string; description: string }>
}

/**
 * Interactive RestriFlow API workbench preview shown alongside the sign-in form on desktop viewports.
 * Uses semantic CSS tokens from `.auth-console` so contrast and theme behavior stay consistent.
 */
export function AuthWorkbenchPreview({ title, subtitle, tabContractLabel, tabDiffLabel, features }: AuthWorkbenchPreviewProps) {
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const endpointIndex = Math.floor(step / 2)
  const endpoint = ENDPOINTS[endpointIndex]
  const tab: PreviewTab = step % 2 === 0 ? 'contract' : 'diff'
  const paused = hovered || focused
  const show = (index: number, nextTab: PreviewTab) => setStep(index * 2 + (nextTab === 'diff' ? 1 : 0))

  useEffect(() => {
    if (!playing || paused) return
    const timer = window.setInterval(() => setStep((value) => (value + 1) % STEP_COUNT), ADVANCE_MS)
    return () => window.clearInterval(timer)
  }, [playing, paused])

  return (
    <section
      aria-label={title}
      className="flex w-full max-w-2xl flex-col gap-6 xl:gap-8"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      <div className="flex flex-col gap-2">
        <h2 className="text-lg/7 font-medium tracking-tight text-foreground">{title}</h2>
        <p className="max-w-xl text-sm/6 text-muted-foreground">{subtitle}</p>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2 text-xs/4 text-muted-foreground">
            <span className="truncate font-medium text-foreground">Billing service</span>
            <span aria-hidden="true">/</span>
            <span className="truncate">Invoices</span>
          </div>
          <div className="flex items-center gap-2 text-xs/4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-0.5 font-medium text-success">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
              production
            </span>
            <span className="rounded-md bg-card px-2 py-0.5 font-mono text-muted-foreground">{endpoint.commitHash}</span>
            <button
              type="button"
              onClick={() => setPlaying((value) => !value)}
              aria-label={playing ? 'Pause preview' : 'Play preview'}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {playing ? <Pause aria-hidden="true" className="size-3.5" /> : <Play aria-hidden="true" className="size-3.5" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[192px_minmax(0,1fr)]">
          <nav aria-label="Billing collection" className="flex flex-col gap-1 border-b border-border p-3 lg:border-r lg:border-b-0">
            <div className="px-2 py-1 text-xs/4 font-medium text-muted-foreground">Invoices</div>
            {ENDPOINTS.map((item) => {
              const active = item.id === endpoint.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => show(ENDPOINTS.indexOf(item), tab)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs/4 transition-colors duration-150',
                    active
                      ? 'bg-selected font-medium text-selected-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <span className={cn('w-10 shrink-0 font-mono font-medium', METHOD_COLOR[item.method])}>{item.method}</span>
                  <span className="truncate">{item.name}</span>
                </button>
              )
            })}
          </nav>

          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className={cn('font-mono text-xs/4 font-medium', METHOD_COLOR[endpoint.method])}>{endpoint.method}</span>
                <code className="truncate font-mono text-sm/5 text-foreground">{endpoint.path}</code>
              </div>
              <div className="flex items-center gap-1 rounded-md bg-secondary p-0.5">
                <button
                  type="button"
                  aria-pressed={tab === 'contract'}
                  onClick={() => show(endpointIndex, 'contract')}
                  className={cn(
                    'rounded-sm px-2.5 py-1 text-xs/4 font-medium transition-colors duration-150',
                    tab === 'contract' ? 'bg-selected text-selected-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tabContractLabel}
                </button>
                <button
                  type="button"
                  aria-pressed={tab === 'diff'}
                  onClick={() => show(endpointIndex, 'diff')}
                  className={cn(
                    'rounded-sm px-2.5 py-1 text-xs/4 font-medium transition-colors duration-150',
                    tab === 'diff' ? 'bg-selected text-selected-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tabDiffLabel}
                </button>
              </div>
            </div>

            {tab === 'contract' ? (
              <div className="flex flex-col gap-3.5 p-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs/4">
                    <span className="font-medium text-muted-foreground">{endpoint.requestLabel}</span>
                    <span className="font-mono text-muted-foreground">application/json</span>
                  </div>
                  <pre className="overflow-x-hidden rounded-md bg-secondary px-3 py-2.5 font-mono text-xs/4 text-foreground">
                    {endpoint.requestLines.join('\n')}
                  </pre>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs/4">
                    <span className="font-medium text-muted-foreground">Response</span>
                    <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-success">{endpoint.status}</span>
                  </div>
                  <pre className="overflow-x-hidden rounded-md bg-secondary px-3 py-2.5 font-mono text-xs/4 text-foreground">
                    {endpoint.responseLines.join('\n')}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs/4 text-muted-foreground">
                  <span className="font-medium text-foreground">{endpoint.commitMessage}</span>
                  <span className="font-mono">{endpoint.author}</span>
                </div>
                <div className="flex flex-col rounded-md bg-secondary py-2 font-mono text-xs/4">
                  {endpoint.diffLines.map((line, index) => (
                    <div
                      // biome-ignore lint/suspicious/noArrayIndexKey: static preview diff lines
                      key={index}
                      className={cn(
                        'px-3 py-1 whitespace-pre',
                        line.type === 'add' && 'bg-selected text-success',
                        line.type === 'del' && 'text-destructive',
                        line.type === 'ctx' && 'text-muted-foreground',
                      )}
                    >
                      {line.text}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-5 border-t border-border pt-5 xl:gap-6 xl:pt-6">
        {features.map((feature) => (
          <div key={feature.title} className="flex flex-col gap-1">
            <h3 className="text-sm/5 font-medium text-foreground">{feature.title}</h3>
            <p className="text-xs/4 text-muted-foreground">{feature.description}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
