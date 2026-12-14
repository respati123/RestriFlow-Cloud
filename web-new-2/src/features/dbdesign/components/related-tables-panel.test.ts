import { describe, expect, it } from 'vitest'
import { busLines } from './related-tables-panel'

describe('busLines', () => {
  it('runs the trunk down to a column row that sits below the only table chip', () => {
    const lines = busLines('left', [{ tableId: 'audit', x: 100, y: 20 }], [{ column: 'id', y: 90, tables: ['audit'] }], 120, 132)
    expect(lines.map((line) => line.d)).toEqual(['M100,20 H120', 'M120,20 V90', 'M120,90 H132'])
  })

  it('draws nothing for a side without tables', () => {
    expect(busLines('right', [], [{ column: 'id', y: 10, tables: [] }], 0, 0)).toEqual([])
  })
})
