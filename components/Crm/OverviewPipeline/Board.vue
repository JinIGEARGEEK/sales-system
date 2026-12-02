<template>
  <div>
    <!-- Below md (same breakpoint as the Kanban boards): one zone at a time,
    picked here; the three-zone board only fits side by side from md up. -->
    <div class="mb-3 md:hidden">
      <CrmStatusPill v-model="mobileZone" :options="zoneTabOptions" class="flex-wrap" />
    </div>

    <!-- Edge cues (md+): while more lanes sit off-screen on a side, that edge
    gets a soft primary-tinted fade and a round arrow button that scrolls a
    screen's width along, so the board reads as "there's more this way". -->
    <div class="flex items-stretch gap-2">
    <div class="relative min-w-0 flex-1">
      <div
        v-for="side in (['left', 'right'] as const)"
        :key="side"
        class="pointer-events-none absolute inset-y-0 z-10 hidden w-20 items-center transition-opacity duration-200 md:flex"
        :class="[
          side === 'left' ? 'left-0 justify-start rounded-l-xl bg-linear-to-r pl-1' : 'right-0 justify-end rounded-r-xl bg-linear-to-l pr-1',
          'from-(--color-primary)/15 via-(--color-primary)/5 to-transparent',
          canScroll[side] ? 'opacity-100' : 'opacity-0',
        ]"
        :data-cy="`overview-scroll-cue-${side}`"
        :aria-hidden="!canScroll[side]"
      >
        <UButton
          :icon="side === 'left' ? 'material-symbols:chevron-left' : 'material-symbols:chevron-right'"
          color="neutral"
          variant="solid"
          size="lg"
          class="pointer-events-auto rounded-full bg-white text-(--color-primary) shadow-lg ring-1 ring-(--color-primary)/20 hover:bg-white"
          :class="canScroll[side] ? '' : 'invisible'"
          :aria-label="t(side === 'left' ? 'crm.overviewPipeline.scrollLeft' : 'crm.overviewPipeline.scrollRight')"
          :tabindex="canScroll[side] ? 0 : -1"
          :data-cy="`overview-scroll-${side}`"
          @click="scrollBy(side)"
        />
      </div>

    <!-- overview-scroller rounds the scroller's clipping edge (md+), so a
    zone cut off at the left/right edge mid-scroll keeps rounded corners
    instead of a square cut — see the style block. -->
    <div ref="scroller" class="overview-scroller scrollbar-thin overflow-x-auto scroll-smooth pb-1.5 motion-reduce:scroll-auto" :style="{ '--lane-h': laneHeight, '--scrollbar-h': `${scrollbarHeight}px` }" @scroll.passive="updateScrollCues">
      <div class="flex flex-col gap-4 md:w-max md:flex-row md:items-stretch">
        <section
          v-for="zone in zones"
          :id="`overview-zone-${zone.key}`"
          :key="zone.key"
          class="flex-col rounded-xl border border-(--color-card-border) bg-white/45 backdrop-blur-xl md:flex"
          :class="[mobileZone === zone.key ? 'flex' : 'hidden', isCollapsed(zone.key) ? 'md:w-14' : '']"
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
              <!-- Clicking the title does what the collapse button does (md+;
              on phones the zone tabs above pick the zone instead). -->
              <button
                type="button"
                class="flex min-w-0 items-center gap-2 rounded-lg text-left md:cursor-pointer md:transition-colors md:hover:bg-(--color-primary)/5 md:focus-visible:outline-2 md:focus-visible:outline-(--color-primary)"
                :class="isCollapsed(zone.key) ? 'md:flex-col md:py-1' : 'md:-mx-1 md:px-1 md:py-0.5'"
                :aria-expanded="!isCollapsed(zone.key)"
                :aria-label="t(isCollapsed(zone.key) ? 'crm.overviewPipeline.expand' : 'crm.overviewPipeline.collapse', { zone: zoneLabel(zone.key) })"
                :data-cy="`overview-zone-toggle-${zone.key}`"
                @click="onTitleClick(zone.key)"
              >
              <span class="grid size-7 shrink-0 place-items-center rounded-lg text-white" :style="{ background: OVERVIEW_ZONES[zone.key].color }">
                <UIcon :name="OVERVIEW_ZONES[zone.key].icon" class="size-4" />
              </span>
              <div class="flex min-w-0 items-baseline gap-2" :class="isCollapsed(zone.key) ? 'md:rotate-180 md:flex-row-reverse md:[writing-mode:vertical-rl]' : ''">
                <h3 class="text-base font-medium whitespace-nowrap">{{ zoneLabel(zone.key) }}</h3>
                <span class="text-xs whitespace-nowrap text-(--color-gray) tabular-nums">{{ zoneMeta(zone) }}</span>
              </div>
              <UBadge v-if="!isCollapsed(zone.key)" size="sm" variant="subtle" color="neutral" :label="t(`crm.overviewPipeline.zoneOwner.${zone.key}`)" />
              </button>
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
          and on its own board. Terminal lanes add an "In period" tag. From md up every lane is as tall as fits on screen (at most 575px,
          at least 360px; useLaneHeight, same as the Deals/Prospects boards)
          and its cards scroll inside it. -->
          <div v-if="!isCollapsed(zone.key)" class="flex flex-1 flex-col gap-4 px-3 pb-3 md:flex-row md:items-stretch">
            <div
              v-for="lane in zone.lanes"
              ref="laneEls"
              :key="`${lane.kind}:${lane.name}`"
              class="flex w-full shrink-0 flex-col overflow-hidden rounded-lg border shadow-xl md:h-(--lane-h) md:w-56"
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
                class="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 backdrop-blur-xl"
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

    <!-- Zone shortcuts (md+): a vertical tab per zone, sticky beside the
    board while it scrolls sideways. The zone filling the left of the view
    is the active (coloured) tab; a click scrolls to that zone, expanding it
    first if it's collapsed. -->
    <nav class="hidden shrink-0 flex-col gap-2 md:flex" :aria-label="t('crm.overviewPipeline.zoneShortcuts')" data-cy="overview-zone-rail">
      <button
        v-for="zone in zones"
        :key="zone.key"
        type="button"
        class="flex cursor-pointer flex-col items-center gap-2 rounded-xl border px-1.5 py-3 shadow-sm backdrop-blur-xl transition-colors focus-visible:outline-2 focus-visible:outline-(--color-primary)"
        :class="activeZone === zone.key ? 'text-white shadow-md' : 'border-(--color-card-border) bg-white/60 text-(--color-black) hover:bg-white'"
        :style="activeZone === zone.key
          ? { background: OVERVIEW_ZONES[zone.key].color, borderColor: OVERVIEW_ZONES[zone.key].color }
          : undefined"
        :aria-current="activeZone === zone.key ? 'true' : undefined"
        :aria-label="t('crm.overviewPipeline.goToZone', { zone: zoneLabel(zone.key) })"
        :data-cy="`overview-zone-tab-${zone.key}`"
        @click="goToZone(zone.key)"
      >
        <UIcon
          :name="OVERVIEW_ZONES[zone.key].icon"
          class="size-4 shrink-0"
          :style="activeZone === zone.key ? undefined : { color: OVERVIEW_ZONES[zone.key].color }"
        />
        <span class="rotate-180 text-sm whitespace-nowrap [writing-mode:vertical-rl]">{{ zoneLabel(zone.key) }}</span>
        <span
          class="rounded-full px-1.5 text-[11px] tabular-nums"
          :class="activeZone === zone.key ? 'bg-white/25' : 'bg-(--color-light-gray-1) text-(--color-gray)'"
        >{{ numberFormat(zoneOpenTotals(zone).count) }}</span>
      </button>
    </nav>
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

// Scroll cues: which edges still have lanes beyond them (1px slack for
// sub-pixel widths). Recomputed on scroll, on resize, and when zones change
// or collapse.
const scroller = useTemplateRef<HTMLElement>('scroller')
const canScroll = reactive({ left: false, right: false })
// The horizontal scrollbar's height (0 with overlay scrollbars, or when
// nothing overflows), so the corner mask leaves the scrollbar strip alone.
const scrollbarHeight = ref(0)
const updateScrollCues = () => {
  const el = scroller.value
  if (!el) return
  scrollbarHeight.value = el.offsetHeight - el.clientHeight
  canScroll.left = el.scrollLeft > 1
  canScroll.right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
  updateActiveZone()
}

// The rail's active tab: the zone under a point a third of the way into
// the visible board (so a zone that's only peeking in at the left edge
// doesn't win).
const activeZone = ref<PipelineOverviewZoneKey | null>(null)
const updateActiveZone = () => {
  const el = scroller.value
  if (!el) return
  const probe = el.getBoundingClientRect().left + el.clientWidth / 3
  let match: PipelineOverviewZoneKey | null = null
  for (const zone of props.zones) {
    const rect = document.getElementById(`overview-zone-${zone.key}`)?.getBoundingClientRect()
    if (!rect) continue
    if (rect.left <= probe) match = zone.key
  }
  activeZone.value = match ?? props.zones[0]?.key ?? null
}

// A rail tab: expand the zone if collapsed, then scroll its left edge to
// the left of the view.
const goToZone = (key: PipelineOverviewZoneKey) => {
  if (props.collapsed[key]) emit('toggleCollapse', key)
  nextTick(() => {
    const el = scroller.value
    const target = document.getElementById(`overview-zone-${key}`)
    if (!el || !target) return
    const offset = target.getBoundingClientRect().left - el.getBoundingClientRect().left
    el.scrollTo({ left: el.scrollLeft + offset })
  })
}
const scrollBy = (side: 'left' | 'right') => {
  const el = scroller.value
  if (!el) return
  el.scrollBy({ left: (side === 'left' ? -1 : 1) * Math.max(240, el.clientWidth * 0.8) })
}
// Lanes fit the screen: measured from the first lane's top; below it sit
// the zone's pb-3 + border, the scroller's pb-1.5 and the page's p-5.
const laneEls = useTemplateRef<HTMLElement[]>('laneEls')
const laneHeight = useLaneHeight(() => laneEls.value?.[0], { bottomGap: 40 })
let resizeObserver: ResizeObserver | undefined
onMounted(() => {
  updateScrollCues()
  if (typeof ResizeObserver !== 'undefined' && scroller.value) {
    resizeObserver = new ResizeObserver(updateScrollCues)
    resizeObserver.observe(scroller.value)
    if (scroller.value.firstElementChild) resizeObserver.observe(scroller.value.firstElementChild)
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())
watch(() => [props.zones, props.collapsed], () => nextTick(updateScrollCues), { deep: true })

// The title toggles collapse from md up; below md the zone tabs pick the
// zone and there's nothing to collapse.
const onTitleClick = (key: PipelineOverviewZoneKey) => {
  if (window.matchMedia('(min-width: 768px)').matches) emit('toggleCollapse', key)
}
</script>

<style scoped>
/*
 * The scroller clips zones square where they run past its left/right edge.
 * Mask it to a rounded rect (12px = the zones' rounded-xl) that stops above
 * the pb-1.5 gap + horizontal scrollbar, and keep that bottom strip fully
 * visible with a second layer, so the scrollbar itself isn't clipped. An SVG
 * with no viewBox draws in CSS px, so rx stays 12px at any mask size.
 */
@media (min-width: 768px) {
  .overview-scroller {
    --edge-strip: calc(var(--scrollbar-h, 0px) + 0.375rem);

    mask-image:
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Crect width='100%25' height='100%25' rx='12'/%3E%3C/svg%3E"),
      linear-gradient(#000, #000);
    mask-position: top, bottom;
    mask-repeat: no-repeat;
    mask-size:
      100% calc(100% - var(--edge-strip)),
      100% var(--edge-strip);
  }
}
</style>
