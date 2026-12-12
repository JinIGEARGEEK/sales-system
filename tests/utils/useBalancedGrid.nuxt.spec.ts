import { describe, expect, it } from 'vitest'
import { balancedColumns } from '~/composables/utils/useBalancedGrid'

// 192px tiles with an 8px gap: 1200px fits 6 per row.
const cols = (count: number, width = 1200) => balancedColumns(count, width, 192, 8)

describe('balancedColumns', () => {
  it('puts everything on one row when it fits', () => {
    expect(cols(6)).toBe(6)
    expect(cols(4)).toBe(4)
  })

  it('spreads the rest so rows come out even', () => {
    expect(cols(8)).toBe(4) // 4 + 4, not 6 + 2
    expect(cols(7)).toBe(4) // 4 + 3
    expect(cols(9)).toBe(5) // 5 + 4
    expect(cols(12)).toBe(6)
    expect(cols(13)).toBe(5) // 3 rows: 5 + 5 + 3
  })

  it('narrows with the width', () => {
    expect(cols(8, 800)).toBe(4) // 4 fit: 4 + 4
    expect(cols(8, 600)).toBe(3) // 3 fit: 3 + 3 + 2
    expect(cols(8, 150)).toBe(1)
  })

  it('handles nothing to place', () => {
    expect(cols(0)).toBe(1)
  })
})
