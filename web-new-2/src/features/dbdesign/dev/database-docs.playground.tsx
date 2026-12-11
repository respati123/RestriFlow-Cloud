import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type ComponentProps, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ProjectRow } from '@/components/ui/project-layout'
import { dbdesignKeys } from '../dbdesign.queries'
import { DatabaseDocsView } from '../views/database-docs.view'
import { DATASETS, type DatasetName, fixture } from './database-docs.fixtures'

const LABELS: Record<DatasetName, string> = { demo: 'Demo data', worst: 'Worst case', empty: 'Empty', one: 'One', huge: '200 tables' }
const NAMES = Object.keys(LABELS) as DatasetName[]

function readDataset(): DatasetName | null {
  const name = new URLSearchParams(window.location.search).get('data')
  return name && name in DATASETS ? (name as DatasetName) : null
}

function writeSearch(params: URLSearchParams) {
  window.history.replaceState({}, '', `${window.location.pathname}${params.size ? `?${params}` : ''}`)
}

// A cache that already holds the fixture, so the view runs its normal queries without a request.
function clientFor(workspaceId: string, name: DatasetName) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } })
  const data = fixture(name)
  client.setQueryData(dbdesignKeys.summary(workspaceId), data.summary)
  client.setQueryData(dbdesignKeys.project(workspaceId), data.project)
  return client
}

// Dev only: the docs page with a switch between the workspace's data and test datasets. The choice stays in ?data=.
export default function DatabaseDocsPlayground(props: ComponentProps<typeof DatabaseDocsView>) {
  const [choice, setChoice] = useState(() => {
    const name = readDataset()
    return { name, client: name && clientFor(props.workspaceId, name) }
  })
  const choose = (name: DatasetName | null) => {
    const params = new URLSearchParams(window.location.search)
    if (name) params.set('data', name)
    else params.delete('data')
    props.onSelectTable(undefined)
    writeSearch(params)
    setChoice({ name, client: name && clientFor(props.workspaceId, name) })
  }
  const select = (tableId: string | undefined) => {
    // The portal writes a URL without a query, so the dataset is put back.
    const params = new URLSearchParams(window.location.search)
    props.onSelectTable(tableId)
    writeSearch(params)
  }
  const view = <DatabaseDocsView key={choice.name} {...props} onSelectTable={select} />

  return (
    <>
      {choice.client ? <QueryClientProvider client={choice.client}>{view}</QueryClientProvider> : view}
      <ProjectRow className="fixed bottom-3 left-1/2 z-50 max-w-full -translate-x-1/2 flex-wrap justify-center rounded-lg border bg-muted p-1 font-sans">
        {[null, ...NAMES].map((name) => (
          <Button
            key={name ?? 'live'}
            type="button"
            size="xs"
            variant={name === choice.name ? 'outline' : 'ghost'}
            aria-pressed={name === choice.name}
            onClick={() => choose(name)}
          >
            {name ? LABELS[name] : 'Live'}
          </Button>
        ))}
      </ProjectRow>
    </>
  )
}
