import { describe, it, expect } from 'vitest'
import { isMeaningfulName, nameCharacterCount } from '~/composables/utils/useRecordName'

describe('useRecordName', () => {
  it('counts letters and digits only, Thai marks included', () => {
    expect(nameCharacterCount('-')).toBe(0)
    expect(nameCharacterCount(' A. ')).toBe(1)
    expect(nameCharacterCount('ก้อง')).toBe(4)
    expect(nameCharacterCount('Ann-Marie')).toBe(8)
  })

  it('accepts a name with 2+ letters or digits; leaves empty to `required`', () => {
    expect(isMeaningfulName('-')).toBe(false)
    expect(isMeaningfulName(' . ')).toBe(false)
    expect(isMeaningfulName('A')).toBe(false)
    expect(isMeaningfulName('Al')).toBe(true)
    expect(isMeaningfulName('บี')).toBe(true)
    expect(isMeaningfulName('')).toBe(true)
  })
})
