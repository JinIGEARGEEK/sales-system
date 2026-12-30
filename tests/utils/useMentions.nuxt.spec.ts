import { describe, it, expect } from 'vitest'

const ann = { id: 1, name: 'Ann Lee' }
const annLeeson = { id: 2, name: 'Ann Leeson' }
const somchai = { id: 3, name: 'สมชาย ใจดี' }
const bob = { id: 4, name: 'Bob Stone' }
const members = [ann, annLeeson, somchai, bob]

describe('findMentionQuery', () => {
  it('finds the "@query" right before the caret, spaces included', () => {
    expect(findMentionQuery('hi @Ann L', 9)).toEqual({ start: 3, query: 'Ann L' })
    expect(findMentionQuery('@', 1)).toEqual({ start: 0, query: '' })
    expect(findMentionQuery('(@bo', 4)).toEqual({ start: 1, query: 'bo' })
  })

  it('ignores an email address, a finished line, or no "@" at all', () => {
    expect(findMentionQuery('mail a@b.co', 11)).toBeNull()
    expect(findMentionQuery('@Ann\nnext', 9)).toBeNull()
    expect(findMentionQuery('no mention', 10)).toBeNull()
  })

  it('reads only up to the caret', () => {
    expect(findMentionQuery('@Ann and more', 4)).toEqual({ start: 0, query: 'Ann' })
  })
})

describe('filterMentionCandidates', () => {
  it('puts names starting with the query first, then ones containing it', () => {
    expect(filterMentionCandidates(members, 'lee').map(m => m.id)).toEqual([1, 2])
    expect(filterMentionCandidates(members, 'st').map(m => m.id)).toEqual([4])
    expect(filterMentionCandidates([{ id: 9, name: 'Ostin' }, bob], 'st').map(m => m.id)).toEqual([9, 4])
  })

  it('offers everyone for an empty query (up to the limit) and nobody for a miss', () => {
    expect(filterMentionCandidates(members, '', 3)).toHaveLength(3)
    expect(filterMentionCandidates(members, 'zzz')).toEqual([])
  })
})

describe('insertMention', () => {
  it('replaces the typed query with "@Name " and puts the caret after it', () => {
    const result = insertMention('hi @an thanks', 3, 6, 'Ann Lee')
    expect(result.text).toBe('hi @Ann Lee  thanks')
    expect(result.caret).toBe('hi @Ann Lee '.length)
  })
})

describe('mentionedIdsIn', () => {
  it('takes the longest name at each "@", once each, in order', () => {
    expect(mentionedIdsIn('@Ann Leeson and @ann lee, again @Ann Lee', members)).toEqual([2, 1])
  })

  it('matches Thai names with text running straight on', () => {
    expect(mentionedIdsIn('ฝาก@สมชาย ใจดีครับ', members)).toEqual([3])
  })

  it('finds nothing in plain text or an email address', () => {
    expect(mentionedIdsIn('call Ann Lee at ann@x.co', members)).toEqual([])
  })
})

describe('mentionedIdsIn (rich text)', () => {
  it('reads the data-mention nodes, once each, in order', () => {
    const html = '<p>Hi <span data-mention="4">@Bob Stone</span> and <span data-mention="1">@Ann Lee</span> <span data-mention="4">@Bob Stone</span></p>'
    expect(mentionedIdsIn(html, members)).toEqual([4, 1])
  })

  it('also counts a typed "@Name" in the text, after the nodes', () => {
    expect(mentionedIdsIn('<p><span data-mention="4">@Bob Stone</span> cc @Ann Lee</p>', members)).toEqual([4, 1])
  })

  it('finds nothing in formatted text with no mention, or an email address', () => {
    expect(mentionedIdsIn('<p>mail <strong>ann@example.com</strong></p>', members)).toEqual([])
  })

  it('keeps matching legacy plain text by name', () => {
    expect(mentionedIdsIn('Hi @Ann Lee\nand @Bob Stone', members)).toEqual([1, 4])
  })
})

describe('splitMentions', () => {
  it('marks only the given members\' mentions', () => {
    expect(splitMentions('Hi @Ann Lee and @Bob Stone!', [ann])).toEqual([
      { text: 'Hi ', mention: false },
      { text: '@Ann Lee', mention: true, id: 1 },
      { text: ' and @Bob Stone!', mention: false },
    ])
  })

  it('returns the text as one plain segment when nothing matches', () => {
    expect(splitMentions('plain', members)).toEqual([{ text: 'plain', mention: false }])
  })
})

describe('inAppNotificationPath', () => {
  it('opens the record\'s Tasks for a reminder and its Activity for a mention', () => {
    expect(inAppNotificationPath({ kind: 'task_due', related_type: 'deal', related_id: 7 })).toBe('/crm/deals/7/tasks')
    expect(inAppNotificationPath({ kind: 'mention', related_type: 'deal', related_id: 7 })).toBe('/crm/deals/7/activity')
    expect(inAppNotificationPath({ kind: 'task_overdue', related_type: 'company', related_id: 3 })).toBe('/crm/companies/3?tab=tasks')
    expect(inAppNotificationPath({ kind: 'mention', related_type: 'company', related_id: 3 })).toBe('/crm/companies/3?tab=activity')
    expect(inAppNotificationPath({ kind: 'mention', related_type: 'lead', related_id: 5 })).toBe('/crm/leads/5')
    expect(inAppNotificationPath({ kind: 'task_due', related_type: 'prospect', related_id: 5 })).toBe('/crm/prospects/5')
    expect(inAppNotificationPath({ kind: 'task_due', related_type: 'contact', related_id: 5 })).toBe('/crm/contacts/5')
  })

  it('opens a Lead handed to you, and an idea of yours that went live', () => {
    expect(inAppNotificationPath({ kind: 'lead_assigned', related_type: 'lead', related_id: 5 })).toBe('/crm/leads/5')
    expect(inAppNotificationPath({ kind: 'content_request_posted', related_type: 'content_card', related_id: 12 })).toBe('/crm/shared-content?card=12')
  })

  it('opens the weekly summary on its week only while that is still last week', () => {
    const digest = { kind: 'weekly_digest' as const, related_type: '' as const, related_id: 0, data: { week_from: '2026-11-23' } as WeeklyDigestFigures }
    expect(inAppNotificationPath(digest, new Date(2026, 11, 2))).toBe('/crm/overview-pipeline?period=lastWeek')
    expect(inAppNotificationPath(digest, new Date(2026, 11, 9))).toBe('/crm/overview-pipeline')
  })

  it('opens Marketing\'s reminders on the page that does the work', () => {
    const path = (kind: InAppNotificationKind) => inAppNotificationPath({ kind, related_type: 'content_card', related_id: 12 })
    expect(path('content_idea_received')).toBe('/marketing/content?card=12')
    expect(path('content_card_overdue')).toBe('/marketing/content?card=12')
    expect(path('content_card_ready')).toBe('/marketing/scheduler?card=12')
    expect(path('content_post_due')).toBe('/marketing/to-post')
    expect(path('content_results_due')).toBe('/marketing/analytics')
    expect(path('content_request_dropped')).toBe('/crm/shared-content?tab=ideas')
  })

  it('falls back to the lists when the source has no record', () => {
    expect(inAppNotificationPath({ kind: 'task_due', related_type: '', related_id: 0 })).toBe('/crm/tasks')
    expect(inAppNotificationPath({ kind: 'team_card_assigned', related_type: 'team_card', related_id: 12 })).toBe('/crm/team-board?card=12')
    expect(inAppNotificationPath({ kind: 'team_card_mention', related_type: 'team_card', related_id: 12 })).toBe('/crm/team-board?card=12')
    expect(inAppNotificationPath({ kind: 'mention', related_type: '', related_id: 0 })).toBe('/crm/activities')
  })
})
