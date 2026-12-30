import { describe, expect, it } from 'vitest'

const row = (overrides: Partial<AdPerformanceRow>): AdPerformanceRow => ({
  ad_campaign_id: 1, name: 'A', platform: 'facebook', status: 'active',
  spend: 1000, leads: 0, qualified_leads: 0, deals: 0, won_deals: 0, won_value: 0, cost_per_lead: null, cost_per_won_deal: null, roas: null,
  impressions: 1000, reach: 900, clicks: 20, ctr: 2, cpc: 50, cpm: 1000, frequency: 1.1,
  ...overrides,
})

describe('marketing results', () => {
  it('shortens counts from 10,000', () => {
    expect([0, 9999, 10_000, 186_400, 1_250_000].map(compactCount)).toEqual(['0', '9,999', '10K', '186.4K', '1.3M'])
  })

  it('colours only clear outliers', () => {
    expect([null, 2.9, 3, 5.4, 5.5].map(adRoasTone)).toEqual([null, 'bad', null, null, 'good'])
    expect([null, 0.79, 0.8].map(adCtrTone)).toEqual([null, 'bad', null])
    expect([2.4, 2.5].map(adFrequencyTone)).toEqual([null, 'bad'])
  })

  it('plans around the biggest spender, at most three steps', () => {
    const steps = adActionPlan([
      row({ ad_campaign_id: 1, roas: 1, spend: 100 }),
      row({ ad_campaign_id: 2, roas: 2, spend: 900 }),
      row({ ad_campaign_id: 3, roas: 8, frequency: 3, ctr: 0.5 }),
    ])
    expect(steps.map(step => [step.code, step.row?.ad_campaign_id])).toEqual([['fix_low_roas', 2], ['scale_winner', 3], ['refresh_creative', 3]])
  })

  it('leaves out ended campaigns and asks for the missing counts', () => {
    expect(adActionPlan([row({ status: 'ended', roas: 1 })])).toEqual([])
    expect(adActionPlan([row({ impressions: null, ctr: null, frequency: null })]).map(step => step.code)).toEqual(['add_delivery'])
  })
})
