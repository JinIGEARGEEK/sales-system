import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// The campaign wizard loads matches 200 at a time (the API's per_page cap)
// up to the Admin-set run size limit (200 by default). When more match, it
// must say so instead of silently leaving the rest out of the campaign.
const companies = (count: number) => Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `Company ${i + 1}` }))

const companiesPage = (count: number, total: number) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ data: companies(count), page: 1, per_page: 200, total, total_page: Math.ceil(total / 200) }),
})

test.describe('New campaign match cap', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  test('warns when more targets match than one campaign takes', async ({ page }) => {
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /companies': route => route.fulfill(companiesPage(200, 250)),
    })
    await page.goto('/crm/campaigns/new')
    await expect(page.getByTestId('campaign-match-count')).toContainText('250')
    await expect(page.getByTestId('campaign-match-capped')).toContainText('Only the first 200 of 250')
  })

  test('shows no warning when every match is loaded', async ({ page }) => {
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /companies': route => route.fulfill(companiesPage(3, 3)),
    })
    await page.goto('/crm/campaigns/new')
    await expect(page.getByTestId('campaign-match-count')).toContainText('3')
    await expect(page.getByTestId('campaign-match-capped')).toHaveCount(0)
  })

  test('a higher Admin limit loads the next page too', async ({ page }) => {
    const pagesAsked: string[] = []
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /admin/settings': route => json(route, { quarterly_sales_target: 0, annual_revenue_goal: 0, campaign_max_targets: 300 }),
      'GET /companies': (route, url) => {
        const pageNo = url.searchParams.get('page') ?? '1'
        pagesAsked.push(pageNo)
        const items = pageNo === '1' ? companies(200) : companies(250).slice(200)
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: items, page: Number(pageNo), per_page: 200, total: 250, total_page: 2 }) })
      },
    })
    await page.goto('/crm/campaigns/new')
    await expect(page.getByTestId('campaign-match-count')).toContainText('250')
    await expect(page.getByTestId('campaign-match-capped')).toHaveCount(0)
    expect(pagesAsked).toContain('2')
  })
})
