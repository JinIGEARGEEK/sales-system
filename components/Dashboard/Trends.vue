<template>
  <div class="mb-8">
    <DashboardSectionHeader :title="t('crm.dashboard.sectionTrends')" />

    <!-- 2026-12-05: one series color (blue, --color-info-toast) on every chart; the forecast
    is the same blue, lighter, since it's projected, no gray track
    behind the bars, and red only for what's bad (overdue forecast, behind
    the annual pace). Each card says which filters it ignores. -->
    <div class="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center gap-2">
            <CardTitle size="lg">{{ t('crm.dashboard.revenueTrend') }}</CardTitle>
            <DashboardScopeTag :label="`${t('crm.dashboard.scopeLast6Months')} · ${t('crm.dashboard.scopeNoFilters')}`" />
          </div>
          <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.dashboard.revenueTrendHint') }}</p>
        </template>
        <div class="flex h-40 items-end gap-3 border-b border-(--color-light-gray-2) px-2" data-cy="dashboard-revenue-trend">
          <UTooltip v-for="bucket in revenueTrend" :key="bucket.label" :text="`${bucket.label}: ${currencyCompact(bucket.value)}`">
            <div class="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span class="text-xs" :class="bucket.value > 0 ? 'font-medium text-(--color-black)' : 'text-(--color-gray)'">
                {{ currencyCompact(bucket.value) }}
              </span>
              <div
                class="w-full max-w-12 rounded-t-md transition-[filter] duration-150 hover:brightness-110"
                :class="bucket.value > 0 ? 'bg-(--color-info-toast)' : 'bg-(--color-light-gray-2)'"
                :style="`height: ${barHeight(bucket.percent, bucket.value)}`"
              />
            </div>
          </UTooltip>
        </div>
        <div class="mt-1 flex gap-3 px-2">
          <span v-for="bucket in revenueTrend" :key="bucket.label" class="flex-1 text-center text-xs text-(--color-gray)">{{ bucket.label }}</span>
        </div>
      </UCard>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center gap-2">
            <CardTitle size="lg">{{ t('crm.dashboard.forecastTrend') }}</CardTitle>
            <DashboardScopeTag :label="t('crm.dashboard.scopeNoDateRange')" />
          </div>
          <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.dashboard.forecastTrendHint') }}</p>
        </template>
        <div class="flex h-40 items-end gap-3 border-b border-(--color-light-gray-2) px-2" data-cy="dashboard-forecast-trend">
          <UTooltip v-for="bucket in forecastTrend" :key="bucket.label" :text="bucket.overdue > 0 ? `${bucket.label}: ${currencyCompact(bucket.value)} · ${forecastOverdueLabel(bucket)}` : `${bucket.label}: ${currencyCompact(bucket.value)}`">
            <div class="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span class="text-xs" :class="bucket.value > 0 ? 'font-medium text-(--color-black)' : 'text-(--color-gray)'">
                {{ currencyCompact(bucket.value) }}
              </span>
              <!-- The overdue part (current month only) is the red bottom
              segment of the same bar. -->
              <div
                class="flex w-full max-w-12 flex-col justify-end overflow-hidden rounded-t-md transition-[filter] duration-150 hover:brightness-110"
                :class="bucket.value > 0 ? 'bg-(--color-info-toast)/55' : 'bg-(--color-light-gray-2)'"
                :style="`height: ${barHeight(bucket.percent, bucket.value)}`"
              >
                <div
                  v-if="bucket.overdue > 0"
                  class="w-full bg-(--color-danger-toast)"
                  :style="`height: ${Math.min(100, Math.round((bucket.overdue / Math.max(bucket.value, 1)) * 100))}%`"
                />
              </div>
            </div>
          </UTooltip>
        </div>
        <div class="mt-1 flex gap-3 px-2">
          <div v-for="bucket in forecastTrend" :key="bucket.label" class="flex flex-1 flex-col items-center">
            <span class="text-xs text-(--color-gray)">{{ bucket.label }}</span>
            <span v-if="bucket.overdue > 0" class="text-center text-[11px] text-(--color-danger-text)">
              {{ forecastOverdueLabel(bucket) }}
            </span>
          </div>
        </div>
      </UCard>
    </div>

    <UCard>
      <template #header>
        <div class="flex flex-wrap items-center gap-2">
          <CardTitle size="lg">{{ t('crm.dashboard.annualRevenueTrend') }}</CardTitle>
          <DashboardScopeTag :label="`${t('crm.dashboard.scopeWholeYear')} · ${t('crm.dashboard.scopeNoFilters')}`" />
          <span
            v-if="latest"
            class="ml-auto text-xs font-medium"
            :class="latest.actual >= latest.goal_pace ? 'text-(--color-success-text)' : 'text-(--color-danger-text)'"
            data-cy="dashboard-annual-pace-status"
          >
            {{ latest.actual >= latest.goal_pace
              ? t('crm.dashboard.annualAheadBy', { value: currencyCompact(latest.actual - latest.goal_pace) })
              : t('crm.dashboard.annualBehindBy', { value: currencyCompact(latest.goal_pace - latest.actual) }) }}
          </span>
        </div>
        <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.dashboard.annualRevenueTrendHint') }}</p>
      </template>

      <!-- Line chart: won-so-far (solid, blue) against the straight-line
      goal pace (dashed, gray). Points sit at the center of equal columns so
      the month labels below line up with them. -->
      <div class="relative h-40 border-b border-(--color-light-gray-2)" data-cy="dashboard-annual-trend">
        <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline
            :points="linePoints('goalPacePercent')"
            fill="none"
            stroke="var(--color-gray)"
            stroke-width="1.5"
            stroke-dasharray="4 4"
            vector-effect="non-scaling-stroke"
          />
          <polyline
            :points="linePoints('actualPercent')"
            fill="none"
            stroke="var(--color-info-toast)"
            stroke-width="2.5"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <div class="absolute inset-0 flex">
          <UTooltip
            v-for="(bucket, index) in annualRevenueTrendChart"
            :key="bucket.label"
            :text="`${bucket.label}: ${currencyCompact(bucket.actual)} (${t('crm.dashboard.annualRevenueTrendPaceLabel', { pace: currencyCompact(bucket.goal_pace) })})`"
          >
            <div class="relative h-full flex-1">
              <span
                class="absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white"
                :class="bucket.actual >= bucket.goal_pace ? 'bg-(--color-info-toast)' : 'bg-(--color-danger-toast)'"
                :style="`bottom: ${bucket.actualPercent}%`"
              />
              <span
                v-if="index === annualRevenueTrendChart.length - 1"
                class="absolute left-1/2 -translate-x-1/2 -translate-y-2 text-xs font-medium whitespace-nowrap text-(--color-black)"
                :style="`bottom: ${bucket.actualPercent}%`"
              >
                {{ currencyCompact(bucket.actual) }}
              </span>
            </div>
          </UTooltip>
        </div>
      </div>
      <div class="mt-1 flex">
        <span v-for="bucket in annualRevenueTrendChart" :key="bucket.label" class="flex-1 text-center text-xs text-(--color-gray)">{{ bucket.label }}</span>
      </div>
      <div class="mt-2 flex flex-wrap gap-4 text-xs text-(--color-gray)">
        <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded bg-(--color-info-toast)" aria-hidden="true" />{{ t('crm.dashboard.annualActualLegend') }}</span>
        <span class="flex items-center gap-1.5"><span class="w-4 border-t-2 border-dashed border-(--color-gray)" aria-hidden="true" />{{ t('crm.dashboard.annualPaceLegend') }}</span>
      </div>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { currencyCompact } = useFormatter()

type ForecastBucket = DashboardSummary['forecast_trend'][number] & { percent: number }
type AnnualBucket = { label: string, actual: number, goal_pace: number, actualPercent: number, goalPacePercent: number }

const props = defineProps<{
  revenueTrend: { label: string, value: number, percent: number }[]
  // The current month's `overdue` is the part of its value already past its
  // expected close date (0 on the other months).
  forecastTrend: ForecastBucket[]
  annualRevenueTrendChart: AnnualBucket[]
}>()

const forecastOverdueLabel = (bucket: ForecastBucket) => t('crm.dashboard.forecastOverdue', { value: currencyCompact(bucket.overdue) })

// The bar area is the column minus the value label above it (~1.25rem).
// A zero month still gets a 2px stub so the month doesn't look missing.
const barHeight = (percent: number, value: number) => (value > 0 ? `calc((100% - 1.25rem) * ${Math.max(percent, 3) / 100})` : '2px')

const latest = computed(() => props.annualRevenueTrendChart[props.annualRevenueTrendChart.length - 1])

const linePoints = (key: 'actualPercent' | 'goalPacePercent') => {
  const count = props.annualRevenueTrendChart.length
  return props.annualRevenueTrendChart
    .map((bucket, index) => `${((index + 0.5) / count) * 100},${100 - bucket[key]}`)
    .join(' ')
}
</script>
