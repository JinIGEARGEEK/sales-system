// Team Board helpers (pages/crm/team-board.vue). The lanes themselves are
// Admin-configurable and come from useTeamBoardLanesStore (stores/teamBoardLanes.ts);
// a card's `status` is a lane `key` and "done" is a lane's `is_done`, so every
// done/overdue helper takes an `isDone(status)` predicate instead of a name.
export const TEAM_BOARD_PRIORITIES: TeamBoardPriority[] = ['low', 'medium', 'high']
export const TEAM_BOARD_RECURRENCES: TeamBoardRecurrence[] = ['none', 'daily', 'weekly', 'monthly']

// The board hides done cards completed longer ago than this (GET
// /team-board/cards?done_within_days=); "Show older done cards" lifts it.
export const TEAM_BOARD_DONE_WITHIN_DAYS = 14
// "Due soon": today and tomorrow get the warning badge on a card (the API's
// due=soon filter reaches +3 days; the badge is the tighter "act now").
export const TEAM_BOARD_DUE_SOON_BADGE_DAYS = 1

// Mirrors the API's label rules: at most 5, each 1..30 characters, unique
// case-insensitively. Checklist: at most 30 items of 1..200 characters.
export const TEAM_BOARD_MAX_LABELS = 5
export const TEAM_BOARD_LABEL_MAX_LENGTH = 30
export const TEAM_BOARD_MAX_CHECKLIST_ITEMS = 30
export const TEAM_BOARD_CHECKLIST_TEXT_MAX_LENGTH = 200

export type TeamBoardDueFilter = 'all' | 'overdue' | 'soon'
export const TEAM_BOARD_DUE_FILTERS: TeamBoardDueFilter[] = ['all', 'overdue', 'soon']

// A small swatch palette for a lane's colour (the app's stage palette).
export const TEAM_BOARD_LANE_PALETTE = ['#5B5FE9', '#4A9FE8', '#F5A623', '#00C875', '#E2445C', '#9B51E0', '#00A9A5', '#808080']
export const TEAM_BOARD_DEFAULT_LANE_COLOR = TEAM_BOARD_LANE_PALETTE[0]!

// What the API seeds (keys, English names and the lanes' own subtitles), used
// until the lanes load and to show the Thai translation of a seeded lane that
// still carries its seeded English name.
export const SEEDED_TEAM_BOARD_LANES: Array<Pick<TeamBoardLane, 'key' | 'name' | 'description' | 'color' | 'is_done'>> = [
  { key: 'todo', name: 'To do', description: 'Waiting to be picked up', color: '#5B5FE9', is_done: false },
  { key: 'in_progress', name: 'In progress', description: 'Someone is on it', color: '#4A9FE8', is_done: false },
  { key: 'review', name: 'In review', description: 'Ready for a second look', color: '#F5A623', is_done: false },
  { key: 'done', name: 'Done', description: 'Finished', color: '#00C875', is_done: true },
]

type IsDone = (status: string) => boolean

// A card is overdue once it is past its due DAY and not done (the Tasks page's
// rule, so "today" is never overdue).
export const isTeamBoardCardOverdue = (card: Pick<TeamBoardCard, 'status' | 'due_date'>, isDone: IsDone, now: Date = new Date()) =>
  !isDone(card.status) && !!card.due_date && daysUntilDateOnly(card.due_date, now) < 0

// Due today or tomorrow and not done (overdue is its own, red, state).
export const isTeamBoardCardDueSoon = (card: Pick<TeamBoardCard, 'status' | 'due_date'>, isDone: IsDone, now: Date = new Date()) => {
  if (isDone(card.status) || !card.due_date) return false
  const days = daysUntilDateOnly(card.due_date, now)
  return days >= 0 && days <= TEAM_BOARD_DUE_SOON_BADGE_DAYS
}

// What the board places a card by: its lane is its status.
export const toBoardCard = (card: TeamBoardCard): TeamBoardBoardCard => ({ ...card, _type: 'team_card', _lane: card.status })

// Whether the signed-in user may delete a card: its creator or a manager
// (the API 403s anyone else).
export const canDeleteTeamBoardCard = (card: Pick<TeamBoardCard, 'created_by'>, userId: number, isManager: boolean) =>
  isManager || card.created_by === userId

// Comments: the author edits, the author or a manager deletes.
export const canEditTeamBoardComment = (comment: Pick<TeamBoardComment, 'author_id'>, userId: number) => comment.author_id === userId
export const canDeleteTeamBoardComment = (comment: Pick<TeamBoardComment, 'author_id'>, userId: number, isManager: boolean) =>
  isManager || comment.author_id === userId

// "2/5" on the card face; null while the card has no checklist.
export const checklistProgress = (checklist: ReadonlyArray<Pick<TeamBoardChecklistItem, 'done'>> | null | undefined) => {
  const total = checklist?.length ?? 0
  if (!total) return null
  return { done: checklist!.filter(item => item.done).length, total }
}

export type TeamBoardLabelProblem = 'empty' | 'too_long' | 'too_many' | 'duplicate'

// Adds `text` to `labels` when it fits the API's rules, else says why not.
export const addTeamBoardLabel = (labels: readonly string[], text: string): { labels: string[], problem?: TeamBoardLabelProblem } => {
  const label = text.trim().replace(/\s+/g, ' ')
  if (!label) return { labels: [...labels], problem: 'empty' }
  if (label.length > TEAM_BOARD_LABEL_MAX_LENGTH) return { labels: [...labels], problem: 'too_long' }
  if (labels.some(existing => existing.toLowerCase() === label.toLowerCase())) return { labels: [...labels], problem: 'duplicate' }
  if (labels.length >= TEAM_BOARD_MAX_LABELS) return { labels: [...labels], problem: 'too_many' }
  return { labels: [...labels, label] }
}

// The first `limit` labels and how many more there are ("+N" on the card face).
export const visibleLabels = (labels: readonly string[] | null | undefined, limit = 2) => ({
  shown: (labels ?? []).slice(0, limit),
  more: Math.max(0, (labels?.length ?? 0) - limit),
})

// Moves the item at `from` to `to` (up/down buttons); a new array.
export const moveListItem = <T>(items: readonly T[], from: number, to: number): T[] => {
  const next = [...items]
  if (from < 0 || from >= next.length || to < 0 || to >= next.length || from === to) return next
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item!)
  return next
}

let draftKey = 0
export const newChecklistDraft = (text = ''): TeamBoardChecklistDraft => ({ key: `new-${++draftKey}`, text, done: false })
export const checklistDrafts = (checklist: readonly TeamBoardChecklistItem[] | null | undefined): TeamBoardChecklistDraft[] =>
  (checklist ?? []).map(item => ({ key: item.id, id: item.id, text: item.text, done: item.done }))
// The array the API takes: blank rows are dropped, new rows carry no `id`.
export const checklistPayload = (drafts: readonly TeamBoardChecklistDraft[]): Array<{ id?: string, text: string, done: boolean }> =>
  drafts
    .map(item => ({ ...(item.id ? { id: item.id } : {}), text: item.text.trim(), done: item.done }))
    .filter(item => item.text)

// Whether two checklists are the same content (so PATCH leaves it out).
export const sameChecklist = (a: ReadonlyArray<{ id?: string, text: string, done: boolean }>, b: ReadonlyArray<{ id?: string, text: string, done: boolean }>) =>
  JSON.stringify(a.map(i => [i.id ?? null, i.text, i.done])) === JSON.stringify(b.map(i => [i.id ?? null, i.text, i.done]))

// Most people a card can have (the API 422s past it, fields.assignee_ids too_many).
export const TEAM_BOARD_MAX_ASSIGNEES = 10

// Whether two assignee lists are the same people in the same order (PATCH
// leaves an unchanged list out).
export const sameAssignees = (a: readonly number[] | null | undefined, b: readonly number[] | null | undefined) =>
  JSON.stringify(a ?? []) === JSON.stringify(b ?? [])

// The first `limit` assignees and how many more there are (avatars on the card face).
export const visibleAssignees = (ids: readonly number[] | null | undefined, limit = 3) => ({
  shown: (ids ?? []).slice(0, limit),
  more: Math.max(0, (ids?.length ?? 0) - limit),
})

// Up to two initials for an avatar circle ("Anna Lee" -> "AL", "Somchai" -> "S").
export const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase()
}

// PATCH sends only what differs from the saved card, so an untouched field is
// never rewritten (and never fails validation the user didn't cause).
export const teamBoardChanges = (payload: TeamBoardPatchPayload, card: TeamBoardCard): TeamBoardPatchPayload => {
  const changes: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload)) {
    if (key === 'labels') {
      if (JSON.stringify(value) !== JSON.stringify(card.labels)) changes[key] = value
    } else if (key === 'assignee_ids') {
      if (!sameAssignees(value as number[], card.assignee_ids)) changes[key] = value
    } else if (key === 'checklist') {
      if (!sameChecklist(value as TeamBoardPatchPayload['checklist'] & object, card.checklist)) changes[key] = value
    } else if (value !== card[key as keyof TeamBoardCard]) {
      changes[key] = value
    }
  }
  // Turning a repeat on needs the due date in the same request only when it
  // changed too; sent alone it is checked against the saved one.
  return changes as TeamBoardPatchPayload
}

// Display name of a lane: a seeded lane still carrying its seeded English name
// (or subtitle) shows its translation, anything an Admin renamed shows as stored.
export const teamBoardLaneLabel = (lane: Pick<TeamBoardLane, 'key' | 'name' | 'description'> | undefined, t: (key: string) => string, te: (key: string) => boolean) => {
  if (!lane) return { name: '', description: '' }
  const seeded = SEEDED_TEAM_BOARD_LANES.find(s => s.key === lane.key)
  const translatedName = seeded && lane.name === seeded.name && te(`crm.teamBoard.lanes.${lane.key}`)
  const translatedDescription = seeded && (!lane.description || lane.description === seeded.description) && te(`crm.teamBoard.laneDescriptions.${lane.key}`)
  return {
    name: translatedName ? t(`crm.teamBoard.lanes.${lane.key}`) : lane.name,
    description: translatedDescription ? t(`crm.teamBoard.laneDescriptions.${lane.key}`) : lane.description,
  }
}

// A lane's colour, or the default for an unusable value.
export const laneColorOrDefault = (color: string | undefined) => (color && /^#[0-9a-f]{6}$/i.test(color) ? color : TEAM_BOARD_DEFAULT_LANE_COLOR)
