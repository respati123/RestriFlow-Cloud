import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { toast } from '@/components/ui/toast'
import type { StitchkitEditorModel } from '../hooks/use-stitchkit-editor'

// On a "Varian: ..." page: flip between the variants of one round and choose one to replace the original screen.
export function VariantPicker({ model }: { model: StitchkitEditorModel }) {
  const { t } = useTranslation()
  const [round, setRound] = useState<number | null>(null)
  const page = model.pages.find((p) => p.id === model.pageId)
  const variants = model.pageScreens.flatMap(({ screen }) => (screen.variant ? [{ id: screen.id, ...screen.variant }] : []))
  variants.sort((a, b) => a.round - b.round || a.index - b.index)
  const rounds = [...new Set(variants.map((v) => v.round))]
  const activeRound = round !== null && rounds.includes(round) ? round : rounds[rounds.length - 1]
  const inRound = variants.filter((v) => v.round === activeRound)
  const info = inRound.find((v) => v.id === model.selection.screenId) ?? inRound[0]
  if (!page?.variantOf || !info) return null

  const show = (id: string) => {
    model.select({ screenId: id, nodeId: null })
    model.requestFit([id])
  }
  const choose = async () => {
    const original = model.state.screens[info.of]?.screen
    if (!(await model.run(model.api.chooseVariant(info.id)))) return
    toast.success(t('stitchkit.variants.picked', { n: info.index }))
    if (original) {
      model.openPage(original.pageId)
      model.select({ screenId: original.id, nodeId: null })
    }
  }

  return (
    <ProjectStack
      className="absolute bottom-16 left-1/2 z-20 w-[min(40rem,calc(100%-1.5rem))] -translate-x-1/2 gap-2 rounded-lg border border-border bg-popover p-3 shadow-md"
      data-testid="stitchkit-variants"
    >
      <ProjectRow className="flex-wrap items-center gap-1">
        <ProjectText className="mr-1 text-sm/5 font-medium">{t('stitchkit.variants.label')}</ProjectText>
        {inRound.map((v) => (
          <Button
            key={v.id}
            type="button"
            size="sm"
            variant={v.id === info.id ? 'default' : 'outline'}
            aria-pressed={v.id === info.id}
            aria-label={`${t('stitchkit.variants.label')} ${v.index}`}
            onClick={() => show(v.id)}
            data-testid={`stitchkit-variant-${v.index}`}
          >
            {v.index}
          </Button>
        ))}
        {rounds.length > 1 &&
          rounds.map((r) => (
            <Button
              key={r}
              type="button"
              size="sm"
              variant={r === activeRound ? 'secondary' : 'ghost'}
              onClick={() => setRound(r)}
              data-testid={`stitchkit-variant-round-${r}`}
            >
              {t('stitchkit.variants.round', { n: r })}
            </Button>
          ))}
        <Button
          type="button"
          size="sm"
          className="ml-auto"
          disabled={model.readOnly}
          onClick={() => void choose()}
          data-testid="stitchkit-variant-pick"
        >
          {t('stitchkit.variants.pick')}
        </Button>
      </ProjectRow>
      <ProjectStack className="gap-1" data-testid="stitchkit-variant-info">
        {(['axis', 'wins', 'cost'] as const).map((key) => (
          <ProjectRow key={key} className="items-baseline gap-3 text-xs/4">
            <ProjectText className="w-20 shrink-0 text-muted-foreground">{t(`stitchkit.variants.${key}`)}</ProjectText>
            <ProjectText>{info[key]}</ProjectText>
          </ProjectRow>
        ))}
      </ProjectStack>
    </ProjectStack>
  )
}
