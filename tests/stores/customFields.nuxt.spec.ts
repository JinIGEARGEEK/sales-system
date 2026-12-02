import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { apiError, apiResponse } from '../factories'

const def = (id: number, over: Partial<CustomFieldDefinition> = {}): CustomFieldDefinition => ({
  id,
  entity: 'deal',
  key: `field_${id}`,
  label: `Field ${id}`,
  type: 'text',
  options: null,
  required: false,
  sort_order: 0,
  is_active: true,
  created_at: new Date('2026-12-01T00:00:00Z'),
  ...over,
})

describe('stores/customFields', () => {
  beforeEach(() => useCustomFieldsStore().$reset())
  afterEach(() => vi.restoreAllMocks())

  it('activeFor is one entity\'s active definitions in sort order; forEntity keeps inactive ones', () => {
    const store = useCustomFieldsStore()
    store.items = [
      def(1, { sort_order: 2 }),
      def(2, { sort_order: 1 }),
      def(3, { sort_order: 0, is_active: false }),
      def(4, { entity: 'company' }),
    ]
    expect(store.activeFor('deal').map(d => d.id)).toEqual([2, 1])
    expect(store.forEntity('deal').map(d => d.id)).toEqual([3, 2, 1])
    expect(store.activeFor('company').map(d => d.id)).toEqual([4])
    expect(store.byKey('deal', 'field_3')?.is_active).toBe(false)
  })

  it('fetchAll parses dates and normalizes options; ensureLoaded fetches once', async () => {
    const getSpy = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue(apiResponse([
      { ...def(1), created_at: '2026-12-01T00:00:00Z', options: undefined },
    ]) as never)
    const store = useCustomFieldsStore()
    await store.ensureLoaded()
    await store.ensureLoaded()
    expect(getSpy).toHaveBeenCalledTimes(1)
    expect(getSpy).toHaveBeenCalledWith('/admin/custom-fields')
    expect(store.items[0]?.created_at).toBeInstanceOf(Date)
    expect(store.items[0]?.options).toBeNull()
  })

  it('add POSTs and appends; update PATCHes and replaces in place', async () => {
    const api = useNuxtApp().$api
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ ...def(5, { type: 'select', options: ['Gold'] }), created_at: '2026-12-02T00:00:00Z' }) as never)
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue(apiResponse({ ...def(5, { label: 'Tier', type: 'select', options: ['Gold', 'Silver'] }), created_at: '2026-12-02T00:00:00Z' }) as never)
    const store = useCustomFieldsStore()

    await store.add({ entity: 'deal', key: 'field_5', label: 'Field 5', type: 'select', options: ['Gold'], required: false, sort_order: 0 })
    expect(postSpy).toHaveBeenCalledWith('/admin/custom-fields', expect.objectContaining({ key: 'field_5', type: 'select' }))
    expect(store.items).toHaveLength(1)

    await store.update(5, { label: 'Tier', options: ['Gold', 'Silver'], required: false, sort_order: 0 })
    expect(patchSpy).toHaveBeenCalledWith('/admin/custom-fields/5', { label: 'Tier', options: ['Gold', 'Silver'], required: false, sort_order: 0 })
    expect(store.items[0]?.label).toBe('Tier')
    expect(store.items[0]?.options).toEqual(['Gold', 'Silver'])
  })

  it('remove deactivates locally instead of splicing (stored values keep their label)', async () => {
    vi.spyOn(useNuxtApp().$api, 'delete').mockResolvedValue({ data: '' } as never)
    const store = useCustomFieldsStore()
    store.items = [def(1)]
    await store.remove(1)
    expect(store.items).toHaveLength(1)
    expect(store.items[0]?.is_active).toBe(false)
    expect(store.activeFor('deal')).toEqual([])
  })
})

describe('useCustomFields helpers', () => {
  const defs = [
    def(1, { key: 'budget', type: 'text' }),
    def(2, { key: 'seats', type: 'number' }),
    def(3, { key: 'go_live', type: 'date' }),
    def(4, { key: 'tier', type: 'select', options: ['Gold'] }),
    def(5, { key: 'nda', type: 'checkbox' }),
  ]

  it('round-trips stored values through the form shape', () => {
    expect(customFieldFormValues({ budget: 'BC', seats: 12.5, nda: false, retired: 'x' }))
      .toEqual({ budget: 'BC', seats: '12.5', nda: false, retired: 'x' })
    expect(customFieldFormValues(undefined)).toEqual({})
  })

  it('update changes send every active key, null when empty; create values drop the empties', () => {
    const values: CustomFieldFormValues = { budget: '  BC-1 ', seats: '1,200', go_live: '', nda: true, retired: 'x' }
    expect(customFieldChanges(defs, values)).toEqual({ budget: 'BC-1', seats: 1200, go_live: null, tier: null, nda: true })
    expect(customFieldCreateValues(defs, values)).toEqual({ budget: 'BC-1', seats: 1200, nda: true })
  })

  it('an unparseable number goes as typed so the API 422 lands on its input', () => {
    expect(customFieldApiValue(defs[1]!, 'abc')).toBe('abc')
    expect(customFieldApiValue(defs[1]!, 7)).toBe(7)
  })

  it('rules follow required and the API length caps', () => {
    expect(customFieldRules(def(1, { required: true }))).toBe('required|max:500')
    expect(customFieldRules(def(1, { type: 'long_text' }))).toBe('max:5000')
    expect(customFieldRules(def(1, { type: 'checkbox' }))).toBe('')
    expect(customFieldName('tier')).toBe('custom_fields.tier')
  })
})

describe('useApiFieldErrors with nested custom field values', () => {
  it('a Form values object\'s nested custom_fields keys count as rendered fields', () => {
    const show = useApiFieldErrors()
    const setErrors = vi.fn()
    const err = apiError(422, { code: 'VALIDATION_ERROR', fields: { 'custom_fields.tier': ['not_an_option'], 'title': ['required'] } })
    const allShown = show(err, setErrors, { title: '', custom_fields: { tier: 'Bronze' } })
    expect(allShown).toBe(true)
    expect(Object.keys(setErrors.mock.calls[0]![0])).toEqual(['custom_fields.tier', 'title'])
  })
})
