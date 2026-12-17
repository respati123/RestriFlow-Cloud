import { useQuery } from '@tanstack/react-query'
import { Copy, Download } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toast'
import { toneText } from '@/components/ui/tone'
import { copyText } from '../stitchkit.clipboard'
import { useStitchkitApi } from '../stitchkit.queries'

// The Tailwind part of an exported screen: the theme block the document keeps in its <style type="text/tailwindcss">.
export function tailwindOf(html: string): string {
  return html.match(/<style type="text\/tailwindcss">([\s\S]*?)<\/style>/)?.[1].trim() ?? ''
}

// Comments, strings, tags, attribute names, and numbers. HTML, CSS, and the inline scripts all read well with it.
const TOKEN =
  /(<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(<!DOCTYPE|<\/?[a-zA-Z][\w:-]*|\/?>)|([\w:-]+)(?==)|(-?\b\d+(?:\.\d+)?\b)/gi

const TOKEN_CLASS = ['text-muted-foreground italic', toneText.green, toneText.sky, toneText.amber, toneText.violet]

// One list of rows, each row a list of coloured pieces. A token that spans lines (a block comment) is split per line.
function highlightLines(code: string): ReactNode[][] {
  const lines: ReactNode[][] = [[]]
  let key = 0
  const push = (text: string, className?: string) => {
    text.split('\n').forEach((part, i) => {
      if (i > 0) lines.push([])
      if (!part) return
      const row = lines[lines.length - 1]
      row.push(
        className ? (
          <ProjectText key={key++} className={className}>
            {part}
          </ProjectText>
        ) : (
          part
        ),
      )
    })
  }
  let last = 0
  for (const match of code.matchAll(TOKEN)) {
    const start = match.index ?? 0
    if (start > last) push(code.slice(last, start))
    const group = match.findIndex((value, i) => i > 0 && value !== undefined)
    const text = match[0]
    // A closing `>` of a tag is punctuation, not a tag name.
    const className = group === 3 && !text.startsWith('<') ? 'text-muted-foreground' : TOKEN_CLASS[group - 1]
    push(text, className)
    last = start + text.length
  }
  if (last < code.length) push(code.slice(last))
  return lines
}

// The HTML of one screen, and the Tailwind CSS it is styled with, read-only with copy and download.
export function CodeDialog({
  open,
  onOpenChange,
  workspaceId,
  screenId,
  screenName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  screenId: string
  screenName: string
}) {
  const { t } = useTranslation()
  const api = useStitchkitApi(workspaceId)
  const [tab, setTab] = useState<'html' | 'css'>('html')
  const code = useQuery({
    queryKey: ['stitchkit', 'code', workspaceId, screenId],
    queryFn: () => api.exportScreen(screenId, 'html'),
    enabled: open,
    staleTime: 0,
  })
  const html = code.data ?? ''
  const css = tailwindOf(html) || t('stitchkit.code.noTheme')
  const shown = code.isPending ? '' : tab === 'html' ? html : css
  const lines = useMemo(() => highlightLines(shown), [shown])

  const copy = async () => {
    try {
      if (await copyText(shown)) toast.success(t('stitchkit.export.copied'))
      else toast.error(t('stitchkit.export.copyFailed'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-none gap-0 p-0 sm:max-w-none" data-testid="stitchkit-code-dialog">
        <DialogHeader className="sr-only">
          <DialogTitle>{t('stitchkit.code.title', { name: screenName })}</DialogTitle>
          <DialogDescription>{t('stitchkit.code.description')}</DialogDescription>
        </DialogHeader>
        <ProjectRow className="items-center justify-between gap-2 border-b border-border py-2 pr-12 pl-4">
          <Tabs value={tab} onValueChange={(value) => setTab(value as 'html' | 'css')}>
            <TabsList>
              <TabsTrigger value="html" data-testid="stitchkit-code-html">
                {t('stitchkit.code.html')}
              </TabsTrigger>
              <TabsTrigger value="css" data-testid="stitchkit-code-css">
                {t('stitchkit.code.css')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <ProjectRow className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => window.location.assign(api.exportScreenUrl(screenId, 'html'))}>
              <Download aria-hidden="true" />
              {t('stitchkit.code.download')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!html}
              onClick={() => void copy()}
              data-testid="stitchkit-code-copy"
            >
              <Copy aria-hidden="true" />
              {t('stitchkit.code.copy')}
            </Button>
          </ProjectRow>
        </ProjectRow>
        {code.isError && <ProjectText className="px-4 py-2 text-sm/5 text-destructive">{(code.error as Error).message}</ProjectText>}
        <ScrollArea className="h-[75vh]" data-testid="stitchkit-code-text">
          <ProjectStack className="min-w-max py-3 font-mono text-xs/5">
            {lines.map((row, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the rows of one static text
              <ProjectRow key={i} className="items-start">
                <ProjectText aria-hidden="true" className="w-14 shrink-0 pr-4 text-right text-muted-foreground select-none">
                  {i + 1}
                </ProjectText>
                <ProjectText className="whitespace-pre text-foreground">{row.length ? row : ' '}</ProjectText>
              </ProjectRow>
            ))}
          </ProjectStack>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
