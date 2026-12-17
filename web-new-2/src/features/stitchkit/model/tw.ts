// Copied from restri-ui/src/model/tw.ts. Keep the two in step.
/**
 * Manipulasi kelas utilitas Tailwind per "grup" (padding, warna latar, ukuran font, ...).
 * Dipakai kontrol visual di editor dan divalidasi ulang di server, jadi nilai dari klien
 * hanya diterima jika memang termasuk grup yang diminta.
 * Hanya token tanpa varian (tanpa `md:`, `hover:`, dst.) yang diubah; token bervarian dibiarkan.
 */

const SIDES = '(?:x|y|t|r|b|l|s|e)'
const FONT_SIZES = new Set(['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl'])
const TEXT_ALIGN = new Set(['left', 'center', 'right', 'justify', 'start', 'end'])
const TEXT_OTHER = new Set(['wrap', 'nowrap', 'balance', 'pretty', 'ellipsis', 'clip'])
const LENGTH = /^\[-?[0-9.]+(px|rem|em|%|vh|vw|ch|pt)\]$/
const BG_NON_COLOR =
  /^(auto|cover|contain|center|top|bottom|left|right|no-repeat|repeat.*|fixed|local|scroll|clip-.*|origin-.*|none|gradient-.*|linear-.*|radial-.*|conic-.*|blend-.*|\[url.*|\[length.*|\[position.*|\[image.*)$/
const SHADOW_SIZES = new Set(['', '2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', 'none', 'inner'])
const FONT_WEIGHT = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/
const BORDER_NON_COLOR = /^(solid|dashed|dotted|double|none|hidden|collapse|separate|spacing.*)$/

/** Nilai utilitas yang aman ditulis ke atribut class: tanpa spasi, tanda kutip, atau karakter HTML. */
const SAFE_TOKEN = /^-?[a-zA-Z0-9][a-zA-Z0-9_.\-/%[\]#(),:+*]*$/

function after(token: string, prefix: string): string | null {
  if (token === prefix) return ''
  return token.startsWith(`${prefix}-`) ? token.slice(prefix.length + 1) : null
}

const spacing = (prefix: string) => (t: string) => after(t, prefix) !== null && after(t, prefix) !== ''

export const STYLE_GROUPS: Record<string, (token: string) => boolean> = {
  display: (t: string) =>
    ['block', 'inline-block', 'inline', 'flex', 'inline-flex', 'grid', 'inline-grid', 'hidden', 'contents'].includes(t),
  flexDirection: (t: string) => ['flex-row', 'flex-col', 'flex-row-reverse', 'flex-col-reverse'].includes(t),
  justify: (t: string) => /^justify-(start|end|center|between|around|evenly|stretch|normal)$/.test(t),
  items: (t: string) => /^items-(start|end|center|baseline|stretch)$/.test(t),
  gap: spacing('gap'),
  padding: spacing('p'),
  paddingX: spacing('px'),
  paddingY: spacing('py'),
  paddingTop: spacing('pt'),
  paddingRight: spacing('pr'),
  paddingBottom: spacing('pb'),
  paddingLeft: spacing('pl'),
  margin: spacing('m'),
  marginX: spacing('mx'),
  marginY: spacing('my'),
  marginTop: spacing('mt'),
  marginRight: spacing('mr'),
  marginBottom: spacing('mb'),
  marginLeft: spacing('ml'),
  width: spacing('w'),
  height: spacing('h'),
  background: (t) => {
    const v = after(t, 'bg')
    return v !== null && v !== '' && !BG_NON_COLOR.test(v)
  },
  textColor: (t) => {
    const v = after(t, 'text')
    return v !== null && v !== '' && !FONT_SIZES.has(v) && !TEXT_ALIGN.has(v) && !TEXT_OTHER.has(v) && !LENGTH.test(v)
  },
  fontSize: (t) => {
    const v = after(t, 'text')
    return v !== null && (FONT_SIZES.has(v) || LENGTH.test(v))
  },
  fontWeight: (t) => /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/.test(t),
  fontFamily: (t) => t.startsWith('font-') && !FONT_WEIGHT.test(t),
  textAlign: (t) => t.startsWith('text-') && TEXT_ALIGN.has(t.slice(5)),
  rounded: (t) => (t === 'rounded' || t.startsWith('rounded-')) && !/^rounded-(t|r|b|l|s|e|tl|tr|br|bl|ss|se|ee|es)(-|$)/.test(t),
  borderWidth: (t) => {
    if (t === 'border') return true
    const v = after(t, 'border')
    return v !== null && (/^(0|1|2|4|8)$/.test(v) || LENGTH.test(v))
  },
  borderColor: (t) => {
    const v = after(t, 'border')
    if (v === null || v === '' || /^(0|1|2|4|8)$/.test(v) || LENGTH.test(v)) return false
    return !new RegExp(`^${SIDES}(-|$)`).test(v) && !BORDER_NON_COLOR.test(v)
  },
  shadow: (t) => (t === 'shadow' || t.startsWith('shadow-')) && SHADOW_SIZES.has(t === 'shadow' ? '' : t.slice(7)),
  opacity: spacing('opacity'),
  overflow: (t) => /^overflow-(hidden|auto|scroll|visible|clip)$/.test(t),
}

export type StyleGroup =
  | 'display'
  | 'flexDirection'
  | 'justify'
  | 'items'
  | 'gap'
  | 'padding'
  | 'paddingX'
  | 'paddingY'
  | 'paddingTop'
  | 'paddingRight'
  | 'paddingBottom'
  | 'paddingLeft'
  | 'margin'
  | 'marginX'
  | 'marginY'
  | 'marginTop'
  | 'marginRight'
  | 'marginBottom'
  | 'marginLeft'
  | 'width'
  | 'height'
  | 'background'
  | 'textColor'
  | 'fontSize'
  | 'fontWeight'
  | 'fontFamily'
  | 'textAlign'
  | 'rounded'
  | 'borderWidth'
  | 'borderColor'
  | 'shadow'
  | 'opacity'
  | 'overflow'
export const STYLE_GROUP_NAMES = Object.keys(STYLE_GROUPS) as StyleGroup[]

const inGroup = (group: string, token: string): boolean => STYLE_GROUPS[group]?.(token) === true

export function splitClasses(cls: string): string[] {
  return cls.split(/\s+/).filter(Boolean)
}

const hasVariant = (t: string) => (t.includes(':') && !/^\[/.test(t)) || t.startsWith('!')

/** Token utilitas dasar (tanpa varian) milik grup ini; yang terakhir menang, seperti urutan CSS. */
export function getUtility(cls: string, group: StyleGroup): string | null {
  let found: string | null = null
  for (const t of splitClasses(cls)) if (!hasVariant(t) && inGroup(group, t)) found = t
  return found
}

/** Ganti nilai grup: token lama grup itu dibuang, token baru ditambahkan di akhir. `null` = hapus saja. */
export function setUtility(cls: string, group: StyleGroup, value: string | null): string {
  const kept = splitClasses(cls).filter((t) => hasVariant(t) || !inGroup(group, t))
  if (value) kept.push(value)
  return kept.join(' ')
}

/** Validasi nilai dari klien: aman ditulis ke class dan benar-benar anggota grup. Mengembalikan pesan error atau null. */
export function validateUtility(group: string, value: string | null): string | null {
  if (!(group in STYLE_GROUPS)) return `grup gaya tidak dikenal: ${group}`
  if (value === null) return null
  if (value.length > 80 || !SAFE_TOKEN.test(value)) return `nilai tidak valid untuk ${group}: ${value}`
  if (!inGroup(group, value)) return `"${value}" bukan utilitas grup ${group}`
  return null
}

/** Bagian nilai dari token, mis. ("p-4","p") → "4"; ("p-[13px]","p") → "[13px]". */
export function utilityValue(token: string | null, prefix: string): string {
  if (!token) return ''
  return token === prefix ? '' : token.slice(prefix.length + 1)
}
