import { describe, expect, it } from 'vitest'

describe('social results import', () => {
  it('guesses a platform\'s columns, each used once', () => {
    expect(guessSocialColumns(['Post ID', 'Description', 'Publish time', 'Post type', 'Permalink', 'Views', 'Reach', 'Likes'], 'posts'))
      .toEqual({ title: 1, date: 2, format: 3, url: 4, views: 5, reach: 6, likes: 7 })
    expect(guessSocialColumns(['Date', 'Views', 'New followers', 'Followers'], 'stats')).toEqual({ date: 0, views: 1, new_followers: 2, followers: 3 })
  })

  it('finds the header under title lines and keeps the file\'s row numbers', () => {
    const parsed = parseSocialSheet([['Report'], [''], ['Date', 'Views'], ['2026-12-01', '5']], 'stats')
    expect(parsed.ok && parsed.headers).toEqual(['Date', 'Views'])
    expect(parsed.ok && parsed.rows[0]!.sheetRow).toBe(4)
  })

  it('tells the date order from the whole column, or says it can\'t', () => {
    expect(detectDateOrder(['01/02/2026', '12/25/2026'])).toBe('mdy')
    expect(detectDateOrder(['01/02/2026', '25/12/2026'])).toBe('dmy')
    expect(detectDateOrder(['01/02/2026'])).toBeNull()
    expect(detectDateOrder(['2026-12-01'])).toBe('dmy')
  })

  it.each([
    ['2026-12-05T10:00:00', 'dmy', '2026-12-05'],
    ['05/12/2026 10:00', 'dmy', '2026-12-05'],
    ['12/05/2026', 'mdy', '2026-12-05'],
    ['5/12/2569', 'dmy', '2026-12-05'],
    ['Dec 5, 2026', 'dmy', '2026-12-05'],
    ['5 December 2026', 'dmy', '2026-12-05'],
    ['31/02/2026', 'dmy', null],
    ['Total', 'dmy', null],
  ] as const)('reads the date %s (%s) as %s', (text, order, expected) => {
    expect(parseSocialDate(text, order)).toBe(expected)
  })

  it('reads counts, keeping empty apart from unreadable', () => {
    expect(['1,234', '1.2K', '3M', '', '-', '\u2014', 'n/a', '-5'].map(parseSocialCount)).toEqual([1234, 1200, 3_000_000, undefined, undefined, undefined, null, null])
  })

  it('takes the first line as the title and leaves empty numbers out', () => {
    const cells = ['\nFirst line\nmore', '2026-12-01', 'IG reel', '1,000', '']
    const [row] = prepareSocialRows([{ sheetRow: 2, cells }], { title: 0, date: 1, format: 2, views: 3, saves: 4 }, 'posts', 'dmy')
    expect(row).toMatchObject({ problem: null, values: { title: 'First line', date: '2026-12-01', format: 'reel', views: 1000 } })
    expect(row!.values).not.toHaveProperty('saves')
  })

  it('says why a row is left out', () => {
    const rows = [['', '2026-12-01', '1'], ['a', 'soon', '1'], ['a', '2026-12-01', 'x']].map((cells, index) => ({ sheetRow: index + 2, cells }))
    expect(prepareSocialRows(rows, { title: 0, date: 1, views: 2 }, 'posts', 'dmy').map(row => row.problem)).toEqual(['missing_title', 'invalid_date', 'invalid_number'])
  })
})
