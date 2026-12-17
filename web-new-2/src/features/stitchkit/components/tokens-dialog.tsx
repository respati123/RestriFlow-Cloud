import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toast'
import type { Project } from '../model/node'
import { copyText } from '../stitchkit.clipboard'
import { stitchkitKeys, useStitchkitApi, useStitchkitChange } from '../stitchkit.queries'

type Format = 'w3c' | 'tailwind'

// Design tokens, DESIGN.md, and the component rules of one project. Saving checks the tokens are valid JSON first.
export function TokensDialog({
  open,
  onOpenChange,
  workspaceId,
  project,
  readOnly,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  project: Project
  readOnly: boolean
}) {
  const { t } = useTranslation()
  const api = useStitchkitApi(workspaceId)
  const [tokens, setTokens] = useState(() => JSON.stringify(project.tokens, null, 2))
  const [designMd, setDesignMd] = useState(project.designMd)
  const [rules, setRules] = useState(project.componentRulesMd)
  const [format, setFormat] = useState<Format>('w3c')
  const [imported, setImported] = useState('')
  const [parseError, setParseError] = useState<string | null>(null)
  const save = useStitchkitChange([stitchkitKeys.projects(workspaceId)], (body: Parameters<typeof api.updateProject>[1]) =>
    api.updateProject(project.id, body),
  )

  const parse = (): Project['tokens'] | null => {
    try {
      return JSON.parse(tokens)
    } catch {
      setParseError(t('stitchkit.tokens.invalidJson'))
      return null
    }
  }

  const submit = () => {
    const parsed = parse()
    if (!parsed) return
    setParseError(null)
    save.mutate({ tokens: parsed, designMd, componentRulesMd: rules }, { onSuccess: () => onOpenChange(false) })
  }

  const importTokens = async () => {
    try {
      const result = await api.importTokens(project.id, format, imported)
      setTokens(JSON.stringify(result.tokens, null, 2))
      toast.success(t('stitchkit.tokens.imported', { count: result.skipped.length }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  const exportTokens = async () => {
    try {
      const result = await api.exportTokens(project.id, format)
      const ok = await copyText(result.content)
      if (ok) toast.success(t('stitchkit.tokens.exported'))
      else toast.error(t('stitchkit.tokens.copyFailed'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" data-testid="stitchkit-tokens-dialog">
        <DialogHeader>
          <DialogTitle>{t('stitchkit.tokens.title')}</DialogTitle>
          <DialogDescription>{t('stitchkit.tokens.description')}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh]">
          <ProjectStack className="gap-4 pr-3">
            <Field>
              <FieldLabel htmlFor="stitchkit-tokens-json">{t('stitchkit.tokens.tokens')}</FieldLabel>
              <Textarea
                id="stitchkit-tokens-json"
                rows={10}
                className="font-mono text-xs/4"
                value={tokens}
                disabled={readOnly}
                onChange={(event) => setTokens(event.target.value)}
                data-testid="stitchkit-tokens-json"
              />
              {parseError && <FieldError>{parseError}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="stitchkit-tokens-import">{t('stitchkit.tokens.import')}</FieldLabel>
              <Textarea
                id="stitchkit-tokens-import"
                rows={4}
                className="font-mono text-xs/4"
                placeholder={t('stitchkit.tokens.importPlaceholder')}
                value={imported}
                disabled={readOnly}
                onChange={(event) => setImported(event.target.value)}
              />
              <ProjectRow className="gap-2">
                <Select value={format} onValueChange={(value) => setFormat(value as Format)}>
                  <SelectTrigger aria-label={t('stitchkit.tokens.format')} className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="w3c">{t('stitchkit.tokens.formatW3c')}</SelectItem>
                    <SelectItem value="tailwind">{t('stitchkit.tokens.formatTailwind')}</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="button" variant="outline" disabled={readOnly || !imported.trim()} onClick={() => void importTokens()}>
                  {t('stitchkit.tokens.importAction')}
                </Button>
                <Button type="button" variant="outline" onClick={() => void exportTokens()}>
                  {t('stitchkit.tokens.exportAction')}
                </Button>
              </ProjectRow>
            </Field>
            <Field>
              <FieldLabel htmlFor="stitchkit-design-md">{t('stitchkit.tokens.designMd')}</FieldLabel>
              <Textarea
                id="stitchkit-design-md"
                rows={6}
                value={designMd}
                disabled={readOnly}
                onChange={(event) => setDesignMd(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="stitchkit-rules-md">{t('stitchkit.tokens.rules')}</FieldLabel>
              <Textarea
                id="stitchkit-rules-md"
                rows={5}
                value={rules}
                disabled={readOnly}
                onChange={(event) => setRules(event.target.value)}
              />
            </Field>
          </ProjectStack>
        </ScrollArea>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('stitchkit.common.cancel')}
          </Button>
          <Button type="button" disabled={readOnly || save.isPending} onClick={submit} data-testid="stitchkit-tokens-save">
            {t('stitchkit.tokens.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
