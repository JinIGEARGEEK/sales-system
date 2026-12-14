<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.reports.winLoss.heading')"
      :subtitle="t('crm.reports.winLoss.subheading')"
      @back="goBack()"
    >
      <template #actions>
        <ButtonPrimary
          :label="t('crm.reports.competitors.cardTitle')"
          icon="material-symbols:swords-outline"
          outline
          :to="{ path: '/crm/reports/competitors', query: route.query }"
          data-cy="win-loss-competitors-link"
        />
        <ButtonPrimary :label="t('crm.reports.exportCsv')" icon="material-symbols:download" outline @click="onExport" />
      </template>
    </PageHeader>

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

      <CrmReportContextLine :class="{ invisible: loading }" :date-from="dateFrom" :date-to="dateTo" :count="closedCount" unit="deals" />

      <div v-if="loading && !report" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <USkeleton v-for="i in 4" :key="i" class="h-20 rounded-xl" />
      </div>

      <!-- Nothing to show: the shared empty state (design-system §5.7), with
      Clear filters when a filter is narrowing it. -->
      <UCard v-else-if="!report || closedCount === 0" class="mb-4" :ui="GLASS_PANEL_UI" data-cy="report-empty">
        <TableEmpty
          :title="t('crm.reports.winLoss.noData')"
          :filtered="hasActiveFilters"
          @clear-filters="clearFilters"
        />
      </UCard>

      <div v-else-if="report" class="flex flex-col gap-4 transition-opacity" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4" data-cy="win-loss-summary">
          <CrmStatCard
            :label="t('crm.reports.winLoss.totalWon')"
            icon="material-symbols:check-circle-outline"
            icon-class="text-(--color-success-toast)"
            icon-bg-class="bg-(--color-success-toast)/25"
          >
            {{ report.won }}
            <template #hint>{{ currencyCompact(report.won_value) }}</template>
          </CrmStatCard>
          <CrmStatCard
            :label="t('crm.reports.winLoss.totalLost')"
            icon="material-symbols:cancel-outline"
            icon-class="text-(--color-danger-toast)"
            icon-bg-class="bg-(--color-danger-toast)/25"
          >
            {{ report.lost }}
            <template #hint>{{ currencyCompact(report.lost_value) }}</template>
          </CrmStatCard>
          <CrmStatCard :label="t('crm.reports.winLoss.winRate')" icon="material-symbols:trending-up">
            {{ percent(report.win_rate) }}
            <template #hint>{{ t('crm.reports.winLoss.lostRate', { rate: percent(report.lost_rate) }) }}</template>
          </CrmStatCard>
          <CrmStatCard :label="t('crm.reports.winLoss.reviewed')" icon="material-symbols:rate-review-outline" :tooltip="t('crm.reports.winLoss.reviewedHint')">
            {{ report.reviewed_won + report.reviewed_lost }} / {{ closedCount }}
          </CrmStatCard>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <UCard :ui="GLASS_PANEL_UI" data-cy="win-loss-won-reasons">
            <template #header>
              <CardTitle>{{ t('crm.reports.winLoss.wonReasons') }}</CardTitle>
            </template>
            <p v-if="report.won_reasons.length === 0" class="text-sm text-(--color-gray)">{{ t('crm.reports.winLoss.noReasons') }}</p>
            <div v-else class="flex flex-col gap-2">
              <CrmMetricBar
                v-for="row in report.won_reasons"
                :key="row.reason"
                :label="reasonLabel('won', row.reason)"
                :percent="share(row.count, report.won)"
                bar-class="bg-emerald-400"
                :tooltip="reasonTooltip(row, report.won)"
              >
                <span class="w-20 shrink-0 text-right text-xs text-(--color-dark-gray)">{{ row.count }} · {{ share(row.count, report.won) }}%</span>
              </CrmMetricBar>
            </div>
          </UCard>
          <UCard :ui="GLASS_PANEL_UI" data-cy="win-loss-lost-reasons">
            <template #header>
              <CardTitle>{{ t('crm.reports.winLoss.lostReasons') }}</CardTitle>
            </template>
            <p v-if="report.lost_reasons.length === 0" class="text-sm text-(--color-gray)">{{ t('crm.reports.winLoss.noReasons') }}</p>
            <div v-else class="flex flex-col gap-2">
              <CrmMetricBar
                v-for="row in report.lost_reasons"
                :key="row.reason"
                :label="reasonLabel('lost', row.reason)"
                :percent="share(row.count, report.lost)"
                bar-class="bg-rose-400"
                :tooltip="reasonTooltip(row, report.lost)"
              >
                <span class="w-20 shrink-0 text-right text-xs text-(--color-dark-gray)">{{ row.count }} · {{ share(row.count, report.lost) }}%</span>
              </CrmMetricBar>
            </div>
          </UCard>
        </div>

        <UCard :ui="GLASS_PANEL_UI" data-cy="win-loss-pricing">
          <template #header>
            <CardTitle>{{ t('crm.reports.winLoss.pricingTitle') }}</CardTitle>
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.reports.winLoss.pricingHint') }}</p>
          </template>
          <dl class="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div>
              <dt class="text-xs text-(--color-gray)">{{ t('crm.reports.winLoss.wonDueToPricing') }}</dt>
              <dd class="text-xl font-medium">{{ report.pricing.won_due_to_pricing }}</dd>
            </div>
            <div>
              <dt class="text-xs text-(--color-gray)">{{ t('crm.reports.winLoss.lostDueToPricing') }}</dt>
              <dd class="text-xl font-medium">{{ report.pricing.lost_due_to_pricing }}</dd>
            </div>
            <div>
              <dt class="text-xs text-(--color-gray)">{{ t('crm.reports.winLoss.avgValueWon') }}</dt>
              <dd class="text-xl font-medium">{{ currencyCompact(report.avg_value_won) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-(--color-gray)">{{ t('crm.reports.winLoss.avgValueLost') }}</dt>
              <dd class="text-xl font-medium">{{ currencyCompact(report.avg_value_lost) }}</dd>
            </div>
          </dl>
        </UCard>

        <UCard v-if="factorRows.length > 0" :ui="GLASS_PANEL_UI" data-cy="win-loss-factors">
          <template #header>
            <CardTitle>{{ t('crm.reports.winLoss.factorsTitle') }}</CardTitle>
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.reports.winLoss.factorsHint') }}</p>
          </template>
          <div class="overflow-x-auto scrollbar-thin">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-left text-xs text-(--color-gray)">
                  <th class="py-1 pr-4 font-normal">{{ t('crm.reports.winLoss.factor') }}</th>
                  <th class="py-1 pr-4 font-normal whitespace-nowrap">{{ t('crm.reports.winLoss.positiveWon') }}</th>
                  <th class="py-1 pr-4 font-normal whitespace-nowrap">{{ t('crm.reports.winLoss.negativeLost') }}</th>
                  <th class="py-1 font-normal whitespace-nowrap">{{ t('crm.reports.winLoss.rated') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in factorRows" :key="row.factor" class="border-t border-(--color-light-gray-2)">
                  <td class="py-1.5 pr-4">{{ factorLabel(row.factor) }}</td>
                  <td class="py-1.5 pr-4 text-emerald-700">{{ row.positiveWon }}</td>
                  <td class="py-1.5 pr-4 text-rose-700">{{ row.negativeLost }}</td>
                  <td class="py-1.5 text-(--color-gray)">{{ row.rated }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </UCard>
      </div>
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'
import { GLASS_PANEL_UI } from '~/constants/ui'

// Win/Loss Analysis (Deal Outcome Factors, FR-CRM-093): closed Deals in the
// window, win rate, the main reasons recorded in their outcome reviews,
// pricing, and how decision factors were rated. GET /reports/outcomes;
// deals closed before reviews existed show as "Earlier lost reason" /
// "Not reviewed". Competitors have their own page (/crm/reports/competitors).
const { t } = useI18n()

useHead({ title: t('crm.reports.winLoss.pageTitle') })

const goBack = useBackNavigation('/crm/reports')
const route = useRoute()

const { $api } = useNuxtApp()
const { error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { currencyCompact } = useFormatter()
const { reasonLabel, factorLabel } = useOutcomeLabels()
const teamMembersStore = useTeamMembersStore()
const downloadCsvBlob = useDownloadCsvBlob()

const { canAccess: canViewReports, guardMounted } = usePageAccess(...MANAGER_ROLES)

onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

const salesRepOptions = computed(() => [
  { label: t('crm.reports.winLoss.allSalesReps'), value: 'all' },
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
const companyTagFilter = useQuerySyncedRef('company_tag', '', 400)

const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  filters: [
    { ref: dateFrom, default: '' },
    { ref: dateTo, default: '' },
    { ref: salesRepFilter, secondary: true },
    { ref: companyTagFilter, default: '', secondary: true },
  ],
})

const report = ref<OutcomeReport | null>(null)
const loading = ref(false)
const closedCount = computed(() => (report.value ? report.value.won + report.value.lost : 0))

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
    const response = await $api.get<ApiResponse<OutcomeReport>>('/reports/outcomes', { params: reportParams() })
    // Anything but the report object (e.g. an older API) reads as empty.
    const data = response.data.data
    report.value = data && !Array.isArray(data) ? data : null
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

// The CSV stays the per-reason export (won + lost_reason codes).
const onExport = () => downloadCsvBlob('/reports/win-loss-reasons/export', 'win-loss-reasons.csv', reportParams())

const share = (count: number, total: number) => (total > 0 ? Math.round((count / total) * 100) : 0)
const percent = (rate: number) => `${Math.round(rate * 10) / 10}%`
const reasonTooltip = (row: OutcomeReasonRow, total: number) =>
  t('crm.reports.winLoss.reasonTooltip', { count: row.count, share: share(row.count, total), value: currencyCompact(row.value) })

// Per factor: of the won deals that rated it, how many said Excellent/Good;
// of the lost ones, how many said Poor. Factors nobody rated are left out.
const factorRows = computed(() => (report.value?.factors ?? []).map((row) => {
  const won = row.won ?? {}
  const lost = row.lost ?? {}
  const sum = (ratings: Partial<Record<OutcomeRating, number>>) =>
    Object.entries(ratings).reduce((total, [rating, n]) => total + (rating === 'not_applicable' ? 0 : (n ?? 0)), 0)
  const wonRated = sum(won)
  const lostRated = sum(lost)
  return {
    factor: row.factor,
    positiveWon: wonRated ? `${share((won.excellent ?? 0) + (won.good ?? 0), wonRated)}%` : '-',
    negativeLost: lostRated ? `${share(lost.poor ?? 0, lostRated)}%` : '-',
    rated: wonRated + lostRated,
  }
}).filter(row => row.rated > 0))
</script>
