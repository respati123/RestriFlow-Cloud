import { ChevronDown, FileText, Lock, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { ALL_ROLES, type AllRole, STACK_ROLES, type StackEntry, type StackRole, type ViewerMode } from './data'

export function MatrixVariant({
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
  const [sheetOpen, setSheetOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newSummary, setNewSummary] = useState('')
  const [newRoles, setNewRoles] = useState<StackRole[]>(['backend'])

  const [editingStackName, setEditingStackName] = useState<string | null>(null)
  const [editingFile, setEditingFile] = useState<string>('rules.md')
  const [addingRef, setAddingRef] = useState(false)
  const [newRefName, setNewRefName] = useState('')
  const [newRefContent, setNewRefContent] = useState('')

  const [openRefByCard, setOpenRefByCard] = useState<Record<string, string>>({})

  const roleMeta = ALL_ROLES.find((r) => r.id === activeRole)!
  const isStackRole = roleMeta.hasStacks
  const stackRole = activeRole as StackRole
  const activeStacks = isStackRole ? stacks.filter((s) => s.appliesTo.includes(stackRole) && s.activeInRoles.includes(stackRole)) : []

  const editingStack = stacks.find((s) => s.name === editingStackName)
  const editingRef = editingStack?.references.find((r) => r.name === editingFile)

  const createStack = () => {
    const clean = newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
    if (!clean || newRoles.length === 0) return
    onAddStack(clean, newRoles[0], newSummary.trim() || `Standards and guardrails for ${clean}.`)
    for (const extra of newRoles.slice(1)) onToggleAppliesTo(clean, extra)
    setNewName('')
    setNewSummary('')
    setSheetOpen(false)
  }

  const createRef = () => {
    if (!editingStack) return
    const clean = newRefName.trim().replace(/[^A-Za-z0-9_.-]/g, '-')
    if (!clean) return
    const finalName = clean.endsWith('.md') ? clean : `${clean}.md`
    onUpsertReference(editingStack.name, finalName, newRefContent.trim() || `# ${finalName}\n\n- Reference details.`)
    setEditingFile(finalName)
    setNewRefName('')
    setNewRefContent('')
    setAddingRef(false)
  }

  if (mode === 'admin') {
    return (
      <Card className="proto-enter">
        <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <CardTitle className="text-base">Stack Allocation Matrix</CardTitle>
            <CardDescription className="text-xs mt-1">
              Assign engineering roles (Backend, Frontend, Mobile) and edit <span className="font-mono">rules.md</span> +{' '}
              <span className="font-mono">references/*.md</span> per stack.
            </CardDescription>
          </div>
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <Button type="button" size="sm">
                <Plus className="size-3.5" />
                New stack
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Create stack</SheetTitle>
                <SheetDescription>Add a new stack and choose which engineering roles can select it.</SheetDescription>
              </SheetHeader>
              <div className="px-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="matrix-new-name" className="text-xs">
                    Stack slug
                  </Label>
                  <Input
                    id="matrix-new-name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. laravel, react-native"
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="matrix-new-summary" className="text-xs">
                    Summary
                  </Label>
                  <Input
                    id="matrix-new-summary"
                    value={newSummary}
                    onChange={(e) => setNewSummary(e.target.value)}
                    placeholder="One-line summary for workspace owners"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">Applies to roles</Label>
                  <div className="space-y-2">
                    {STACK_ROLES.map((sr) => (
                      <div key={sr.id} className="flex items-center gap-2">
                        <Checkbox
                          id={`matrix-create-${sr.id}`}
                          checked={newRoles.includes(sr.id)}
                          onCheckedChange={(checked) =>
                            setNewRoles((prev) => (checked === true ? [...prev, sr.id] : prev.filter((x) => x !== sr.id)))
                          }
                        />
                        <Label htmlFor={`matrix-create-${sr.id}`} className="text-xs font-normal">
                          {sr.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <SheetFooter>
                <Button type="button" size="sm" onClick={createStack} disabled={!newName.trim() || newRoles.length === 0}>
                  Save stack draft
                </Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  <th className="py-2.5 px-4">Stack</th>
                  {STACK_ROLES.map((sr) => (
                    <th key={sr.id} className="py-2.5 px-4 text-center w-24">
                      {sr.label}
                    </th>
                  ))}
                  <th className="py-2.5 px-4 text-right">Files</th>
                  <th className="py-2.5 px-4 text-right w-32">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {stacks.map((stack) => (
                  <tr key={stack.name} className="hover:bg-muted/25 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono font-medium text-sm text-foreground">{stack.name}</div>
                      <div className="text-muted-foreground mt-0.5 line-clamp-1">{stack.summary}</div>
                    </td>
                    {STACK_ROLES.map((sr) => {
                      const checked = stack.appliesTo.includes(sr.id)
                      return (
                        <td key={sr.id} className="py-3 px-4 text-center">
                          <div className="inline-flex justify-center">
                            <Checkbox
                              aria-label={`${stack.name} applies to ${sr.label}`}
                              checked={checked}
                              onCheckedChange={() => onToggleAppliesTo(stack.name, sr.id)}
                            />
                          </div>
                        </td>
                      )
                    })}
                    <td className="py-3 px-4 text-right font-mono text-[11px] text-muted-foreground">
                      rules.md + {stack.references.length} refs
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        type="button"
                        size="xs"
                        variant={editingStackName === stack.name ? 'default' : 'outline'}
                        onClick={() => {
                          setEditingStackName(editingStackName === stack.name ? null : stack.name)
                          setEditingFile('rules.md')
                          setAddingRef(false)
                        }}
                      >
                        <SlidersHorizontal className="size-3" />
                        Rules &amp; refs
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {editingStack && (
            <div className="border-t border-border bg-muted/20 p-4 space-y-3 proto-enter">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-semibold text-foreground mr-1">{editingStack.name}/</span>
                  <button
                    type="button"
                    onClick={() => setEditingFile('rules.md')}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono border ${
                      editingFile === 'rules.md'
                        ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    rules.md
                  </button>
                  {editingStack.references.map((ref) => (
                    <button
                      key={ref.name}
                      type="button"
                      onClick={() => setEditingFile(ref.name)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono border ${
                        editingFile === ref.name
                          ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <FileText className="size-3" />
                      {ref.name}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" size="xs" variant="outline" onClick={() => setAddingRef((v) => !v)}>
                    <Plus className="size-3" />
                    Add ref
                  </Button>
                  {editingRef && (
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => {
                        onDeleteReference(editingStack.name, editingRef.name)
                        setEditingFile('rules.md')
                      }}
                    >
                      <Trash2 className="size-3" />
                      Delete ref
                    </Button>
                  )}
                  <Button type="button" size="xs" variant="ghost" onClick={() => setEditingStackName(null)}>
                    Close
                  </Button>
                </div>
              </div>

              {addingRef && (
                <div className="rounded-md border border-border bg-card p-3 space-y-2 proto-enter">
                  <Input
                    value={newRefName}
                    onChange={(e) => setNewRefName(e.target.value)}
                    placeholder="Reference filename (e.g. IDEMPOTENCY.md)"
                    className="h-8 font-mono text-xs"
                  />
                  <textarea
                    value={newRefContent}
                    onChange={(e) => setNewRefContent(e.target.value)}
                    placeholder="# Reference rules..."
                    rows={3}
                    className="w-full rounded-md border border-input bg-background p-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <div className="flex gap-2">
                    <Button type="button" size="xs" onClick={createRef} disabled={!newRefName.trim()}>
                      Save reference
                    </Button>
                    <Button type="button" size="xs" variant="ghost" onClick={() => setAddingRef(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              <textarea
                value={editingFile === 'rules.md' ? editingStack.rulesSnippet : (editingRef?.content ?? '')}
                onChange={(e) => {
                  if (editingFile === 'rules.md') onUpdateRules(editingStack.name, e.target.value)
                  else if (editingRef) onUpsertReference(editingStack.name, editingRef.name, e.target.value)
                }}
                rows={6}
                className="w-full rounded-md border border-input bg-card p-2.5 font-mono text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4 proto-enter">
      <div className="flex flex-wrap gap-1.5">
        {ALL_ROLES.map((r) => (
          <Button
            key={r.id}
            type="button"
            size="xs"
            variant={r.id === activeRole ? 'default' : 'outline'}
            onClick={() => onSelectRole(r.id)}
          >
            {r.label}
          </Button>
        ))}
      </div>

      {!isStackRole ? (
        <Card>
          <CardContent className="py-6 flex items-center gap-3 text-xs text-muted-foreground">
            <Lock className="size-4 shrink-0" />
            <span>
              Role <span className="font-medium text-foreground">{roleMeta.label}</span> does not use technology stacks. Only Backend,
              Frontend, and Mobile receive stack rules.
            </span>
          </CardContent>
        </Card>
      ) : activeStacks.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-xs text-muted-foreground">
            No stacks have been enabled for <span className="font-medium text-foreground">{roleMeta.label}</span> in this workspace yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeStacks.map((stack) => {
            const activeRefName = openRefByCard[stack.name] ?? stack.references[0]?.name
            const activeRef = stack.references.find((r) => r.name === activeRefName)
            return (
              <Card key={stack.name}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="font-mono text-sm">{stack.name}</CardTitle>
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      Active in {roleMeta.label}
                    </Badge>
                  </div>
                  <CardDescription className="text-xs">{stack.summary}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <pre className="rounded-md border border-border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed text-foreground whitespace-pre-wrap">
                    {stack.rulesSnippet}
                  </pre>
                  {stack.references.length > 0 && (
                    <Collapsible defaultOpen={stack.name === activeStacks[0]?.name}>
                      <CollapsibleTrigger asChild>
                        <Button type="button" variant="ghost" size="xs" className="w-full justify-between px-2">
                          <span>On-demand references ({stack.references.length})</span>
                          <ChevronDown className="size-3.5" />
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pt-2 space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {stack.references.map((ref) => (
                            <button
                              key={ref.name}
                              type="button"
                              onClick={() => setOpenRefByCard((prev) => ({ ...prev, [stack.name]: ref.name }))}
                              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-mono border transition-colors ${
                                activeRef?.name === ref.name
                                  ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                                  : 'border-border bg-muted/30 text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <FileText className="size-3" />
                              {ref.name}
                            </button>
                          ))}
                        </div>
                        {activeRef && (
                          <pre className="rounded-md border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed text-foreground whitespace-pre-wrap">
                            {activeRef.content}
                          </pre>
                        )}
                      </CollapsibleContent>
                    </Collapsible>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
