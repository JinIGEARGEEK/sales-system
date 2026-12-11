// FR (2026-12-12 UX pass): an Expected Close Date is required once a Deal is
// past the first qualifying stage, i.e. in any open stage after the first two
// (by the Admin's stage order, never a stage name). Won/Lost and the first
// two open stages don't need one. Client-side only: the API still accepts a
// Deal without it, so a Kanban drag or the stage stepper still moves it.
export const CLOSE_DATE_FREE_OPEN_STAGES = 2

export const closeDateRequiredForStage = (stages: Pick<PipelineStage, 'name' | 'sort_order' | 'is_active' | 'is_won_stage' | 'is_lost_stage'>[], stage: string): boolean => {
  const open = stages
    .filter(s => s.is_active && !s.is_won_stage && !s.is_lost_stage)
    .sort((a, b) => a.sort_order - b.sort_order)
  const index = open.findIndex(s => s.name === stage)
  return index >= CLOSE_DATE_FREE_OPEN_STAGES
}

// The `rules` string for a Deal form's Expected Close Date input.
export const useDealCloseDateRules = (stage: () => string) => {
  const pipelineStagesStore = usePipelineStagesStore()
  return computed(() => closeDateRequiredForStage(pipelineStagesStore.items, stage()) ? 'close_date_required' : '')
}
