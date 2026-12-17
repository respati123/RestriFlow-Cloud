import '../../index.css'
import './picker.css'
import { StrictMode, useCallback, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CatalogVariant } from './CatalogVariant'
import { type AllRole, INITIAL_STACKS, type StackEntry, type StackRole, type ViewerMode } from './data'
import { MatrixVariant } from './MatrixVariant'
import { Picker, type PickerVariant } from './Picker'
import { QuietVariant } from './QuietVariant'

const VARIANTS: PickerVariant[] = [
  { id: 'quiet', label: 'Quiet' },
  { id: 'matrix', label: 'Matrix' },
  { id: 'catalog', label: 'Catalog' },
]

function initialVariantIndex(): number {
  const requested = Number.parseInt(new URLSearchParams(window.location.search).get('v') ?? '', 10)
  return requested >= 1 && requested <= VARIANTS.length ? requested - 1 : 0
}

function PrototypeHarness() {
  const [activeIndex, setActiveIndex] = useState<number>(initialVariantIndex)
  const [mountKey, setMountKey] = useState(0)
  const [mode, setMode] = useState<ViewerMode>('admin')
  const [activeRole, setActiveRole] = useState<AllRole>('backend')
  const [stacks, setStacks] = useState<StackEntry[]>(INITIAL_STACKS)

  const handleSelectVariant = useCallback((index: number) => {
    if (index < 0 || index >= VARIANTS.length) return
    setActiveIndex(index)
    setMountKey((k) => k + 1)
    const url = new URL(window.location.href)
    url.searchParams.set('v', String(index + 1))
    window.history.replaceState(null, '', url)
  }, [])

  const handleReplay = useCallback(() => {
    setMountKey((k) => k + 1)
  }, [])

  const toggleAppliesTo = (name: string, role: StackRole) => {
    setStacks((prev) =>
      prev.map((s) =>
        s.name === name
          ? {
              ...s,
              appliesTo: s.appliesTo.includes(role) ? s.appliesTo.filter((r) => r !== role) : [...s.appliesTo, role],
            }
          : s,
      ),
    )
  }

  const toggleActiveInRole = (name: string, role: StackRole) => {
    setStacks((prev) =>
      prev.map((s) =>
        s.name === name
          ? {
              ...s,
              activeInRoles: s.activeInRoles.includes(role) ? s.activeInRoles.filter((r) => r !== role) : [...s.activeInRoles, role],
            }
          : s,
      ),
    )
  }

  const addStack = (name: string, role: StackRole, summary: string) => {
    setStacks((prev) => {
      if (prev.some((s) => s.name === name)) return prev
      return [
        {
          name,
          summary,
          appliesTo: [role],
          activeInRoles: [role],
          rulesSnippet: `# ${name} Stack Rules\n\n- Keep contracts typed and validate boundaries.`,
          references: [],
          updatedAt: 'Just now',
        },
        ...prev,
      ]
    })
  }

  const deleteStack = (name: string) => {
    setStacks((prev) => prev.filter((s) => s.name !== name))
  }

  const updateRules = (name: string, rulesSnippet: string) => {
    setStacks((prev) => prev.map((s) => (s.name === name ? { ...s, rulesSnippet, updatedAt: 'Just now' } : s)))
  }

  const upsertReference = (stackName: string, refName: string, content: string) => {
    setStacks((prev) =>
      prev.map((s) => {
        if (s.name !== stackName) return s
        const exists = s.references.some((r) => r.name === refName)
        const references = exists
          ? s.references.map((r) => (r.name === refName ? { ...r, content } : r))
          : [...s.references, { name: refName, content }]
        return { ...s, references, updatedAt: 'Just now' }
      }),
    )
  }

  const deleteReference = (stackName: string, refName: string) => {
    setStacks((prev) =>
      prev.map((s) =>
        s.name === stackName ? { ...s, references: s.references.filter((r) => r.name !== refName), updatedAt: 'Just now' } : s,
      ),
    )
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24">
      <header className="border-b border-border bg-card">
        <div className="mx-auto max-w-5xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight">Agent Kit</h1>
              <Badge variant="outline" className="text-[11px] font-normal">
                {mode === 'admin' ? 'Admin Defaults' : 'Workspace Member'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {mode === 'admin'
                ? 'Configure stacks, rules.md, and on-demand references for Backend, Frontend, and Mobile.'
                : 'Inspect active role rules, stacks, and on-demand reference playbooks for your workspace.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 p-1">
            <Button type="button" size="xs" variant={mode === 'admin' ? 'default' : 'ghost'} onClick={() => setMode('admin')}>
              Admin input view
            </Button>
            <Button type="button" size="xs" variant={mode === 'member' ? 'default' : 'ghost'} onClick={() => setMode('member')}>
              Non-admin role view
            </Button>
          </div>
        </div>
      </header>

      <main key={`${activeIndex}-${mountKey}`} className="mx-auto max-w-5xl px-6 py-6">
        {activeIndex === 0 && (
          <QuietVariant
            stacks={stacks}
            mode={mode}
            activeRole={activeRole}
            onSelectRole={setActiveRole}
            onToggleAppliesTo={toggleAppliesTo}
            onToggleActiveInRole={toggleActiveInRole}
            onAddStack={addStack}
            onDeleteStack={deleteStack}
            onUpdateRules={updateRules}
            onUpsertReference={upsertReference}
            onDeleteReference={deleteReference}
          />
        )}
        {activeIndex === 1 && (
          <MatrixVariant
            stacks={stacks}
            mode={mode}
            activeRole={activeRole}
            onSelectRole={setActiveRole}
            onToggleAppliesTo={toggleAppliesTo}
            onAddStack={addStack}
            onUpdateRules={updateRules}
            onUpsertReference={upsertReference}
            onDeleteReference={deleteReference}
          />
        )}
        {activeIndex === 2 && (
          <CatalogVariant
            stacks={stacks}
            mode={mode}
            activeRole={activeRole}
            onSelectRole={setActiveRole}
            onToggleAppliesTo={toggleAppliesTo}
            onAddStack={addStack}
            onUpdateRules={updateRules}
            onUpsertReference={upsertReference}
            onDeleteReference={deleteReference}
          />
        )}
      </main>

      <Picker variants={VARIANTS} activeIndex={activeIndex} onSelect={handleSelectVariant} onReplay={handleReplay} showReplay />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrototypeHarness />
  </StrictMode>,
)
