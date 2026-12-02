<template>
  <div>
    <!-- Below md (same breakpoint as the Kanban boards): one zone at a time,
    picked here; the three-zone board only fits side by side from md up. -->
    <div class="mb-3 md:hidden">
      <CrmStatusPill v-model="mobileZone" :options="zoneTabOptions" class="flex-wrap" />
    </div>

    <div ref="scroller" class="overflow-x-auto scroll-smooth pb-2 motion-reduce:scroll-auto">
      <div class="flex flex-col gap-4 md:w-max md:flex-row md:items-stretch">
        <section
          v-for="zone in zones"
          :id="`overview-zone-${zone.key}`"
          :key="zone.key"
          class="flex-col rounded-xl border bg-white/45 backdrop-blur-xl md:flex"
          :class="[mobileZone === zone.key ? 'flex' : 'hidden', isCollapsed(zone.key) ? 'md:w-14' : '']"
          :style="{ borderColor: `color-mix(in srgb, ${OVERVIEW_ZONES[zone.key].color} 35%, transparent)` }"
          :aria-label="zoneLabel(zone.key)"
          :data-cy="`overview-zone-${zone.key}`"
        >
          <!-- The title group is sticky to the scroller's left edge, so it
          follows a horizontal scroll and stays in view over whichever lanes
          of this zone are showing (sticky can't leave its own header, so it
          stops at the zone's edges). Collapse and open-board sit right next to
          the title instead of at the far end of a wide zone. Collapsed, the
          group is `contents` and the header is the narrow vertical strip. -->
          <header
            class="flex items-center gap-2 px-3 py-2.5"
            :class="isCollapsed(zone.key) ? 'md:h-full md:flex-col md:px-1.5 md:py-3' : ''"
          >
            <div
              :class="isCollapsed(zone.key) ? 'contents' : 'flex min-w-0 items-center gap-2 md:sticky md:left-3'"
              :data-cy="`overview-zone-title-${zone.key}`"
            >
              <span class="grid size-7 shrink-0 place-items-center rounded-lg text-white" :style="{ background: OVERVIEW_ZONES[zone.key].color }">
                <UIcon :name="OVERVIEW_ZONES[zone.key].icon" class="size-4" />
              </span>
              <div class="flex min-w-0 items-baseline gap-2" :class="isCollapsed(zone.key) ? 'md:rotate-180 md:flex-row-reverse md:[writing-mode:vertical-rl]' : ''">
                <h3 class="text-base font-medium whitespace-nowrap">{{ zoneLabel(zone.key) }}</h3>
                <span class="text-xs whitespace-nowrap text-(--color-gray) tabular-nums">{{ zoneMeta(zone) }}</span>
              </div>
              <UBadge v-if="!isCollapsed(zone.key)" size="sm" variant="subtle" color="neutral" :label="t(`crm.overviewPipeline.zoneOwner.${zone.key}`)" />
              <UTooltip :text="t(isCollapsed(zone.key) ? 'crm.overviewPipeline.expand' : 'crm.overviewPipeline.collapse', { zone: zoneLabel(zone.key) })">
                <UButton
                  class="hidden md:inline-flex"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :icon="isCollapsed(zone.key) ? 'material-symbols:left-panel-open-outline' : 'material-symbols:left-panel-close-outline'"
                  :aria-expanded="!isCollapsed(zone.key)"
                  :aria-label="t(isCollapsed(zone.key) ? 'crm.overviewPipeline.expand' : 'crm.overviewPipeline.collapse', { zone: zoneLabel(zone.key) })"
                  :data-cy="`overview-zone-collapse-${zone.key}`"
                  @click="emit('toggleCollapse', zone.key)"
                />
              </UTooltip>
              <UTooltip v-if="!isCollapsed(zone.key)" :text="t('crm.overviewPipeline.openBoard', { zone: zoneLabel(zone.key) })">
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  icon="material-symbols:open-in-new"
                  :aria-label="t('crm.overviewPipeline.openBoard', { zone: zoneLabel(zone.key) })"
                  :to="OVERVIEW_ZONES[zone.key].path"
                />
              </UTooltip>
            </div>
          </header>

          <!-- Lanes use the Kanban boards' exact column look (colored header
          with white text + description, stage-tinted glass body), via the
          same usePipelineStageColors(), so a stage reads identically here
          and on its own board. Terminal lanes add an "In period" tag. From md
          up each lane is as tall as the viewport allows (the page header is a
          single row) and its cards scroll inside it. -->
          <div v-if="!isCollapsed(zone.key)" class="flex flex-1 flex-col gap-4 px-3 pb-3 md:flex-row md:items-stretch">
            <div
              v-for="lane in zone.lanes"
              :key="`${lane.kind}:${lane.name}`"
              class="flex w-full shrink-0 flex-col overflow-hidden rounded-lg border shadow-xl md:h-[calc(100dvh-14rem)] md:min-h-80 md:w-64"
              :style="{ borderColor: laneBorder(zone.key, lane) }"
              :data-cy="`overview-lane-${zone.key}-${isOtherLane(lane) ? 'other' : lane.name}`"
            >
              <div
                class="flex flex-col gap-1 border-b border-white/40 px-3 py-2 backdrop-blur-2xl"
                :style="{ backgroundColor: laneHeader(zone.key, lane) }"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="flex min-w-0 flex-col">
                    <span class="flex items-center gap-1 truncate text-sm font-medium text-white" :title="laneLabel(lane)">
                      <UIcon v-if="isOtherLane(lane)" name="material-symbols:help-outline" class="size-4 shrink-0" />
                      {{ laneLabel(lane) }}
                    </span>
                    <span class="text-[11px] text-white/70">{{ laneSubtitle(zone.key, lane) }}</span>
                  </div>
                  <span class="shrink-0 rounded-full bg-white/25 px-2 py-0.5 text-xs font-medium text-white tabular-nums">{{ numberFormat(lane.count) }}</span>
                </div>
                <template v-if="zone.key === 'deal'">
                  <span class="text-xs font-medium text-white tabular-nums">{{ currencyCompact(lane.value) }}</span>
                  <!-- An open Deal lane's share of open pipeline value, so the
                  biggest money columns stand out without reading each figure. -->
                  <UTooltip v-if="!lane.terminal" :text="t('crm.overviewPipeline.laneShare', { pct: lanePct(zone, lane) })">
                    <div class="h-1 overflow-hidden rounded-full bg-white/30">
                      <div class="h-full rounded-full bg-white" :style="{ width: `${lanePct(zone, lane)}%` }" />
                    </div>
                  </UTooltip>
                </template>
              </div>

              <div
                class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 backdrop-blur-xl"
                :style="{ backgroundColor: laneBody(zone.key, lane) }"
              >
                <CrmOverviewPipelineCard
                  v-for="card in lane.cards"
                  :key="card.id"
                  :card="card"
                  :lane="lane"
                  :zone="zone.key"
                  :period="period"
                  :selected="selectedKey === `${zone.key}:${card.id}`"
                  :dimmed="!cardMatchesHighlight(card, lane, highlight ?? 'all', period)"
                  @select="emit('select', { zone: zone.key, lane, card })"
                />
                <div v-if="lane.count === 0" class="py-4 text-center text-xs text-(--color-gray)">
                  {{ lane.terminal ? t('crm.overviewPipeline.laneEmptyTerminal') : t('crm.overviewPipeline.laneEmptyOpen') }}
                </div>
                <!-- Same dashed "load more" look as the Deals board's
                column-footer button; here it links to the entity's board. -->
                <NuxtLink
                  v-if="lane.count > lane.cards.length"
                  :to="OVERVIEW_ZONES[zone.key].path"
                  class="mt-1 shrink-0 rounded-md border border-dashed border-(--color-light-gray-2) py-1.5 text-center text-xs text-(--color-gray) transition-colors hover:text-(--color-black)"
                >
                  {{ t('crm.overviewPipeline.laneMore', { count: numberFormat(lane.count - lane.cards.length), zone: zoneLabel(zone.key) }) }}
                </NuxtLink>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { OVERVIEW_ZONES } from '~/constants/ui'
import { cardMatchesHighlight, isOtherLane, overviewLaneLabel, zoneOpenTotals, type OverviewDateRange, type OverviewHighlight } from '~/composables/utils/usePipelineOverview'

const props = defineProps<{
  zones: PipelineOverviewZone[]
  period: OverviewDateRange
  collapsed: Partial<Record<PipelineOverviewZoneKey, boolean>>
  selectedKey?: string | null
  // Dims cards that don't match (default 'all': nothing dimmed).
  highlight?: OverviewHighlight
}>()

const emit = defineEmits<{
  select: [payload: { zone: PipelineOverviewZoneKey, lane: PipelineOverviewLane, card: PipelineOverviewCard }]
  toggleCollapse: [zone: PipelineOverviewZoneKey]
}>()

const { t } = useI18n()
const { numberFormat, currencyCompact } = useFormatter()
const { getColumnColor, getStageDescription, headerTintOf, bodyTintOf, borderTintOf } = usePipelineStageColors()

// Lanes are colored and described per entity (a Leads "New" lane gets the
// Lead look, not the Prospect "New" one). The "other" catch-all lane has no
// stage of its own, so it's drawn in neutral gray with the same tint recipes.
const OTHER_LANE_COLOR = 'var(--color-gray)'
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

// Deals is where a reviewer usually starts, so it's the default on phones.
const mobileZone = ref<string>('deal')
const zoneLabel = (key: PipelineOverviewZoneKey) => t(`crm.overviewPipeline.zones.${key}`)
const zoneTabOptions = computed(() => props.zones.map(z => ({ label: zoneLabel(z.key), value: z.key })))

const isCollapsed = (key: PipelineOverviewZoneKey) => !!props.collapsed[key]

const lanePct = (zone: PipelineOverviewZone, lane: PipelineOverviewLane) => {
  const total = zoneOpenTotals(zone).value
  return total > 0 ? Math.round((lane.value / total) * 100) : 0
}

const zoneMeta = (zone: PipelineOverviewZone) => {
  const { count, value } = zoneOpenTotals(zone)
  const label = t('crm.overviewPipeline.zoneOpenCount', { count: numberFormat(count) })
  return zone.key === 'deal' ? `${label} · ${currencyCompact(value)}` : label
}

// Jump-to from the page's toolbar: on phones switch the visible zone, on
// wider screens scroll the board sideways to it.
const scroller = useTemplateRef<HTMLElement>('scroller')
const jumpTo = (key: PipelineOverviewZoneKey) => {
  mobileZone.value = key
  const target = document.getElementById(`overview-zone-${key}`)
  if (!scroller.value || !target) return
  const offset = target.getBoundingClientRect().left - scroller.value.getBoundingClientRect().left
  scroller.value.scrollTo({ left: scroller.value.scrollLeft + offset - 4 })
}
defineExpose({ jumpTo })
</script>
