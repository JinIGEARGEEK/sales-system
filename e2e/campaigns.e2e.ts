import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Marketing can drop individual matches from a campaign, and "Add people" on
// the Campaigns list adds to that campaign instead of starting a new one.
const CAMPAIGN = { id: 7, name: 'Q4 Outreach', type: 'new_channel', created_by: 1, created_at: '2026-11-01T00:00:00Z' }
const companies = [{ id: 1, name: 'Acme' }, { id: 2, name: 'Globex' }, { id: 3, name: 'Initech' }]

test.describe('Campaigns', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  test('adds only the chosen companies to an existing campaign', async ({ page }) => {
    let posted: { url: string, body: { targets: { related_type: string, related_id: number }[] } } | undefined
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /campaigns': route => json(route, [CAMPAIGN]),
      'GET /campaigns/7/progress': route => json(route, { total: 0, done: 0, pending: 0, converted: 0 }),
      'GET /companies': route => json(route, companies),
      'POST /campaigns/7/tasks': (route) => {
        posted = { url: route.request().url(), body: route.request().postDataJSON() }
        return route.fulfill({ status: 204 })
      },
    })

    await page.goto('/crm/campaigns')
    await page.getByTestId('campaign-add-people-7').click()
    await expect(page).toHaveURL(/campaign_id=7/)

    await page.getByTestId('campaign-target-company-2').click()
    await expect(page.getByTestId('campaign-match-count')).toContainText('2 of 3 selected')

    await page.locator('input[data-cy="campaign-message-input"]').fill('Say hello')
    await page.getByTestId('campaign-submit-button').click()

    await expect(page).toHaveURL(/\/crm\/campaigns$/)
    expect(posted?.body.targets).toEqual([
      { related_type: 'company', related_id: 1 },
      { related_type: 'company', related_id: 3 },
    ])
  })

  test('pick manually starts empty and sends only the picked companies', async ({ page }) => {
    let posted: { targets: { related_type: string, related_id: number }[] } | undefined
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /campaigns': route => json(route, [CAMPAIGN]),
      'GET /campaigns/7/progress': route => json(route, { total: 0, done: 0, pending: 0, converted: 0 }),
      'GET /companies': route => json(route, companies),
      'POST /campaigns/7/tasks': (route) => {
        posted = route.request().postDataJSON()
        return route.fulfill({ status: 204 })
      },
    })

    await page.goto('/crm/campaigns/new?campaign_id=7')
    await expect(page.getByTestId('campaign-match-count')).toContainText('3 match')
    await page.getByTestId('campaign-selection-mode').getByRole('button', { name: 'Pick manually' }).click()
    await expect(page.getByTestId('campaign-match-count')).toContainText('0 picked')

    await page.getByTestId('campaign-target-company-3').click()
    await expect(page.getByTestId('campaign-match-count')).toContainText('1 picked')
    await expect(page.getByTestId('campaign-picked-company-3')).toBeVisible()

    // Picks survive a trip to auto and back; auto ignores them meanwhile.
    const mode = page.getByTestId('campaign-selection-mode')
    await mode.getByRole('button', { name: 'Everyone who matches' }).click()
    await expect(page.getByTestId('campaign-match-count')).toContainText('3 match')
    await mode.getByRole('button', { name: 'Pick manually' }).click()
    await expect(page.getByTestId('campaign-match-count')).toContainText('1 picked')

    await page.locator('input[data-cy="campaign-message-input"]').fill('Say hello')
    await page.getByTestId('campaign-submit-button').click()
    await expect(page).toHaveURL(/\/crm\/campaigns$/)
    expect(posted?.targets).toEqual([{ related_type: 'company', related_id: 3 }])
  })

  test('filters the list by name', async ({ page }) => {
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /campaigns': route => json(route, [CAMPAIGN, { ...CAMPAIGN, id: 8, name: 'Win back 2025', type: 'win_back' }]),
    })
    await page.goto('/crm/campaigns')
    await page.locator('input[data-cy="campaign-search"]').fill('win')
    await expect(page.getByTestId('campaign-link-8')).toBeVisible()
    await expect(page.getByTestId('campaign-link-7')).toHaveCount(0)
  })

  test('filters by any of the campaign types, older new_channel ones included', async ({ page }) => {
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /campaigns': route => json(route, [CAMPAIGN, { ...CAMPAIGN, id: 9, name: 'Expo 2026', type: 'event_follow_up' }]),
    })
    await page.goto('/crm/campaigns')
    await expect(page.getByTestId('campaign-link-9')).toContainText('Expo 2026')
    await page.getByTestId('campaign-type-filter').click()
    for (const label of ['Win-Back', 'Upsell', 'Cross-Sell', 'Renewal', 'Re-Engagement', 'Lead Nurturing', 'Promotion', 'Event/Webinar Follow-up', 'New Channel']) {
      await expect(page.getByRole('option', { name: label, exact: true })).toBeVisible()
    }
    await page.getByRole('option', { name: 'Event/Webinar Follow-up' }).click()
    await expect(page.getByTestId('campaign-link-9')).toBeVisible()
    await expect(page.getByTestId('campaign-link-7')).toHaveCount(0)
  })

  test('shows each campaign response rate, pipeline and won value', async ({ page }) => {
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /campaigns': route => json(route, [CAMPAIGN]),
      'GET /campaigns/7/progress': route => json(route, {
        total: 10, done: 4, pending: 6, converted: 1,
        outcomes: { interested: 2, not_now: 1, not_interested: 0, no_answer: 1, wrong_contact: 0 },
        open_deals: 2, pipeline_value: 150000, won_deals: 1, won_value: 80000,
      }),
    })
    await page.goto('/crm/campaigns')
    await expect(page.getByTestId('campaign-followups')).toContainText('4 of 10')
    await expect(page.getByTestId('campaign-stat-response')).toContainText('75%')
    await expect(page.getByTestId('campaign-stat-interested')).toContainText('2')
    await expect(page.getByTestId('campaign-stat-pipeline')).toContainText('150,000')
    await expect(page.getByTestId('campaign-stat-won')).toContainText('80,000')
  })

  test('narrows leads by score band and tag', async ({ page }) => {
    const leadQueries: URLSearchParams[] = []
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /tags': route => json(route, [{ id: 1, name: 'manufacturing', category: 'Industry', description: '', status: 'active', created_at: '2026-01-01' }]),
      'GET /leads': (route, url) => {
        leadQueries.push(url.searchParams)
        return json(route, [{ id: 4, name: 'Hot Lead' }])
      },
    })
    await page.goto('/crm/campaigns/new')
    await page.getByTestId('campaign-entity-type').getByRole('button', { name: 'Leads' }).click()
    await page.getByTestId('campaign-score-band').getByRole('button', { name: 'Hot' }).click()
    await expect.poll(() => leadQueries.at(-1)?.get('score_band')).toBe('hot')

    await page.locator('[data-cy="campaign-tag-filter"]').first().click()
    await page.getByRole('option', { name: 'manufacturing' }).click()
    await expect.poll(() => leadQueries.at(-1)?.get('tag')).toBe('manufacturing')
    expect(leadQueries.at(-1)?.get('score_band')).toBe('hot')
  })
})

test.describe('Campaign task outcome', () => {
  test('marking a campaign follow-up done asks how it went', async ({ page }) => {
    await signIn(page)
    const toggles: unknown[] = []
    const followUp = {
      id: 21, title: 'Call about Q4 offer', description: '', due_date: new Date().toISOString(), status: 'pending', priority: 'medium',
      assigned_to: null, related_type: 'company', related_id: 1, campaign_id: 7, outcome: null, created_at: '2026-11-01T00:00:00Z',
    }
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /tasks': (route, url) => json(route, url.searchParams.get('status') === 'pending' ? [followUp] : []),
      'PATCH /tasks/21/toggle': (route) => {
        toggles.push(route.request().postDataJSON())
        return json(route, { ...followUp, status: 'done', outcome: 'interested' })
      },
    })
    await page.goto('/crm/tasks')
    await page.getByTestId('task-toggle-done').first().click()
    await page.getByRole('menuitem', { name: 'Interested', exact: true }).click()
    await expect.poll(() => toggles).toEqual([{ status: 'done', outcome: 'interested' }])
  })
})

test.describe('Marketing consent', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  test('the contact header records an opt-out', async ({ page }) => {
    const contact = {
      id: 5, company_id: 1, name: 'Jane Doe', email: 'jane@example.com', phone: '', line_id: null, role_title: '', tags: [],
      status: 'active', is_primary: false, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', marketing_consent: null,
    }
    const puts: unknown[] = []
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /contacts/5': route => json(route, contact),
      'GET /companies/1': route => json(route, { id: 1, name: 'Acme', status: 'active', tags: [] }),
      'PUT /contacts/5/consent': (route) => {
        puts.push(route.request().postDataJSON())
        return json(route, { ...contact, marketing_consent: false, consent_updated_at: '2026-12-04T00:00:00Z', unsubscribed_at: '2026-12-04T00:00:00Z' })
      },
    })
    await page.goto('/crm/contacts/5')
    await expect(page.getByTestId('marketing-consent-badge')).toContainText('not asked')
    await page.getByTestId('marketing-consent-trigger').click()
    await page.getByRole('menuitem', { name: /Opted out/ }).click()
    await expect.poll(() => puts).toEqual([{ marketing_consent: false, source: 'crm' }])
    await expect(page.getByTestId('marketing-consent-badge')).toContainText('Opted out')
  })

  test('the wizard leaves out opted-out contacts unless narrowed to agreed only', async ({ page }) => {
    const contactQueries: URLSearchParams[] = []
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /contacts': (route, url) => {
        contactQueries.push(url.searchParams)
        return json(route, [{ id: 9, name: 'Somchai' }])
      },
    })
    await page.goto('/crm/campaigns/new')
    await page.getByTestId('campaign-entity-type').getByRole('button', { name: 'Contacts' }).click()
    await expect.poll(() => contactQueries.at(-1)?.get('marketing_consent')).toBe('not_declined')
    await page.getByTestId('campaign-consent').getByRole('button', { name: 'Only who agreed' }).click()
    await expect.poll(() => contactQueries.at(-1)?.get('marketing_consent')).toBe('true')
  })
})

test.describe('Add to Campaign and opted-out people', () => {
  const contactRow = (id: number, name: string, consent: boolean | null) => ({
    id, company_id: 1, name, email: '', phone: '', line_id: null, role_title: '', tags: [], status: 'active',
    is_primary: false, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', marketing_consent: consent,
  })

  test('a bulk selection warns about opted-out contacts and leaves them out', async ({ page }) => {
    await signIn(page)
    let posted: { targets: unknown[] } | undefined
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /contacts': route => json(route, [contactRow(1, 'Agreed Anna', true), contactRow(2, 'Optout Otto', false)]),
      'POST /campaigns': route => json(route, { ...CAMPAIGN, id: 12, name: 'Contacts push' }, 201),
      'POST /campaigns/12/tasks': (route) => {
        posted = route.request().postDataJSON()
        return route.fulfill({ status: 204 })
      },
    })
    await page.goto('/crm/contacts')
    await page.getByTestId('contacts-select-mode-toggle').click()
    await page.locator('[role="checkbox"]:visible').first().click()
    await page.getByTestId('create-campaign-button').click()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByTestId('campaign-opted-out-alert')).toContainText('1 opted out of marketing')
    await expect(dialog.getByTestId('campaign-opted-out-alert')).toContainText('Optout Otto')
    await dialog.locator('input[data-cy="campaign-name-input"]').fill('Contacts push')
    await dialog.locator('input[data-cy="campaign-message-input"]').fill('Say hello')
    await dialog.getByTestId('campaign-save-button').click()

    await expect.poll(() => posted?.targets).toEqual([{ related_type: 'contact', related_id: 1 }])
  })
})
