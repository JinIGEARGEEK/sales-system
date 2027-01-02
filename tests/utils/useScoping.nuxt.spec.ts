import { describe, it, expect } from 'vitest'

const rates = [
  { role_id: 1, name: 'Developer', day_rate: 8000, day_cost: 4000 },
  { role_id: 2, name: 'Designer', day_rate: 6000, day_cost: 3000 },
]
const modules: EstimateModule[] = [
  { name: 'Login', notes: 'Email\nLINE', efforts: [{ role_id: 1, days: 2.5 }, { role_id: 2, days: 1 }] },
  { name: 'Reports', notes: '', efforts: [{ role_id: 1, days: 3 }] },
  { name: 'Later', notes: '', efforts: [] },
]
const estimate: Estimate = { id: 1, deal_id: 1, modules, buffer_percent: 10, rates, updated_at: '' }

describe('estimateTotals', () => {
  it('prices each part with the buffer, and the parts add up to the total', () => {
    expect(estimateTotals(modules, rates, 10)).toEqual({ days: 6.5, modulePrices: [28600, 26400, 0], price: 55000, cost: 27500 })
  })

  it('has no cost when a role in use has none, or nothing is estimated', () => {
    const hidden = rates.map(rate => ({ ...rate, day_cost: null }))
    expect(estimateTotals(modules, hidden, 0).cost).toBeNull()
    expect(estimateTotals([], rates, 0).cost).toBeNull()
  })

  it('rounds every part to satang, so quote lines match', () => {
    const odd = estimateTotals([{ name: 'A', notes: '', efforts: [{ role_id: 1, days: 0.33 }] }], [{ role_id: 1, day_rate: 333.33, day_cost: 0 }], 7)
    expect(odd.price).toBe(117.7)
  })
})

describe('marginOf', () => {
  it('is what is left, and below zero under cost', () => {
    expect(marginOf(50000, 27500)).toEqual({ amount: 22500, percent: 45 })
    expect(marginOf(20000, 27500)).toEqual({ amount: -7500, percent: -37.5 })
    expect(marginOf(0, 10).percent).toBeNull()
  })
})

describe('the quote from an estimate', () => {
  it('has one line per priced part, without days or rates', () => {
    expect(estimateQuoteItems(estimate)).toEqual([
      { description: 'Login', qty: 1, price: 28600 },
      { description: 'Reports', qty: 1, price: 26400 },
    ])
  })

  it('writes the scope from the brief, without the budget or decision maker', () => {
    const brief: ProjectBrief = { id: 1, lead_id: null, deal_id: 1, problem: 'Lost orders', features: '- Login\n2. Reports\n\n', users: '20 staff', work_types: ['web_app'], platforms: ['web', 'line'], integrations: 'SAP', budget: '500k', deadline: null, decision_maker: 'Khun Ploy', updated_at: '' }
    const text = scopeOfWorkFrom(brief, estimate, { goal: 'Goal', modules: 'Scope', features: 'Features', platforms: 'Platforms', integrations: 'Systems', platformOf: p => p.toUpperCase() })
    expect(text).toBe('Goal\nLost orders\n\nFeatures\n- Login\n- Reports\n\nScope\n- Login: Email, LINE\n- Reports\n- Later\n\nPlatforms\nWEB, LINE\n\nSystems\n- SAP')
  })
})

describe('change requests', () => {
  it('adds VAT to satang, and only approved ones to what is owed', () => {
    expect(changeRequestTotal(333.33, true)).toBe(356.66)
    expect(changeRequestTotal(333.33, false)).toBe(333.33)
    expect(approvedChangeTotal([{ status: 'approved', total_amount: 214 }, { status: 'sent', total_amount: 999 }, { status: 'cancelled', total_amount: 50 }])).toBe(214)
    expect(dealReceivable([], 1000, 214)).toEqual({ amount: 1214, fromQuote: false })
  })
})

describe('caseStudyMessage', () => {
  it('leaves out what is empty', () => {
    const study: CaseStudy = { id: 1, title: 'Ordering app', client_name: '', industry: 'Retail', work_types: [], summary: 'Built it', result: '', url: 'https://x.test', is_active: true }
    expect(caseStudyMessage(study)).toBe('Ordering app\nBuilt it\nhttps://x.test')
    expect(caseStudyMessage({ ...study, client_name: 'Acme' })).toContain('Ordering app (Acme)')
  })
})
