import { describe, it, expect } from 'vitest'
import { makeTeamBoardCard, makeTeamBoardLane } from '../factories'

const isDone = (status: string) => status === 'done' || status === 'shipped'

describe('useTeamBoard helpers', () => {
  const now = new Date(2026, 11, 16, 15, 0)

  it('a card is overdue only past its due day and not in a done lane', () => {
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-15' }), isDone, now)).toBe(true)
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-16' }), isDone, now)).toBe(false)
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-20' }), isDone, now)).toBe(false)
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: null }), isDone, now)).toBe(false)
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-01', status: 'done' }), isDone, now)).toBe(false)
    // A lane an Admin made, flagged done.
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-01', status: 'shipped' }), isDone, now)).toBe(false)
  })

  it('due soon is today or tomorrow, not overdue and not done', () => {
    expect(isTeamBoardCardDueSoon(makeTeamBoardCard({ due_date: '2026-12-16' }), isDone, now)).toBe(true)
    expect(isTeamBoardCardDueSoon(makeTeamBoardCard({ due_date: '2026-12-17' }), isDone, now)).toBe(true)
    expect(isTeamBoardCardDueSoon(makeTeamBoardCard({ due_date: '2026-12-18' }), isDone, now)).toBe(false)
    expect(isTeamBoardCardDueSoon(makeTeamBoardCard({ due_date: '2026-12-15' }), isDone, now)).toBe(false)
    expect(isTeamBoardCardDueSoon(makeTeamBoardCard({ due_date: '2026-12-16', status: 'done' }), isDone, now)).toBe(false)
    expect(isTeamBoardCardDueSoon(makeTeamBoardCard({ due_date: null }), isDone, now)).toBe(false)
  })

  it('toBoardCard places a card in the lane of its status', () => {
    expect(toBoardCard(makeTeamBoardCard({ id: 4, status: 'review' }))).toMatchObject({ id: 4, _type: 'team_card', _lane: 'review' })
  })

  it('only the creator or a manager may delete a card', () => {
    const card = { created_by: 7 }
    expect(canDeleteTeamBoardCard(card, 7, false)).toBe(true)
    expect(canDeleteTeamBoardCard(card, 8, false)).toBe(false)
    expect(canDeleteTeamBoardCard(card, 8, true)).toBe(true)
  })

  it('a comment is edited by its author, deleted by its author or a manager', () => {
    const comment = { author_id: 3 }
    expect(canEditTeamBoardComment(comment, 3)).toBe(true)
    expect(canEditTeamBoardComment(comment, 4)).toBe(false)
    expect(canDeleteTeamBoardComment(comment, 4, false)).toBe(false)
    expect(canDeleteTeamBoardComment(comment, 4, true)).toBe(true)
    expect(canDeleteTeamBoardComment(comment, 3, false)).toBe(true)
  })

  it('checklistProgress counts ticked items and is null without a checklist', () => {
    expect(checklistProgress([])).toBeNull()
    expect(checklistProgress(undefined)).toBeNull()
    expect(checklistProgress([{ done: true }, { done: false }, { done: true }, { done: false }, { done: false }])).toEqual({ done: 2, total: 5 })
  })

  it('addTeamBoardLabel trims, rejects duplicates in any case, and enforces the limits', () => {
    expect(addTeamBoardLabel([], '  Event   prep ').labels).toEqual(['Event prep'])
    expect(addTeamBoardLabel(['Event'], 'event').problem).toBe('duplicate')
    expect(addTeamBoardLabel([], '   ').problem).toBe('empty')
    expect(addTeamBoardLabel([], 'x'.repeat(31)).problem).toBe('too_long')
    expect(addTeamBoardLabel([], 'x'.repeat(30)).problem).toBeUndefined()
    expect(addTeamBoardLabel(['a', 'b', 'c', 'd', 'e'], 'f').problem).toBe('too_many')
  })

  it('visibleLabels shows the first two and counts the rest', () => {
    expect(visibleLabels(['a', 'b', 'c', 'd'])).toEqual({ shown: ['a', 'b'], more: 2 })
    expect(visibleLabels(['a'])).toEqual({ shown: ['a'], more: 0 })
    expect(visibleLabels(undefined)).toEqual({ shown: [], more: 0 })
  })

  it('moveListItem swaps by position and ignores out-of-range moves', () => {
    expect(moveListItem([1, 2, 3], 2, 1)).toEqual([1, 3, 2])
    expect(moveListItem([1, 2, 3], 0, 0)).toEqual([1, 2, 3])
    expect(moveListItem([1, 2, 3], 0, 3)).toEqual([1, 2, 3])
  })

  it('checklist drafts round-trip: new rows carry no id and blank rows are dropped', () => {
    const drafts = checklistDrafts([{ id: 'a1', text: 'Book venue', done: true }])
    expect(drafts[0]).toMatchObject({ id: 'a1', text: 'Book venue', done: true })
    expect(checklistPayload([...drafts, newChecklistDraft('  Send invites '), newChecklistDraft('   ')])).toEqual([
      { id: 'a1', text: 'Book venue', done: true },
      { text: 'Send invites', done: false },
    ])
  })

  it('teamBoardChanges sends only what differs, comparing labels and checklist by content', () => {
    const card = makeTeamBoardCard({ title: 'A', labels: ['x'], checklist: [{ id: 'a1', text: 'one', done: false }], recurrence: 'none', due_date: '2026-12-20' })
    expect(teamBoardChanges({ title: 'A', labels: ['x'], checklist: [{ id: 'a1', text: 'one', done: false }], recurrence: 'none', due_date: '2026-12-20' }, card)).toEqual({})
    expect(teamBoardChanges({ title: 'B', labels: ['x', 'y'], checklist: [{ id: 'a1', text: 'one', done: true }], recurrence: 'weekly' }, card)).toEqual({
      title: 'B', labels: ['x', 'y'], checklist: [{ id: 'a1', text: 'one', done: true }], recurrence: 'weekly',
    })
    expect(teamBoardChanges({ checklist: [{ id: 'a1', text: 'one', done: false }, { text: 'two', done: false }] }, card).checklist).toHaveLength(2)
  })

  it('teamBoardChanges compares assignee_ids as ordered arrays and sends [] to clear', () => {
    const card = makeTeamBoardCard({ assignee_ids: [2, 3] })
    expect(teamBoardChanges({ assignee_ids: [2, 3] }, card)).toEqual({})
    expect(teamBoardChanges({ assignee_ids: [3, 2] }, card)).toEqual({ assignee_ids: [3, 2] })
    expect(teamBoardChanges({ assignee_ids: [2] }, card)).toEqual({ assignee_ids: [2] })
    expect(teamBoardChanges({ assignee_ids: [] }, card)).toEqual({ assignee_ids: [] })
    expect(teamBoardChanges({ assignee_ids: [] }, makeTeamBoardCard())).toEqual({})
  })

  it('visibleAssignees shows the first three and counts the rest; initialsOf takes up to two letters', () => {
    expect(visibleAssignees([1, 2, 3, 4, 5])).toEqual({ shown: [1, 2, 3], more: 2 })
    expect(visibleAssignees([1])).toEqual({ shown: [1], more: 0 })
    expect(visibleAssignees(undefined)).toEqual({ shown: [], more: 0 })
    expect(initialsOf('Ann Lee')).toBe('AL')
    expect(initialsOf('somchai')).toBe('S')
    expect(initialsOf('  ')).toBe('')
    expect(TEAM_BOARD_MAX_ASSIGNEES).toBe(10)
  })

  describe('teamBoardLaneLabel', () => {
    const te = (key: string) => key.startsWith('crm.teamBoard.')
    const t = (key: string) => `th:${key}`

    it('translates a seeded lane that still has its seeded English name', () => {
      expect(teamBoardLaneLabel(makeTeamBoardLane({ key: 'in_progress', name: 'In progress', description: 'Someone is on it' }), t, te))
        .toEqual({ name: 'th:crm.teamBoard.lanes.in_progress', description: 'th:crm.teamBoard.laneDescriptions.in_progress' })
    })

    it('shows the stored name of a renamed or custom lane', () => {
      expect(teamBoardLaneLabel(makeTeamBoardLane({ key: 'todo', name: 'Backlog', description: 'Ideas' }), t, te)).toEqual({ name: 'Backlog', description: 'Ideas' })
      expect(teamBoardLaneLabel(makeTeamBoardLane({ key: 'lane_9', name: 'To do', description: '' }), t, te)).toEqual({ name: 'To do', description: '' })
    })
  })

  it('laneColorOrDefault falls back for an unusable colour', () => {
    expect(laneColorOrDefault('#00c875')).toBe('#00c875')
    expect(laneColorOrDefault('green')).toBe(TEAM_BOARD_DEFAULT_LANE_COLOR)
    expect(laneColorOrDefault(undefined)).toBe(TEAM_BOARD_DEFAULT_LANE_COLOR)
  })
})
