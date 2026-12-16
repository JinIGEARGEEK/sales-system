import { describe, it, expect } from 'vitest'
import { makeTeamBoardCard } from '../factories'

describe('useTeamBoard helpers', () => {
  const now = new Date(2026, 11, 16, 15, 0)

  it('a card is overdue only past its due day and not done', () => {
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-15' }), now)).toBe(true)
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-16' }), now)).toBe(false)
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-20' }), now)).toBe(false)
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: null }), now)).toBe(false)
    expect(isTeamBoardCardOverdue(makeTeamBoardCard({ due_date: '2026-12-01', status: 'done' }), now)).toBe(false)
  })

  it('toBoardCard places a card in the lane of its status', () => {
    expect(toBoardCard(makeTeamBoardCard({ id: 4, status: 'review' }))).toMatchObject({ id: 4, _type: 'team_card', _lane: 'review' })
  })

  it('only the creator or a manager may delete', () => {
    const card = { created_by: 7 }
    expect(canDeleteTeamBoardCard(card, 7, false)).toBe(true)
    expect(canDeleteTeamBoardCard(card, 8, false)).toBe(false)
    expect(canDeleteTeamBoardCard(card, 8, true)).toBe(true)
  })

  it('every lane has a colour', () => {
    expect(TEAM_BOARD_STATUSES.every(status => TEAM_BOARD_LANE_COLORS[status])).toBe(true)
  })
})
