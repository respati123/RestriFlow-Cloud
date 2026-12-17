// Copied from restri-ui/src/model/props.ts. Keep the two in step.

/**
 * Properti komponen (P4-1). Master mendeklarasikan properti: enum (mis. size: sm | md | lg) dan boolean
 * (mis. checked, disabled). Instance memilih nilainya lewat `props`, dan setiap nilai diterjemahkan menjadi
 * nama varian yang sudah didefinisikan pada node master (stateVariants):
 *   - enum `size` bernilai `sm`      → varian `size-sm`
 *   - boolean `checked` bernilai true → varian `checked`; false → varian `not-checked`
 * Varian dari beberapa properti digabung. Varian lama (componentVariant) tetap berjalan seperti dulu.
 * Slot (isi yang bisa diganti) sudah ditangani oleh override teks dan atribut per instance.
 */

export type PropDef = { type: 'enum'; values: string[]; default: string } | { type: 'boolean'; default: boolean }
export type PropDefs = Record<string, PropDef>
export type PropValues = Record<string, string | boolean>

/** Nama varian yang dihasilkan sebuah nilai properti (dipakai juga oleh pemeriksa dan editor). */
export function variantForProp(name: string, def: PropDef, value: string | boolean): string {
  if (def.type === 'enum') return `${name}-${String(value)}`
  return value ? name : `not-${name}`
}

/**
 * Varian yang aktif untuk sebuah instance: nilai yang dipilih, atau default bila belum dipilih.
 * Urutan mengikuti deklarasi properti sehingga hasilnya stabil.
 */
export function resolvePropVariants(defs: PropDefs | undefined, values: PropValues | null | undefined): string[] {
  if (!defs) return []
  return Object.entries(defs).map(([name, def]) => {
    const raw = values?.[name]
    const value =
      raw !== undefined &&
      (def.type === 'boolean' ? typeof raw === 'boolean' : typeof raw === 'string' && def.type === 'enum' && def.values.includes(raw))
        ? raw
        : def.default
    return variantForProp(name, def, value)
  })
}

/** Galat pertama dari nilai properti instance yang tidak cocok dengan definisi master, atau null. */
export function propValueError(defs: PropDefs, values: PropValues): string | null {
  for (const [name, value] of Object.entries(values)) {
    const def = defs[name]
    if (!def) return `Properti "${name}" tidak dideklarasikan di komponen`
    if (def.type === 'boolean' && typeof value !== 'boolean') return `Properti "${name}" harus true atau false`
    if (def.type === 'enum' && (typeof value !== 'string' || !def.values.includes(value))) {
      return `Properti "${name}" harus salah satu dari: ${def.values.join(', ')}`
    }
  }
  return null
}

/** Nilai properti yang dipakai saat menampilkan instance tertentu (nilai default untuk yang tidak diisi). */
export function effectiveProps(defs: PropDefs | undefined, values: PropValues | null | undefined): PropValues {
  const out: PropValues = {}
  for (const [name, def] of Object.entries(defs ?? {})) {
    const raw = values?.[name]
    out[name] = raw !== undefined ? raw : def.default
  }
  return out
}

/** Satu kombinasi nilai properti: kunci (nilai digabung "|", urutan deklarasi), label, dan varian yang aktif. */
export interface PropCombination {
  key: string
  label: string
  values: PropValues
  names: string[]
}

/**
 * Kombinasi nilai properti (enum × boolean), kombinasi default selalu di depan, dibatasi `max`.
 * Dipakai ekspor React (kondisi per kombinasi) dan katalog (satu sel per kombinasi).
 */
export function propCombinations(defs: PropDefs, max: number): PropCombination[] {
  const names = Object.keys(defs)
  const axes = names.map((name) => {
    const def = defs[name]
    return def?.type === 'enum' ? def.values : [false, true]
  })
  let combos: PropValues[] = [{}]
  names.forEach((name, i) => {
    combos = combos.flatMap((c) => (axes[i] ?? []).map((v) => ({ ...c, [name]: v as string | boolean })))
  })
  const keyOf = (values: PropValues) => names.map((name) => String(values[name])).join('|')
  const defaultKey = keyOf(effectiveProps(defs, {}))
  const ordered = [...combos.filter((c) => keyOf(c) === defaultKey), ...combos.filter((c) => keyOf(c) !== defaultKey)]
  return ordered.slice(0, max).map((values) => ({
    key: keyOf(values),
    label: names.map((name) => `${name}: ${String(values[name])}`).join(', '),
    values,
    names: resolvePropVariants(defs, values),
  }))
}
