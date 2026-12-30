<template>
  <CrmListPage page-key="marketing-ads" :title="t('marketing.ads.heading')" :description="t('marketing.ads.subheading')" :actions="headerActions" :can-access="canAccess">
    <template #tabs><MarketingSectionTabs /></template>
    <div class="mb-4 flex flex-wrap gap-2">
      <CrmStatusPill v-model="period" :options="periodOptions" :aria-label="t('marketing.ads.period')" data-cy="ads-period" />
      <InputSelect v-model="platform" size="sm" class="w-full sm:w-44" :options="platformFilterOptions" :aria-label="t('marketing.ads.platform')" name="platform" />
    </div>

    <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" data-cy="ads-tiles">
      <CrmStatCard class="col-span-2 sm:col-span-1" :label="t('marketing.ads.spend')" icon="material-symbols:payments-outline"><span data-cy="ads-spend">{{ currency(totals?.spend ?? 0) }}</span></CrmStatCard>
      <CrmStatCard class="col-span-2 sm:col-span-1" :label="t('marketing.ads.wonValue')" icon="material-symbols:trophy-outline">{{ currency(totals?.won_value ?? 0) }}<template #hint>{{ t('marketing.ads.wonDeals', { count: totals?.won_deals ?? 0 }, totals?.won_deals ?? 0) }}</template></CrmStatCard>
      <CrmStatCard :label="t('marketing.ads.roas')" :tooltip="t('marketing.ads.roasTooltip')" icon="material-symbols:trending-up" :value-class="TONE_CLASSES[adRoasTone(totals?.roas ?? null) ?? 'none']"><span data-cy="ads-roas">{{ timesText(totals?.roas) }}</span></CrmStatCard>
      <CrmStatCard :label="t('marketing.ads.leads')" icon="material-symbols:group-outline">{{ numberFormat(totals?.leads ?? 0) }}<template #hint>{{ t('marketing.ads.costPerLead', { cost: moneyText(totals?.cost_per_lead) }) }}</template></CrmStatCard>
    </div>

    <TableEmpty
      v-if="!loading && rows.length === 0"
      icon="material-symbols:ads-click"
      :title="t('marketing.ads.emptyTitle')"
      :description="t('marketing.ads.emptyDescription')"
      :action-label="t('marketing.ads.openCampaigns')"
      action-to="/crm/ad-campaigns"
      :filtered="platform !== 'all'"
      @clear-filters="() => { platform = 'all' }"
    />
    <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="flex min-w-0 flex-col gap-4">
        <MarketingPanel :title="t('marketing.ads.monthly')" :hint="t('marketing.ads.monthlyHint')">
          <USkeleton v-if="loading" class="h-52 w-full" />
          <MarketingMonthlySpendChart v-else :months="months" />
        </MarketingPanel>

        <MarketingPanel :title="t('marketing.ads.perCampaign')" :hint="t('marketing.ads.perCampaignHint')">
          <template #actions>
            <CrmStatusPill v-model="view" :options="viewOptions" :aria-label="t('marketing.ads.tableView')" data-cy="ads-view" />
          </template>
          <TableData :columns="columns" :rows="tableRows" :loading="loading" :total="tableRows.length" :total-page="1" :per-page="Math.max(tableRows.length, 10)" data-cy="ads-table">
            <template #cell-roasText="{ row }"><span :class="TONE_CLASSES[adRoasTone(row.roas as number | null) ?? 'none']">{{ row.roasText }}</span></template>
            <template #cell-ctrText="{ row }"><span :class="TONE_CLASSES[adCtrTone(row.ctr as number | null) ?? 'none']">{{ row.ctrText }}</span></template>
            <template #cell-frequencyText="{ row }"><span :class="TONE_CLASSES[adFrequencyTone(row.frequency as number | null) ?? 'none']">{{ row.frequencyText }}</span></template>
          </TableData>
        </MarketingPanel>
      </div>

      <div class="flex min-w-0 flex-col gap-4">
        <MarketingPanel :title="t('marketing.ads.plan')" :hint="t('marketing.ads.planHint')">
          <USkeleton v-if="loading" class="h-32 w-full" />
          <p v-else-if="steps.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.ads.planNone') }}</p>
          <ol v-else class="flex flex-col gap-3" data-cy="ads-plan">
            <li v-for="(step, index) in steps" :key="step.code" class="flex gap-2.5 text-sm">
              <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--color-primary) text-xs text-white" aria-hidden="true">{{ index + 1 }}</span>
              <span class="min-w-0"><span class="block font-medium">{{ stepText(step, 'title') }}</span><span class="block text-xs text-(--color-dark-gray)">{{ stepText(step, 'body') }}</span></span>
            </li>
          </ol>
        </MarketingPanel>

        <MarketingPanel :title="t('marketing.ads.funnel')" :hint="t('marketing.ads.funnelHint')">
          <USkeleton v-if="loading" class="h-32 w-full" />
          <ol v-else class="flex flex-col gap-2 text-sm" data-cy="ads-funnel">
            <li v-for="row in funnel" :key="row.key" class="flex items-baseline justify-between gap-2">
              <span>{{ t(`marketing.ads.${row.key}`) }}<span v-if="row.rate" class="block text-xs text-(--color-gray)">{{ row.rate }}</span></span>
              <span class="tabular-nums">{{ row.value === null ? '-' : numberFormat(row.value) }}</span>
            </li>
          </ol>
        </MarketingPanel>

        <MarketingPanel v-if="roasRows.length" :title="t('marketing.ads.roasPerCampaign')" :hint="t('marketing.ads.averageMark', { roas: timesText(totals?.roas) })">
          <div class="flex flex-col gap-2.5">
            <MarketingBarRow v-for="row in roasRows" :key="row.ad_campaign_id" :label="row.name" :value="row.roas!" :max="Math.max(totals?.roas ?? 0, ...roasRows.map(item => item.roas!))" :mark="totals?.roas ?? 0">{{ timesText(row.roas) }}</MarketingBarRow>
          </div>
        </MarketingPanel>

        <p class="text-xs text-(--color-gray)">{{ t('marketing.ads.limits') }}</p>
      </div>
    </div>

    <template #modals>
      <CrmAdSpendImportModal v-model:open="importOpen" @imported="load" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

// What the ads cost and what came back, from the CRM's own leads and won
// deals. Impressions, reach and clicks are typed in or imported with spend.
const TONE_CLASSES = { good: 'text-(--color-success-text)', bad: 'text-(--color-danger-text)', none: '' }
const PERIODS = { this_month: [0, 0], last_month: [-1, -1], last_3_months: [-2, 0], last_6_months: [-5, 0] } as const
type Period = keyof typeof PERIODS
const MONTHS_SHOWN = 6

const { t } = useI18n()
useHead({ title: t('marketing.ads.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { notifyApiError } = useApiErrorNotifier()
const { currency, numberFormat, toDateInputValue } = useFormatter()
const { platformOptions, platformLabel } = useAdPlatforms()
const adCampaignsStore = useAdCampaignsStore()

const period = useQuerySyncedRef<Period>('period', 'last_3_months', 0, Object.keys(PERIODS) as Period[])
const platform = useQuerySyncedRef('platform')
const view = useQuerySyncedRef<'sales' | 'reach'>('view', 'sales', 0, ['sales', 'reach'])
const periodOptions = computed<Select[]>(() => (Object.keys(PERIODS) as Period[]).map(value => ({ value, label: t(`marketing.ads.periods.${value}`) })))
const viewOptions = computed<Select[]>(() => (['sales', 'reach'] as const).map(value => ({ value, label: t(`marketing.ads.views.${value}`) })))
const platformFilterOptions = computed<Select[]>(() => [{ label: t('marketing.ads.allPlatforms'), value: 'all' }, ...platformOptions.value])

// Whole calendar months: spend is recorded per month.
const range = computed(() => {
  const now = new Date()
  const [from, to] = PERIODS[period.value]
  return {
    date_from: toDateInputValue(new Date(now.getFullYear(), now.getMonth() + from, 1, 12)),
    date_to: toDateInputValue(new Date(now.getFullYear(), now.getMonth() + to + 1, 0, 12)),
  }
})

const report = ref<AdPerformanceReport | null>(null)
const months = ref<AdPerformanceMonth[]>([])
const loading = ref(true)
provideStatCardLoading(loading)
let seq = 0
const load = async () => {
  const current = ++seq
  loading.value = true
  const only = platform.value === 'all' ? undefined : platform.value as AdPlatform
  try {
    const [performance, monthly] = await Promise.all([
      adCampaignsStore.fetchPerformance({ ...range.value, platform: only }),
      adCampaignsStore.fetchPerformanceMonthly({ months: MONTHS_SHOWN, platform: only }),
    ])
    if (current !== seq) return
    report.value = performance
    months.value = monthly
  } catch (err) {
    if (current === seq) notifyApiError(err, load)
  } finally {
    if (current === seq) loading.value = false
  }
}
guardMounted(load)
watch([period, platform], load)

const totals = computed(() => report.value?.totals ?? null)
// A campaign with nothing in the period says nothing about it.
const rows = computed(() => (report.value?.rows ?? []).filter(row => row.spend > 0 || row.leads > 0 || row.deals > 0 || row.impressions !== null))
const roasRows = computed(() => rows.value.filter(row => row.roas !== null).sort((a, b) => b.roas! - a.roas!))
const steps = computed(() => adActionPlan(rows.value))

const rounded = (value: number, digits: number) => value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const moneyText = (value: number | null | undefined) => (typeof value === 'number' ? currency(value) : '-')
const timesText = (value: number | null | undefined) => (typeof value === 'number' ? `${rounded(value, 1)}x` : '-')
const percentText = (value: number | null | undefined) => (typeof value === 'number' ? `${rounded(value, 2)}%` : '-')
const countText = (value: number | null) => (value === null ? '-' : numberFormat(value))

const stepText = (step: AdStep, part: 'title' | 'body') => t(`marketing.ads.steps.${step.code}.${part}`, {
  name: step.row?.name ?? '',
  roas: timesText(step.row?.roas),
  spend: moneyText(step.row?.spend),
  ctr: percentText(step.row?.ctr),
  frequency: typeof step.row?.frequency === 'number' ? rounded(step.row.frequency, 1) : '-',
})

// Each step's share of the one before it, where both were recorded.
const shareText = (percent: number) => (percent > 0 && percent < 0.1 ? '<0.1' : rounded(percent, 1))
const funnel = computed(() => {
  const data = totals.value
  const chain = [
    { key: 'impressions', value: data?.impressions ?? null },
    { key: 'clicks', value: data?.clicks ?? null },
    { key: 'leads', value: data?.leads ?? null },
    { key: 'won', value: data?.won_deals ?? null },
  ]
  return chain.map((row, index) => {
    const before = chain[index - 1]
    const rate = before?.value && row.value !== null ? t('marketing.ads.ofPrevious', { percent: shareText((row.value / before.value) * 100), step: t(`marketing.ads.${before.key}`) }) : ''
    return { ...row, rate }
  })
})

const tableRows = computed(() => rows.value.map(row => ({
  ...row,
  id: row.ad_campaign_id,
  platformText: platformLabel(row.platform),
  spendText: currency(row.spend),
  wonText: currency(row.won_value),
  costPerLeadText: moneyText(row.cost_per_lead),
  roasText: timesText(row.roas),
  impressionsText: countText(row.impressions),
  reachText: countText(row.reach),
  frequencyText: row.frequency === null ? '-' : rounded(row.frequency, 1),
  ctrText: percentText(row.ctr),
  cpcText: moneyText(row.cpc),
  cpmText: moneyText(row.cpm),
})))
const COLUMN_FIELDS = {
  sales: ['spendText', 'wonText', 'leads', 'costPerLeadText', 'roasText'],
  reach: ['impressionsText', 'reachText', 'frequencyText', 'ctrText', 'cpcText', 'cpmText'],
} as const
const columns = computed<TableDataColumn[]>(() => [
  { label: t('marketing.ads.columns.name'), align: 'left', field: 'name', mobile: 'title' },
  { label: t('marketing.ads.columns.platformText'), align: 'left', field: 'platformText', fit: true, mobile: 'subtitle' },
  ...COLUMN_FIELDS[view.value].map((field): TableDataColumn => ({ label: t(`marketing.ads.columns.${field}`), align: 'right', field, fit: true, mobile: 'meta' })),
])

const importOpen = ref(false)
const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'report', label: t('marketing.ads.fullReport'), icon: 'material-symbols:bar-chart-outline', dataCy: 'ads-report', to: '/crm/reports/ad-performance' },
  { key: 'import', label: t('marketing.ads.import'), icon: 'material-symbols:upload-file-outline', primary: true, dataCy: 'ads-import', onSelect: () => { importOpen.value = true } },
])
</script>
