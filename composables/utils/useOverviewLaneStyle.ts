import { useI18n } from 'vue-i18n'
import { isOtherLane, overviewLaneLabel, zoneOpenTotals } from '~/composables/utils/usePipelineOverview'

// How an Overview Pipeline lane and zone header look and read, shared by
// the full board (CrmOverviewPipelineBoard) and the compact view
// (CrmOverviewPipelineCompactBoard), so a lane is identical in both.
// Lanes are colored and described per entity (a Leads "New" lane gets the
// Lead look, not the Prospect "New" one); the "other" catch-all lane has no
// stage of its own, so it's drawn in neutral gray with the same recipes.
const OTHER_LANE_COLOR = 'var(--color-gray)'

export const useOverviewLaneStyle = () => {
  const { t } = useI18n()
  const { numberFormat, currencyCompact } = useFormatter()
  const { getColumnColor, getStageDescription, headerTintOf, bodyTintOf, borderTintOf } = usePipelineStageColors()

  const laneColor = (zone: PipelineOverviewZoneKey, lane: PipelineOverviewLane) =>
    (isOtherLane(lane) ? OTHER_LANE_COLOR : getColumnColor(lane.name, zone))
  const laneHeader = (zone: PipelineOverviewZoneKey, lane: PipelineOverviewLane) => headerTintOf(laneColor(zone, lane))
  const laneBody = (zone: PipelineOverviewZoneKey, lane: PipelineOverviewLane) => bodyTintOf(laneColor(zone, lane))
  const laneBorder = (zone: PipelineOverviewZoneKey, lane: PipelineOverviewLane) => borderTintOf(laneColor(zone, lane))
  const laneLabel = (lane: PipelineOverviewLane) => overviewLaneLabel(lane, t)
  const laneSubtitle = (zone: PipelineOverviewZoneKey, lane: PipelineOverviewLane) => {
    if (isOtherLane(lane)) return t('crm.overviewPipeline.otherLaneHint')
    return lane.terminal ? t('crm.overviewPipeline.laneInPeriod') : getStageDescription(lane.name, zone)
  }

  const zoneLabel = (key: PipelineOverviewZoneKey) => t(`crm.overviewPipeline.zones.${key}`)
  // "N open" (+ " · ฿X" on Deals) beside a zone's title.
  const zoneMeta = (zone: PipelineOverviewZone) => {
    const { count, value } = zoneOpenTotals(zone)
    const label = t('crm.overviewPipeline.zoneOpenCount', { count: numberFormat(count) })
    return zone.key === 'deal' ? `${label} · ${currencyCompact(value)}` : label
  }

  return { laneColor, laneHeader, laneBody, laneBorder, laneLabel, laneSubtitle, zoneLabel, zoneMeta }
}
