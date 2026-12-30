import { describe, it, expect } from 'vitest'
import {
  adSpendPayload,
  guessAdSpendColumns,
  normalizeSpendDate,
  parseAdSpendSheet,
  parseSpendAmount,
  prepareAdSpendRows,
  summarizeAdSpend,
} from '~/composables/utils/useAdSpendImport'

describe('useAdSpendImport', () => {
  it('guesses Facebook Ads and Google Ads export columns', () => {
    expect(guessAdSpendColumns(['Reporting starts', 'Campaign name', 'Results', 'Amount spent (THB)']))
      .toEqual({ campaign: 1, date: 0, amount: 3 })
    expect(guessAdSpendColumns(['Day', 'Campaign', 'Clicks', 'Cost']))
      .toEqual({ campaign: 1, date: 0, amount: 3 })
    expect(guessAdSpendColumns(['Month', 'Campaign name', 'Spend']))
      .toEqual({ campaign: 1, date: 0, amount: 2 })
    expect(guessAdSpendColumns(['Foo', 'Bar'])).toEqual({ campaign: -1, date: -1, amount: -1 })
  })

  it('finds the header under a report title, keeping real sheet row numbers', () => {
    const parsed = parseAdSpendSheet([
      ['Campaign report'],
      ['November 1, 2026 - November 30, 2026'],
      ['Day', 'Campaign', 'Cost'],
      ['2026-11-01', 'dec_leadgen', '1,200.50'],
    ])
    expect(parsed).toEqual({ ok: true, headers: ['Day', 'Campaign', 'Cost'], rows: [{ sheetRow: 4, cells: ['2026-11-01', 'dec_leadgen', '1,200.50'] }] })
  })

  it('reads amounts with separators and currency, rejects the rest', () => {
    expect(parseSpendAmount('1,234.567')).toBe(1234.57)
    expect(parseSpendAmount('฿500')).toBe(500)
    expect(parseSpendAmount('THB 99.9')).toBe(99.9)
    expect(parseSpendAmount('--')).toBeNull()
    expect(parseSpendAmount('')).toBeNull()
    expect(parseSpendAmount('-5')).toBeNull()
  })

  it('reads the date formats exports use', () => {
    expect(normalizeSpendDate('2026-11-05')).toBe('2026-11-05')
    expect(normalizeSpendDate('2026-11')).toBe('2026-11')
    expect(normalizeSpendDate('2026-11-05T10:00:00Z')).toBe('2026-11-05')
    expect(normalizeSpendDate('05/11/2026')).toBe('2026-11-05')
    expect(normalizeSpendDate('11/25/2026')).toBe('2026-11-25')
    expect(normalizeSpendDate('05/11/2569')).toBe('2026-11-05')
    expect(normalizeSpendDate('November 2026')).toBe('2026-11')
    expect(normalizeSpendDate('2026-13-01')).toBeNull()
    expect(normalizeSpendDate('yesterday')).toBeNull()
  })

  it('marks bad rows, sends the rest with their sheet rows, and sums per campaign month', () => {
    const prepared = prepareAdSpendRows([
      { sheetRow: 2, cells: ['2026-11-01', 'Dec_Leadgen', '100'] },
      { sheetRow: 3, cells: ['2026-11-02', 'dec_leadgen', '50.25'] },
      { sheetRow: 4, cells: ['2026-12-01', 'dec_leadgen', '10'] },
      { sheetRow: 5, cells: ['2026-11-03', '', '10'] },
      { sheetRow: 6, cells: ['soon', 'x', '10'] },
      { sheetRow: 7, cells: ['2026-11-03', 'x', '--'] },
    ], { date: 0, campaign: 1, amount: 2 })

    expect(prepared.map(row => row.problem)).toEqual([null, null, null, 'missing_campaign', 'invalid_date', 'invalid_amount'])

    const { rows, sheetRows } = adSpendPayload(prepared)
    expect(rows).toEqual([
      { campaign: 'Dec_Leadgen', date: '2026-11-01', amount: 100 },
      { campaign: 'dec_leadgen', date: '2026-11-02', amount: 50.25 },
      { campaign: 'dec_leadgen', date: '2026-12-01', amount: 10 },
    ])
    expect(sheetRows).toEqual([2, 3, 4])

    expect(summarizeAdSpend(prepared)).toEqual([
      { campaign: 'Dec_Leadgen', month: '2026-11', amount: 150.25 },
      // Spelled as in that month's first row.
      { campaign: 'dec_leadgen', month: '2026-12', amount: 10 },
    ])
  })
})

describe('impressions, reach and clicks', () => {
  const columns = { campaign: 0, date: 1, amount: 2 }

  it('guesses only exact count headers, never one already used', () => {
    expect(guessAdDeliveryColumns(['Campaign', 'Day', 'Cost', 'Impr.', 'Clicks', 'Cost per reach'], columns)).toEqual({ impressions: 3, reach: -1, clicks: 4 })
    expect(guessAdDeliveryColumns(['Campaign', 'Day', 'Cost', 'Clicks (all)', 'Link clicks'], columns).clicks).toBe(4)
  })

  it('sends a count when there is one and leaves an empty cell out', () => {
    const rows = [{ sheetRow: 2, cells: ['a', '2026-12-01', '10', '1,200', ''] }, { sheetRow: 3, cells: ['a', '2026-12-02', '10', 'many', '3'] }]
    const prepared = prepareAdSpendRows(rows, columns, { impressions: 3, reach: -1, clicks: 4 })
    expect(adSpendPayload(prepared).rows).toEqual([{ campaign: 'a', date: '2026-12-01', amount: 10, impressions: 1200 }])
    expect(prepared[1]!.problem).toBe('invalid_number')
  })
})
