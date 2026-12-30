<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.reports.adPerformance.heading')"
      :subtitle="t('crm.reports.adPerformance.subheading')"
      @back="goBack()"
    >
      <template #actions>
        <div class="flex flex-wrap gap-2">
          <ButtonPrimary
            :label="t('crm.reports.adPerformance.manageCampaigns')"
            icon="material-symbols:ads-click"
            outline
            data-cy="ad-performance-campaigns"
            @click="navigateTo('/crm/ad-campaigns')"
          />
          <ButtonPrimary
            :label="t('crm.reports.exportCsv')"
            icon="material-symbols:download"
            outline
            :disabled="report.rows.length === 0"
            data-cy="ad-performance-export"
            @click="onExport"
          />
        </div>
      </template>
    </PageHeader>

    <AccessGate :can-access="canViewReport" :title="t('crm.reports.accessDeniedTitle')" :label="t('crm.reports.accessDeniedMessage')">
      <CrmReportFilterBar :show-clear="hasActiveFilters" :clear-label="t('crm.reports.adPerformance.clearFilters')" @clear="clearFilters">
        <InputDateRangePicker
          v-model="dateRange"
          :aria-label="t('crm.reports.adPerformance.filterDateRange')"
          :placeholder="t('crm.reports.dateRangePlaceholder')"
          name="dateRange"
          class="w-full sm:w-64"
        />
        <InputSelect
          v-model="platformFilter"
          :options="platformFilterOptions"
          :aria-label="t('crm.reports.adPerformance.filterPlatform')"
          name="platformFilter"
          class="w-full sm:w-48"
        />
      </CrmReportFilterBar>

      <CrmReportContextLine :class="{ invisible: loading }" :date-from="dateFrom" :date-to="dateTo" :count="report.totals.leads" unit="leads" />

      <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" data-cy="ad-performance-summary">
        <CrmStatCard :label="t('crm.reports.adPerformance.summary.spend')" icon="material-symbols:payments-outline">
          <span data-cy="ad-performance-total-spend">{{ currency(report.totals.spend) }}</span>
        </CrmStatCard>
        <CrmStatCard :label="t('crm.reports.adPerformance.summary.costPerLead')" icon="material-symbols:group-outline">
          {{ moneyOrDash(report.totals.cost_per_lead) }}
          <template #hint>{{ t('crm.reports.context.leads', { count: numberFormat(report.totals.leads) }) }}</template>
        </CrmStatCard>
        <CrmStatCard :label="t('crm.reports.adPerformance.summary.wonValue')" icon="material-symbols:trophy-outline">
          {{ currency(report.totals.won_value) }}
        </CrmStatCard>
        <CrmStatCard
          :label="t('crm.reports.adPerformance.summary.roas')"
          :tooltip="t('crm.reports.adPerformance.summary.roasTooltip')"
          icon="material-symbols:trending-up"
        >
          <span data-cy="ad-performance-total-roas">{{ roasText(report.totals.roas) }}</span>
        </CrmStatCard>
      </div>

      <TableData
        :columns="columns"
        :rows="rows"
        :loading="loading"
        :total="rows.length"
        :total-page="1"
        :per-page="Math.max(rows.length, 10)"
        :empty-title="t('crm.reports.adPerformance.noData')"
        empty-icon="material-symbols:ads-click"
        :filtered="hasActiveFilters"
        data-cy="ad-performance-table"
        @clear-filters="clearFilters"
      >
        <template #cell-name="{ row }">
          <span v-if="row.isTotal" class="font-medium" data-cy="ad-performance-totals-row">{{ t('crm.reports.adPerformance.total') }}</span>
          <span v-else class="flex flex-wrap items-center gap-1.5">
            <span>{{ row.name }}</span>
            <UBadge size="sm" color="info" variant="subtle">{{ row.platformDisplay }}</UBadge>
          </span>
        </template>
      </TableData>
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { AD_CAMPAIGN_ROLES } from '~/constants/roles'

// Ad performance (2026-12-05): per ad campaign, the spend in the period
// against the leads, qualified leads, deals and won revenue linked to it,
// with cost per lead, cost per won deal and ROAS. Marketing reaches it too
// (from the Ad campaigns page): unlike the other reports it isn't
// MANAGER_ROLES-only, and the API serves it on its own route.
const { t } = useI18n()

useHead({ title: t('crm.reports.adPerformance.pageTitle') })

const goBack = useBackNavigation('/crm/ad-campaigns')

const { currency, numberFormat } = useFormatter()
const { error } = useNotify()
const { platformLabel, platformOptions } = useAdPlatforms()
const adCampaignsStore = useAdCampaignsStore()
const downloadCsvBlob = useDownloadCsvBlob()

const { canAccess: canViewReport, guardMounted } = usePageAccess(...AD_CAMPAIGN_ROLES)

const dateFrom = useQuerySyncedRef('date_from', '')
const dateTo = useQuerySyncedRef('date_to', '')
const platformFilter = useQuerySyncedRef('platform')
const dateRange = computed<{ start: string, end: string } | null>({
  get: () => (dateFrom.value && dateTo.value ? { start: dateFrom.value, end: dateTo.value } : null),
  set: (value) => {
    dateFrom.value = value?.start ?? ''
    dateTo.value = value?.end ?? ''
  },
})

const platformFilterOptions = computed<Select[]>(() => [
  { label: t('crm.reports.adPerformance.allPlatforms'), value: 'all' },
  ...platformOptions.value,
])

const { hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  filters: [{ ref: dateFrom, default: '' }, { ref: dateTo, default: '' }, { ref: platformFilter }],
})

const emptyTotals = (): AdPerformanceTotals => ({
  spend: 0, leads: 0, qualified_leads: 0, deals: 0, won_deals: 0, won_value: 0, cost_per_lead: null, cost_per_won_deal: null, roas: null,
  impressions: null, reach: null, clicks: null, ctr: null, cpc: null, cpm: null, frequency: null,
})
const report = ref<AdPerformanceReport>({ rows: [], totals: emptyTotals() })
const loading = ref(false)

const reportParams = () => ({
  date_from: dateFrom.value || undefined,
  date_to: dateTo.value || undefined,
  platform: platformFilter.value !== 'all' ? platformFilter.value as AdPlatform : undefined,
})

const fetchReport = async () => {
  if (!canViewReport.value) return
  loading.value = true
  try {
    report.value = await adCampaignsStore.fetchPerformance(reportParams())
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    loading.value = false
  }
}

const onExport = () => downloadCsvBlob('/reports/ad-performance/export', 'ad-performance.csv', reportParams())

guardMounted(fetchReport)
watch([dateFrom, dateTo, platformFilter], fetchReport)

const moneyOrDash = (value: number | null) => (value === null ? '-' : currency(value))
// "3.2x"; "-" when there was no spend.
const roasText = (value: number | null) => (value === null ? '-' : `${(Math.round(value * 10) / 10).toFixed(1)}x`)

const displayFields = (row: AdPerformanceTotals) => ({
  spendDisplay: currency(row.spend),
  wonValueDisplay: currency(row.won_value),
  costPerLeadDisplay: moneyOrDash(row.cost_per_lead),
  costPerWonDealDisplay: moneyOrDash(row.cost_per_won_deal),
  roasDisplay: roasText(row.roas),
})

// The campaigns, then a totals row (only when there are campaigns).
const rows = computed(() => {
  const campaigns = report.value.rows.map(row => ({
    ...row,
    id: row.ad_campaign_id,
    isTotal: false,
    platformDisplay: platformLabel(row.platform),
    ...displayFields(row),
  }))
  if (campaigns.length === 0) return []
  return [...campaigns, {
    ...report.value.totals,
    id: 'total',
    name: t('crm.reports.adPerformance.total'),
    isTotal: true,
    platformDisplay: '',
    ...displayFields(report.value.totals),
  }]
})

const columns = computed<TableDataColumn[]>(() => [
  { label: t('crm.reports.adPerformance.columns.campaign'), align: 'left', field: 'name' },
  { label: t('crm.reports.adPerformance.columns.spend'), align: 'left', field: 'spendDisplay', fit: true, width: 120 },
  { label: t('crm.reports.adPerformance.columns.leads'), align: 'left', field: 'leads', fit: true, width: 80 },
  { label: t('crm.reports.adPerformance.columns.qualified'), align: 'left', field: 'qualified_leads', fit: true, width: 100 },
  { label: t('crm.reports.adPerformance.columns.deals'), align: 'left', field: 'deals', fit: true, width: 80 },
  { label: t('crm.reports.adPerformance.columns.won'), align: 'left', field: 'won_deals', fit: true, width: 80 },
  { label: t('crm.reports.adPerformance.columns.wonValue'), align: 'left', field: 'wonValueDisplay', fit: true, width: 130 },
  { label: t('crm.reports.adPerformance.columns.costPerLead'), align: 'left', field: 'costPerLeadDisplay', fit: true, width: 120 },
  { label: t('crm.reports.adPerformance.columns.costPerWonDeal'), align: 'left', field: 'costPerWonDealDisplay', fit: true, width: 140 },
  { label: t('crm.reports.adPerformance.columns.roas'), align: 'left', field: 'roasDisplay', fit: true, width: 80 },
])
</script>
