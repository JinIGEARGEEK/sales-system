<template>
  <!-- Average daily reach per weekday; the best day in full blue. -->
  <div>
    <div class="flex h-28 items-end gap-2 border-b border-(--color-light-gray-2)" data-cy="marketing-weekday-chart">
      <UTooltip v-for="day in days" :key="day.weekday" :text="day.text" :delay-duration="0">
        <div class="flex h-full flex-1 flex-col items-center justify-end gap-1" tabindex="0" role="img" :aria-label="day.text">
          <span v-if="day.best" class="text-[11px] text-(--color-black)" aria-hidden="true">{{ count(day.avg_reach) }}</span>
          <div
            class="w-full max-w-6 rounded-t"
            :class="day.avg_reach === null ? 'bg-(--color-light-gray-2)' : day.best ? 'bg-(--color-info-toast)' : 'bg-(--color-info-toast)/35'"
            :style="{ height: day.avg_reach === null ? '2px' : `calc((100% - 1.1rem) * ${Math.max(day.share, 0.03)})` }"
          />
        </div>
      </UTooltip>
    </div>
    <div class="mt-1 flex gap-2" aria-hidden="true">
      <span v-for="day in days" :key="day.weekday" class="flex-1 text-center text-[11px]" :class="day.best ? 'text-(--color-black)' : 'text-(--color-gray)'">{{ weekdayName(day.weekday) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  weekdays: MarketingInsights['weekdays']
  best: number | null
}>()
const { count, weekdayName } = useMarketingLabels()

const days = computed(() => {
  const max = Math.max(1, ...props.weekdays.map(day => day.avg_reach ?? 0))
  return props.weekdays.map(day => ({
    ...day,
    best: day.weekday === props.best,
    share: (day.avg_reach ?? 0) / max,
    text: `${weekdayName(day.weekday, 'long')}: ${count(day.avg_reach)}`,
  }))
})
</script>
