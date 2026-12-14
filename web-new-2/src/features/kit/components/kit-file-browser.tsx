import { cn } from 'cn'
import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FileTree } from '@/components/ui/file-tree'
import { buildFileTree, folderPaths, subtreeFolderPaths, visibleRows } from '@/components/ui/file-tree-rows'
import { splitFrontmatter } from '@/components/ui/markdown'
import { FrontmatterTable, MarkdownPreview } from '@/components/ui/markdown-preview'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'
import { SourceView } from '@/components/ui/source-view'
import { type KitItem, type KitRole, type KitStack, kitEntries, kitFileMeta, kitStackEntries } from '../kit.model'

type Mode = 'source' | 'preview'

// The files a role installs, as a tree, with its picked stacks marked as not installed. Each open file is a tab; a markdown file switches between its source and a preview.
export function KitFileBrowser({ items, stacks, role }: { items: KitItem[]; stacks: KitStack[]; role: KitRole }) {
  const { t } = useTranslation()
  const stackFiles = kitStackEntries(stacks, 'claude')
  const files = { ...kitEntries(items, 'claude'), ...stackFiles }
  const meta = kitFileMeta(items)
  const tree = buildFileTree(Object.keys(files))
  const [open, setOpen] = useState(() => new Set(folderPaths(tree)))
  const [tabs, setTabs] = useState<string[]>(() => preferredFile(files, role))
  const [active, setActive] = useState<string | null>(() => tabs[0] ?? null)
  const [modes, setModes] = useState<Record<string, Mode>>({})

  // Tabs and the selection can name a file a later draft removed. Those are not shown.
  const shownTabs = tabs.filter((path) => files[path] !== undefined)
  const shown = active !== null && files[active] !== undefined ? active : null
  const text = shown === null ? '' : (files[shown] ?? '')
  const markdown = shown?.endsWith('.md') === true
  const mode: Mode = shown !== null && markdown ? (modes[shown] ?? 'source') : 'source'

  function toggleFolder(path: string) {
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  function expandSubtree(path: string) {
    setOpen((current) => new Set([...current, ...subtreeFolderPaths(tree, path)]))
  }

  // The folder itself is the first path of its subtree, so slice(1) leaves it open.
  function collapseChildren(path: string) {
    setOpen((current) => {
      const next = new Set(current)
      for (const folder of subtreeFolderPaths(tree, path).slice(1)) next.delete(folder)
      return next
    })
  }

  function openFile(path: string) {
    setTabs((current) => (current.includes(path) ? current : [...current, path]))
    setActive(path)
  }

  function closeTab(path: string) {
    const index = shownTabs.indexOf(path)
    const next = shownTabs.filter((item) => item !== path)
    setTabs(next)
    if (shown === path) setActive(next[Math.max(0, index - 1)] ?? null)
  }

  function setMode(path: string, value: Mode) {
    setModes((current) => ({ ...current, [path]: value }))
  }

  function renderMeta(path: string) {
    const info = meta[path]
    const notInstalled = stackFiles[path] !== undefined
    if (!info && !notInstalled) return null
    return (
      <>
        {notInstalled && (
          <Badge variant="outline" className="shrink-0 text-xs/4 font-normal">
            {t('kit.files.notInstalled')}
          </Badge>
        )}
        {info?.pending && (
          <Badge variant="secondary" className="shrink-0 text-xs/4 font-normal">
            {t('kit.draft.pending')}
          </Badge>
        )}
        {info?.override && <ProjectText className="shrink-0 text-xs/4 text-muted-foreground">{t('kit.files.overridden')}</ProjectText>}
        {info?.stacks.map((name) => (
          <ProjectText key={name} className="shrink-0 text-xs/4 text-muted-foreground">
            {t('kit.files.stack', { name })}
          </ProjectText>
        ))}
      </>
    )
  }

  const { meta: frontmatter, body } = splitFrontmatter(text)

  return (
    <ProjectRow className="flex-col items-stretch gap-4 md:h-[calc(100dvh-8rem)] md:flex-row">
      <ScrollArea className="h-80 rounded-lg border border-border bg-card md:h-full md:w-64 md:shrink-0">
        <FileTree
          rows={visibleRows(tree, open)}
          open={open}
          onToggle={toggleFolder}
          onExpandSubtree={expandSubtree}
          onCollapseChildren={collapseChildren}
          selected={shown}
          onSelect={openFile}
          label={t('kit.files.tree')}
          renderMeta={renderMeta}
          labels={{
            expand: (name) => t('kit.files.expandFolder', { name }),
            collapse: (name, count) => t('kit.files.collapseChildren', { name, count }),
          }}
          testId="kit-file-tree"
        />
      </ScrollArea>

      <ProjectStack className="min-w-0 flex-1 rounded-lg border border-border bg-card md:h-full">
        <ScrollArea className="w-full border-b border-border">
          <ProjectRow role="tablist" aria-label={t('kit.files.openFiles')} className="gap-1 p-1.5">
            {shownTabs.map((path) => {
              const name = path.split('/').pop() ?? path
              const selected = path === shown
              return (
                <ProjectRow key={path} className="shrink-0 gap-0.5 rounded-md">
                  <Button
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    variant="ghost"
                    size="sm"
                    title={path}
                    className={cn('font-mono', selected && 'bg-selected text-selected-foreground hover:bg-selected')}
                    onClick={() => setActive(path)}
                  >
                    {name}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('kit.files.close', { name })}
                    onClick={() => closeTab(path)}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </ProjectRow>
              )
            })}
          </ProjectRow>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>

        {shown === null ? (
          <ProjectText className="p-4 text-muted-foreground">{t('kit.files.none')}</ProjectText>
        ) : (
          <ProjectStack key={shown} className="animate-in fade-in-0 duration-150 ease-ui gap-3 p-4 md:min-h-0 md:flex-1">
            <ProjectRow className="flex-wrap items-start justify-between gap-2">
              <ProjectStack className="min-w-0 gap-1">
                <ProjectText className="text-xs/4 break-all text-muted-foreground">{shown.split('/').join(' › ')}</ProjectText>
                {renderMeta(shown)}
              </ProjectStack>
              {markdown && (
                <ProjectRow
                  role="group"
                  aria-label={t('kit.files.view')}
                  className="shrink-0 gap-0.5 rounded-md border border-border bg-background p-0.5"
                >
                  {(['source', 'preview'] as const).map((value) => (
                    <Button
                      key={value}
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-pressed={mode === value}
                      className={cn(mode === value && 'bg-selected text-selected-foreground hover:bg-selected')}
                      onClick={() => setMode(shown, value)}
                    >
                      {t(`kit.files.${value}`)}
                    </Button>
                  ))}
                </ProjectRow>
              )}
            </ProjectRow>
            <ScrollArea className="h-72 md:h-auto md:min-h-0 md:flex-1" viewportClassName="[&>div]:block!">
              <ProjectStack className="gap-3 pr-3">
                {mode === 'preview' ? (
                  <>
                    <FrontmatterTable rows={frontmatter} />
                    <MarkdownPreview text={body} />
                  </>
                ) : (
                  <SourceView text={text} testId="kit-file-source" />
                )}
              </ProjectStack>
            </ScrollArea>
          </ProjectStack>
        )}
      </ProjectStack>
    </ProjectRow>
  )
}

// The file a role's kit opens with: its own rules file, when it has one.
function preferredFile(files: Record<string, string>, role: KitRole): string[] {
  const path = `.claude/rules/restriflow/${role}.md`
  return files[path] !== undefined ? [path] : []
}
