import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn, todayDateOnly } from './support'

// Deal Outcome Factors on a Deal's Outcome tab: a Lost deal's review is
// shown as a summary and editable through Edit (PUT), earlier reviews are history, a closed deal
// with no review offers Add review, and post-closure notes can be added.
const STAGES = ['Discovery', 'Won', 'Lost'].map((name, i) => ({
  id: i + 1, name, sort_order: i, is_active: true, is_won_stage: name === 'Won', is_lost_stage: name === 'Lost', stale_days: null, created_at: null,
}))
const now = new Date().toISOString()
const DEAL = {
  id: 31, title: 'Renewal Deal', value: 1000000, stage: 'Lost', status: 'lost', company_id: 1, contact_id: null,
  assigned_to: null, channel: 'Website', business_unit: null, business_unit_item: null, tags: [], position: 1,
  probability: 0, lost_reason: 'price', forecast_category: 'Omitted', expected_close_date: null, created_at: now,
}
const REVIEW = {
  id: 5, entity_type: 'deal', entity_id: 31, result: 'lost', primary_reason: 'price_too_high', other_reasons: [],
  decision_date: '2026-12-01', summary: 'Over budget', deal_value: 1000000, factors: {}, competitor_name: '', competitor_selected: null,
  competitor_advantage: '', competitor_price_feedback: '', decision_maker: '', decision_criteria: [], customer_feedback: '',
  customer_concerns: '', went_well: '', improvements: '', recommendation: '', reviewed_by: 1, updated_by: 1, created_at: now, updated_at: now,
}
const EARLIER = { ...REVIEW, id: 2, result: 'won', primary_reason: 'strong_proposal', summary: 'Won it first time round', created_at: '2026-06-01T00:00:00Z' }

test.describe('Outcome tab', () => {
  let puts: Array<Record<string, unknown>>
  let notes: Array<Record<string, unknown>>

  const mock = async (page: Parameters<typeof signIn>[0], reviews: unknown[]) => {
    puts = []
    notes = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /admin/pipeline-stages': route => json(route, STAGES),
      'GET /deals/31': route => json(route, DEAL),
      'GET /companies/1': route => json(route, { id: 1, name: 'Acme Co', tags: [], status: 'active', created_at: now }),
      'GET /deals/31/outcome-reviews': route => json(route, reviews),
      'PUT /outcome-reviews/5': async (route) => {
        const body = route.request().postDataJSON()
        puts.push(body)
        await json(route, { ...REVIEW, ...body, updated_at: new Date(Date.now() + 60_000).toISOString() })
      },
      'POST /deals/31/outcome-notes': async (route) => {
        const body = route.request().postDataJSON()
        notes.push(body)
        await json(route, { id: 9, entity_type: 'deal', entity_id: 31, created_by: 1, created_at: now, updated_at: now, ...body }, 201)
      },
    })
  }

  test('shows the current review, edits it, keeps earlier ones as history', async ({ page }) => {
    await mock(page, [REVIEW, EARLIER])
    await page.goto('/crm/deals/31/outcome')
    await expect(page.getByTestId('outcome-result-badge')).toHaveText('Lost')
    await expect(page.getByTestId('outcome-history')).toContainText('Won it first time round')
    // Opens on the summary, with what's still empty pointed out.
    await expect(page.getByTestId('outcome-summary-reason')).toHaveText('Price too high')
    await expect(page.getByTestId('outcome-summary-text')).toHaveText('Over budget')
    await expect(page.getByTestId('outcome-summary-nudge')).toContainText('Competitor')

    await page.getByTestId('outcome-edit').click()
    const save = page.getByTestId('outcome-save')
    await expect(save).toBeDisabled()
    await page.locator('textarea[data-cy="outcome-summary"]').fill('Over budget by 20%')
    await page.locator('textarea[data-cy="outcome-went-well"]').fill('Fast demo')
    await page.getByTestId('outcome-factor-pricing-poor').click()
    await save.click()
    await expect.poll(() => puts.length).toBe(1)
    expect(puts[0]).toMatchObject({
      primary_reason: 'price_too_high', summary: 'Over budget by 20%', went_well: 'Fast demo', decision_date: '2026-12-01', factors: { pricing: 'poor' },
    })
    // Back on the summary, showing what was just added.
    await expect(page.getByTestId('outcome-summary-text')).toHaveText('Over budget by 20%')
    await expect(page.getByTestId('outcome-summary-lessons')).toContainText('Fast demo')
    await expect(page.getByTestId('outcome-summary-factor-pricing')).toHaveText('Pricing competitiveness · Poor')
  })

  test('a closed deal without a review offers Add review; the tab says so', async ({ page }) => {
    await mock(page, [])
    await page.goto('/crm/deals/31/outcome')
    await expect(page.getByTestId('outcome-missing-state')).toBeVisible()
    await expect(page.getByTestId('deal-tab-strip')).toContainText('Outcome (!)')
  })

  test('adds a post-closure note with tags', async ({ page }) => {
    await mock(page, [REVIEW])
    await page.goto('/crm/deals/31/outcome')
    await expect(page.getByTestId('outcome-notes-empty')).toBeVisible()
    await page.getByTestId('outcome-note-add').click()
    await page.getByTestId('outcome-note-type-upsell').click()
    await page.getByTestId('outcome-note-type-follow_up').click()
    await page.getByTestId('outcome-note-type-follow_up').click() // tap again: untagged
    await page.getByTestId('outcome-note-type-customer_feedback').click()
    await page.locator('textarea[data-cy="outcome-note-content"]').fill('They want a second site next year')
    await page.getByTestId('outcome-note-save').click()
    await expect.poll(() => notes.length).toBe(1)
    expect(notes[0]).toEqual({ note_date: todayDateOnly(), note_types: ['upsell', 'customer_feedback'], content: 'They want a second site next year' })
    await expect(page.getByTestId('outcome-note-tag')).toHaveText(['Upsell opportunity', 'Customer feedback'])
  })

  test('saves a note with no tags yet', async ({ page }) => {
    await mock(page, [REVIEW])
    await page.goto('/crm/deals/31/outcome')
    await page.getByTestId('outcome-note-add').click()
    await page.locator('textarea[data-cy="outcome-note-content"]').fill('Heard they may expand')
    await page.getByTestId('outcome-note-save').click()
    await expect.poll(() => notes.length).toBe(1)
    expect(notes[0]).toEqual({ note_date: todayDateOnly(), note_types: [], content: 'Heard they may expand' })
    await expect(page.getByTestId('outcome-note')).toContainText('Heard they may expand')
    await expect(page.getByTestId('outcome-note-tag')).toHaveCount(0)
  })
})
