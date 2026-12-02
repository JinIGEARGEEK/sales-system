import { describe, it, expect } from 'vitest'
import {
  buildImportRows,
  errorRowsSheet,
  extractDomain,
  isValidImportEmail,
  isValidWebsite,
  MAX_IMPORT_ROWS,
  mappingProblems,
  normalizeHeader,
  parseImportSheet,
  SKIP_COLUMN,
  suggestMapping,
  type ImportColumnTarget,
} from '~/composables/utils/genericImport'

describe('normalizeHeader', () => {
  it('ignores case, spaces and the punctuation headers vary in', () => {
    expect(normalizeHeader(' E-mail ')).toBe('email')
    expect(normalizeHeader('Company_Name')).toBe('companyname')
    expect(normalizeHeader('ชื่อ-นามสกุล')).toBe('ชื่อนามสกุล')
    expect(normalizeHeader('Phone (mobile) *')).toBe('phonemobile')
  })
})

describe('suggestMapping', () => {
  it('maps English headers by name, and leaves unknown columns out', () => {
    expect(suggestMapping(['Company Name', 'Website', 'Industry', 'Contact Person', 'E-mail', 'Mobile', 'Job Title', 'Notes'])).toEqual([
      'companyName', 'companyWebsite', 'companyIndustry', 'contactName', 'contactEmail', 'contactPhone', 'contactRoleTitle', SKIP_COLUMN,
    ])
  })

  it('maps Thai headers, including a FlowAccount export', () => {
    expect(suggestMapping(['ชื่อบริษัท', 'ที่อยู่', 'ชื่อผู้ติดต่อ', 'อีเมล', 'เบอร์โทรศัพท์', 'ตำแหน่ง'])).toEqual([
      'companyName', 'companyAddress', 'contactName', 'contactEmail', 'contactPhone', 'contactRoleTitle',
    ])
    expect(suggestMapping(['ประเภท', 'ชื่อธุรกิจ/ชื่อบุคคล', 'ที่อยู่', 'ที่อยู่ 2', 'ชื่อผู้ติดต่อ', 'อีเมล', 'เบอร์มือถือ', 'เบอร์สำนักงาน'])).toEqual([
      SKIP_COLUMN, 'companyName', 'companyAddress', SKIP_COLUMN, 'contactName', 'contactEmail', 'contactPhone', SKIP_COLUMN,
    ])
  })

  it('falls back to substring matches, email/phone before the company', () => {
    expect(suggestMapping(['Organisation', 'Company Email', 'Office Telephone', 'Hotel'])).toEqual([
      'companyName', 'contactEmail', 'contactPhone', SKIP_COLUMN,
    ])
  })

  it('reads a bare Name as the person when another column is the company, else as the company', () => {
    expect(suggestMapping(['Name', 'Company', 'Email'])).toEqual(['contactName', 'companyName', 'contactEmail'])
    expect(suggestMapping(['Name', 'Website'])).toEqual(['companyName', 'companyWebsite'])
    expect(suggestMapping(['ชื่อ', 'บริษัท'])).toEqual(['contactName', 'companyName'])
  })

  it('maps each field to one column only', () => {
    expect(suggestMapping(['Email', 'E-mail', 'Phone', 'Mobile'])).toEqual(['contactEmail', SKIP_COLUMN, 'contactPhone', SKIP_COLUMN])
  })
})

describe('parseImportSheet', () => {
  it('takes the first non-blank row as the header and keeps sheet row numbers', () => {
    const result = parseImportSheet([
      [],
      ['Company', '', 'Email', '', ''],
      ['Acme', 'x', 'a@acme.co', '', ''],
      ['', '', '', '', ''],
      [' Beta ', '', '', 'extra', ''],
    ])
    expect(result).toEqual({
      ok: true,
      headers: ['Company', 'Column 2', 'Email', 'Column 4'],
      rows: [
        { sheetRow: 3, cells: ['Acme', 'x', 'a@acme.co', ''] },
        { sheetRow: 5, cells: ['Beta', '', '', 'extra'] },
      ],
    })
  })

  it('reports an empty file, a header with no rows, and a file over the row limit', () => {
    expect(parseImportSheet([[], ['']])).toEqual({ ok: false, reason: 'noHeader' })
    expect(parseImportSheet([['Company'], ['']])).toEqual({ ok: false, reason: 'noRows' })
    const big = [['Company'], ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => [`Co ${i}`])]
    expect(parseImportSheet(big)).toEqual({ ok: false, reason: 'tooManyRows' })
  })
})

describe('mappingProblems', () => {
  it('requires the company name and flags a field mapped twice', () => {
    expect(mappingProblems(['contactName', SKIP_COLUMN])).toEqual({ missing: ['companyName'], duplicated: [] })
    expect(mappingProblems(['companyName', 'contactEmail', 'contactEmail'])).toEqual({ missing: [], duplicated: ['contactEmail'] })
    expect(mappingProblems(['companyName'])).toEqual({ missing: [], duplicated: [] })
  })
})

describe('website/email checks (mirroring the API)', () => {
  it('extracts the domain like utils.ExtractDomain', () => {
    expect(extractDomain('HTTPS://WWW.Acme.com:8080/about?x=1')).toBe('acme.com')
    expect(isValidWebsite('acme.co.th')).toBe(true)
    expect(isValidWebsite('not a site')).toBe(false)
    expect(isValidWebsite('')).toBe(true)
  })

  it('accepts one bare address only', () => {
    expect(isValidImportEmail('ann.lee+crm@acme.co.th')).toBe(true)
    expect(isValidImportEmail('Ann <ann@acme.co>')).toBe(false)
    expect(isValidImportEmail('ann@acme')).toBe(false)
    expect(isValidImportEmail('ann acme.co')).toBe(false)
  })
})

describe('buildImportRows', () => {
  const mapping: ImportColumnTarget[] = ['companyName', 'companyWebsite', 'contactName', 'contactEmail', 'contactPhone', 'contactRoleTitle', SKIP_COLUMN]
  const row = (sheetRow: number, ...cells: string[]) => ({ sheetRow, cells })

  it('builds the API payload, with the job title in the list\'s own spelling', () => {
    const [result] = buildImportRows([row(2, 'Acme', 'acme.co', 'Ann', 'ann@acme.co', '081-234-5678', 'sales manager', 'ignored')], mapping, ['Sales Manager'])
    expect(result!.error).toBeNull()
    expect(result!.payload).toEqual({
      row: 2,
      company: { name: 'Acme', website: 'acme.co', industry: '', address: '' },
      contact: { name: 'Ann', email: 'ann@acme.co', phone: '081-234-5678', role_title: 'Sales Manager' },
    })
  })

  it('sends no contact for a company-only row', () => {
    const [result] = buildImportRows([row(2, 'Acme', '', '', '', '', '', '')], mapping, [])
    expect(result!.error).toBeNull()
    expect(result!.payload.contact).toBeUndefined()
  })

  it('flags each row with the first problem, the API\'s code for it', () => {
    const results = buildImportRows([
      row(2, '', '', 'Ann', '', '', '', ''),
      row(3, 'Acme', 'not a site', '', '', '', '', ''),
      row(4, 'Acme', '', '', 'ann@acme.co', '', '', ''),
      row(5, 'Acme', '', 'Ann', 'ann@', '', '', ''),
      row(6, 'Acme', '', 'Ann', '', 'call me', '', ''),
      row(7, 'Acme', '', 'Ann', '', '', 'Wizard', ''),
    ], mapping, ['Owner'])
    expect(results.map(r => r.error)).toEqual([
      'company_name_required', 'invalid_website', 'contact_name_required', 'invalid_email', 'invalid_phone', 'invalid_role_title',
    ])
  })

  it('leaves the job-title check to the API when the list could not be loaded', () => {
    const [result] = buildImportRows([row(2, 'Acme', '', 'Ann', '', '', 'Wizard', '')], mapping, null)
    expect(result!.error).toBeNull()
    expect(result!.payload.contact?.role_title).toBe('Wizard')
  })
})

describe('errorRowsSheet', () => {
  it('lists each problem row once, in row order, with its own cells and the messages', () => {
    const sheet = errorRowsSheet(
      ['Company', 'Email'],
      [{ sheetRow: 2, cells: ['Acme', 'bad'] }, { sheetRow: 3, cells: ['Beta', 'b@b.co'] }],
      [{ row: 3, message: 'contact not saved' }, { row: 2, message: 'Email is not valid' }, { row: 3, message: 'again' }],
      'Problem',
    )
    expect(sheet).toEqual([
      ['Company', 'Email', 'Problem'],
      ['Acme', 'bad', 'Email is not valid'],
      ['Beta', 'b@b.co', 'contact not saved; again'],
    ])
  })
})
