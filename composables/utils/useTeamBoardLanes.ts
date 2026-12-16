import { useI18n } from 'vue-i18n'

// The board's lanes in the UI language: `columns` for CrmPipelineBoard,
// `descriptions`, `colors`, and `nameOf(key)` for "Move to", history and the
// card dialog's lane select. A seeded lane that still has its seeded English
// name shows its Thai translation, else the stored name (teamBoardLaneLabel).
export const useTeamBoardLanes = () => {
  const { t, te } = useI18n()
  const lanesStore = useTeamBoardLanesStore()
  const labelOf = (lane: TeamBoardLane | undefined) => teamBoardLaneLabel(lane, t, te)
  const columns = computed<Select[]>(() => lanesStore.activeLanes.map(lane => ({ value: lane.key, label: labelOf(lane).name })))
  const descriptions = computed<Record<string, string>>(() => Object.fromEntries(lanesStore.activeLanes.map(lane => [lane.key, labelOf(lane).description])))
  // A lane key that no longer exists (history of a deleted lane) shows as is.
  const nameOf = (key: string | number | null | undefined) => {
    if (key === null || key === undefined || key === '') return ''
    const lane = lanesStore.byKey(String(key))
    return lane ? labelOf(lane).name : String(key)
  }
  // The API's lane rules in words (LANE_NOT_EMPTY, LAST_DONE_LANE, LAST_OPEN_LANE),
  // else its own message.
  const laneErrorMessage = (err: unknown) => {
    const code = getApiErrorCode(err)
    const key = `admin.pipelineConfig.teamBoardLanes.errors.${code}`
    return code && te(key) ? t(key) : getApiErrorMessage(err, t('global.genericError'))
  }
  return { laneErrorMessage, columns, descriptions, colors: computed(() => lanesStore.laneColors), nameOf, labelOf }
}
