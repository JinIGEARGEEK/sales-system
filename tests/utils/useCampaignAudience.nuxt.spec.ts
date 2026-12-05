import { describe, it, expect } from 'vitest'
import { campaignTargetKey, useCampaignAudience } from '~/composables/utils/useCampaignAudience'
import { CAMPAIGN_MAX_TARGETS, CAMPAIGN_TYPES, campaignFilterTypes, fetchUpTo } from '~/composables/utils/useCampaignTargeting'

const company = (id: number): CampaignTarget => ({ type: 'company', id, name: `Company ${id}` })

const setup = (...ids: number[]) => {
  const matched = ref(ids.map(company))
  return { matched, audience: useCampaignAudience(matched) }
}

describe('useCampaignAudience', () => {
  it('auto: everyone matched is in until left out, and Add all back restores them', () => {
    const { audience } = setup(1, 2, 3)
    expect(audience.selected.value.map(t => t.id)).toEqual([1, 2, 3])

    audience.toggle(company(2))
    expect(audience.selected.value.map(t => t.id)).toEqual([1, 3])
    expect(audience.excludedCount.value).toBe(1)
    expect(audience.isChosen(company(2))).toBe(false)

    audience.addAllBack()
    expect(audience.selected.value).toHaveLength(3)
  })

  it('auto: a left-out name stays out after the matches are refetched', () => {
    const { matched, audience } = setup(1, 2)
    audience.toggle(company(2))
    matched.value = [company(2), company(3)]
    expect(audience.selected.value.map(t => t.id)).toEqual([3])
  })

  it('manual: starts empty, never a copy of the auto match', () => {
    const { audience } = setup(1, 2, 3)
    audience.toggle(company(1)) // left out in auto
    audience.mode.value = 'manual'
    expect(audience.selected.value).toEqual([])
    expect(audience.pickedCount.value).toBe(0)
  })

  it('manual: picks survive a new search and keep their pick order', () => {
    const { matched, audience } = setup(1, 2)
    audience.mode.value = 'manual'
    audience.toggle(company(2))
    matched.value = [company(7)]
    audience.toggle(company(7))
    expect(audience.selected.value.map(t => t.id)).toEqual([2, 7])

    audience.toggle(company(2))
    expect(audience.selected.value.map(t => t.id)).toEqual([7])
  })

  it('switching modes loses neither the picks nor the left-out names', () => {
    const { audience } = setup(1, 2, 3)
    audience.toggle(company(1))
    audience.mode.value = 'manual'
    audience.toggle(company(3))
    audience.mode.value = 'auto'
    expect(audience.selected.value.map(t => t.id)).toEqual([2, 3])
    audience.mode.value = 'manual'
    expect(audience.selected.value.map(t => t.id)).toEqual([3])
  })

  it('Pick all shown adds the current matches; Clear picks empties them', () => {
    const { audience } = setup(1, 2)
    audience.mode.value = 'manual'
    expect(audience.allShownPicked.value).toBe(false)
    audience.pickAllShown()
    expect(audience.pickedCount.value).toBe(2)
    expect(audience.allShownPicked.value).toBe(true)
    audience.clearPicked()
    expect(audience.pickedCount.value).toBe(0)
  })

  it(`stops picking at ${CAMPAIGN_MAX_TARGETS}`, () => {
    const ids = Array.from({ length: CAMPAIGN_MAX_TARGETS + 5 }, (_, i) => i + 1)
    const { audience } = setup(...ids)
    audience.mode.value = 'manual'
    audience.pickAllShown()
    expect(audience.pickedCount.value).toBe(CAMPAIGN_MAX_TARGETS)
    expect(audience.pickLimitReached.value).toBe(true)
    audience.toggle(company(CAMPAIGN_MAX_TARGETS + 1))
    expect(audience.pickedCount.value).toBe(CAMPAIGN_MAX_TARGETS)
  })

  it('reset empties both modes (a target-kind switch)', () => {
    const { audience } = setup(1, 2)
    audience.toggle(company(1))
    audience.mode.value = 'manual'
    audience.toggle(company(2))
    audience.reset()
    expect(audience.pickedCount.value).toBe(0)
    audience.mode.value = 'auto'
    expect(audience.excludedCount.value).toBe(0)
  })

  it('keys a target by kind and id, so a Lead and a Company with the same id differ', () => {
    expect(campaignTargetKey({ type: 'lead', id: 4 })).not.toBe(campaignTargetKey({ type: 'company', id: 4 }))
  })
})

describe('campaignFilterTypes', () => {
  it('lists every offered type, plus a retired one only while a campaign still has it', () => {
    expect(campaignFilterTypes([{ type: 'win_back' }])).toEqual(CAMPAIGN_TYPES)
    expect(campaignFilterTypes([{ type: 'new_channel' }, { type: 'new_channel' }])).toEqual([...CAMPAIGN_TYPES, 'new_channel'])
  })
})

describe('campaign run size limit', () => {
  it('caps manual picks at the given limit', () => {
    const matched = ref([1, 2, 3].map(company))
    const audience = useCampaignAudience(matched, ref(2))
    audience.mode.value = 'manual'
    audience.pickAllShown()
    expect(audience.pickedCount.value).toBe(2)
    expect(audience.pickLimitReached.value).toBe(true)
  })

  it('fetchUpTo loads pages until the limit or the last page', async () => {
    const all = Array.from({ length: 450 }, (_, i) => i + 1)
    const asked: number[] = []
    const fetchPage = async (page: number, perPage: number) => {
      asked.push(page)
      return { items: all.slice((page - 1) * perPage, page * perPage), total: all.length }
    }
    const upTo300 = await fetchUpTo(fetchPage, 300)
    expect(upTo300.items).toHaveLength(300)
    expect(upTo300.total).toBe(450)
    expect(asked).toEqual([1, 2])

    asked.length = 0
    const everything = await fetchUpTo(fetchPage, 5000)
    expect(everything.items).toHaveLength(450)
    expect(asked).toEqual([1, 2, 3])
  })
})
