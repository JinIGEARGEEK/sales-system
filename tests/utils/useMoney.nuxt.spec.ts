import { describe, it, expect } from 'vitest'

describe('VAT_PERCENT', () => {
  it('is Thai VAT, 7 percent', () => {
    expect(VAT_PERCENT).toBe(7)
  })
})

describe('roundSatang', () => {
  it('rounds to whole satang (2 decimals)', () => {
    expect(roundSatang(10.004)).toBe(10)
    expect(roundSatang(10.006)).toBe(10.01)
    expect(roundSatang(1234.5)).toBe(1234.5)
  })

  it('leaves whole baht and zero alone', () => {
    expect(roundSatang(0)).toBe(0)
    expect(roundSatang(100)).toBe(100)
  })

  it('rounds a negative amount symmetrically toward the nearest satang', () => {
    expect(roundSatang(-10.004)).toBe(-10)
    expect(roundSatang(-10.006)).toBe(-10.01)
  })
})
