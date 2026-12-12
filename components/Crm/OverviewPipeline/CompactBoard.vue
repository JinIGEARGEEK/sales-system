<template>
  <!-- Compact view: the three zones stacked so the whole funnel fits one
       screen without scrolling sideways. Each lane is its count (and value
       on Deals) plus one line per record (the company name, else the
       record's own) which opens the same side panel as a full card. -->
  <div class="flex flex-col gap-3" data-cy="overview-compact">
    <section
      v-for="zone in zones"
      :key="zone.key"
      class="rounded-xl border border-(--color-card-border) bg-white/45 p-3 backdrop-blur-xl"
      :aria-label="zoneLabel(zone.key)"
      :data-cy="`overview-compact-zone-${zone.key}`"
    >
      <header class="mb-2 flex items-center gap-2">
        <span class="grid size-6 shrink-0 place-items-center rounded-md text-white" :style="{ background: OVERVIEW_ZONES[zone.key].color }">
          <UIcon :name="OVERVIEW_ZONES[zone.key].icon" class="size-3.5" />
        </span>
        <h3 class="text-sm font-medium whitespace-nowrap">{{ zoneLabel(zone.key) }}</h3>
        <span class="truncate text-xs text-(--color-gray) tabular-nums">{{ zoneMeta(zone) }}</span>
        <UTooltip :text="t('crm.overviewPipeline.openBoard', { zone: zoneLabel(zone.key) })">
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            icon="material-symbols:open-in-new"
            :aria-label="t('crm.overviewPipeline.openBoard', { zone: zoneLabel(zone.key) })"
            :to="OVERVIEW_ZONES[zone.key].path"
          />
        </UTooltip>
      </header>

      <!-- Every lane of a zone shares the row (md+), however many there are. -->
      <div class="grid grid-cols-2 gap-2 md:grid-cols-(--lanes)" :style="{ '--lanes': `repeat(${zone.lanes.length}, minmax(0, 1fr))` }">
        <div
          v-for="lane in zone.lanes"
          :key="`${lane.kind}:${lane.name}`"
          class="flex min-w-0 flex-col overflow-hidden rounded-lg border"
          :style="{ borderColor: laneBorder(zone.key, lane) }"
          :data-cy="`overview-compact-lane-${zone.key}-${isOtherLane(lane) ? 'other' : lane.name}`"
        >
          <div class="flex items-center justify-between gap-2 px-2 py-1.5" :style="{ backgroundColor: laneHeader(zone.key, lane) }">
            <UTooltip :text="laneSubtitle(zone.key, lane) || laneLabel(lane)">
              <span class="truncate text-xs font-medium text-white">{{ laneLabel(lane) }}</span>
            </UTooltip>
            <span class="flex shrink-0 items-baseline gap-1.5 text-white tabular-nums">
              <span v-if="zone.key === 'deal' && lane.value" class="text-[11px] text-white/85">{{ currencyCompact(lane.value) }}</span>
              <span class="rounded-full bg-white/25 px-1.5 text-xs font-medium" data-cy="overview-compact-count">{{ numberFormat(lane.count) }}</span>
            </span>
          </div>
          <ul class="scrollbar-thin flex max-h-36 min-h-10 flex-1 flex-col overflow-y-auto py-1" :style="{ backgroundColor: laneBody(zone.key, lane) }">
            <li v-for="card in lane.cards" :key="card.id">
              <button
                type="button"
                class="block w-full cursor-pointer truncate px-2 py-0.5 text-left text-xs transition-colors hover:bg-white/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--color-primary)"
                :class="selectedKey === `${zone.key}:${card.id}` ? 'bg-white font-medium' : ''"
                :title="lineTitle(card)"
                data-cy="overview-compact-line"
                @click="emit('select', { zone: zone.key, lane, card })"
              >
                {{ card.company_name || recordName(card.name) }}
              </button>
            </li>
            <li v-if="lane.count > lane.cards.length">
              <NuxtLink :to="OVERVIEW_ZONES[zone.key].path" class="block px-2 py-0.5 text-xs text-(--color-gray) hover:text-(--color-black)">
                {{ t('crm.overviewPipeline.compactMore', { count: numberFormat(lane.count - lane.cards.length) }) }}
              </NuxtLink>
            </li>
            <li v-if="lane.count === 0" class="px-2 py-0.5 text-xs text-(--color-gray)">-</li>
          </ul>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { OVERVIEW_ZONES } from '~/constants/ui'
import { isOtherLane } from '~/composables/utils/usePipelineOverview'

defineProps<{
  zones: PipelineOverviewZone[]
  selectedKey?: string | null
}>()

const emit = defineEmits<{
  select: [payload: { zone: PipelineOverviewZoneKey, lane: PipelineOverviewLane, card: PipelineOverviewCard }]
}>()

const { t } = useI18n()
const { recordName } = useRecordName()
const { numberFormat, currencyCompact } = useFormatter()
const { laneHeader, laneBody, laneBorder, laneLabel, laneSubtitle, zoneLabel, zoneMeta } = useOverviewLaneStyle()

// The line shows the company; hovering names the record too.
const lineTitle = (card: PipelineOverviewCard) =>
  (card.company_name && card.company_name !== card.name ? `${card.company_name} · ${recordName(card.name)}` : recordName(card.name))
</script>
