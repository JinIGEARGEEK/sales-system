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
      <!-- Annual goal: progress with a pace marker (where a straight line
      to the goal would be by today), coloured ahead / on pace / behind;
      "No target set" when there's no goal to pace against. -->
      <CrmStatCard
        reserve-hint-space
        :label="t('crm.dashboard.annualRevenueGoal')"
        :tooltip="annualGoalTooltip"
        :icon="paceStyle.icon"
        :icon-class="paceStyle.iconClass"
        :icon-bg-class="paceStyle.iconBgClass"
        data-cy="dashboard-kpi-annual-goal"
      >
        <template v-if="goalPace">
          {{ goalPace.progressPercent }}%
          <span class="text-xs font-normal text-(--color-gray)">{{ t('crm.dashboard.ofGoal') }}</span>
        </template>
        <DashboardKpiMissing v-else reason="noTarget" />
        <template #hint>
          <template v-if="goalPace">
            <span
              class="relative mt-1 mb-1.5 block h-1.5 w-full min-w-28 rounded-full bg-(--color-light-gray-2)"
              role="img"
              :aria-label="t('crm.dashboard.goalPaceBar', { progress: goalPace.progressPercent, expected: goalPace.expectedPercent })"
              data-cy="dashboard-goal-pace-bar"
            >
              <span class="block h-full rounded-full" :class="paceStyle.barClass" :style="{ width: `${Math.min(goalPace.progressPercent, 100)}%` }" />
              <span
                class="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-(--color-dark-gray)"
                :style="{ left: `${goalPace.expectedPercent}%` }"
                aria-hidden="true"
              />
            </span>
            <span :class="paceStyle.textClass" data-cy="dashboard-goal-pace-status">{{ t(`crm.dashboard.goalPace.${goalPace.status}`) }}</span>
            · {{ t('crm.dashboard.goalExpectedByToday', { expected: goalPace.expectedPercent }) }}
          </template>
          <DashboardSetTargetLink v-else />
          <span v-if="filtered" class="mt-1 block"><DashboardScopeTag :label="t('crm.dashboard.scopeWholeCompany')" /></span>
        </template>
      </CrmStatCard>
    </div>

    <UCard class="mt-2" :ui="{ body: 'p-0 sm:p-0' }" data-cy="dashboard-kpis-secondary">
      <div class="grid grid-cols-2 divide-(--color-light-gray-2) sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
        <!-- A ratio or average with no deals behind it says so (neutral)
        instead of showing 0% / ฿0 / 0 days. -->
        <DashboardKpiChip :loading="loading" :label="t('crm.dashboard.winRate')" :tooltip="t('crm.dashboard.winRateTooltip')" data-cy="dashboard-kpi-win-rate">
          <template v-if="availability.winRate === 'ok'">{{ winRate }}%</template>
          <DashboardKpiMissing v-else reason="noData" />
          <template #hint>
            <DashboardDelta v-if="availability.winRate === 'ok'" :delta="winRateDelta" kind="points" />
            <span v-else class="text-(--color-gray)">{{ t('crm.dashboard.noClosedDealsInPeriod') }}</span>
          </template>
        </DashboardKpiChip>
        <DashboardKpiChip :loading="loading" :label="t('crm.dashboard.avgDealSize')" :tooltip="t('crm.dashboard.avgDealSizeTooltip')" data-cy="dashboard-kpi-avg-deal-size">
          <template v-if="availability.avgDealSize === 'ok'">{{ currencyCompact(avgDealSize) }}</template>
          <DashboardKpiMissing v-else reason="noData" />
          <template v-if="availability.avgDealSize !== 'ok'" #hint>
            <span class="text-(--color-gray)">{{ t('crm.dashboard.noWonDeals') }}</span>
          </template>
        </DashboardKpiChip>
        <DashboardKpiChip :loading="loading" :label="t('crm.dashboard.avgSalesCycle')" :tooltip="t('crm.dashboard.avgSalesCycleTooltip')" data-cy="dashboard-kpi-sales-cycle">
          <template v-if="availability.avgSalesCycle === 'ok'">{{ t('crm.dashboard.avgSalesCycleDays', { days: avgSalesCycleDays }) }}</template>
          <DashboardKpiMissing v-else reason="noData" />
          <template v-if="availability.avgSalesCycle !== 'ok'" #hint>
            <span class="text-(--color-gray)">{{ t('crm.dashboard.noClosedDealsInPeriod') }}</span>
          </template>
        </DashboardKpiChip>
        <DashboardKpiChip :loading="loading" :label="t('crm.dashboard.openDeals')" :tooltip="openDealsTooltip" data-cy="dashboard-kpi-open-deals">
          {{ openDealsCount }} <span class="text-xs font-normal text-(--color-gray)">{{ t('crm.dashboard.dealsUnit') }}</span>
          <template v-if="overduePipelineCount > 0" #hint>
            <span class="text-(--color-danger-text)">
              {{ t('crm.dashboard.overduePipeline', { value: currencyCompact(overduePipelineValue), count: overduePipelineCount }) }}
            </span>
          </template>
        </DashboardKpiChip>
        <!-- Company-wide (the target is), so none of its figures follow the
        filters; the overdue deals, which do, sit under Open Deals. -->
        <DashboardKpiChip
          :loading="loading"
          :label="t('crm.dashboard.pipelineCoverage')"
          :tooltip="coverageTooltip"
          data-cy="dashboard-kpi-coverage"
        >
          <DashboardKpiMissing v-if="!coverage || coverage.status === 'no_target'" reason="noTarget" />
          <template v-else-if="coverage.status === 'target_met'">{{ t('crm.dashboard.coverageTargetMet') }}</template>
          <template v-else>{{ coverageTimes(coverage.ratio) }}</template>
          <template #hint>
            <DashboardSetTargetLink v-if="!coverage || coverage.status === 'no_target'" />
            <span v-else-if="coverage.status === 'target_met'" class="text-(--color-success-text)">
              {{ t('crm.dashboard.coverageWonThisQuarter', { value: currencyCompact(coverage.quarter_won_value) }) }}
            </span>
            <span v-else :class="coverage.status === 'on_track' ? 'text-(--color-success-text)' : 'text-amber-700'">
              {{ t(coverage.status === 'on_track' ? 'crm.dashboard.coverageOnTrack' : 'crm.dashboard.coverageBelow', { needed: coverageTimes(coverage.needed) }) }}
            </span>
            <span v-if="filtered" class="mt-1 block"><DashboardScopeTag :label="t('crm.dashboard.scopeWholeCompany')" /></span>
          </template>
        </DashboardKpiChip>
      </div>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PeriodDelta } from '~/composables/utils/useDashboardDelta'
import type { DashboardKpiAvailability, GoalPace, GoalPaceStatus } from '~/composables/utils/useDashboardKpis'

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
  // null until the summary has loaded.
  coverage: PipelineCoverage | null
  overduePipelineValue: number
  overduePipelineCount: number
  undatedPipelineValue: number
  undatedPipelineCount: number
  // A team member, business unit, channel or tag is picked: the company-wide
  // tiles then say they don't follow it.
  filtered: boolean
  // null when no annual goal is set (useDashboardKpis.annualGoalPace).
  goalPace: GoalPace | null
  // Which figures have nothing to measure yet (useDashboardKpis).
  availability: DashboardKpiAvailability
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

// Ahead: green; on pace: the primary accent; behind: amber, not red (red is
// for something overdue or broken, design-system §5.7); no goal: neutral.
const PACE_STYLES: Record<GoalPaceStatus | 'none', { icon: string, iconClass: string, iconBgClass: string, barClass: string, textClass: string }> = {
  ahead: { icon: 'material-symbols:trending-up', iconClass: 'text-(--color-success-toast)', iconBgClass: 'bg-(--color-success-toast)/20', barClass: 'bg-(--color-success-toast)', textClass: 'text-(--color-success-text)' },
  onPace: { icon: 'material-symbols:check-circle-outline', iconClass: 'text-(--color-primary)', iconBgClass: 'bg-(--color-primary)/15', barClass: 'bg-(--color-primary)', textClass: 'text-(--color-primary)' },
  behind: { icon: 'material-symbols:trending-down', iconClass: 'text-(--color-warning-hover)', iconBgClass: 'bg-(--color-warning-hover)/15', barClass: 'bg-(--color-warning-hover)', textClass: 'text-amber-700' },
  none: { icon: 'material-symbols:flag-outline', iconClass: 'text-(--color-gray)', iconBgClass: 'bg-(--color-light-gray-1)', barClass: '', textClass: '' },
}
const paceStyle = computed(() => PACE_STYLES[props.goalPace?.status ?? 'none'])

// The amounts behind the percentage live in the tooltip (the figure itself
// appears once, as the percentage).
const annualGoalTooltip = computed(() => [
  t('crm.dashboard.annualRevenueGoalTooltip'),
  props.goalPace ? t('crm.dashboard.annualGoalHintShort', { actual: currencyCompact(props.annualRevenueActual), goal: currencyCompact(props.annualRevenueGoal) }) : '',
].filter(Boolean).join(' · '))

// "1.6x"; two decimals when short by so little that one would read "2.9x,
// needs 2.9x".
const coverageTimes = (value: number) => {
  const { ratio, needed, status } = props.coverage ?? { ratio: 0, needed: 0, status: 'no_target' }
  return `${value.toFixed(status === 'below' && ratio.toFixed(1) === needed.toFixed(1) ? 2 : 1)}x`
}

const coverageTooltip = computed(() => {
  const coverage = props.coverage
  const base = t('crm.dashboard.pipelineCoverageTooltip')
  if (!coverage || coverage.status === 'no_target' || coverage.status === 'target_met') return base
  return [
    base,
    t('crm.dashboard.coverageQuarterDetail', { value: currencyCompact(coverage.quarter_pipeline_value), remaining: currencyCompact(coverage.remaining_target) }),
    coverage.win_rate === null
      ? t('crm.dashboard.coverageNeededDefault', { needed: coverageTimes(coverage.needed) })
      : t('crm.dashboard.coverageNeededDetail', { rate: Math.round(coverage.win_rate), needed: coverageTimes(coverage.needed) }),
  ].join(' ')
})

const openDealsTooltip = computed(() => [
  t('crm.dashboard.openDealsTooltip'),
  props.undatedPipelineCount > 0 ? t('crm.dashboard.undatedPipeline', { value: currencyCompact(props.undatedPipelineValue), count: props.undatedPipelineCount }) : '',
].filter(Boolean).join(' · '))
</script>
