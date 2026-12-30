<template>
  <!-- Ad spend (gray) next to the won value linked to ads (blue), per month,
  on one baht scale. -->
  <div>
    <ul class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--color-dark-gray)">
      <li class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-(--color-gray)" aria-hidden="true" />{{ t('marketing.ads.spend') }}</li>
      <li class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-(--color-info-toast)" aria-hidden="true" />{{ t('marketing.ads.wonValue') }}</li>
    </ul>
    <div class="flex gap-2">
      <div class="flex h-44 w-12 shrink-0 flex-col justify-between text-right text-[11px] leading-none text-(--color-gray) tabular-nums" aria-hidden="true">
        <span>{{ currencyCompact(top) }}</span><span>{{ currencyCompact(top / 2) }}</span><span>0</span>
      </div>
      <div class="relative h-44 min-w-0 flex-1 border-b border-(--color-light-gray-2)" data-cy="marketing-spend-chart">
        <span class="absolute inset-x-0 top-0 border-t border-(--color-light-gray-2)" aria-hidden="true" />
        <span class="absolute inset-x-0 top-1/2 border-t border-(--color-light-gray-2)" aria-hidden="true" />
        <div class="absolute inset-0 flex">
          <UTooltip v-for="row in months" :key="row.month" :text="textOf(row)" :delay-duration="0">
            <div class="flex h-full flex-1 items-end justify-center gap-0.5 hover:bg-(--color-light-gray-1)/60 focus-visible:outline-2 focus-visible:outline-(--color-focus)" tabindex="0" role="img" :aria-label="textOf(row)">
              <span class="w-full max-w-5 rounded-t bg-(--color-gray)" :style="{ height: heightOf(row.spend) }" />
              <span class="w-full max-w-5 rounded-t bg-(--color-info-toast)" :style="{ height: heightOf(row.won_value) }" />
            </div>
          </UTooltip>
        </div>
      </div>
    </div>
    <div class="mt-1 flex pl-14" aria-hidden="true">
      <span v-for="row in months" :key="row.month" class="flex-1 truncate text-center text-[11px] text-(--color-gray)">{{ shortMonth(row.month) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ months: AdPerformanceMonth[] }>()

const { t } = useI18n()
const { currency, currencyCompact } = useFormatter()
const { monthName, shortMonth } = useMarketingLabels()

// A round number at or above the highest bar (1, 2, 2.5, 5 × 10ⁿ).
const top = computed(() => {
  const max = Math.max(1, ...props.months.flatMap(row => [row.spend, row.won_value]))
  const size = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 2.5, 5, 10].map(step => step * size).find(value => value >= max)!
})
const heightOf = (value: number) => (value > 0 ? `max(2px, ${(value / top.value) * 100}%)` : '0')
const textOf = (row: AdPerformanceMonth) => t('marketing.ads.monthTooltip', { month: monthName(row.month), spend: currency(row.spend), won: currency(row.won_value), leads: row.leads })
</script>
