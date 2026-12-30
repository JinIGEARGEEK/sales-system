// Ad spend import (CrmAdSpendImportModal): a Facebook Ads / Google Ads (or
// any) CSV export, read into rows of cells, becomes the
// POST /ad-campaigns/spend/import rows. The user picks which columns hold
// the campaign, the date and the amount; these helpers guess them from the
// headers, find the header row under a report's title lines, and turn each
// row's cells into { campaign, date, amount } or a reason it's left out.
// The API sums rows per (campaign, month) and each sum replaces that month.
import { MAX_IMPORT_ROWS, normalizeHeader, parseImportSheet } from './genericImport'

export const AD_SPEND_COLUMNS = ['campaign', 'date', 'amount'] as const
export type AdSpendColumn = typeof AD_SPEND_COLUMNS[number]
// Column index per role; -1 = not picked.
export type AdSpendColumnMap = Record<AdSpendColumn, number>

// What the platform reports besides the cost (2026-12-30): optional, for the
// reach figures of the Marketing ads page. Kept apart from AD_SPEND_COLUMNS,
// which a file must have.
export const AD_DELIVERY_COLUMNS: AdDeliveryKey[] = ['impressions', 'reach', 'clicks']
export type AdDeliveryColumnMap = Record<AdDeliveryKey, number>

// Why a row isn't sent: the API's own skip reasons plus an empty campaign.
export type AdSpendRowProblem = AdSpendImportSkipReason | 'missing_campaign'

export const MAX_AD_SPEND_ROWS = MAX_IMPORT_ROWS

// Header spellings per column, most specific first (normalized on use).
// Facebook Ads: "Campaign name", "Day" / "Reporting starts", "Amount spent
// (THB)". Google Ads: "Campaign", "Day" / "Month", "Cost".
const HEADER_ALIASES: Record<AdSpendColumn, string[]> = {
  campaign: ['Campaign name', 'Campaign', 'utm_campaign', 'Ad campaign', 'Campaign Name', 'ชื่อแคมเปญ', 'แคมเปญ'],
  date: ['Day', 'Date', 'Month', 'Reporting starts', 'Reporting start', 'Week', 'วัน', 'วันที่', 'เดือน', 'การรายงานเริ่มต้น'],
  amount: ['Amount spent (THB)', 'Amount spent', 'Cost', 'Spend', 'Spent', 'Amount', 'Cost (THB)', 'ยอดใช้จ่าย', 'จำนวนเงินที่ใช้จ่ายไป (THB)', 'จำนวนเงินที่ใช้จ่ายไป', 'ค่าใช้จ่าย'],
}

// Meta's "Link clicks" before "Clicks (all)": clicks to the site are the ones
// CTR and cost per click are about.
const DELIVERY_ALIASES: Record<AdDeliveryKey, string[]> = {
  impressions: ['Impressions', 'Impr.', 'Impr', 'อิมเพรสชัน', 'การแสดงผล', 'จำนวนการแสดงผล'],
  reach: ['Reach', 'การเข้าถึง'],
  clicks: ['Link clicks', 'Clicks', 'Clicks (all)', 'จำนวนคลิกลิงก์', 'คลิกลิงก์', 'การคลิกลิงก์', 'คลิก', 'จำนวนคลิก'],
}

const NORMALIZED_ALIASES = Object.fromEntries(
  AD_SPEND_COLUMNS.map(column => [column, HEADER_ALIASES[column].map(normalizeHeader)]),
) as Record<AdSpendColumn, string[]>

// Exact alias first; then a header that starts with one ("Amount spent
// (USD)", "Campaign name (2)"). Each header serves one column at most.
export function guessAdSpendColumns(headers: string[]): AdSpendColumnMap {
  const normalized = headers.map(normalizeHeader)
  const map: AdSpendColumnMap = { campaign: -1, date: -1, amount: -1 }
  const taken = new Set<number>()
  const pick = (column: AdSpendColumn, matches: (header: string, alias: string) => boolean) => {
    if (map[column] !== -1) return
    for (const alias of NORMALIZED_ALIASES[column]) {
      const index = normalized.findIndex((header, i) => !taken.has(i) && header !== '' && matches(header, alias))
      if (index !== -1) {
        map[column] = index
        taken.add(index)
        return
      }
    }
  }
  for (const column of AD_SPEND_COLUMNS) pick(column, (header, alias) => header === alias)
  for (const column of AD_SPEND_COLUMNS) pick(column, (header, alias) => header.startsWith(alias))
  return map
}

// Exact header names only, and never a column already used for the cost:
// "Clicks (all) CTR" or "Reach cost" must not pass for a count.
export function guessAdDeliveryColumns(headers: string[], used: AdSpendColumnMap): AdDeliveryColumnMap {
  const normalized = headers.map(normalizeHeader)
  const taken = new Set<number>(Object.values(used))
  const map: AdDeliveryColumnMap = { impressions: -1, reach: -1, clicks: -1 }
  for (const column of AD_DELIVERY_COLUMNS) {
    for (const alias of DELIVERY_ALIASES[column].map(normalizeHeader)) {
      const index = normalized.findIndex((header, i) => !taken.has(i) && header === alias)
      if (index === -1) continue
      map[column] = index
      taken.add(index)
      break
    }
  }
  return map
}

const cellText = (value: unknown) => (value === undefined || value === null ? '' : String(value).trim())

// Google Ads puts a report title and a date-range line above the header:
// the header is the first of the first rows where a campaign and an amount
// column can be guessed, else the first non-blank row.
export function findAdSpendHeaderRow(rows: unknown[][]): number {
  const firstFilled = rows.findIndex(row => row.some(cell => cellText(cell) !== ''))
  if (firstFilled === -1) return -1
  for (let i = firstFilled; i < Math.min(rows.length, firstFilled + 10); i++) {
    const guess = guessAdSpendColumns(rows[i]!.map(cellText))
    if (guess.campaign !== -1 && guess.amount !== -1) return i
  }
  return firstFilled
}

// "1,234.56", "฿1,234", "THB 1234", "1234.5 บาท" -> 1234.56 / 1234 / 1234.5.
// Negative, empty or non-numeric (e.g. Google's "--") -> null.
export function parseSpendAmount(text: string): number | null {
  const cleaned = text.replace(/[^\d.,-]/g, '').replace(/,/g, '')
  if (cleaned === '' || !/^-?\d*\.?\d+$/.test(cleaned)) return null
  const value = Number(cleaned)
  if (!Number.isFinite(value) || value < 0) return null
  return roundSatang(value)
}

// A count cell: "12,345" -> 12345; '' or a dash -> undefined (nothing
// recorded, the stored number is kept); anything else -> null (unreadable).
export function parseDeliveryCount(text: string): number | null | undefined {
  const cleaned = text.trim().replace(/,/g, '')
  if (cleaned === '' || /^-+$/.test(cleaned)) return undefined
  return /^\d+(\.0+)?$/.test(cleaned) ? Math.round(Number(cleaned)) : null
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}

const pad = (value: number) => String(value).padStart(2, '0')
// A Buddhist-era year (2569) back to the Gregorian one the API stores.
const gregorianYear = (year: number) => (year > 2400 ? year - 543 : year)
const validMonth = (month: number) => month >= 1 && month <= 12

// The date cell as 'YYYY-MM-DD' / 'YYYY-MM' (the API only keeps its month),
// or null when it can't be read. Accepts ISO dates and datetimes, YYYY/MM/DD,
// D/M/YYYY (Thai order; M/D when the second number can't be a month),
// and "November 2026" / "Nov 2026".
export function normalizeSpendDate(text: string): string | null {
  const value = text.trim()
  let match = value.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?/)
  if (match) {
    const year = gregorianYear(Number(match[1]))
    const month = Number(match[2])
    if (!validMonth(month)) return null
    return match[3] ? `${year}-${pad(month)}-${pad(Number(match[3]))}` : `${year}-${pad(month)}`
  }
  match = value.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/)
  if (match) {
    let day = Number(match[1])
    let month = Number(match[2])
    if (!validMonth(month) && validMonth(day)) [day, month] = [month, day]
    if (!validMonth(month) || day < 1 || day > 31) return null
    return `${gregorianYear(Number(match[3]))}-${pad(month)}-${pad(day)}`
  }
  match = value.match(/^([a-z]{3})[a-z]*\.?\s+(\d{4})$/i)
  if (match) {
    const month = MONTH_NAMES[match[1]!.toLowerCase()]
    if (!month) return null
    return `${gregorianYear(Number(match[2]))}-${pad(month)}`
  }
  return null
}

export interface AdSpendSheetRow {
  // 1-based spreadsheet row, for messages.
  sheetRow: number
  cells: string[]
}

export type AdSpendSheetParseResult =
  | { ok: true, headers: string[], rows: AdSpendSheetRow[] }
  | { ok: false, reason: 'noHeader' | 'noRows' | 'tooManyRows' }

// The sheet's header (found under any title lines) and its non-blank rows,
// through the generic import's parser so blank rows/columns behave the same.
export function parseAdSpendSheet(rows: unknown[][]): AdSpendSheetParseResult {
  const headerIndex = findAdSpendHeaderRow(rows)
  if (headerIndex === -1) return { ok: false, reason: 'noHeader' }
  const parsed = parseImportSheet(rows.slice(headerIndex))
  if (!parsed.ok) return parsed
  return { ok: true, headers: parsed.headers, rows: parsed.rows.map(row => ({ ...row, sheetRow: row.sheetRow + headerIndex })) }
}

export interface AdSpendPreparedRow {
  sheetRow: number
  campaign: string
  dateText: string
  // 'YYYY-MM' when the date could be read.
  month: string | null
  amount: number | null
  problem: AdSpendRowProblem | null
  // The counts the file has for the row; only read when columns are picked.
  delivery?: Partial<Record<AdDeliveryKey, number>>
}

export function prepareAdSpendRows(rows: AdSpendSheetRow[], columns: AdSpendColumnMap, deliveryColumns?: AdDeliveryColumnMap): AdSpendPreparedRow[] {
  const picked = deliveryColumns ? AD_DELIVERY_COLUMNS.filter(column => deliveryColumns[column] !== -1) : []
  const cell = (row: AdSpendSheetRow, column: AdSpendColumn) => (columns[column] === -1 ? '' : row.cells[columns[column]] ?? '')
  return rows.map((row) => {
    const campaign = cell(row, 'campaign').trim()
    const dateText = cell(row, 'date').trim()
    const date = normalizeSpendDate(dateText)
    const amount = parseSpendAmount(cell(row, 'amount'))
    let problem: AdSpendRowProblem | null = null
    if (!campaign) problem = 'missing_campaign'
    else if (!date) problem = 'invalid_date'
    else if (amount === null) problem = 'invalid_amount'
    const prepared: AdSpendPreparedRow = { sheetRow: row.sheetRow, campaign, dateText, month: date ? date.slice(0, 7) : null, amount, problem }
    if (picked.length === 0) return prepared
    const delivery: Partial<Record<AdDeliveryKey, number>> = {}
    for (const column of picked) {
      const value = parseDeliveryCount(row.cells[deliveryColumns![column]] ?? '')
      if (value === null) prepared.problem ??= 'invalid_number'
      else if (value !== undefined) delivery[column] = value
    }
    return { ...prepared, delivery }
  })
}

// What gets sent, and for each sent row its sheet row (the API's skipped
// `row` is a 1-based index into the sent rows).
export function adSpendPayload(prepared: AdSpendPreparedRow[]): { rows: AdSpendImportRow[], sheetRows: number[] } {
  const valid = prepared.filter(row => !row.problem)
  return {
    rows: valid.map(row => ({ campaign: row.campaign, date: normalizeSpendDate(row.dateText)!, amount: row.amount!, ...row.delivery })),
    sheetRows: valid.map(row => row.sheetRow),
  }
}

export interface AdSpendMonthTotal {
  campaign: string
  month: string
  amount: number
}

// The per-(campaign, month) sums the import will write (campaign compared
// case-insensitively, like the API), sorted by campaign then month: what the
// preview's "will set" summary shows.
export function summarizeAdSpend(prepared: AdSpendPreparedRow[]): AdSpendMonthTotal[] {
  const totals = new Map<string, AdSpendMonthTotal>()
  for (const row of prepared) {
    if (row.problem || !row.month || row.amount === null) continue
    const key = `${row.campaign.toLowerCase()}|${row.month}`
    const current = totals.get(key)
    if (current) current.amount = roundSatang(current.amount + row.amount)
    else totals.set(key, { campaign: row.campaign, month: row.month, amount: row.amount })
  }
  return [...totals.values()].sort((a, b) => a.campaign.toLowerCase().localeCompare(b.campaign.toLowerCase()) || a.month.localeCompare(b.month))
}
