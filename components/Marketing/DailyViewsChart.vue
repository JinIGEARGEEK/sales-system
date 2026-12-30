<template>
  <!-- One channel's daily views: this week (solid blue) over the same
  weekdays last week (dashed gray). One channel at a time, picked by the
  page: four channels differ too much in size to share an axis. A day with
  nothing recorded breaks the line instead of dropping to 0. -->
  <div>
    <div class="flex gap-2">
      <div class="flex h-44 w-10 shrink-0 flex-col justify-between text-right text-[11px] leading-none text-(--color-gray) tabular-nums" aria-hidden="true">
        <span>{{ compactCount(top) }}</span>
        <span>{{ compactCount(top / 2) }}</span>
        <span>0</span>
      </div>
      <div class="relative h-44 min-w-0 flex-1 border-b border-(--color-light-gray-2)" data-cy="marketing-daily-chart">
        <span class="absolute inset-x-0 top-0 border-t border-(--color-light-gray-2)" aria-hidden="true" />
        <span class="absolute inset-x-0 top-1/2 border-t border-(--color-light-gray-2)" aria-hidden="true" />
        <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline
            v-for="(points, index) in segments('previous')"
            :key="`previous-${index}`"
            :points="points"
            fill="none"
            stroke="var(--color-gray)"
            stroke-width="1.5"
            stroke-dasharray="6 4"
            vector-effect="non-scaling-stroke"
          />
          <polyline
            v-for="(points, index) in segments('current')"
            :key="`current-${index}`"
            :points="points"
            fill="none"
            stroke="var(--color-info-toast)"
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <div class="absolute inset-0 flex">
          <UTooltip v-for="(day, index) in days" :key="day.day" :text="tooltip(day)" :delay-duration="0">
            <div class="group relative h-full flex-1" tabindex="0" role="img" :aria-label="tooltip(day)">
              <span class="absolute inset-y-0 left-1/2 border-l border-(--color-gray) opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60" aria-hidden="true" />
              <span
                v-if="day.current !== null"
                class="absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-(--color-info-toast)"
                :style="{ bottom: `${(day.current / top) * 100}%` }"
              />
              <span
                v-if="day.current !== null && index === lastIndex"
                class="absolute left-1/2 -translate-x-1/2 -translate-y-2 text-xs whitespace-nowrap text-(--color-black)"
                :style="{ bottom: `${(day.current / top) * 100}%` }"
                aria-hidden="true"
              >{{ compactCount(day.current) }}</span>
            </div>
          </UTooltip>
        </div>
      </div>
    </div>
    <div class="mt-1 flex pl-12" aria-hidden="true">
      <span v-for="day in days" :key="day.day" class="flex-1 text-center text-[11px] text-(--color-gray)">{{ shortDay(day.day) }}</span>
    </div>
    <div class="mt-2 flex flex-wrap gap-4 pl-12 text-xs text-(--color-dark-gray)">
      <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded bg-(--color-info-toast)" aria-hidden="true" />{{ t('marketing.chart.thisWeek') }}</span>
      <span class="flex items-center gap-1.5"><span class="w-4 border-t-2 border-dashed border-(--color-gray)" aria-hidden="true" />{{ t('marketing.chart.lastWeek') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  // GET /marketing/insights' 14 days, oldest first.
  daily: MarketingInsights['daily']
  channel: SocialChannel
}>()

const { t } = useI18n()
const { shortDay, weekdayDay, count } = useMarketingLabels()

interface ChartDay { day: string, current: number | null, previous: number | null }
const days = computed<ChartDay[]>(() => {
  const half = Math.floor(props.daily.length / 2)
  const views = (index: number) => props.daily[index]?.views[props.channel] ?? null
  return props.daily.slice(half).map((entry, index) => ({ day: entry.day, current: views(half + index), previous: views(index) }))
})
const lastIndex = computed(() => days.value.findLastIndex(day => day.current !== null))

// A round number at or above the highest day.
const top = computed(() => {
  const max = Math.max(1, ...days.value.flatMap(day => [day.current ?? 0, day.previous ?? 0]))
  const step = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 5, 10].map(n => n * step).find(n => n >= max) ?? max
})

// Unbroken runs of recorded days, as polyline points.
const segments = (key: 'current' | 'previous') => {
  const runs: string[][] = [[]]
  days.value.forEach((day, index) => {
    const value = day[key]
    if (value === null) runs.push([])
    else runs[runs.length - 1]!.push(`${((index + 0.5) / days.value.length) * 100},${100 - (value / top.value) * 100}`)
  })
  return runs.filter(run => run.length > 1).map(run => run.join(' '))
}

const tooltip = (day: ChartDay) => t('marketing.chart.tooltip', { day: weekdayDay(day.day), current: count(day.current), previous: count(day.previous) })
</script>
