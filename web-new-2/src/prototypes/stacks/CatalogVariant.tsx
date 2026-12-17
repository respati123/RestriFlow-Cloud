import { FileCode2, FileText, Lock, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ALL_ROLES, type AllRole, STACK_ROLES, type StackEntry, type StackRole, type ViewerMode } from './data'

export function CatalogVariant({
  stacks,
  mode,
  activeRole,
  onSelectRole,
  onToggleAppliesTo,
  onAddStack,
  onUpdateRules,
  onUpsertReference,
  onDeleteReference,
}: {
  stacks: StackEntry[]
  mode: ViewerMode
  activeRole: AllRole
  onSelectRole: (role: AllRole) => void
  onToggleAppliesTo: (name: string, role: StackRole) => void
  onAddStack: (name: string, role: StackRole, summary: string) => void
  onUpdateRules: (name: string, rulesSnippet: string) => void
  onUpsertReference: (stackName: string, refName: string, content: string) => void
  onDeleteReference: (stackName: string, refName: string) => void
}) {
  const [roleFilter, setRoleFilter] = useState<'all' | StackRole>('all')
  const [query, setQuery] = useState('')
  const [selectedName, setSelectedName] = useState<string>(stacks[0]?.name ?? '')
  const [selectedFile, setSelectedFile] = useState<string>('rules.md')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newRole, setNewRole] = useState<StackRole>('backend')

  const [addingRef, setAddingRef] = useState(false)
  const [newRefName, setNewRefName] = useState('')
  const [newRefContent, setNewRefContent] = useState('')

  const roleMeta = ALL_ROLES.find((r) => r.id === activeRole)!
  const isStackRole = roleMeta.hasStacks
  const stackRole = activeRole as StackRole

  const visibleStacks = stacks.filter((s) => {
    const q = query.trim().toLowerCase()
    const matchesSearch = !q || s.name.toLowerCase().includes(q) || s.summary.toLowerCase().includes(q)
    if (!matchesSearch) return false
    if (mode === 'admin') {
      return roleFilter === 'all' || s.appliesTo.includes(roleFilter)
    }
    return isStackRole && s.appliesTo.includes(stackRole) && s.activeInRoles.includes(stackRole)
  })

  const selected = visibleStacks.find((s) => s.name === selectedName) ?? visibleStacks[0]
  const activeRef = selected?.references.find((r) => r.name === selectedFile)

  const handleCreate = () => {
    const clean = newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
    if (!clean) return
    onAddStack(clean, newRole, `Stack conventions and guardrails for ${clean}.`)
    setSelectedName(clean)
    setSelectedFile('rules.md')
    setNewName('')
    setCreating(false)
  }

  const handleCreateRef = () => {
    if (!selected) return
    const clean = newRefName.trim().replace(/[^A-Za-z0-9_.-]/g, '-')
    if (!clean) return
    const finalName = clean.endsWith('.md') ? clean : `${clean}.md`
    onUpsertReference(selected.name, finalName, newRefContent.trim() || `# ${finalName}\n\n- On-demand guidelines.`)
    setSelectedFile(finalName)
    setNewRefName('')
    setNewRefContent('')
    setAddingRef(false)
  }

  return (
    <div className="space-y-4 proto-enter">
      {mode === 'member' && (
        <div className="flex flex-wrap items-center gap-1.5">
          {ALL_ROLES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                onSelectRole(r.id)
                setSelectedFile('rules.md')
              }}
              className={`px-2.5 py-1 text-xs rounded-md border transition-colors duration-150 ${
                r.id === activeRole
                  ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}

      {mode === 'member' && !isStackRole ? (
        <div className="rounded-lg border border-border bg-card p-6 flex items-center gap-3 text-xs text-muted-foreground">
          <Lock className="size-4 shrink-0" />
          <span>
            <span className="font-medium text-foreground">{roleMeta.label}</span> has no technology stacks. Switch to Backend, Frontend, or
            Mobile to inspect active stacks.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-lg border border-border bg-card overflow-hidden min-h-[460px]">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-border flex flex-col bg-muted/20">
            <div className="p-3 space-y-2.5 border-b border-border">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {mode === 'admin' ? 'All Stacks' : `${roleMeta.label} Active Stacks`}
                </span>
                {mode === 'admin' && (
                  <Button type="button" size="xs" variant="outline" onClick={() => setCreating((v) => !v)}>
                    <Plus className="size-3" />
                    New
                  </Button>
                )}
              </div>

              {creating && mode === 'admin' && (
                <div className="rounded-md border border-border bg-card p-2.5 space-y-2 proto-enter">
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="slug (e.g. kotlin)"
                    className="h-7 font-mono text-xs"
                  />
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      {STACK_ROLES.map((sr) => (
                        <button
                          key={sr.id}
                          type="button"
                          onClick={() => setNewRole(sr.id)}
                          className={`px-2 py-0.5 text-[11px] rounded border ${
                            newRole === sr.id
                              ? 'border-primary bg-selected text-selected-foreground'
                              : 'border-border text-muted-foreground'
                          }`}
                        >
                          {sr.short}
                        </button>
                      ))}
                    </div>
                    <Button type="button" size="xs" onClick={handleCreate} disabled={!newName.trim()}>
                      Add
                    </Button>
                  </div>
                </div>
              )}

              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter stacks..."
                  className="h-7.5 pl-8 text-xs bg-card"
                />
              </div>

              {mode === 'admin' && (
                <div className="flex flex-wrap gap-1">
                  {(['all', 'backend', 'frontend', 'mobile'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setRoleFilter(f)}
                      className={`px-2 py-0.5 text-[11px] rounded capitalize transition-colors ${
                        roleFilter === f ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground border border-border'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <ScrollArea className="flex-1 max-h-[380px]">
              <div className="p-2 space-y-1">
                {visibleStacks.length === 0 ? (
                  <p className="text-xs text-muted-foreground px-2 py-6 text-center">No matching stacks.</p>
                ) : (
                  visibleStacks.map((stack) => {
                    const active = selected?.name === stack.name
                    return (
                      <button
                        key={stack.name}
                        type="button"
                        onClick={() => {
                          setSelectedName(stack.name)
                          setSelectedFile('rules.md')
                          setAddingRef(false)
                        }}
                        className={`w-full text-left rounded-md px-2.5 py-2 transition-colors duration-150 ${
                          active ? 'bg-selected text-selected-foreground' : 'hover:bg-muted/60 text-foreground'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-medium">{stack.name}</span>
                          <div className="flex gap-1">
                            {stack.appliesTo.map((r) => (
                              <span
                                key={r}
                                className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-background/80 border border-border text-muted-foreground"
                              >
                                {STACK_ROLES.find((sr) => sr.id === r)?.short}
                              </span>
                            ))}
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                          {stack.references.length} refs · {stack.summary}
                        </p>
                      </button>
                    )
                  })
                )}
              </div>
            </ScrollArea>
          </div>

          <div className="lg:col-span-8 p-5 flex flex-col gap-4">
            {!selected ? (
              <div className="m-auto text-xs text-muted-foreground">Select a stack from the catalog to inspect it.</div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileCode2 className="size-4 text-primary" />
                      <h3 className="font-mono text-base font-semibold text-foreground">{selected.name}</h3>
                      <Badge variant="outline" className="text-[11px] font-normal">
                        {mode === 'admin' ? 'Admin edit' : 'Read-only'}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{selected.summary}</p>
                  </div>
                  <span className="text-[11px] text-muted-foreground">Updated {selected.updatedAt}</span>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Applies to engineering roles</Label>
                  {mode === 'admin' ? (
                    <div className="flex flex-wrap gap-4 pt-1">
                      {STACK_ROLES.map((sr) => (
                        <div key={sr.id} className="flex items-center gap-2">
                          <Checkbox
                            id={`cat-role-${sr.id}`}
                            checked={selected.appliesTo.includes(sr.id)}
                            onCheckedChange={() => onToggleAppliesTo(selected.name, sr.id)}
                          />
                          <Label htmlFor={`cat-role-${sr.id}`} className="text-xs font-normal">
                            {sr.label}
                          </Label>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selected.appliesTo.map((r) => (
                        <Badge key={r} variant="secondary" className="text-[11px] font-normal capitalize">
                          {r}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedFile('rules.md')}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                          selectedFile === 'rules.md'
                            ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        rules.md
                      </button>
                      {selected.references.map((ref) => (
                        <button
                          key={ref.name}
                          type="button"
                          onClick={() => setSelectedFile(ref.name)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                            selectedFile === ref.name
                              ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <FileText className="size-3" />
                          {ref.name}
                        </button>
                      ))}
                    </div>

                    {mode === 'admin' && (
                      <div className="flex items-center gap-1.5">
                        <Button type="button" size="xs" variant="outline" onClick={() => setAddingRef((v) => !v)}>
                          <Plus className="size-3" />
                          Add ref
                        </Button>
                        {activeRef && (
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => {
                              onDeleteReference(selected.name, activeRef.name)
                              setSelectedFile('rules.md')
                            }}
                          >
                            <Trash2 className="size-3" />
                            Delete
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {addingRef && mode === 'admin' && (
                    <div className="rounded-md border border-border bg-muted/25 p-3 space-y-2 proto-enter">
                      <Input
                        value={newRefName}
                        onChange={(e) => setNewRefName(e.target.value)}
                        placeholder="Reference filename (e.g. RESILIENCE.md)"
                        className="h-8 font-mono text-xs bg-card"
                      />
                      <textarea
                        value={newRefContent}
                        onChange={(e) => setNewRefContent(e.target.value)}
                        placeholder="# Reference content..."
                        rows={3}
                        className="w-full rounded-md border border-input bg-card p-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                      <div className="flex gap-2">
                        <Button type="button" size="xs" onClick={handleCreateRef} disabled={!newRefName.trim()}>
                          Save reference
                        </Button>
                        <Button type="button" size="xs" variant="ghost" onClick={() => setAddingRef(false)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="text-[11px] font-mono text-muted-foreground">
                    {selectedFile === 'rules.md'
                      ? `Always loaded in ${selected.appliesTo.join('/') || 'role'}.md`
                      : `On-demand reference: .claude/restriflow/stacks/${selected.name}/${selectedFile}`}
                  </div>

                  {mode === 'admin' ? (
                    <textarea
                      value={selectedFile === 'rules.md' ? selected.rulesSnippet : (activeRef?.content ?? '')}
                      onChange={(e) => {
                        if (selectedFile === 'rules.md') onUpdateRules(selected.name, e.target.value)
                        else if (activeRef) onUpsertReference(selected.name, activeRef.name, e.target.value)
                      }}
                      rows={9}
                      className="w-full rounded-md border border-input bg-background p-3 font-mono text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  ) : (
                    <pre className="rounded-md border border-border bg-muted/35 p-3 font-mono text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                      {selectedFile === 'rules.md' ? selected.rulesSnippet : (activeRef?.content ?? '')}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
