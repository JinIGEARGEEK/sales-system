import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Lead Scoring: the guide explains the weighted model with the live
// settings, CRM Settings saves the model only when the weights sum to 100,
// and a signal logged on a Lead rescores it.
const criterion = (id: number, name: string, field: string, weight: number, category: string, extra: Record<string, unknown> = {}) =>
  ({ id, name, field, match_value: '', weight, threshold: 0, category, track: '', is_active: true, created_at: new Date().toISOString(), ...extra })

const MODEL = {
  weights: { fit: 40, behavior: 35, intent: 15, recency: 10 },
  full_points: { fit: 75, behavior: 100, intent: 60 },
  recency_tiers: [{ within_days: 1, score: 100 }, { within_days: 7, score: 75 }, { within_days: 30, score: 50 }, { within_days: 60, score: 25 }],
  decay_percent: 10,
  decay_period_days: 30,
  band_style: 'stages',
  stage_thresholds: { warm: 30, mql: 50, sql: 70, hot: 85 },
  grade_thresholds: { c: 40, b: 60, a: 80 },
  criteria: [
    criterion(1, 'Decision maker', 'decision_maker', 20, 'fit'),
    criterion(2, 'Requested demo', 'event', 40, 'behavior', { match_value: 'demo_request', track: 'sales' }),
    criterion(3, 'Multiple pricing page visits', 'event', 20, 'intent', { match_value: 'pricing_page_visit', threshold: 2, track: 'sales' }),
  ],
  event_types: [],
}

test('guide shows the live model and the CTO example adds up to 84.75', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads/scoring-model': route => json(route, MODEL),
  })
  await page.goto('/crm/lead-scoring')

  await expect(page.getByTestId('lead-scoring-formula')).toHaveText('Lead Score = Fit × 40% + Behavior × 35% + Intent × 15% + Recency × 10%')
  await expect(page.getByTestId('lead-scoring-part-fit')).toContainText('40% of score')
  const parts = page.getByTestId('lead-scoring-criteria')
  await expect(parts).toContainText('Decision maker')
  await expect(parts).toContainText('Visited pricing page, 2+ times')

  await page.getByTestId('lead-scoring-load-example').click()
  await expect(page.getByTestId('lead-scoring-example-total')).toHaveText('Lead score: 84.75 → 85 / 100')
  await expect(page.getByTestId('lead-scoring-example-band')).toContainText('Hot · Sales AE')

  const calculator = page.getByTestId('lead-scoring-calculator')
  await calculator.getByLabel('Days since last activity').fill('10')
  await expect(page.getByTestId('lead-scoring-example-total')).toHaveText('Lead score: 79.75 → 80 / 100')
  await expect(page.getByTestId('lead-scoring-bands')).toContainText('70–84')
})

test('score model saves only when the weights add up to 100', async ({ page }) => {
  const puts: Array<Record<string, unknown>> = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads/scoring-model': route => json(route, MODEL),
    'GET /admin/lead-scoring-criteria': route => json(route, MODEL.criteria),
    'PUT /admin/lead-scoring-model': async (route) => {
      const body = route.request().postDataJSON()
      puts.push(body)
      await json(route, { ...MODEL, ...body })
    },
  })
  await page.goto('/admin/pipeline-config?tab=leads')

  const card = page.getByTestId('lead-score-model-card')
  const weight = (part: string) => card.locator(`input[data-cy="lead-score-${part}-weight"]`)
  await expect(weight('fit')).toHaveValue('40')
  await weight('fit').fill('45')
  await expect(card.getByTestId('lead-score-weights-sum')).toContainText('add up to 105%')
  await expect(card.getByTestId('lead-score-model-save')).toBeDisabled()

  await card.getByTestId('lead-score-preset-sme').click()
  await expect(weight('fit')).toHaveValue('50')
  await expect(card.getByTestId('lead-score-weights-sum')).toHaveText('The weights add up to 100%.')
  await expect(card.getByTestId('lead-score-band-preview')).toContainText('A 80–100')
  await card.getByTestId('lead-score-model-save').click()

  await expect.poll(() => puts.length).toBe(1)
  expect(puts[0]).toMatchObject({ weights: { fit: 50, behavior: 50, intent: 0, recency: 0 }, band_style: 'grades' })
  await expect(page.getByText('Lead score model saved').first()).toBeVisible()
})

test('logging a signal on a lead rescores it', async ({ page }) => {
  const LEAD = {
    id: 7, name: 'Pim CTO', status: 'Contacted', source: 'Website', company_id: null, assigned_to: null, tags: [], position: 1,
    email: '', phone: '', notes: '', business_unit: null, business_unit_item: null, converted_deal_id: null,
    classification: 'none', score: 18, score_band: 'cold', sales_ready: false, job_title: 'CTO', is_decision_maker: true,
    location: '', budget_identified: false, created_at: new Date().toISOString(),
  }
  let lead = LEAD
  const events: unknown[] = []
  const posted: unknown[] = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads/7': route => json(route, lead),
    'GET /leads/7/events': route => json(route, events),
    'POST /leads/7/events': async (route) => {
      const body = route.request().postDataJSON()
      posted.push(body)
      const created = { id: 1, lead_id: 7, note: '', source: 'manual', created_by_id: 1, created_at: new Date().toISOString(), ...body }
      events.push(created)
      lead = { ...LEAD, score: 52, score_band: 'mql', classification: 'mql' }
      await json(route, created, 201)
    },
    'GET /attachments': route => json(route, []),
    'GET /activities': route => json(route, []),
    'GET /tasks': route => json(route, []),
  })
  await page.goto('/crm/leads/7')
  await expect(page.getByTestId('lead-score-badge')).toHaveText(/^\s*Cold\s*18\s*$/)

  // Signals sit beside the activity timeline, on the Activity tab.
  await page.getByRole('tab', { name: 'Activity' }).click()
  await page.getByTestId('lead-log-event').click()
  const dialog = page.getByRole('dialog', { name: 'Log a signal' })
  await dialog.getByTestId('lead-event-type').click()
  await page.getByRole('option', { name: /Requested demo/ }).click()
  await dialog.getByTestId('lead-event-save').click()

  await expect.poll(() => posted.length).toBe(1)
  expect(posted[0]).toMatchObject({ type: 'demo_request' })
  await expect(page.getByTestId('lead-events-card')).toContainText('Requested demo')
  await expect(page.getByTestId('lead-score-badge')).toHaveText(/^\s*MQL\s*52\s*$/)
})
