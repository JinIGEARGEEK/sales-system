<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.reports.forecastAccuracy.heading')"
      :subtitle="t('crm.reports.forecastAccuracy.subheading')"
      @back="goBack()"
    />

    <AccessGate :can-access="canViewReports" :title="t('crm.reports.accessDeniedTitle')" :label="t('crm.reports.accessDeniedMessage')">
      <div v-if="latestQuarter" class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <CrmStatCard :label="t('crm.reports.forecastAccuracy.latestForecastLabel')" icon="material-symbols:query-stats">
          {{ currencyCompact(latestQuarter.weighted_forecast) }}
          <template #hint>{{ t('crm.reports.forecastAccuracy.forQuarter', { year: latestQuarter.year, quarter: latestQuarter.quarter }) }}</template>
        </CrmStatCard>
        <CrmStatCard :label="t('crm.reports.forecastAccuracy.latestActualLabel')" icon="material-symbols:payments-outline">
          {{ currencyCompact(latestQuarter.actual_won_to_date) }}
          <template #hint>{{ t('crm.reports.forecastAccuracy.asOf', { date: latestQuarter.snapshot_date }) }}</template>
        </CrmStatCard>
        <CrmStatCard
          :label="t('crm.reports.forecastAccuracy.accuracyLabel')"
          :icon="isAccurate(latestQuarter) ? 'material-symbols:check-circle-outline' : 'material-symbols:warning-outline'"
          :value-class="isAccurate(latestQuarter) ? 'text-(--color-success-text)' : 'text-(--color-warning-hover)'"
        >
          {{ Math.round(latestQuarter.accuracy_ratio * 100) }}%
          <template #hint>{{ t('crm.reports.forecastAccuracy.accuracyHint') }}</template>
        </CrmStatCard>
      </div>

      <CrmReportContextLine v-if="!loading && quarters.length > 0" :count="quarters.length" />

      <!-- Nothing to show: the shared empty state (design-system §5.7), with
      Clear filters when a filter is narrowing it. -->
      <UCard v-if="!loading && quarters.length === 0" class="mb-4" :ui="GLASS_PANEL_UI" data-cy="report-empty">
        <TableEmpty
          :title="t('crm.reports.forecastAccuracy.noData')"
        />
      </UCard>

      <UCard v-else :ui="GLASS_PANEL_UI">
        <template #header>
          <CardTitle>{{ t('crm.reports.forecastAccuracy.byQuarter') }}</CardTitle>
        </template>
        <TableData
          :columns="columns"
          :rows="displayQuarters"
          :total="displayQuarters.length"
          :total-page="1"
          :per-page="displayQuarters.length || 1"
          :page="1"
          :loading="loading"
        />
      </UCard>
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'
import { GLASS_PANEL_UI } from '~/constants/ui'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

const { t } = useI18n()

useHead({ title: t('crm.reports.forecastAccuracy.pageTitle') })

const goBack = useBackNavigation('/crm/reports')

const { $api } = useNuxtApp()
const { error } = useNotify()
const { toBadge, currencyCompact } = useFormatter()

const { canAccess: canViewReports, guardMounted } = usePageAccess(...MANAGER_ROLES)

const quarters = ref<ForecastAccuracyQuarter[]>([])
const loading = ref(false)

// Oldest-first from the API (for a left-to-right chart elsewhere); most-recent
// quarter for the headline stat cards is simply the last item.
const latestQuarter = computed(() => quarters.value.at(-1) ?? null)

// Within 15 points of 100% counts as "accurate": forecasting is inherently
// approximate, this isn't meant to be a pass/fail line, just a quick visual cue.
const isAccurate = (q: ForecastAccuracyQuarter) => Math.abs(q.accuracy_ratio - 1) <= 0.15

const displayQuarters = computed(() => [...quarters.value].reverse().map(q => ({
  ...q,
  periodLabel: t('crm.reports.forecastAccuracy.periodLabel', { year: q.year, quarter: q.quarter }),
  weightedForecastLabel: currencyCompact(q.weighted_forecast),
  actualLabel: currencyCompact(q.actual_won_to_date),
  accuracyBadge: isAccurate(q)
    ? toBadge(`${Math.round(q.accuracy_ratio * 100)}%`, 'success')
    : toBadge(`${Math.round(q.accuracy_ratio * 100)}%`, 'warning'),
})))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('crm.reports.forecastAccuracy.columns.period'), align: 'left', field: 'periodLabel' },
  { label: t('crm.reports.forecastAccuracy.columns.forecast'), align: 'left', field: 'weightedForecastLabel', fit: true },
  { label: t('crm.reports.forecastAccuracy.columns.actual'), align: 'left', field: 'actualLabel', fit: true },
  { label: t('crm.reports.forecastAccuracy.columns.accuracy'), align: 'left', field: 'accuracyBadge', type: TABLE_CARD_TYPE.STATUS },
])

const fetchReport = async () => {
  if (!canViewReports.value) return
  loading.value = true
  try {
    const response = await $api.get<ApiResponse<ForecastAccuracyQuarter[]>>('/dashboard/forecast-accuracy')
    quarters.value = response.data.data
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    loading.value = false
  }
}

guardMounted(fetchReport)
</script>
