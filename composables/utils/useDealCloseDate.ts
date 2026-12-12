// FR (2026-12-12 UX pass): an Expected Close Date is required once a Deal is
// past the first qualifying stage, i.e. in any open stage after the first two
// (by the Admin's stage order, never a stage name). Won/Lost and the first
// two open stages don't need one. Client-side only: the API still accepts a
// Deal without it, so a Kanban drag or the stage stepper still moves it.
//
// The one place this rule lives: the Deal create/edit forms
// (useDealCloseDateRules) and the Kanban's "Keep this deal moving" prompt
// (useDealPipelineInsights' dealFollowUpNeeds) both ask closeDateRequiredAt.
export const CLOSE_DATE_FREE_OPEN_STAGES = 2

type StageOrderFields = Pick<PipelineStage, 'name' | 'sort_order' | 'is_active' | 'is_won_stage' | 'is_lost_stage'>

// Open stage names in board order (active, not Won/Lost-flagged; equal
// sort_orders keep the list's own order).
export const openStageOrder = (stages: StageOrderFields[]) => [...stages]
  .filter(s => s.is_active && !s.is_won_stage && !s.is_lost_stage)
  .sort((a, b) => a.sort_order - b.sort_order)
  .map(s => s.name)

// Whether `stage` needs a close date, given the open stages in order
// (openStageOrder). A Won/Lost, inactive or unknown stage isn't in that
// list, so it never does.
export const closeDateRequiredAt = (openOrder: readonly string[], stage: string): boolean =>
  openOrder.indexOf(stage) >= CLOSE_DATE_FREE_OPEN_STAGES

export const closeDateRequiredForStage = (stages: StageOrderFields[], stage: string): boolean =>
  closeDateRequiredAt(openStageOrder(stages), stage)

// The `rules` string for a Deal form's Expected Close Date input.
export const useDealCloseDateRules = (stage: () => string) => {
  const pipelineStagesStore = usePipelineStagesStore()
  return computed(() => closeDateRequiredForStage(pipelineStagesStore.items, stage()) ? 'close_date_required' : '')
}
