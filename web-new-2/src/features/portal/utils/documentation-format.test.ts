import { expect, it } from 'vitest'
import { parseDocumentation } from './documentation-format'

it('parses bold-labeled endpoint documentation into lead summary and structured entries', () => {
  const raw = [
    '**Tujuan:** Mengakhiri sesi web yang sedang dipakai dan menghapus cookie.',
    '**Dipakai oleh:** Portal web.',
    '**Posisi di flow:** Langkah 2 Sign In. Sebelum: 1 Login.',
    '**Auth:** Cookie `apidocs_session`. Tidak diperiksa asalnya.',
    '**Belum diketahui:** Tidak ada.',
  ].join('\n')

  const parsed = parseDocumentation(raw)
  expect(parsed.lead).toBe('Mengakhiri sesi web yang sedang dipakai dan menghapus cookie.')
  expect(parsed.entries).toEqual([
    { label: 'Dipakai oleh', value: 'Portal web.' },
    { label: 'Posisi di flow', value: 'Langkah 2 Sign In. Sebelum: 1 Login.' },
    { label: 'Auth', value: 'Cookie apidocs_session. Tidak diperiksa asalnya.' },
    { label: 'Belum diketahui', value: 'Tidak ada.' },
  ])
  expect(parsed.paragraphs).toEqual([])
})

it('preserves plain prose paragraphs when no bold labels are present', () => {
  const parsed = parseDocumentation('Returns the current user.\n- Requires session cookie')
  expect(parsed.lead).toBeNull()
  expect(parsed.entries).toEqual([])
  expect(parsed.paragraphs).toEqual(['Returns the current user.', '• Requires session cookie'])
})
