<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.reports.competitors.heading')"
      :subtitle="t('crm.reports.competitors.subheading')"
      @back="goBack()"
    />

    <AccessGate :can-access="canViewReports" :title="t('crm.reports.accessDeniedTitle')" :label="t('crm.reports.accessDeniedMessage')">
      <CrmReportFilterBar :show-clear="hasActiveFilters" :clear-label="t('crm.reports.winLoss.clearFilters')" @clear="clearFilters">
        <InputDateRangePicker
          v-model="dateRange"
          :aria-label="t('crm.reports.winLoss.filterDateRange')"
          :placeholder="t('crm.reports.dateRangePlaceholder')"
          name="dateRange"
          class="w-full sm:w-64"
        />
        <CrmMoreFilters :count="secondaryFilterCount">
          <InputSelect
            v-model="salesRepFilter"
            :options="salesRepOptions"
            :aria-label="t('crm.reports.winLoss.filterSalesRep')"
            name="salesRepFilter"
            class="w-full sm:w-56"
          />
          <CrmReportTagSelect v-model="companyTagFilter" class="w-full sm:w-40" />
        </CrmMoreFilters>
      </CrmReportFilterBar>

      <CrmReportContextLine :class="{ invisible: loading }" :date-from="dateFrom" :date-to="dateTo" :count="rows.length" />

      <TableData
        v-model:page="page"
        :columns="columns"
        :rows="displayRows"
        :loading="loading"
        :total="displayRows.length"
        :total-page="totalPage"
        :per-page="perPage"
        :filtered="hasActiveFilters"
        :empty-title="t('crm.reports.competitors.noData')"
        :empty-description="t('crm.reports.competitors.noDataHint')"
        empty-icon="material-symbols:swords-outline"
        data-cy="competitors-table"
        @clear-filters="clearFilters"
        @change-page="onChangePage"
        @change-per-page="onChangePerPage"
      />
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'

// Competitor Analysis (Deal Outcome Factors): wins and losses per competitor
// named in the closed Deals' outcome reviews, with the most common loss
// reasons against each. GET /reports/outcome-competitors, same filters as
// the Win/Loss Analysis.
const { t } = useI18n()

useHead({ title: t('crm.reports.competitors.pageTitle') })

const goBack = useBackNavigation('/crm/reports')

const { $api } = useNuxtApp()
const { error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { currencyCompact } = useFormatter()
const { reasonLabel } = useOutcomeLabels()
const teamMembersStore = useTeamMembersStore()

const { canAccess: canViewReports, guardMounted } = usePageAccess(...MANAGER_ROLES)

onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

const salesRepOptions = computed(() => [
  { label: t('crm.reports.winLoss.allSalesReps'), value: 'all' },
  ...teamMembersStore.options,
])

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
const companyTagFilter = useQuerySyncedRef('company_tag', '', 400)

const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  filters: [
    { ref: dateFrom, default: '' },
    { ref: dateTo, default: '' },
    { ref: salesRepFilter, secondary: true },
    { ref: companyTagFilter, default: '', secondary: true },
  ],
})

const rows = ref<OutcomeCompetitorRow[]>([])
const loading = ref(false)

const reportParams = () => ({
  date_from: dateFrom.value || undefined,
  date_to: dateTo.value || undefined,
  assigned_to: salesRepFilter.value !== 'all' ? salesRepFilter.value : undefined,
  company_tag: companyTagFilter.value || undefined,
})

const fetchReport = async () => {
  if (!canViewReports.value) return
  loading.value = true
  try {
    const response = await $api.get<ApiResponse<OutcomeCompetitorRow[]>>('/reports/outcome-competitors', { params: reportParams() })
    rows.value = response.data.data
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    loading.value = false
  }
}

guardMounted(fetchReport)
watch([dateFrom, dateTo, salesRepFilter], fetchReport)

let debounceTimer: ReturnType<typeof setTimeout> | undefined
watch(companyTagFilter, () => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(fetchReport, 400)
})

const displayRows = computed(() => rows.value.map((row) => {
  const decided = row.wins + row.losses
  return {
    ...row,
    winRateDisplay: decided ? `${Math.round((row.wins / decided) * 100)}%` : '-',
    lostValueDisplay: currencyCompact(row.lost_value),
    topReasonsDisplay: row.top_loss_reasons.map(r => `${reasonLabel('lost', r.reason)} (${r.count})`).join(', '),
  }
}))

const { page, perPage, totalPage, onChangePage, onChangePerPage } = useTablePagination(() => displayRows.value.length)

const columns = computed<TableDataColumn[]>(() => [
  { label: t('crm.reports.competitors.columns.competitor'), align: 'left', field: 'competitor', width: 160 },
  { label: t('crm.reports.competitors.columns.wins'), align: 'left', field: 'wins', fit: true },
  { label: t('crm.reports.competitors.columns.losses'), align: 'left', field: 'losses', fit: true },
  { label: t('crm.reports.competitors.columns.winRate'), align: 'left', field: 'winRateDisplay', fit: true },
  { label: t('crm.reports.competitors.columns.lostValue'), align: 'left', field: 'lostValueDisplay', fit: true },
  { label: t('crm.reports.competitors.columns.topLossReasons'), align: 'left', field: 'topReasonsDisplay', width: 220, emptyText: '-' },
])
</script>
