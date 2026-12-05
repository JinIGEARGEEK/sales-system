<template>
  <div class="mb-8" data-cy="dashboard-kpis">
    <DashboardSectionHeader :title="t('crm.dashboard.sectionPipelineOverview')" />

    <!-- 2026-12-05: four headline figures, then a compact row of the
    supporting ones (was nine equal cards). The forecast's Commit/Best Case/
    Pipeline split lives on its card instead of a section of its own. -->
    <div class="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <CrmStatCard
        reserve-hint-space
        :label="t('crm.dashboard.openPipelineValue')"
        :tooltip="t('crm.dashboard.openPipelineValueTooltip')"
        icon="material-symbols:account-balance-wallet-outline"
        icon-class="text-(--color-primary)"
        icon-bg-class="bg-(--color-primary)/15"
      >
        {{ currencyCompact(openPipelineValue) }}
      </CrmStatCard>
      <CrmStatCard
        reserve-hint-space
        :label="t('crm.dashboard.forecastedRevenue')"
        :tooltip="`${t('crm.dashboard.forecastedRevenueHint')} ${t('crm.dashboard.forecastSplit', forecastSplitValues)}`"
        icon="material-symbols:query-stats"
        icon-class="text-(--color-primary)"
        icon-bg-class="bg-(--color-primary)/15"
        data-cy="dashboard-kpi-forecast"
      >
        {{ currencyCompact(forecastedRevenue) }}
        <template #hint>
          {{ t('crm.dashboard.forecastSplit', forecastSplitValues) }}
        </template>
      </CrmStatCard>
      <CrmStatCard
        reserve-hint-space
        :label="t('crm.dashboard.wonThisPeriod')"
        :tooltip="t('crm.dashboard.wonThisPeriodTooltip')"
        icon="material-symbols:workspace-premium-outline"
        icon-class="text-(--color-success-toast)"
        icon-bg-class="bg-(--color-success-toast)/20"
        data-cy="dashboard-kpi-won"
      >
        {{ currencyCompact(wonValue) }}
        <template #hint>
          <DashboardDelta :delta="wonDelta" kind="percent" />
        </template>
      </CrmStatCard>
      <CrmStatCard
        reserve-hint-space
        :label="t('crm.dashboard.annualRevenueGoal')"
        :tooltip="t('crm.dashboard.annualRevenueGoalTooltip')"
        :icon="isAnnualGoalOnTrack ? 'material-symbols:check-circle-outline' : 'material-symbols:warning-outline'"
        :icon-class="isAnnualGoalOnTrack ? 'text-(--color-success-toast)' : 'text-(--color-danger-toast)'"
        :icon-bg-class="isAnnualGoalOnTrack ? 'bg-(--color-success-toast)/20' : 'bg-(--color-danger-toast)/20'"
        :value-class="isAnnualGoalOnTrack ? 'text-(--color-black)' : 'text-(--color-danger-text)'"
      >
        {{ annualGoalProgressPercent }}%
        <template #hint>
          <span :class="isAnnualGoalOnTrack ? 'text-(--color-success-text)' : 'text-(--color-danger-text)'">{{ t(isAnnualGoalOnTrack ? 'crm.dashboard.onTrack' : 'crm.dashboard.belowTarget') }}</span>
          · {{ t('crm.dashboard.annualGoalHintShort', { actual: currencyCompact(annualRevenueActual), goal: currencyCompact(annualRevenueGoal) }) }}
        </template>
      </CrmStatCard>
    </div>

    <UCard class="mt-2" :ui="{ body: 'p-0 sm:p-0' }" data-cy="dashboard-kpis-secondary">
      <div class="grid grid-cols-2 divide-(--color-light-gray-2) sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
        <DashboardKpiChip :loading="loading" :label="t('crm.dashboard.winRate')" :tooltip="t('crm.dashboard.winRateTooltip')">
          {{ winRate }}%
          <template #hint>
            <DashboardDelta :delta="winRateDelta" kind="points" />
          </template>
        </DashboardKpiChip>
        <DashboardKpiChip :loading="loading" :label="t('crm.dashboard.avgDealSize')" :tooltip="t('crm.dashboard.avgDealSizeTooltip')">
          {{ currencyCompact(avgDealSize) }}
        </DashboardKpiChip>
        <DashboardKpiChip :loading="loading" :label="t('crm.dashboard.avgSalesCycle')" :tooltip="t('crm.dashboard.avgSalesCycleTooltip')">
          {{ t('crm.dashboard.avgSalesCycleDays', { days: avgSalesCycleDays }) }}
        </DashboardKpiChip>
        <DashboardKpiChip :loading="loading" :label="t('crm.dashboard.openDeals')" :tooltip="t('crm.dashboard.openDealsTooltip')">
          {{ openDealsCount }} <span class="text-xs font-normal text-(--color-gray)">{{ t('crm.dashboard.dealsUnit') }}</span>
        </DashboardKpiChip>
        <DashboardKpiChip
          :loading="loading"
          :label="t('crm.dashboard.pipelineCoverage')"
          :tooltip="coverageTooltip"
          :value-class="isPipelineHealthy ? 'text-(--color-black)' : 'text-(--color-danger-text)'"
          data-cy="dashboard-kpi-coverage"
        >
          {{ pipelineCoverageRatio.toFixed(1) }}x
          <template #hint>
            <span :class="isPipelineHealthy ? 'text-(--color-success-text)' : 'text-(--color-danger-text)'">{{ t(isPipelineHealthy ? 'crm.dashboard.onTrack' : 'crm.dashboard.belowTarget') }}</span>
            <span v-if="overduePipelineCount > 0" class="block text-(--color-danger-text)">
              {{ t('crm.dashboard.overduePipeline', { value: currencyCompact(overduePipelineValue), count: overduePipelineCount }) }}
            </span>
          </template>
        </DashboardKpiChip>
      </div>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PeriodDelta } from '~/composables/utils/useDashboardDelta'

const { t } = useI18n()
const { currencyCompact } = useFormatter()

const props = defineProps<{
  // GET /dashboard/summary still pending with nothing loaded yet; every
  // figure shows a skeleton instead of ฿0 / 0%.
  loading?: boolean
  openPipelineValue: number
  forecastedRevenue: number
  forecastByCategory: { commit: number, best_case: number, pipeline: number }
  winRate: number
  openDealsCount: number
  wonValue: number
  avgDealSize: number
  avgSalesCycleDays: number
  pipelineCoverageRatio: number
  quarterPipelineValue: number
  overduePipelineValue: number
  overduePipelineCount: number
  undatedPipelineValue: number
  undatedPipelineCount: number
  isPipelineHealthy: boolean
  quarterlySalesTarget: number
  annualGoalProgressPercent: number
  isAnnualGoalOnTrack: boolean
  annualRevenueActual: number
  annualRevenueGoal: number
  // vs the same-length period just before the date range; null without a
  // range (all time has no "before") or while it loads.
  wonDelta: PeriodDelta | null
  winRateDelta: PeriodDelta | null
}>()

provideStatCardLoading(computed(() => props.loading))

const forecastSplitValues = computed(() => ({
  commit: currencyCompact(props.forecastByCategory.commit),
  bestCase: currencyCompact(props.forecastByCategory.best_case),
  pipeline: currencyCompact(props.forecastByCategory.pipeline),
}))

// The quarter detail and the undated deals moved here from three colored
// lines under the old Coverage card.
const coverageTooltip = computed(() => [
  t('crm.dashboard.pipelineCoverageTooltip'),
  t('crm.dashboard.coverageQuarterDetail', { value: currencyCompact(props.quarterPipelineValue), target: currencyCompact(props.quarterlySalesTarget) }),
  props.undatedPipelineCount > 0 ? t('crm.dashboard.undatedPipeline', { value: currencyCompact(props.undatedPipelineValue), count: props.undatedPipelineCount }) : '',
].filter(Boolean).join(' · '))
</script>
