import { Check, ChevronDown, ChevronRight, FileText, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ALL_ROLES, type AllRole, STACK_ROLES, type StackEntry, type StackRole, type ViewerMode } from './data'

export function QuietVariant({
  stacks,
  mode,
  activeRole,
  onSelectRole,
  onToggleAppliesTo,
  onToggleActiveInRole,
  onAddStack,
  onDeleteStack,
  onUpdateRules,
  onUpsertReference,
  onDeleteReference,
}: {
  stacks: StackEntry[]
  mode: ViewerMode
  activeRole: AllRole
  onSelectRole: (role: AllRole) => void
  onToggleAppliesTo: (name: string, role: StackRole) => void
  onToggleActiveInRole: (name: string, role: StackRole) => void
  onAddStack: (name: string, role: StackRole, summary: string) => void
  onDeleteStack: (name: string) => void
  onUpdateRules: (name: string, rulesSnippet: string) => void
  onUpsertReference: (stackName: string, refName: string, content: string) => void
  onDeleteReference: (stackName: string, refName: string) => void
}) {
  const [draftName, setDraftName] = useState('')
  const [draftSummary, setDraftSummary] = useState('')
  const [adding, setAdding] = useState(false)
  const [expandedAdmin, setExpandedAdmin] = useState<string | null>('go')
  const [adminSelectedFile, setAdminSelectedFile] = useState<string>('rules.md')
  const [addingRef, setAddingRef] = useState(false)
  const [newRefName, setNewRefName] = useState('')
  const [newRefContent, setNewRefContent] = useState('')

  const [expandedMemberStack, setExpandedMemberStack] = useState<string | null>('go')
  const [memberSelectedFile, setMemberSelectedFile] = useState<string>('rules.md')

  const roleMeta = ALL_ROLES.find((r) => r.id === activeRole)!
  const isStackRole = roleMeta.hasStacks
  const stackRole = activeRole as StackRole
  const roleStacks = isStackRole ? stacks.filter((s) => s.appliesTo.includes(stackRole)) : []
  const activeStacks = isStackRole ? roleStacks.filter((s) => s.activeInRoles.includes(stackRole)) : []

  const submitNew = () => {
    const clean = draftName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
    if (!clean || !isStackRole) return
    onAddStack(clean, stackRole, draftSummary.trim() || `Engineering standards for ${clean}.`)
    setExpandedAdmin(clean)
    setAdminSelectedFile('rules.md')
    setDraftName('')
    setDraftSummary('')
    setAdding(false)
  }

  const submitNewRef = (stackName: string) => {
    const clean = newRefName.trim().replace(/[^A-Za-z0-9_.-]/g, '-')
    if (!clean) return
    const finalName = clean.endsWith('.md') ? clean : `${clean}.md`
    onUpsertReference(stackName, finalName, newRefContent.trim() || `# ${finalName}\n\n- Document guidelines here.`)
    setAdminSelectedFile(finalName)
    setNewRefName('')
    setNewRefContent('')
    setAddingRef(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1 w-fit">
        {ALL_ROLES.map((r) => {
          const selected = r.id === activeRole
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRole(r.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 ease-[var(--ease-ui)] ${
                selected ? 'bg-selected text-selected-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {r.label}
            </button>
          )
        })}
      </div>

      <div className="rounded-lg border border-border bg-card p-5 space-y-5">
        {!isStackRole ? (
          <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            Stacks only apply to <span className="font-medium text-foreground">Backend</span>,{' '}
            <span className="font-medium text-foreground">Frontend</span>, and <span className="font-medium text-foreground">Mobile</span>.{' '}
            {roleMeta.label} uses role rules and skills only.
          </div>
        ) : mode === 'admin' ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Stacks &amp; References for {roleMeta.label} <span className="font-normal text-muted-foreground">(Admin input)</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Expand a stack to edit <span className="font-mono">rules.md</span> or manage on-demand{' '}
                  <span className="font-mono">references/*.md</span> files.
                </p>
              </div>
              {!adding && (
                <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}>
                  <Plus className="size-3.5" />
                  Add stack
                </Button>
              )}
            </div>

            {adding && (
              <div className="rounded-md border border-border bg-background p-3 space-y-2.5 proto-enter">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="slug (e.g. rust)"
                    className="h-8 font-mono text-xs"
                  />
                  <Input
                    value={draftSummary}
                    onChange={(e) => setDraftSummary(e.target.value)}
                    placeholder="Short description for engineers"
                    className="h-8 text-xs sm:col-span-2"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" size="sm" onClick={submitNew} disabled={!draftName.trim()}>
                    <Check className="size-3.5" />
                    Save to {roleMeta.label}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            <div className="divide-y divide-border rounded-md border border-border">
              {roleStacks.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-muted-foreground">No stacks configured for {roleMeta.label} yet.</div>
              ) : (
                roleStacks.map((stack) => {
                  const isOpen = expandedAdmin === stack.name
                  const currentRef = stack.references.find((r) => r.name === adminSelectedFile)
                  return (
                    <div key={stack.name} className="bg-card">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedAdmin(isOpen ? null : stack.name)
                            setAdminSelectedFile('rules.md')
                            setAddingRef(false)
                          }}
                          className="min-w-0 text-left flex items-start gap-2"
                        >
                          {isOpen ? (
                            <ChevronDown className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                          ) : (
                            <ChevronRight className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-medium text-foreground">{stack.name}</span>
                              <span className="text-[11px] text-muted-foreground">rules.md · {stack.references.length} refs</span>
                            </div>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">{stack.summary}</p>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0 pl-6 sm:pl-0">
                          <div className="flex items-center gap-1">
                            {STACK_ROLES.map((sr) => {
                              const enabled = stack.appliesTo.includes(sr.id)
                              return (
                                <button
                                  key={sr.id}
                                  type="button"
                                  onClick={() => onToggleAppliesTo(stack.name, sr.id)}
                                  className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors duration-150 ${
                                    enabled
                                      ? 'border-primary/40 bg-selected text-selected-foreground'
                                      : 'border-border bg-transparent text-muted-foreground hover:text-foreground'
                                  }`}
                                >
                                  {sr.short}
                                </button>
                              )
                            })}
                          </div>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Remove ${stack.name}`}
                            onClick={() => onDeleteStack(stack.name)}
                          >
                            <Trash2 className="size-3.5 text-muted-foreground" />
                          </Button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="border-t border-border bg-muted/20 px-4 py-3 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setAdminSelectedFile('rules.md')}
                                className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                                  adminSelectedFile === 'rules.md'
                                    ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                rules.md
                              </button>
                              {stack.references.map((ref) => (
                                <button
                                  key={ref.name}
                                  type="button"
                                  onClick={() => setAdminSelectedFile(ref.name)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                                    adminSelectedFile === ref.name
                                      ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                                  }`}
                                >
                                  <FileText className="size-3" />
                                  {ref.name}
                                </button>
                              ))}
                            </div>
                            <Button type="button" size="xs" variant="outline" onClick={() => setAddingRef((v) => !v)}>
                              <Plus className="size-3" />
                              Add reference
                            </Button>
                          </div>

                          {addingRef && (
                            <div className="rounded-md border border-border bg-card p-3 space-y-2 proto-enter">
                              <Input
                                value={newRefName}
                                onChange={(e) => setNewRefName(e.target.value)}
                                placeholder="File name (e.g. CACHING.md)"
                                className="h-8 font-mono text-xs"
                              />
                              <textarea
                                value={newRefContent}
                                onChange={(e) => setNewRefContent(e.target.value)}
                                placeholder="# Reference title&#10;&#10;- Rules loaded on demand..."
                                rows={3}
                                className="w-full rounded-md border border-input bg-background p-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                              />
                              <div className="flex gap-2">
                                <Button type="button" size="xs" onClick={() => submitNewRef(stack.name)} disabled={!newRefName.trim()}>
                                  Save reference
                                </Button>
                                <Button type="button" size="xs" variant="ghost" onClick={() => setAddingRef(false)}>
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          )}

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <Label className="font-mono text-[11px] text-muted-foreground">
                                {adminSelectedFile === 'rules.md'
                                  ? `stacks/${stack.name}/rules.md`
                                  : `stacks/${stack.name}/references/${adminSelectedFile}`}
                              </Label>
                              {currentRef && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  className="text-destructive h-6 px-2"
                                  onClick={() => {
                                    onDeleteReference(stack.name, currentRef.name)
                                    setAdminSelectedFile('rules.md')
                                  }}
                                >
                                  Delete ref
                                </Button>
                              )}
                            </div>
                            <textarea
                              value={adminSelectedFile === 'rules.md' ? stack.rulesSnippet : (currentRef?.content ?? '')}
                              onChange={(e) => {
                                if (adminSelectedFile === 'rules.md') onUpdateRules(stack.name, e.target.value)
                                else if (currentRef) onUpsertReference(stack.name, currentRef.name, e.target.value)
                              }}
                              rows={5}
                              className="w-full rounded-md border border-input bg-card p-2.5 font-mono text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Active stacks for {roleMeta.label} <span className="font-normal text-muted-foreground">(Non-admin view)</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Click an active stack to read <span className="font-mono">rules.md</span> and its on-demand{' '}
                  <span className="font-mono">references/*.md</span>.
                </p>
              </div>
              <Badge variant="secondary" className="text-[11px] font-normal">
                Read-only
              </Badge>
            </div>

            {activeStacks.length === 0 ? (
              <div className="rounded-md border border-border bg-muted/30 px-3.5 py-3 text-xs text-muted-foreground">
                No active stacks enabled for {roleMeta.label} in this workspace.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {activeStacks.map((stack) => {
                    const open = expandedMemberStack === stack.name
                    return (
                      <button
                        key={stack.name}
                        type="button"
                        onClick={() => {
                          setExpandedMemberStack(open ? null : stack.name)
                          setMemberSelectedFile('rules.md')
                        }}
                        className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs transition-colors duration-150 ${
                          open
                            ? 'border-primary/40 bg-selected text-selected-foreground'
                            : 'border-border bg-background text-foreground hover:bg-muted/60'
                        }`}
                      >
                        <span className="font-mono font-medium">{stack.name}</span>
                        <span className="text-[11px] text-muted-foreground">{stack.references.length} refs</span>
                      </button>
                    )
                  })}
                </div>

                {expandedMemberStack &&
                  activeStacks.find((s) => s.name === expandedMemberStack) &&
                  (() => {
                    const stack = activeStacks.find((s) => s.name === expandedMemberStack)!
                    const activeRef = stack.references.find((r) => r.name === memberSelectedFile)
                    return (
                      <div className="rounded-md border border-border bg-muted/25 p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMemberSelectedFile('rules.md')}
                            className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                              memberSelectedFile === 'rules.md'
                                ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                                : 'border-border bg-card text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            rules.md
                          </button>
                          {stack.references.map((ref) => (
                            <button
                              key={ref.name}
                              type="button"
                              onClick={() => setMemberSelectedFile(ref.name)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                                memberSelectedFile === ref.name
                                  ? 'border-primary/40 bg-selected text-selected-foreground font-medium'
                                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <FileText className="size-3" />
                              {ref.name}
                            </button>
                          ))}
                        </div>
                        <pre className="rounded-md border border-border bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground whitespace-pre-wrap">
                          {memberSelectedFile === 'rules.md' ? stack.rulesSnippet : (activeRef?.content ?? '')}
                        </pre>
                      </div>
                    )
                  })()}
              </div>
            )}

            <div className="pt-2 border-t border-border/70">
              <p className="text-[11px] text-muted-foreground mb-2">
                Demo workspace selection for {roleMeta.label} (toggled by workspace owner):
              </p>
              <div className="flex flex-wrap gap-3">
                {roleStacks.map((stack) => (
                  <div key={stack.name} className="flex items-center gap-1.5">
                    <Checkbox
                      id={`quiet-ws-${stack.name}`}
                      checked={stack.activeInRoles.includes(stackRole)}
                      onCheckedChange={() => onToggleActiveInRole(stack.name, stackRole)}
                    />
                    <Label htmlFor={`quiet-ws-${stack.name}`} className="font-mono text-xs font-normal">
                      {stack.name}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="border-t border-border pt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Installed to <span className="font-mono text-foreground">.claude/rules/restriflow/{activeRole}.md</span> &amp;{' '}
            <span className="font-mono text-foreground">.claude/restriflow/stacks/</span>
          </span>
          <span>14 items in bundle</span>
        </div>
      </div>
    </div>
  )
}
