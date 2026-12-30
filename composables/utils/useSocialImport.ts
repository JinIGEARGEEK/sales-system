// Social results import (MarketingSocialImportModal): a platform's CSV/Excel
// export of posts or daily totals becomes POST /marketing/social-posts/import
// or /marketing/social-stats/import rows. The user confirms which column is
// what; these helpers guess it from the headers and read the cells. The API
// keeps the stored number for an empty cell, so a file with fewer columns
// never wipes anything.
import { MAX_IMPORT_ROWS, normalizeHeader, parseImportSheet } from './genericImport'
import type { ImportSheetParseResult, ImportSheetRow } from './genericImport'

export type SocialImportKind = 'posts' | 'stats'
export const SOCIAL_IMPORT_FIELDS = {
  posts: ['title', 'date', 'format', 'url', 'views', 'reach', 'likes', 'comments', 'saves', 'shares'],
  stats: ['date', 'views', 'reach', 'engagements', 'shares', 'new_followers', 'followers'],
} as const
export type SocialImportField = typeof SOCIAL_IMPORT_FIELDS[SocialImportKind][number]
export const SOCIAL_IMPORT_REQUIRED: Record<SocialImportKind, SocialImportField[]> = { posts: ['title', 'date'], stats: ['date'] }
export const MAX_SOCIAL_IMPORT_ROWS = MAX_IMPORT_ROWS

const TEXT_FIELDS: SocialImportField[] = ['title', 'date', 'format', 'url']
export const isSocialCountField = (field: SocialImportField) => !TEXT_FIELDS.includes(field)

// Header spellings in Meta, TikTok and YouTube Studio exports, plus Thai.
const ALIASES: Record<SocialImportField, string[]> = {
  title: ['Description', 'Title', 'Video title', 'Caption', 'Post title', 'Content', 'คำบรรยาย', 'ชื่อ', 'ชื่อวิดีโอ', 'รายละเอียด'],
  date: ['Publish time', 'Video publish time', 'Post time', 'Date', 'Day', 'Posted on', 'Published', 'วันที่', 'วันที่โพสต์', 'เวลาเผยแพร่'],
  format: ['Post type', 'Type', 'Format', 'Content type', 'ประเภทโพสต์', 'ประเภท', 'รูปแบบ'],
  url: ['Permalink', 'Video link', 'Post URL', 'URL', 'Link', 'ลิงก์', 'ลิงก์ถาวร'],
  views: ['Views', 'Video views', 'Total views', 'Plays', 'Impressions', 'ยอดวิว', 'การดู', 'จำนวนการดู'],
  reach: ['Reach', 'Reached audience', 'Unique viewers', 'Accounts reached', 'การเข้าถึง'],
  likes: ['Likes', 'Reactions', 'Total likes', 'ถูกใจ', 'ยอดไลก์'],
  comments: ['Comments', 'Total comments', 'Comments added', 'ความคิดเห็น', 'คอมเมนต์'],
  saves: ['Saves', 'Favorites', 'Saved', 'บันทึก'],
  shares: ['Shares', 'Total shares', 'แชร์', 'ยอดแชร์'],
  engagements: ['Engagements', 'Interactions', 'Content interactions', 'Engagement', 'การมีส่วนร่วม'],
  new_followers: ['New followers', 'Follows', 'Net followers', 'Subscribers', 'Followers gained', 'ผู้ติดตามใหม่'],
  followers: ['Followers', 'Total followers', 'Follower count', 'ผู้ติดตาม', 'ผู้ติดตามทั้งหมด'],
}

export type SocialImportMapping = Partial<Record<SocialImportField, number>>

// Exact header first, then one starting with an alias; a column is used once.
export function guessSocialColumns(headers: string[], kind: SocialImportKind): SocialImportMapping {
  const normalized = headers.map(normalizeHeader)
  const mapping: SocialImportMapping = {}
  const taken = new Set<number>()
  for (const matches of [(h: string, a: string) => h === a, (h: string, a: string) => h.startsWith(a)]) {
    for (const field of SOCIAL_IMPORT_FIELDS[kind]) {
      if (mapping[field] !== undefined) continue
      for (const alias of ALIASES[field].map(normalizeHeader)) {
        const index = normalized.findIndex((header, i) => header !== '' && !taken.has(i) && matches(header, alias))
        if (index === -1) continue
        mapping[field] = index
        taken.add(index)
        break
      }
    }
  }
  return mapping
}

// The header may sit under title lines: the first of the top rows whose
// headers give a date and one more column.
export function parseSocialSheet(rows: unknown[][], kind: SocialImportKind): ImportSheetParseResult {
  const limit = Math.min(rows.length, 15)
  for (let i = 0; i < limit; i++) {
    const mapping = guessSocialColumns(rows[i]!.map(cell => String(cell ?? '')), kind)
    if (mapping.date === undefined || Object.keys(mapping).length < 2) continue
    const parsed = parseImportSheet(rows.slice(i))
    return parsed.ok ? { ...parsed, rows: parsed.rows.map(row => ({ ...row, sheetRow: row.sheetRow + i })) } : parsed
  }
  return parseImportSheet(rows)
}

export type DateOrder = 'dmy' | 'mdy'

// ── Less to pick each time ─────────────────────────────────────────────

const CHANNEL_NAMES: Record<SocialChannel, RegExp> = {
  instagram: /instagram|(^|[^a-z])ig([^a-z]|$)/i,
  tiktok: /tik\s?tok/i,
  youtube: /you\s?tube|youtu\.be/i,
  facebook: /facebook|fb\.watch|(^|[^a-z])fb([^a-z]|$)/i,
}
// Whose export this is: the links in it say so, else the file's name; null
// when neither names one platform.
export function detectImportChannel(fileName: string, rows: unknown[][]): SocialChannel | null {
  const links = rows.slice(0, 30).flat().map(cell => String(cell ?? '')).filter(cell => /^https?:\/\//i.test(cell))
  for (const texts of [links, [fileName]]) {
    const named = SOCIAL_CHANNELS.filter(channel => texts.some(text => CHANNEL_NAMES[channel].test(text)))
    if (named.length === 1) return named[0]!
  }
  return null
}
// A file with a title and a date lists posts; one with only dates, days.
export function detectImportKind(rows: unknown[][]): SocialImportKind | null {
  for (const kind of ['posts', 'stats'] as const) {
    const parsed = parseSocialSheet(rows, kind)
    if (!parsed.ok) continue
    const mapping = guessSocialColumns(parsed.headers, kind)
    if (SOCIAL_IMPORT_REQUIRED[kind].every(field => mapping[field] !== undefined)) return kind
  }
  return null
}

// The columns picked last time for this channel and kind of file, by header
// name, kept in this browser: the same export next week needs no picking.
const IMPORT_MEMORY_KEY = 'social-import-columns'
type ImportMemory = Record<string, { columns: Partial<Record<SocialImportField, string>>, order: DateOrder | null }>
const readImportMemory = (): ImportMemory => {
  try {
    const parsed = JSON.parse(localStorage.getItem(IMPORT_MEMORY_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}
export function rememberImportColumns(kind: SocialImportKind, channel: SocialChannel, headers: string[], mapping: SocialImportMapping, order: DateOrder | null) {
  const columns = Object.fromEntries(Object.entries(mapping).map(([field, index]) => [field, headers[index]]))
  try {
    localStorage.setItem(IMPORT_MEMORY_KEY, JSON.stringify({ ...readImportMemory(), [`${kind}-${channel}`]: { columns, order } }))
  } catch {
    // Storage off or full: the columns are guessed again next time.
  }
}
// null when nothing is remembered, or the file no longer has those headers.
export function recallImportColumns(kind: SocialImportKind, channel: SocialChannel, headers: string[]): { mapping: SocialImportMapping, order: DateOrder | null } | null {
  const memory = readImportMemory()[`${kind}-${channel}`]
  if (!memory?.columns) return null
  const mapping: SocialImportMapping = {}
  for (const field of SOCIAL_IMPORT_FIELDS[kind]) {
    const header = memory.columns[field]
    if (header === undefined) continue
    const index = headers.indexOf(header)
    if (index === -1) return null
    mapping[field] = index
  }
  return { mapping, order: memory.order ?? null }
}
const NUMERIC_DATE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/
// Whether a column of 1/2/2026-style dates has the month first (Meta's
// exports do). Decided over the whole column: one "12/25/2026" settles it for
// every row. null = nothing in the column says, so the user is asked.
export function detectDateOrder(values: string[]): DateOrder | null {
  let ambiguous = false
  for (const value of values) {
    const match = value.trim().match(NUMERIC_DATE)
    if (!match) continue
    if (Number(match[1]) > 12) return 'dmy'
    if (Number(match[2]) > 12) return 'mdy'
    ambiguous = true
  }
  return ambiguous ? null : 'dmy'
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = (value: number) => String(value).padStart(2, '0')
const isoDay = (year: number, month: number, day: number): string | null => {
  const fullYear = year < 100 ? 2000 + year : year > 2400 ? year - 543 : year
  const date = new Date(fullYear, month - 1, day, 12)
  // Rejects 31/02 instead of letting it roll into March.
  return date.getMonth() === month - 1 && date.getDate() === day ? `${fullYear}-${pad(month)}-${pad(day)}` : null
}
// A date cell as 'YYYY-MM-DD', or null: ISO dates and datetimes, 25/12/2026
// or 12/25/2026 (`order`), "Dec 25, 2026" and "25 Dec 2026", Buddhist years.
export function parseSocialDate(text: string, order: DateOrder = 'dmy'): string | null {
  const value = text.trim()
  let match = value.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (match) return isoDay(Number(match[1]), Number(match[2]), Number(match[3]))
  match = value.match(NUMERIC_DATE)
  if (match) {
    const [first, second] = [Number(match[1]), Number(match[2])]
    return order === 'mdy' ? isoDay(Number(match[3]), first, second) : isoDay(Number(match[3]), second, first)
  }
  match = value.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i)
  if (match) return isoDay(Number(match[3]), MONTHS.indexOf(match[1]!.toLowerCase()) + 1, Number(match[2]))
  match = value.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/i)
  if (match) return isoDay(Number(match[3]), MONTHS.indexOf(match[2]!.toLowerCase()) + 1, Number(match[1]))
  return null
}

// A count cell: "1,234" → 1234, "1.2K" → 1200, blank or a dash → undefined
// (nothing to import), anything else → null (not a number).
export function parseSocialCount(text: string): number | null | undefined {
  const value = text.trim().replace(/,/g, '')
  if (value === '' || /^[-\u2013\u2014]+$/.test(value)) return undefined
  const match = value.match(/^(\d+(?:\.\d+)?)\s*([km])?$/i)
  if (!match) return null
  const scale = match[2] ? (match[2].toLowerCase() === 'k' ? 1_000 : 1_000_000) : 1
  return Math.round(Number(match[1]) * scale)
}

// Cells copied from a spreadsheet (tabs go right, lines go down) or a line of
// numbers with spaces between, for a grid of counts (MarketingCountGrid). A
// cell that isn't a count is undefined, so the box keeps what it has. null =
// one plain number or no numbers at all: an ordinary paste.
export function pastedCounts(text: string): (number | undefined)[][] | null {
  const lines = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n')
  const cells = lines.map(line => (line.includes('\t') ? line.split('\t') : line.trim().split(/\s+/)).map(cell => parseSocialCount(cell) ?? undefined))
  if (cells.length === 1 && cells[0]!.length === 1 && /^[\d,\s]*$/.test(text)) return null
  return cells.flat().some(cell => cell !== undefined) ? cells : null
}

// "IG reel" → reel, "Photos" → photo; '' when the word says nothing we know.
export function parseSocialFormat(text: string): ContentFormat | '' {
  const value = text.toLowerCase()
  if (/reel|short/.test(value)) return 'reel'
  if (/carousel|album/.test(value)) return 'carousel'
  if (/video|live/.test(value)) return 'video'
  if (/photo|image|picture/.test(value)) return 'photo'
  return ''
}

export interface SocialImportRow {
  sheetRow: number
  title: string
  // As typed, for the preview when it can't be read.
  dateText: string
  date: string | null
  values: Record<string, string | number>
  problem: SocialImportSkipReason | null
}

export function prepareSocialRows(rows: ImportSheetRow[], mapping: SocialImportMapping, kind: SocialImportKind, order: DateOrder): SocialImportRow[] {
  return rows.map((row) => {
    const cell = (field: SocialImportField) => (mapping[field] === undefined ? '' : (row.cells[mapping[field]!] ?? '').trim())
    const values: Record<string, string | number> = {}
    let badNumber = false
    for (const field of SOCIAL_IMPORT_FIELDS[kind]) {
      if (!isSocialCountField(field)) continue
      const count = parseSocialCount(cell(field))
      if (count === null) badNumber = true
      else if (count !== undefined) values[field] = count
    }
    // The hook is the post's first line.
    const title = cell('title').split(/\r?\n/).map(line => line.trim()).find(Boolean) ?? ''
    const dateText = cell('date')
    const date = parseSocialDate(dateText, order)
    if (kind === 'posts') {
      values.title = title
      const format = parseSocialFormat(cell('format'))
      if (format) values.format = format
      if (cell('url')) values.url = cell('url')
    }
    if (date) values.date = date
    let problem: SocialImportSkipReason | null = null
    if (kind === 'posts' && !title) problem = 'missing_title'
    else if (!date) problem = 'invalid_date'
    else if (badNumber) problem = 'invalid_number'
    return { sheetRow: row.sheetRow, title, dateText, date, values, problem }
  })
}
