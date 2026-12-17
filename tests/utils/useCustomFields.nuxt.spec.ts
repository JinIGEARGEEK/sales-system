import { describe, it, expect } from 'vitest'

const def = (over: Partial<CustomFieldDefinition>): CustomFieldDefinition => ({
  id: 1,
  entity: 'deal',
  key: 'k',
  label: 'K',
  type: 'text',
  required: false,
  is_active: true,
  ...over,
}) as CustomFieldDefinition

describe('customFieldName', () => {
  it('matches the API\'s 422 fields key', () => {
    expect(customFieldName('po_number')).toBe('custom_fields.po_number')
  })
})

describe('customFieldFormValues', () => {
  it('keeps booleans and turns everything else into text, retired keys included', () => {
    expect(customFieldFormValues({ a: true, b: 5, c: 'x' })).toEqual({ a: true, b: '5', c: 'x' })
  })

  it('is empty for nothing stored', () => {
    expect(customFieldFormValues(null)).toEqual({})
    expect(customFieldFormValues(undefined)).toEqual({})
  })
})

describe('customFieldApiValue', () => {
  it('trims text and treats blank as null', () => {
    expect(customFieldApiValue(def({ type: 'text' }), '  hi ')).toBe('hi')
    expect(customFieldApiValue(def({ type: 'text' }), '   ')).toBeNull()
    expect(customFieldApiValue(def({ type: 'text' }), undefined)).toBeNull()
  })

  it('parses numbers, with thousands separators, and sends unparseable text as typed', () => {
    expect(customFieldApiValue(def({ type: 'number' }), '1,250.5')).toBe(1250.5)
    expect(customFieldApiValue(def({ type: 'number' }), 7)).toBe(7)
    expect(customFieldApiValue(def({ type: 'number' }), 'abc')).toBe('abc')
  })

  it('sends a checkbox only when it is a real boolean', () => {
    expect(customFieldApiValue(def({ type: 'checkbox' }), false)).toBe(false)
    expect(customFieldApiValue(def({ type: 'checkbox' }), true)).toBe(true)
    expect(customFieldApiValue(def({ type: 'checkbox' }), '')).toBeNull()
  })
})

describe('customFieldChanges / customFieldCreateValues', () => {
  const defs = [
    def({ key: 'po', type: 'text' }),
    def({ key: 'qty', type: 'number' }),
    def({ key: 'vip', type: 'checkbox' }),
  ]

  it('an update names every active definition, null when empty, and skips retired keys', () => {
    expect(customFieldChanges(defs, { po: 'A1', retired: 'old' })).toEqual({ po: 'A1', qty: null, vip: null })
  })

  it('a create sends only the filled-in values, a false checkbox included', () => {
    expect(customFieldCreateValues(defs, { po: '', qty: '3', vip: false })).toEqual({ qty: 3, vip: false })
  })
})

describe('customFieldRules', () => {
  it('joins required with the text length caps', () => {
    expect(customFieldRules(def({ type: 'text', required: true }))).toBe('required|max:500')
    expect(customFieldRules(def({ type: 'long_text' }))).toBe('max:5000')
    expect(customFieldRules(def({ type: 'number' }))).toBe('')
    expect(customFieldRules(def({ type: 'date', required: true }))).toBe('required')
  })
})
