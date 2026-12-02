// The generic Company/Contact import (FR-CRM-014, CrmImportMappedModal): any
// CSV/XLS/XLSX read into rows of cells (XLSX sheet_to_json with `header: 1`),
// its columns mapped onto Company/Contact fields, each row validated, and the
// valid rows sent to POST /companies/import/rows. Pure — no store or API
// calls. The validation mirrors the API's (internal/handlers/import_mapped.go
// validateMappedRow) and uses its error codes, so a row is flagged before
// upload for the same reason the server would skip it; change both together.

export const MAX_IMPORT_ROWS = 5000

export const IMPORT_FIELDS = [
  'companyName',
  'companyWebsite',
  'companyIndustry',
  'companyAddress',
  'contactName',
  'contactEmail',
  'contactPhone',
  'contactRoleTitle',
] as const

export type ImportField = typeof IMPORT_FIELDS[number]
// A column the user chose not to import. Not '' — Reka's SelectItem rejects
// an empty-string value.
export const SKIP_COLUMN = 'skip'
export type ImportColumnTarget = ImportField | typeof SKIP_COLUMN

export const REQUIRED_IMPORT_FIELDS: ImportField[] = ['companyName']

const CONTACT_FIELDS: ImportField[] = ['contactName', 'contactEmail', 'contactPhone', 'contactRoleTitle']

// Lowercased, with spaces and the punctuation headers vary in removed, so
// "E-mail", "e_mail" and "Email " compare equal ("ชื่อ-นามสกุล" too).
export const normalizeHeader = (header: string) =>
  header.normalize('NFC').toLowerCase().replace(/[\s_\-./():*#]+/g, '')

// Header spellings per field, English and Thai (normalized on use).
// FlowAccount's address-book headers are here too, so its export maps itself.
const HEADER_ALIASES: Record<ImportField, string[]> = {
  companyName: [
    'company', 'company name', 'companyname', 'organization', 'organisation', 'organization name', 'account', 'account name',
    'business', 'business name', 'customer', 'customer name', 'client', 'client name',
    'บริษัท', 'ชื่อบริษัท', 'ชื่อธุรกิจ', 'ชื่อธุรกิจ/ชื่อบุคคล', 'องค์กร', 'ชื่อองค์กร', 'หน่วยงาน', 'ชื่อกิจการ', 'ชื่อลูกค้า', 'ลูกค้า',
  ],
  companyWebsite: ['website', 'web site', 'web', 'url', 'site', 'homepage', 'domain', 'company website', 'เว็บไซต์', 'เว็บ', 'เว็บไซท์'],
  companyIndustry: ['industry', 'sector', 'business type', 'อุตสาหกรรม', 'ประเภทธุรกิจ', 'ประเภทอุตสาหกรรม'],
  companyAddress: ['address', 'address 1', 'company address', 'street', 'street address', 'ที่อยู่', 'ที่อยู่บริษัท', 'ที่ตั้ง'],
  contactName: [
    'contact', 'contact name', 'contact person', 'full name', 'fullname', 'person', 'name surname',
    'ผู้ติดต่อ', 'ชื่อผู้ติดต่อ', 'ชื่อ-นามสกุล', 'ชื่อ นามสกุล', 'ชื่อ-สกุล', 'ผู้ประสานงาน',
  ],
  contactEmail: ['email', 'e-mail', 'email address', 'mail', 'contact email', 'อีเมล', 'อีเมล์', 'อีเมลล์', 'ที่อยู่อีเมล'],
  contactPhone: [
    'phone', 'phone number', 'mobile', 'mobile phone', 'mobile number', 'tel', 'telephone', 'cell', 'contact phone',
    'เบอร์โทร', 'เบอร์โทรศัพท์', 'โทรศัพท์', 'เบอร์มือถือ', 'มือถือ', 'เบอร์ติดต่อ', 'โทร',
  ],
  contactRoleTitle: ['title', 'job title', 'role', 'position', 'designation', 'ตำแหน่ง', 'ตำแหน่งงาน'],
}

// A bare "Name" column is the Company in a company list but the person in a
// contacts file — decided by whether another column already is the Company.
const GENERIC_NAME_ALIASES = ['name', 'ชื่อ']

// Substring matches (second pass) run in this order, so "Company Email" is
// the email, not the company; only aliases of 5+ characters, so "tel" doesn't
// match "Hotel".
const CONTAINS_ORDER: ImportField[] = [
  'contactEmail', 'contactPhone', 'companyWebsite', 'contactRoleTitle', 'companyIndustry', 'companyAddress', 'contactName', 'companyName',
]

const NORMALIZED_ALIASES = Object.fromEntries(
  IMPORT_FIELDS.map(field => [field, HEADER_ALIASES[field].map(normalizeHeader)]),
) as Record<ImportField, string[]>

// The suggested target per column: exact alias matches first, then
// substring matches, then a bare "Name"; every field goes to one column at
// most, and anything unmatched is left out.
export function suggestMapping(headers: string[]): ImportColumnTarget[] {
  const normalized = headers.map(normalizeHeader)
  const mapping: ImportColumnTarget[] = headers.map(() => SKIP_COLUMN)
  const taken = new Set<ImportField>()
  const assign = (index: number, field: ImportField) => {
    mapping[index] = field
    taken.add(field)
  }

  normalized.forEach((header, index) => {
    if (!header) return
    const field = IMPORT_FIELDS.find(f => !taken.has(f) && NORMALIZED_ALIASES[f].includes(header))
    if (field) assign(index, field)
  })
  normalized.forEach((header, index) => {
    if (!header || mapping[index] !== SKIP_COLUMN || GENERIC_NAME_ALIASES.includes(header)) return
    const field = CONTAINS_ORDER.find(f => !taken.has(f) && NORMALIZED_ALIASES[f].some(alias => alias.length >= 5 && header.includes(alias)))
    if (field) assign(index, field)
  })
  normalized.forEach((header, index) => {
    if (mapping[index] !== SKIP_COLUMN || !GENERIC_NAME_ALIASES.includes(header)) return
    const field: ImportField = taken.has('companyName') ? 'contactName' : 'companyName'
    if (!taken.has(field)) assign(index, field)
  })
  return mapping
}

export interface ImportSheetRow {
  // 1-based spreadsheet row, for errors and the error-rows download.
  sheetRow: number
  cells: string[]
}

export type ImportSheetParseResult =
  | { ok: true, headers: string[], rows: ImportSheetRow[] }
  | { ok: false, reason: 'noHeader' | 'noRows' | 'tooManyRows' }

const cellText = (value: unknown) => (value === undefined || value === null ? '' : String(value).trim())

// The header is the first row with any text in it (leading blank rows are
// skipped; a title row above the header would be taken as the header, which
// the mapping step makes plain). Blank rows are dropped; a blank header cell
// becomes "Column N".
export function parseImportSheet(rows: unknown[][]): ImportSheetParseResult {
  const headerIndex = rows.findIndex(row => row.some(c => cellText(c) !== ''))
  if (headerIndex === -1) return { ok: false, reason: 'noHeader' }
  const headerCells = rows[headerIndex]!.map(cellText)
  const dataRows = rows.slice(headerIndex + 1)
  // As wide as the last column with a header or any value (a sheet's range
  // often runs on past its data in blank cells).
  let width = 0
  for (const row of [headerCells, ...dataRows]) {
    for (let i = row.length - 1; i >= width; i--) {
      if (cellText(row[i]) !== '') {
        width = i + 1
        break
      }
    }
  }
  const headers = Array.from({ length: width }, (_, i) => headerCells[i] || `Column ${i + 1}`)

  const data: ImportSheetRow[] = []
  dataRows.forEach((row, offset) => {
    const cells = headers.map((_, i) => cellText(row[i]))
    if (cells.every(c => c === '')) return
    data.push({ sheetRow: headerIndex + 2 + offset, cells })
  })
  if (data.length === 0) return { ok: false, reason: 'noRows' }
  if (data.length > MAX_IMPORT_ROWS) return { ok: false, reason: 'tooManyRows' }
  return { ok: true, headers, rows: data }
}

export interface ImportMappingProblems {
  missing: ImportField[]
  duplicated: ImportField[]
}

export function mappingProblems(mapping: ImportColumnTarget[]): ImportMappingProblems {
  const counts = new Map<ImportField, number>()
  for (const target of mapping) {
    if (target !== SKIP_COLUMN) counts.set(target, (counts.get(target) ?? 0) + 1)
  }
  return {
    missing: REQUIRED_IMPORT_FIELDS.filter(f => !counts.has(f)),
    duplicated: IMPORT_FIELDS.filter(f => (counts.get(f) ?? 0) > 1),
  }
}

export const hasMappingProblems = (problems: ImportMappingProblems) => problems.missing.length > 0 || problems.duplicated.length > 0

// The row error codes, shared with the API's result (`errors[].code`).
export type ImportRowErrorCode =
  | 'company_name_required'
  | 'contact_name_required'
  | 'invalid_website'
  | 'invalid_email'
  | 'invalid_phone'
  | 'invalid_role_title'
  | 'nul_character'
  | 'company_save_failed'
  | 'contact_save_failed'

// The field each validation code is about, to highlight the cell.
export const IMPORT_ERROR_FIELD: Partial<Record<ImportRowErrorCode, ImportField>> = {
  company_name_required: 'companyName',
  contact_name_required: 'contactName',
  invalid_website: 'companyWebsite',
  invalid_email: 'contactEmail',
  invalid_phone: 'contactPhone',
  invalid_role_title: 'contactRoleTitle',
}

// The body row of POST /companies/import/rows.
export interface MappedImportRowPayload {
  row: number
  company: { name: string, website: string, industry: string, address: string }
  contact?: { name: string, email: string, phone: string, role_title: string }
}

export interface MappedImportRow {
  sheetRow: number
  values: Record<ImportField, string>
  // null when valid; otherwise the first problem, as the API reports one.
  error: ImportRowErrorCode | null
  payload: MappedImportRowPayload
}

// utils.ExtractDomain + IsValidWebsiteDomain (sales-system-api internal/utils).
export const extractDomain = (website: string) => {
  let s = website.trim().toLowerCase()
  if (!s) return ''
  const scheme = s.indexOf('://')
  if (scheme !== -1) s = s.slice(scheme + 3)
  s = s.split(/[/?#]/)[0]!
  s = s.slice(s.lastIndexOf('@') + 1)
  const port = s.lastIndexOf(':')
  if (port !== -1) s = s.slice(0, port)
  if (s.startsWith('www.')) s = s.slice(4)
  if (s.endsWith('.')) s = s.slice(0, -1)
  return s
}
const WEBSITE_HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/
export const isValidWebsite = (website: string) => !website || WEBSITE_HOST.test(extractDomain(website))

// utils.IsValidPhone.
const PHONE = /^[0-9+()\-\s]{6,20}$/
export const isValidImportPhone = (phone: string) => !phone || PHONE.test(phone)

// A close approximation of the API's net/mail check (one bare address, no
// display name); anything it lets through that the API refuses comes back
// as that row's invalid_email.
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]+$/
export const isValidImportEmail = (email: string) => !email || EMAIL.test(email)

const emptyValues = () => Object.fromEntries(IMPORT_FIELDS.map(f => [f, ''])) as Record<ImportField, string>

// Maps every row and validates it like the API does. `jobTitles` is the
// active job-title list: a Contact's role must be one of them (matched
// case-insensitively and sent in the list's own spelling); null when the list
// couldn't be loaded, leaving that check to the API.
export function buildImportRows(rows: ImportSheetRow[], mapping: ImportColumnTarget[], jobTitles: string[] | null): MappedImportRow[] {
  const titles = new Map((jobTitles ?? []).map(t => [t.trim().toLowerCase(), t]))
  return rows.map(({ sheetRow, cells }) => {
    const values = emptyValues()
    mapping.forEach((target, index) => {
      if (target !== SKIP_COLUMN && !values[target]) values[target] = cells[index] ?? ''
    })
    const hasContact = CONTACT_FIELDS.some(f => values[f] !== '')
    const roleTitle = titles.get(values.contactRoleTitle.toLowerCase()) ?? values.contactRoleTitle

    let error: ImportRowErrorCode | null = null
    if (Object.values(values).some(v => v.includes('\u0000'))) error = 'nul_character'
    else if (!values.companyName) error = 'company_name_required'
    else if (!isValidWebsite(values.companyWebsite)) error = 'invalid_website'
    else if (hasContact && !values.contactName) error = 'contact_name_required'
    else if (hasContact && !isValidImportEmail(values.contactEmail)) error = 'invalid_email'
    else if (hasContact && !isValidImportPhone(values.contactPhone)) error = 'invalid_phone'
    else if (hasContact && jobTitles && values.contactRoleTitle && !titles.has(values.contactRoleTitle.toLowerCase())) error = 'invalid_role_title'

    const payload: MappedImportRowPayload = {
      row: sheetRow,
      company: { name: values.companyName, website: values.companyWebsite, industry: values.companyIndustry, address: values.companyAddress },
    }
    if (hasContact) {
      payload.contact = { name: values.contactName, email: values.contactEmail, phone: values.contactPhone, role_title: roleTitle }
    }
    return { sheetRow, values, error, payload }
  })
}

export interface ImportRowError {
  row: number
  code: string
  message: string
}

// POST /companies/import/rows's result.
export interface MappedImportResult {
  companies: { created: number, updated: number }
  contacts: { created: number, updated: number }
  skipped: number
  failed: number
  errors: ImportRowError[]
}

// The rows the user should fix, as a sheet to download: the file's own
// header and cells, plus a last column saying what was wrong.
export function errorRowsSheet(headers: string[], rows: ImportSheetRow[], errors: { row: number, message: string }[], problemHeader: string): string[][] {
  const byRow = new Map(rows.map(r => [r.sheetRow, r]))
  const messages = new Map<number, string[]>()
  for (const e of errors) messages.set(e.row, [...(messages.get(e.row) ?? []), e.message])
  const sheet: string[][] = [[...headers, problemHeader]]
  for (const [row, list] of [...messages].sort(([a], [b]) => a - b)) {
    const cells = byRow.get(row)?.cells ?? headers.map(() => '')
    sheet.push([...cells, list.join('; ')])
  }
  return sheet
}
