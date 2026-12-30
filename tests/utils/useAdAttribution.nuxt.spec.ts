import { describe, it, expect } from 'vitest'

describe('emptyAdAttribution', () => {
  it('has all eight keys, strings empty and the campaign and post null', () => {
    const empty = emptyAdAttribution()
    expect(Object.keys(empty).sort()).toEqual([...AD_ATTRIBUTION_FIELD_NAMES].sort())
    expect(empty.ad_campaign_id).toBeNull()
    expect(empty.content_card_id).toBeNull()
    for (const key of AD_TRACKING_KEYS) expect(empty[key]).toBe('')
  })

  it('returns a fresh object each call', () => {
    expect(emptyAdAttribution()).not.toBe(emptyAdAttribution())
  })
})

describe('adAttributionOf', () => {
  it('reads a record\'s values', () => {
    const form = adAttributionOf({ ad_campaign_id: 4, utm_source: 'facebook', click_id: 'abc' })
    expect(form).toMatchObject({ ad_campaign_id: 4, utm_source: 'facebook', click_id: 'abc', utm_term: '' })
  })

  it('reads a missing record or older API build as empty', () => {
    expect(adAttributionOf(null)).toEqual(emptyAdAttribution())
    expect(adAttributionOf(undefined)).toEqual(emptyAdAttribution())
    expect(adAttributionOf({})).toEqual(emptyAdAttribution())
  })
})

describe('adAttributionPayload', () => {
  it('sends all eight keys with strings trimmed', () => {
    const payload = adAttributionPayload({ ...emptyAdAttribution(), ad_campaign_id: 2, utm_campaign: '  spring  ', utm_medium: 'cpc ' })
    expect(Object.keys(payload).sort()).toEqual([...AD_ATTRIBUTION_FIELD_NAMES].sort())
    expect(payload.utm_campaign).toBe('spring')
    expect(payload.utm_medium).toBe('cpc')
    expect(payload.ad_campaign_id).toBe(2)
  })

  it('sends blanks as empty strings and no campaign as null, which clear server-side', () => {
    const payload = adAttributionPayload({ ...emptyAdAttribution(), utm_source: '   ' })
    expect(payload.utm_source).toBe('')
    expect(payload.ad_campaign_id).toBeNull()
  })
})

describe('hasAdAttribution / hasAdTracking', () => {
  it('is false for an empty or whitespace-only form', () => {
    expect(hasAdAttribution(emptyAdAttribution())).toBe(false)
    expect(hasAdAttribution({ ...emptyAdAttribution(), utm_source: '  ' })).toBe(false)
  })

  it('is true with a campaign, a post or any tracking tag', () => {
    expect(hasAdAttribution({ ...emptyAdAttribution(), content_card_id: 1 })).toBe(true)
    expect(hasAdAttribution({ ...emptyAdAttribution(), ad_campaign_id: 1 })).toBe(true)
    expect(hasAdAttribution({ ...emptyAdAttribution(), click_id: 'x' })).toBe(true)
  })

  it('hasAdTracking ignores the campaign and tolerates a missing form', () => {
    expect(hasAdTracking({ ad_campaign_id: 3 })).toBe(false)
    expect(hasAdTracking({ utm_term: 'shoes' })).toBe(true)
    expect(hasAdTracking(null)).toBe(false)
  })
})
