import { describe, expect, it } from 'vitest'
import { makeContentCard, makeContentPost } from '../factories'

const NOW = new Date(2026, 11, 30, 10, 0)
const t = (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key)

describe('content workflow', () => {
  it('auto-imports the constants declared after an object constant', () => {
    // The scan skips an export right after a one-line `{ a: 1, b: 2 }`.
    expect(DEFAULT_CONTENT_CHANNELS).toHaveLength(4)
    expect(TREND_DECISIONS).toEqual(['undecided', 'use', 'skip'])
  })

  it.each([
    ['idea', 'approve'], ['script', 'approve_script'], ['production', 'add_file'], ['ready', 'schedule'], ['dropped', 'restore'],
  ] as const)('a card in %s has the next step %s', (stage, step) => {
    expect(contentNextStep(makeContentCard({ stage }), NOW)).toBe(step)
  })

  it('a scheduled card asks for something only once a post is due or failed', () => {
    const card = (post: Partial<ContentPost>) => makeContentCard({ stage: 'scheduled', posts: [makeContentPost(post)] })
    expect(contentNextStep(card({ post_date: '2026-12-31' }), NOW)).toBeNull()
    expect(contentNextStep(card({ post_date: '2026-12-30', post_time: '10:00' }), NOW)).toBe('mark_posted')
    expect(contentNextStep(card({ status: 'failed' }), NOW)).toBe('retry')
    expect(contentNextStep(card({ status: 'posted', post_date: '2026-12-01' }), NOW)).toBeNull()
    expect(contentNextStep(card({ status: 'posted', post_date: '2026-12-01', results_due: true }), NOW)).toBe('add_results')
  })

  it('names what a stage still needs, in the order it is asked for', () => {
    expect(contentMoveNeeds(makeContentCard({ script: '  ' }), 'production')).toBe('script')
    expect(contentMoveNeeds(makeContentCard({ script: 'x' }), 'production')).toBeNull()
    expect(contentMoveNeeds(makeContentCard(), 'ready')).toBe('file_url')
    expect(contentMoveNeeds(makeContentCard({ file_url: 'https://a.example' }), 'ready')).toBe('file_public')
    expect(contentMoveNeeds(makeContentCard({ file_url: 'https://a.example', file_public: true }), 'ready')).toBeNull()
  })

  it('gives Operation limited access to its own cards only', () => {
    const card = makeContentCard({ stage: 'production', assignee_ids: [7] })
    expect(contentCardAccess(card, 1, 'Marketing')).toBe('full')
    expect(contentCardAccess(card, 7, 'Operation')).toBe('limited')
    expect(contentCardAccess(card, 8, 'Operation')).toBe('read')
    expect(contentCardAccess(card, 7, 'Sales Rep')).toBe('read')
    expect(canTakeNextStep('limited', 'add_file')).toBe(true)
    expect(canTakeNextStep('limited', 'approve_script')).toBe(false)
    expect(canTakeNextStep('read', 'add_file')).toBe(false)
  })

  it('counts due days from the local day and ignores finished cards', () => {
    expect(contentDueTone(makeContentCard({ due_date: '2026-12-29' }), NOW)).toBe('overdue')
    expect(contentDueTone(makeContentCard({ due_date: '2026-12-31' }), NOW)).toBe('soon')
    expect(contentDueTone(makeContentCard({ due_date: '2027-01-02' }), NOW)).toBe('normal')
    expect(contentDueTone(makeContentCard({ due_date: '2026-12-01', stage: 'posted' }), NOW)).toBeNull()
  })

  it('sorts by due date with undated last, and posted newest first', () => {
    const cards = [makeContentCard({ id: 1 }), makeContentCard({ id: 2, due_date: '2027-01-05' }), makeContentCard({ id: 3, due_date: '2026-12-31' })]
    expect(sortContentCards(cards, 'script').map(card => card.id)).toEqual([3, 2, 1])
    const posted = [makeContentCard({ id: 1, stage_entered_at: '2026-12-01T00:00:00Z' }), makeContentCard({ id: 2, stage_entered_at: '2026-12-09T00:00:00Z' })]
    expect(sortContentCards(posted, 'posted').map(card => card.id)).toEqual([2, 1])
  })

  it('counts a shared card for each person and leaves finished ones out', () => {
    const rows = contentWorkloads([
      makeContentCard({ id: 1, stage: 'script', assignee_ids: [5, 6], due_date: '2026-12-01' }),
      makeContentCard({ id: 2, stage: 'ready', assignee_ids: [6] }),
      makeContentCard({ id: 3, stage: 'posted', assignee_ids: [5] }),
    ], NOW)
    expect(rows.map(row => [row.userId, row.open, row.overdue.length])).toEqual([[6, 2, 1], [5, 1, 1]])
  })

  it('starts a script without replacing what someone wrote', () => {
    const empty = scriptStart(makeContentCard({ title: 'A title' }), t)
    expect(empty.hook_options).toEqual(['A title'])
    expect(empty.script).toContain('A title')
    expect(scriptStart(makeContentCard({ hook_options: ['a', 'b'], selected_hook: 1 }), t).script).toContain('"hook":"b"')
    expect(scriptStart(makeContentCard({ hook_options: ['a'], script: 'mine' }), t)).toEqual({})
  })

  it('drops blank hooks and keeps pointing at the chosen one', () => {
    expect(hooksPayload([' ', 'second ', 'third'], 2)).toEqual({ hook_options: ['second', 'third'], selected_hook: 1 })
    expect(hooksPayload(['', ''], 1)).toEqual({ hook_options: [], selected_hook: 0 })
  })

  it('sends only what changed', () => {
    const card = makeContentCard({ assignee_ids: [1, 2] })
    expect(contentChanges({ title: card.title, assignee_ids: [1, 2], note: 'new', due_date: null }, card)).toEqual({ note: 'new' })
  })

  it('suggests the next day once today\'s time has passed', () => {
    const setting: ContentChannelSetting = { channel: 'tiktok', enabled: true, days_ahead: 0, time: '09:00' }
    expect(suggestedSlot(setting, NOW)).toEqual({ channel: 'tiktok', post_date: '2026-12-31', post_time: '09:00' })
    expect(suggestedSlot({ ...setting, time: '19:00' }, NOW).post_date).toBe('2026-12-30')
  })

  it('groups a card\'s posts of one time, a failed one deciding the status', () => {
    const card = makeContentCard({ posts: [
      makeContentPost({ id: 1, status: 'posted' }),
      makeContentPost({ id: 2, channel: 'tiktok', status: 'failed' }),
      makeContentPost({ id: 3, channel: 'youtube', post_time: '12:00' }),
      makeContentPost({ id: 4, channel: 'facebook', status: 'cancelled' }),
    ] })
    expect(contentCalendarEntries([card]).map(entry => [entry.time, entry.posts.length, entry.status])).toEqual([['07:30', 2, 'failed'], ['12:00', 1, 'scheduled']])
  })

  it('builds whole weeks from Sunday, across a year end', () => {
    const grid = monthGrid('2026-12')
    expect(grid).toHaveLength(35)
    expect(grid[0]).toEqual({ day: '2026-11-29', inMonth: false })
    expect(grid.at(-1)).toEqual({ day: '2027-01-02', inMonth: false })
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
  })
})
