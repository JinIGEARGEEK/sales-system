import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const stage = (id: number, name: string, sortOrder: number, over: Partial<LeadStage> = {}): LeadStage => ({
  id, name, sort_order: sortOrder, is_active: true, is_qualified_stage: false, is_disqualified_stage: false,
  is_parked_stage: false, stale_days: null, description: null, created_at: new Date(), ...over,
})

// Lead statuses are Admin-configurable: the app reads a status's meaning
// from its flags, never its name.
describe('stores/leadStages', () => {
  beforeEach(() => useLeadStagesStore().$reset())
  afterEach(() => vi.restoreAllMocks())

  it('uses the seeded statuses until the list loads', () => {
    const store = useLeadStagesStore()
    expect(store.activeOptions.map(o => o.value)).toEqual(['New', 'Contacted', 'Qualified', 'Nurturing', 'Disqualified'])
    expect(store.defaultStatus).toBe('New')
    expect(store.isQualifiedStage('Qualified')).toBe(true)
    expect(store.isParkedStage('Nurturing')).toBe(true)
    expect(store.isDisqualifiedStage('Disqualified')).toBe(true)
  })

  it('reads meanings by flag, so renamed and added statuses still count', () => {
    const store = useLeadStagesStore()
    store.items = [
      stage(6, 'Proposal', 2),
      stage(1, 'Fresh', 0, { is_parked_stage: false }),
      stage(3, 'Ready', 3, { is_qualified_stage: true }),
      stage(4, 'On hold', 4, { is_parked_stage: true }),
      stage(5, 'Dead', 5, { is_disqualified_stage: true }),
      stage(2, 'Retired', 1, { is_active: false }),
    ]
    expect(store.activeOptions.map(o => o.value)).toEqual(['Fresh', 'Proposal', 'Ready', 'On hold', 'Dead'])
    expect(store.qualifiedStageName).toBe('Ready')
    expect(store.disqualifiedStageName).toBe('Dead')
    expect(store.isQualifiedStage('Qualified')).toBe(false)
    expect(store.isParkedStage('On hold')).toBe(true)
    expect(store.defaultStatus).toBe('Fresh')
  })

  it('turns flags into one meaning, and keeps a deactivated status selectable for the Lead that has it', () => {
    expect(leadStageMeaning(stage(1, 'A', 0, { is_parked_stage: true }))).toBe('parked')
    expect(leadStageMeaning(null)).toBe('normal')
    expect(isReservedLeadStageName(' converted ')).toBe(true)

    const store = useLeadStagesStore()
    store.items = [stage(1, 'New', 0), stage(2, 'Retired', 1, { is_active: false })]
    expect(store.meaningOf('Gone')).toBe('normal')
    expect(store.optionsWith('New').map(o => o.value)).toEqual(['New'])
    expect(store.optionsWith('Retired').map(o => o.value)).toEqual(['New', 'Retired'])
    expect(store.optionsWith('').map(o => o.value)).toEqual(['New'])
  })

  it('loads once for readers, and keeps the defaults if the request fails', async () => {
    const store = useLeadStagesStore()
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockRejectedValue(new Error('offline'))
    await Promise.all([store.ensureLoaded(), store.ensureLoaded()])
    expect(get).toHaveBeenCalledTimes(1)
    expect(store.activeOptions).toHaveLength(5)
  })

  it('refetches after a save, since claiming a flag clears it elsewhere', async () => {
    const store = useLeadStagesStore()
    const saved = stage(9, 'Proposal', 2)
    vi.spyOn(useNuxtApp().$api, 'post').mockResolvedValue({ data: { data: saved } })
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: { data: [stage(1, 'New', 0), saved] } })
    await store.add({ name: 'Proposal', sort_order: 2, is_qualified_stage: false, is_disqualified_stage: false, is_parked_stage: false })
    expect(get).toHaveBeenCalledWith('/admin/lead-stages')
    expect(store.items.map(s => s.name)).toEqual(['New', 'Proposal'])
  })
})
