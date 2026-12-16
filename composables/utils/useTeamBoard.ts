// Team Board lanes and card helpers (pages/crm/team-board.vue). The lanes are
// fixed and mirror the API's models.ValidTeamBoardStatuses, in board order;
// change both together.
export const TEAM_BOARD_STATUSES: TeamBoardStatus[] = ['todo', 'in_progress', 'review', 'done']
export const TEAM_BOARD_PRIORITIES: TeamBoardPriority[] = ['low', 'medium', 'high']
export const TEAM_BOARD_DEFAULT_STATUS: TeamBoardStatus = 'todo'

// One colour per lane, from the app's own stage palette (usePipelineStageColors):
// indigo to start, sky blue in progress, amber in review, green when done.
export const TEAM_BOARD_LANE_COLORS: Record<TeamBoardStatus, string> = {
  todo: '#5B5FE9',
  in_progress: '#4A9FE8',
  review: '#F5A623',
  done: '#00C875',
}

// A card is overdue once it is past its due DAY and not done (the Tasks page's
// rule, so "today" is never overdue).
export const isTeamBoardCardOverdue = (card: Pick<TeamBoardCard, 'status' | 'due_date'>, now: Date = new Date()) =>
  card.status !== 'done' && !!card.due_date && daysUntilDateOnly(card.due_date, now) < 0

// What the board places a card by: its lane is its status.
export const toBoardCard = (card: TeamBoardCard): TeamBoardBoardCard => ({ ...card, _type: 'team_card', _lane: card.status })

// Whether the signed-in user may delete a card: its creator or a manager
// (the API 403s anyone else).
export const canDeleteTeamBoardCard = (card: Pick<TeamBoardCard, 'created_by'>, userId: number, isManager: boolean) =>
  isManager || card.created_by === userId
