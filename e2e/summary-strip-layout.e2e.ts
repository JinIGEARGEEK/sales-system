import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Layout guard for the record summary strip (CrmRecordDetailLayout +
// CrmSummaryItem): at each width, no tile overlaps another and inside each
// tile the label row (with any pill beside it) sits fully above the value row
// (chips, buttons). A geometry check rather than a pixel snapshot, so it holds
// on any machine. Uses the Lead's busiest strip: a stage chip, the score chip
// with its info button and the Sales Ready button, the missing-details pill
// and the speed-to-lead pill.
const now = Date.now()
const ago = (days: number) => new Date(now - days * 864e5).toISOString()
const LEAD = {
  id: 7, name: 'Pim Kittisak', status: 'Contacted', source: 'Website', company_id: null, assigned_to: 9, tags: [], position: 1,
  email: 'pim@example.com', phone: '0812345678', line_id: '', notes: '', business_unit: null, business_unit_item: null, converted_deal_id: null,
  classification: 'none', score: 21, score_band: 'cold', sales_ready: false, job_title: '', is_decision_maker: false,
  location: '', budget_identified: false, disqualified_reason: null, stage_entered_at: ago(3), created_at: ago(5), contact_id: 30,
}

type Box = { top: number, bottom: number, left: number, right: number }
type TileGeometry = { name: string, tile: Box, label: Box | null, value: Box | null, hidden: boolean }

for (const width of [390, 900, 1100, 1440, 1700]) {
  test(`summary tiles don't overlap at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-members': route => json(route, [{ id: 9, name: 'Nina Sales', role: 'Sales Rep', is_active: true }]),
      'GET /leads/7': route => json(route, LEAD),
      'GET /contacts/30': route => json(route, { id: 30, name: 'Pim Kittisak', company_id: 4, email: 'pim@example.com', phone: '', tags: [], created_at: ago(5) }),
    })
    await page.goto('/crm/leads/7')
    await expect(page.getByTestId('lead-fit-nudge')).toBeVisible()
    // On a phone, open the folded tiles too.
    const more = page.getByTestId('record-summary-more')
    if (await more.isVisible()) await more.click()

    const tiles = await page.getByTestId('record-summary').evaluate((strip): TileGeometry[] => {
      const box = (el: Element | null) => {
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
      }
      // Its children's union: a ring or a taller chip can poke out of a row's own box.
      const contentBox = (row: Element | null) => {
        if (!row) return null
        const boxes = [row, ...row.querySelectorAll('*')].map(el => el.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1)
        return {
          top: Math.min(...boxes.map(r => r.top)),
          bottom: Math.max(...boxes.map(r => r.bottom)),
          left: Math.min(...boxes.map(r => r.left)),
          right: Math.max(...boxes.map(r => r.right)),
        }
      }
      return [...strip.querySelectorAll<HTMLElement>(':scope > [data-cy^="summary-"]')].map((tile) => {
        const value = tile.querySelector('[data-cy="summary-item-value"]')
        const label = value?.previousElementSibling ?? null
        return {
          name: tile.dataset.cy ?? '',
          tile: box(tile)!,
          label: contentBox(label),
          value: contentBox(value),
          hidden: tile.offsetParent === null,
        }
      })
    })

    const shown = tiles.filter(tile => !tile.hidden)
    // Eight tiles, the Lead's Contact included (6 fit on a wide row).
    expect(shown.length).toBe(8)
    for (const tile of shown) {
      expect(tile.label, tile.name).not.toBeNull()
      expect(tile.value, tile.name).not.toBeNull()
      // Label row fully above the value row (1px slack for subpixel rounding).
      expect(tile.label!.bottom, `${tile.name}: label overlaps value`).toBeLessThanOrEqual(tile.value!.top + 1)
      // Both rows inside the tile.
      for (const row of [tile.label!, tile.value!]) {
        expect(row.top, `${tile.name}: pokes out the top`).toBeGreaterThanOrEqual(tile.tile.top - 1)
        expect(row.bottom, `${tile.name}: pokes out the bottom`).toBeLessThanOrEqual(tile.tile.bottom + 1)
      }
    }
    // From sm up the rows come out even (useBalancedGrid): no row is more
    // than one tile shorter than another (8 tiles → 4 + 4, never 6 + 2).
    if (width >= 640) {
      const perRow = new Map<number, number>()
      for (const tile of shown) perRow.set(Math.round(tile.tile.top), (perRow.get(Math.round(tile.tile.top)) ?? 0) + 1)
      const counts = [...perRow.values()]
      expect(Math.max(...counts) - Math.min(...counts), `rows ${counts.join(' + ')}`).toBeLessThanOrEqual(1)
    }
    for (const [i, a] of shown.entries()) {
      for (const b of shown.slice(i + 1)) {
        const overlap = a.tile.left < b.tile.right - 1 && b.tile.left < a.tile.right - 1 && a.tile.top < b.tile.bottom - 1 && b.tile.top < a.tile.bottom - 1
        expect(overlap, `${a.name} overlaps ${b.name}`).toBe(false)
      }
    }
  })
}
