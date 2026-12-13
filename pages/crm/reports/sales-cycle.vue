<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.reports.salesCycle.heading')"
      :subtitle="t('crm.reports.salesCycle.subheading')"
      @back="goBack()"
    />

    <AccessGate :can-access="canViewReports" :title="t('crm.reports.accessDeniedTitle')" :label="t('crm.reports.accessDeniedMessage')">
      <CrmReportFilterBar :show-clear="hasActiveFilters" :clear-label="t('crm.reports.salesCycle.clearFilters')" @clear="clearFilters">
        <InputDateRangePicker
          v-model="dateRange"
          :aria-label="t('crm.reports.salesCycle.filterDateRange')"
          :placeholder="t('crm.reports.dateRangePlaceholder')"
          name="dateRange"
          class="w-full sm:w-64"
        />
        <InputSelect
          v-model="salesRepFilter"
          :options="salesRepOptions"
          :aria-label="t('crm.reports.salesCycle.filterSalesRep')"
          name="salesRepFilter"
          class="w-full sm:w-56"
        />
      </CrmReportFilterBar>

      <CrmReportContextLine :class="{ invisible: loading }" :date-from="dateFrom" :date-to="dateTo" :count="report?.closed_deal_count ?? 0" unit="deals" />

      <div class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <CrmStatCard
          :label="t('crm.reports.salesCycle.avgCycleLabel')"
          icon="material-symbols:schedule-outline"
        >
          {{ report ? Math.round(report.avg_sales_cycle_days) : '-' }} {{ t('crm.reports.salesCycle.daysUnit') }}
          <template #hint>{{ report?.closed_deal_count ?? 0 }} {{ t('crm.reports.salesCycle.closedDealsUnit') }}</template>
        </CrmStatCard>
      </div>

      <!-- Nothing to show: the shared empty state (design-system §5.7), with
      Clear filters when a filter is narrowing it. -->
      <UCard v-if="!loading && !hasAnyBreakdownData" class="mb-4" :ui="GLASS_PANEL_UI" data-cy="report-empty">
        <TableEmpty
          :title="t('crm.reports.salesCycle.noData')"
          :filtered="hasActiveFilters"
          @clear-filters="clearFilters"
        />
      </UCard>

      <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <UCard :ui="GLASS_PANEL_UI">
          <template #header>
            <CardTitle>{{ t('crm.reports.salesCycle.byStage') }}</CardTitle>
          </template>
          <TableData
            :columns="bucketColumns"
            :rows="byStageRows"
            :total="byStageRows.length"
            :total-page="1"
            :per-page="byStageRows.length || 1"
            :page="1"
            :loading="loading"
          />
        </UCard>

        <UCard :ui="GLASS_PANEL_UI">
          <template #header>
            <CardTitle>{{ t('crm.reports.salesCycle.byRep') }}</CardTitle>
          </template>
          <TableData
            :columns="bucketColumns"
            :rows="byRepRows"
            :total="byRepRows.length"
            :total-page="1"
            :per-page="byRepRows.length || 1"
            :page="1"
            :loading="loading"
          />
        </UCard>

        <UCard :ui="GLASS_PANEL_UI">
          <template #header>
            <CardTitle>{{ t('crm.reports.salesCycle.bySource') }}</CardTitle>
          </template>
          <TableData
            :columns="bucketColumns"
            :rows="bySourceRows"
            :total="bySourceRows.length"
            :total-page="1"
            :per-page="bySourceRows.length || 1"
            :page="1"
            :loading="loading"
          />
        </UCard>
      </div>
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'
import { GLASS_PANEL_UI } from '~/constants/ui'

const { t } = useI18n()

useHead({ title: t('crm.reports.salesCycle.pageTitle') })

const goBack = useBackNavigation('/crm/reports')

const { $api } = useNuxtApp()
const { error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const teamMembersStore = useTeamMembersStore()

const { canAccess: canViewReports, guardMounted } = usePageAccess(...MANAGER_ROLES)

onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

const salesRepOptions = computed(() => [
  { label: t('crm.reports.salesCycle.allSalesReps'), value: 'all' },
  ...teamMembersStore.options,
])

// URL-synced (design-system §5.4), like Source Performance: a shared link,
// a refresh or a back-button return reopens the same window. The range
// travels as two YYYY-MM-DD strings straight from the date picker.
const dateFrom = useQuerySyncedRef('date_from', '')
const dateTo = useQuerySyncedRef('date_to', '')
const salesRepFilter = useQuerySyncedRef('assigned_to')
const dateRange = computed<{ start: string, end: string } | null>({
  get: () => (dateFrom.value && dateTo.value ? { start: dateFrom.value, end: dateTo.value } : null),
  set: (value) => {
    dateFrom.value = value?.start ?? ''
    dateTo.value = value?.end ?? ''
  },
})

const { hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  filters: [{ ref: dateFrom, default: '' }, { ref: dateTo, default: '' }, { ref: salesRepFilter }],
})

const report = ref<SalesCycleReport | null>(null)
const loading = ref(false)

const hasAnyBreakdownData = computed(() => Boolean(
  report.value && (report.value.by_stage.length || report.value.by_rep.length || report.value.by_source.length),
))

const roundDays = (row: SalesCycleBucketRow) => ({ ...row, avg_days: Math.round(row.avg_days * 10) / 10 })

const byStageRows = computed(() => (report.value?.by_stage ?? []).map(roundDays))
const bySourceRows = computed(() => (report.value?.by_source ?? []).map(roundDays))
// by_rep's `key` is a Sales Rep user id (as a string): resolved to a display
// name here rather than on the backend, same "id in, name via the frontend
// store" convention used by every other report/badge in this codebase.
const byRepRows = computed(() => (report.value?.by_rep ?? []).map(row => ({
  ...row,
  avg_days: Math.round(row.avg_days * 10) / 10,
  key: teamMembersStore.nameById(Number(row.key)),
})))

const bucketColumns = computed<TableDataColumn[]>(() => [
  { label: t('crm.reports.salesCycle.columns.key'), align: 'left', field: 'key', fit: true },
  { label: t('crm.reports.salesCycle.columns.avgDays'), align: 'left', field: 'avg_days', fit: true },
  { label: t('crm.reports.salesCycle.columns.count'), align: 'left', field: 'count', fit: true },
])

const reportParams = () => ({
  date_from: dateFrom.value || undefined,
  date_to: dateTo.value || undefined,
  assigned_to: salesRepFilter.value !== 'all' ? salesRepFilter.value : undefined,
})

const fetchReport = async () => {
  if (!canViewReports.value) return
  loading.value = true
  try {
    const response = await $api.get<ApiResponse<SalesCycleReport>>('/reports/sales-cycle', { params: reportParams() })
    report.value = response.data.data
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    loading.value = false
  }
}

guardMounted(fetchReport)
watch([dateFrom, dateTo, salesRepFilter], fetchReport)
</script>
