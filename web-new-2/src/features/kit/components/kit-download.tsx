import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/ui/code-block'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { installCommand, type KitItem, type KitLayout, type KitRole, kitZip } from '../kit.model'

const LAYOUTS: KitLayout[] = ['claude', 'agents']

// A role as one zip, laid out for Claude (.claude) or for .agents, and the same install as a CLI command.
export function KitDownload({ workspaceId, role, items }: { workspaceId: string; role: KitRole; items: KitItem[] }) {
  const { t } = useTranslation()
  const [layout, setLayout] = useState<KitLayout>('claude')

  function download() {
    const url = URL.createObjectURL(new Blob([kitZip(items, layout)], { type: 'application/zip' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `restriflow-${role}.zip`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <ProjectStack data-testid="kit-download" className="gap-3">
      <FieldTitle>{t('kit.download.title')}</FieldTitle>
      <FieldDescription className="text-xs/4">{t('kit.download.description')}</FieldDescription>
      <ProjectRow className="flex-wrap items-center gap-2">
        {LAYOUTS.map((item) => (
          <Button
            key={item}
            type="button"
            size="sm"
            variant={item === layout ? 'default' : 'outline'}
            aria-pressed={item === layout}
            onClick={() => setLayout(item)}
          >
            {t(`kit.layout.${item}`)}
          </Button>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={download}>
          {t('kit.download.zip')}
        </Button>
      </ProjectRow>
      <CodeBlock
        code={installCommand(workspaceId, role, layout)}
        copyLabel={t('kit.sheet.copy')}
        copiedLabel={t('kit.sheet.copied')}
        testId="kit-command"
      />
    </ProjectStack>
  )
}
