// Ported from the old Stitchkit editor (web/src/editor/catalog.ts), without the Foundations block: tokens live in the Tokens panel.
import { componentGroup, componentVariantNames } from './component'
import type { ComponentGroup, NodeRow, ScreenDoc } from './node'
import { type PropValues, propCombinations } from './props'

/**
 * Kanvas Komponen sebagai design system: Foundations (dari token proyek), lalu Base components, lalu
 * Patterns. Posisi dihitung otomatis dari data, bukan dari x/y yang tersimpan, sehingga katalog selalu rapi.
 * Setiap varian komponen (stateVariants) tampil sebagai frame pratinjau di kanan masternya.
 */

export const CATALOG_WIDTH = 1800
const SECTION_TITLE = 96
const SECTION_GAP = 160
const ROW_GAP = 120
const ITEM_GAP = 96
const VARIANT_GAP = 40
/** Ruang untuk label nama di atas frame dan caption varian di bawahnya (lihat Canvas). */
const LABEL = 36
const CAPTION = 40

export interface CatalogFrame {
  id: string
  x: number
  y: number
  width: number
  /** Master: lebar label = lebar master + semua variannya, agar nama tidak terpotong frame yang sempit. */
  labelWidth?: number
  /**
   * Frame pratinjau semua varian satu master, berjajar dalam satu iframe (id virtual `<master>~variants`).
   * Satu iframe untuk semua varian, bukan satu per varian: jumlah iframe jauh lebih sedikit, kanvas lebih cepat.
   */
  strip?: { masterId: string; variants: string[]; cellWidth: number; gap: number; cells?: PropCell[] }
}

/** Sel strip kombinasi properti: label kombinasi dan nilainya (diterapkan sebagai props instance). */
export interface PropCell {
  label: string
  values: PropValues
}

/** Batas sel per master untuk kombinasi properti (default di depan). Sisanya tidak ditampilkan di katalog. */
export const PROP_CELL_CAP = 12

export interface CatalogSection {
  key: ComponentGroup
  x: number
  y: number
  count?: number
}

export interface CatalogLayout {
  frames: CatalogFrame[]
  sections: CatalogSection[]
  bounds: { x: number; y: number; w: number; h: number }
}

export const stripId = (masterId: string) => `${masterId}~variants`

/** Katalog komponen satu page. `originY` = tepi atas katalog di kanvas (di bawah layar page itu). */
export function catalogLayout(components: ScreenDoc[], contentHeights: Record<string, number>, originY = 0): CatalogLayout {
  const frames: CatalogFrame[] = []
  const sections: CatalogSection[] = []
  const heightOf = (id: string, fallback: number) => Math.max(fallback, contentHeights[id] ?? 0)

  let y = originY

  for (const group of ['base', 'pattern'] as const) {
    const docs = components.filter((d) => componentGroup(d) === group).sort((a, b) => a.screen.name.localeCompare(b.screen.name))
    sections.push({ key: group, x: 0, y, count: docs.length })
    y += SECTION_TITLE
    let x = 0
    let rowHeight = 0
    for (const doc of docs) {
      // Master dengan properti: satu sel per kombinasi nilai. Tanpa properti: satu sel per varian (perilaku lama).
      const propDefs = doc.screen.propDefs && Object.keys(doc.screen.propDefs).length ? doc.screen.propDefs : undefined
      const cells: PropCell[] | undefined = propDefs
        ? propCombinations(propDefs, PROP_CELL_CAP).map((c) => ({ label: c.label, values: c.values }))
        : undefined
      const variants = cells ? cells.map((c) => c.label) : componentVariantNames(doc.nodes)
      const w = doc.screen.width
      const itemWidth = w + variants.length * (w + VARIANT_GAP)
      if (x > 0 && x + itemWidth > CATALOG_WIDTH) {
        y += rowHeight + ROW_GAP
        x = 0
        rowHeight = 0
      }
      const top = y + LABEL
      frames.push({ id: doc.screen.id, x, y: top, width: w, labelWidth: itemWidth })
      let h = heightOf(doc.screen.id, doc.screen.height)
      if (variants.length) {
        const id = stripId(doc.screen.id)
        frames.push({
          id,
          x: x + w + VARIANT_GAP,
          y: top,
          width: variants.length * w + (variants.length - 1) * VARIANT_GAP,
          strip: { masterId: doc.screen.id, variants, cellWidth: w, gap: VARIANT_GAP, ...(cells ? { cells } : {}) },
        })
        h = Math.max(h, heightOf(id, doc.screen.height))
      }
      rowHeight = Math.max(rowHeight, LABEL + h + (variants.length ? CAPTION : 0))
      x += itemWidth + ITEM_GAP
    }
    y += (docs.length ? rowHeight : 0) + SECTION_GAP
  }
  return { frames, sections, bounds: { x: 0, y: originY, w: CATALOG_WIDTH, h: y - SECTION_GAP - originY } }
}

/**
 * Node virtual untuk frame strip varian: baris flex berisi satu sel per varian. Setiap sel selebar master
 * dan berupa kolom flex (seperti root iframe master), berisi instance master dengan varian itu.
 */
export function stripNodes(
  masterId: string,
  variants: string[],
  cellWidth: number,
  gap: number,
  minHeight = 0,
  cells?: PropCell[],
): NodeRow[] {
  const sid = stripId(masterId)
  const base = { screenId: sid, text: null, attrs: {}, overrides: {}, rev: 0, linkScreenId: null } as const
  const nodes: NodeRow[] = [
    {
      ...base,
      id: sid,
      parentId: null,
      position: 0,
      tag: 'div',
      name: 'variants',
      class: `flex items-start gap-[${gap}px]`,
      componentId: null,
    },
  ]
  variants.forEach((variant, i) => {
    const cell = `${sid}/${i}`
    // Kartu sel meniru frame pratinjau lama: putih, garis putus-putus di dalam (tidak mengubah lebar isi),
    // dan minimal setinggi frame master.
    const card = `bg-background outline-1 outline-dashed -outline-offset-1 outline-violet-300${minHeight > 0 ? ` min-h-[${minHeight}px]` : ''}`
    nodes.push({
      ...base,
      id: cell,
      parentId: sid,
      position: i,
      tag: 'div',
      name: variant,
      class: `flex flex-col shrink-0 w-[${cellWidth}px] ${card}`,
      componentId: null,
    })
    // Sel kombinasi memberi props; sel varian lama memakai componentVariant.
    const instance = cells ? { componentProps: cells[i]?.values ?? {} } : { componentVariant: variant }
    nodes.push({
      ...base,
      id: `${cell}/i`,
      parentId: cell,
      position: 0,
      tag: 'div',
      name: variant,
      class: '',
      componentId: masterId,
      ...instance,
    })
  })
  return nodes
}
