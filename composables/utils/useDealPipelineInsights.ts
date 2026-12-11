// Pure helpers behind the Deals Kanban's money and follow-up cues: lane value
// totals, a card's expected-close-date cue, and when moving a deal forward
// asks for its next step ("Keep this deal moving"). Kept out of the page so
// they can be unit-tested without mounting it.

const DAY_MS = 24 * 60 * 60 * 1000

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

// Whole calendar days from today (local) to `date`: 0 = today, negative = past.
export const daysFromToday = (date: Date | string, now = new Date()) =>
  Math.round((startOfDay(new Date(date)).getTime() - startOfDay(now).getTime()) / DAY_MS)

export interface LaneValueSummary {
  // Deals counted (the loaded cards in the lane).
  count: number
  value: number
  // Σ value × probability / 100; a deal with no probability takes the
  // stage's default (what the API would give it), else counts as 0.
  weighted: number
}

// Lane total of the given deals. Leads (no value) aren't passed in.
export const laneValueSummary = (
  deals: Pick<Deal, 'value' | 'probability' | 'stage'>[],
  defaultProbability: (stage: string) => number | null = () => null,
): LaneValueSummary => {
  let value = 0
  let weighted = 0
  for (const deal of deals) {
    const amount = Number(deal.value) || 0
    const probability = deal.probability ?? defaultProbability(deal.stage) ?? 0
    value += amount
    weighted += amount * probability / 100
  }
  return { count: deals.length, value, weighted }
}

export type CloseDateTone = 'missing' | 'overdue' | 'today' | 'soon' | 'later'

// An open deal's expected close date, as a card cue. `soon` = within a week.
export const closeDateCue = (date: Date | string | null | undefined, now = new Date()): { tone: CloseDateTone, days: number } => {
  if (!date || Number.isNaN(new Date(date).getTime())) return { tone: 'missing', days: 0 }
  const days = daysFromToday(date, now)
  if (days < 0) return { tone: 'overdue', days: -days }
  if (days === 0) return { tone: 'today', days }
  return { tone: days <= 7 ? 'soon' : 'later', days }
}

// Open stage names in board order (active, not Won/Lost-flagged).
export const openStageOrder = (stages: Pick<PipelineStage, 'name' | 'sort_order' | 'is_active' | 'is_won_stage' | 'is_lost_stage'>[]) => [...stages]
  .filter(s => s.is_active && !s.is_won_stage && !s.is_lost_stage)
  .sort((a, b) => a.sort_order - b.sort_order)
  .map(s => s.name)

export interface DealFollowUpNeeds {
  // Ask for the expected close date (the deal has none).
  askCloseDate: boolean
  // ...and it can't be skipped: the target stage is past the first
  // qualifying stage (the second open stage), where a forecast needs a date.
  closeDateRequired: boolean
  // Ask for a next step (the deal has no open task).
  askNextStep: boolean
}

// What "Keep this deal moving" (CrmDealFollowUpModal) hands the page.
export interface DealFollowUpSubmit {
  // 'YYYY-MM-DD', or null when not asked / left empty.
  expected_close_date: string | null
  task: { title: string, due_date: string } | null
}

// Whether moving `deal` to `target` should open "Keep this deal moving", and
// what it asks. Only an open deal moving to a later open stage: Won/Lost
// targets have their own flows (Won hand-off, lost reason), a reopen has its
// confirm, and a move back or within a lane needs no prompt. null = no prompt.
export const dealFollowUpNeeds = (
  deal: Pick<Deal, 'stage' | 'status' | 'expected_close_date'>,
  target: string,
  openOrder: string[],
  hasOpenTask: boolean,
): DealFollowUpNeeds | null => {
  if (deal.status !== 'open' || deal.stage === target) return null
  const to = openOrder.indexOf(target)
  if (to === -1) return null
  const from = openOrder.indexOf(deal.stage)
  if (from !== -1 && to <= from) return null
  const askCloseDate = !deal.expected_close_date
  const askNextStep = !hasOpenTask
  if (!askCloseDate && !askNextStep) return null
  return { askCloseDate, closeDateRequired: askCloseDate && to >= 2, askNextStep }
}

// The soonest-due pending Task of each Deal, from one GET /tasks page sorted
// by due date (the board's "Next:" line).
export const nextTaskByDeal = (tasks: Task[]) => {
  const result = new Map<number, Task>()
  for (const task of tasks) {
    if (task.related_type !== 'deal' || task.status !== 'pending') continue
    const current = result.get(task.related_id)
    if (!current || new Date(task.due_date).getTime() < new Date(current.due_date).getTime()) result.set(task.related_id, task)
  }
  return result
}
