<template>
  <div class="p-5">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div class="min-w-0">
        <h2 class="text-xl font-medium">{{ t('crm.dashboard.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('crm.dashboard.subheading') }}</p>
      </div>
      <!-- Only rendered for a role that can see both tabs (every role in both
      SALES_PIPELINE_ROLES and PROSPECT_ROLES: Admin/Sales Manager/Sales Rep/
      Marketing since Marketing's 2026-09-23 pipeline access). A compact
      switch sized to its labels, on the title row (below it on a phone),
      not a full-width bar. -->
      <UTabs
        v-if="showDashboardTabs"
        v-model="activeDashboardTab"
        :items="dashboardTabItems"
        :content="false"
        size="sm"
        :ui="{ root: 'w-auto', list: 'w-auto', trigger: 'px-4' }"
        data-cy="dashboard-tabs"
      />
    </div>

    <template v-if="activeDashboardTab === 'sales'">
      <DashboardFilterBar
        :date-range="dateRange"
        :active-preset="activePreset"
        :period-presets="PERIOD_PRESETS"
        :business-unit-filter="businessUnitFilter"
        :business-unit-options="businessUnitFilterOptions"
        :channel-filter="channelFilter"
        :channel-options="channelFilterOptions"
        :sales-rep-filter="salesRepFilter"
        :sales-rep-options="salesRepOptions"
        :company-tag-filter="companyTagFilter"
        :tag-options="tagOptions"
        :filtered-count="summary?.deals_count ?? 0"
        :total-count="summary?.total_deals_count ?? 0"
        @update:date-range="dateRange = $event"
        @apply-preset="applyPeriodPreset"
        @update:business-unit-filter="businessUnitFilter = $event"
        @update:channel-filter="channelFilter = $event"
        @update:sales-rep-filter="salesRepFilter = $event"
        @update:company-tag-filter="companyTagFilter = $event"
        @clear-filters="clearFilters"
      />

      <!-- 2026-12-05 order: what needs action first (attention checks), then
      the headline KPIs, then the signed-in user's own day, then the rest. -->
      <DashboardRiskAlerts v-if="canViewRiskAlerts" :counts="riskAlertCounts" :amounts="attentionCountsStore.amounts" />

      <!-- Open pipeline value/forecast/win rate/quota, revenue trends, stage
      breakdown, funnel, and outcome split are all Deal-derived numbers with no
      meaning outside the sales pipeline: hidden from Marketing/Operation
      (SALES_PIPELINE_ROLES), same restriction as the Leads/Deals/Companies/
      Contacts nav items and GlobalSearch results. -->
      <template v-if="canViewSalesPipelineWidgets">
        <DashboardPipelineOverview
          :loading="summaryPending && !summary"
          :open-pipeline-value="openPipelineValue"
          :forecasted-revenue="forecastedRevenue"
          :forecast-by-category="forecastByCategory"
          :win-rate="winRate"
          :open-deals-count="openDealsCount"
          :won-value="wonValue"
          :avg-deal-size="avgDealSize"
          :avg-sales-cycle-days="avgSalesCycleDays"
          :pipeline-coverage-ratio="pipelineCoverageRatio"
          :quarter-pipeline-value="summary?.quarter_pipeline_value ?? 0"
          :overdue-pipeline-value="summary?.overdue_pipeline_value ?? 0"
          :overdue-pipeline-count="summary?.overdue_pipeline_count ?? 0"
          :undated-pipeline-value="summary?.undated_pipeline_value ?? 0"
          :undated-pipeline-count="summary?.undated_pipeline_count ?? 0"
          :is-pipeline-healthy="isPipelineHealthy"
          :quarterly-sales-target="quarterlySalesTarget"
          :goal-pace="goalPace"
          :availability="kpiAvailability"
          :annual-revenue-actual="annualRevenueActual"
          :annual-revenue-goal="annualRevenueGoal"
          :won-delta="wonDelta"
          :win-rate-delta="winRateDelta"
        />
      </template>

      <DashboardMyDay
        v-if="canViewMyDay"
        :tasks="myDayTasks"
        :overdue-total="myOverdueTotal"
        :today-total="myTodayTotal"
        :stale-deals="myStaleDeals"
        :show-stale-deals="canViewSalesPipelineWidgets"
        :up-next="myUpNextTasks"
        :team-tasks="teamTasks"
        :loading="myDayLoading"
      />

      <template v-if="canViewSalesPipelineWidgets">
        <DashboardOverviewPipelineLink />

        <DashboardLeadSummary :summary="leadSummary" />

        <DashboardTrends
          :revenue-trend="revenueTrend"
          :forecast-trend="forecastTrend"
          :annual-revenue-trend-chart="annualRevenueTrendChart"
        />

        <DashboardPipelineOpportunities
          v-model:upsell-min-stale-days="upsellMinStaleDays"
          :upsell-candidates="upsellCandidates"
          :upsell-stale-days-options="UPSELL_STALE_DAYS_OPTIONS"
          :funnel-stages="funnelStages"
          :funnel-stages-preview="funnelStagesPreview"
          :outcome-donut-segments="outcomeDonutSegments"
          :outcome-donut-segments-preview="outcomeDonutSegmentsPreview"
          :outcome-total="outcomeTotal"
          :outcome-total-preview-label="outcomeTotalPreviewLabel"
        />

        <DashboardFollowUpsTeam
          :can-view-sales-pipeline-widgets="canViewSalesPipelineWidgets"
          :recent-alerts="recentAlerts"
          :industry-breakdown="industryBreakdown"
          :team-performance="teamPerformance"
        />
      </template>
    </template>

    <!-- Marketing's own tab: Prospect funnel counts/status/source breakdown,
    hidden from anyone outside PROSPECT_ROLES the same way the tab itself is
    (canViewProspectSummary gate is still needed here even without the tab
    switcher, since activeDashboardTab could still equal 'marketing' for a
    role that only qualifies for one tab). The read-only Lead Funnel copy
    that used to sit here for Marketing is gone: Marketing now sees the full,
    clickable one on the Sales tab. -->
    <template v-if="activeDashboardTab === 'marketing' && canViewProspectSummary">
      <DashboardMyDay
        v-if="canViewMyDay"
        :tasks="myDayTasks"
        :overdue-total="myOverdueTotal"
        :today-total="myTodayTotal"
        :stale-deals="myStaleDeals"
        :show-stale-deals="false"
        :up-next="myUpNextTasks"
        :loading="myDayLoading"
      />
      <DashboardMarketingSummary :summary="prospectSummary" />
    </template>

    <!-- Operation's own section: Projects still awaiting a status update.
    Neither SALES_PIPELINE_ROLES nor PROSPECT_ROLES, so without this the
    Dashboard renders nothing meaningful for this role at all. -->
    <DashboardProductionSummary v-if="canViewProductionWidgets" :projects="projectsStore.items" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CHART_CATEGORICAL_COLORS, CHART_FALLBACK_COLOR } from '~/constants/ui'
import { SALES_PIPELINE_ROLES, PROSPECT_ROLES, MANAGER_ROLES, PROJECT_FIELD_LIMITED_ROLES, TASK_ASSIGNEE_ROLES } from '~/constants/roles'
import { taskGroupQuery } from '~/composables/utils/useTaskGroups'
import { annualGoalPace, closedDealCounts, dashboardKpiAvailability } from '~/composables/utils/useDashboardKpis'
import { OVERVIEW_STALE_DAYS, daysInStage, isStaleCard } from '~/composables/utils/usePipelineOverview'

const { t } = useI18n()
const { hasRole } = useRole()
// Upsell Opportunities/Recent Alerts link straight into Company/Deal detail
// pages, which aren't a primary destination for Operation (same
// SALES_PIPELINE_ROLES exclusion as the sidebar nav and GlobalSearch); this
// dashboard was the one remaining place that restriction wasn't mirrored.
const canViewSalesPipelineWidgets = computed(() => hasRole(...SALES_PIPELINE_ROLES))
// Marketing's own tab: Prospect funnel data. Sales Rep now also works
// Prospects (PROSPECT_ROLES), so a Sales Rep sees both tabs, not just Sales.
const canViewProspectSummary = computed(() => hasRole(...PROSPECT_ROLES))
// Operation is in neither SALES_PIPELINE_ROLES nor PROSPECT_ROLES, so
// without this the entire Dashboard renders nothing for them except the
// (irrelevant, Deal-oriented) filter bar and an empty team-tasks widget;
// this is the one thing their role actually needs to see here.
const canViewProductionWidgets = computed(() => hasRole(...PROJECT_FIELD_LIMITED_ROLES))
// Risk Alerts reuses the 4 Reports-page "needs attention" endpoints directly
// (see stores/attentionCounts.ts); those are Admin/Sales-Manager-only
// server-side, so a Sales Rep calling them here would just 403; gate on
// MANAGER_ROLES (narrower than canViewSalesPipelineWidgets) rather than
// exposing that.
const canViewRiskAlerts = computed(() => hasRole(...MANAGER_ROLES))
const attentionCountsStore = useAttentionCountsStore()
const riskAlertCounts = computed(() => attentionCountsStore.counts)
// Role resolution can land after mount (hydrate-auth.client.ts); same
// `watch` + `immediate` reasoning as the dashboard-tab default above, rather
// than a plain onMounted that could fire before hasRole is trustworthy.
watch(canViewRiskAlerts, (canView) => { if (canView) attentionCountsStore.fetchCounts() }, { immediate: true })
// Admin/Sales Manager/Sales Rep/Marketing are in both role lists; anyone
// else has at most one tab's worth of content, so no switcher is shown.
const showDashboardTabs = computed(() => canViewSalesPipelineWidgets.value && canViewProspectSummary.value)
const dashboardTabItems = computed(() => [
  { label: t('crm.dashboard.tabSales'), value: 'sales' },
  { label: t('crm.dashboard.tabMarketing'), value: 'marketing' },
])
const activeDashboardTab = ref<'sales' | 'marketing'>('sales')
// Marketing lands on its own tab by default (it can open the Sales tab too
// since 2026-09-23), as does any role that can't see the Sales tab at all.
// Role resolution can land after mount (hydrate-auth.client.ts), hence
// `watch` with `immediate` rather than a one-shot computed at setup time.
const isMarketing = computed(() => hasRole('Marketing'))
watch([canViewSalesPipelineWidgets, isMarketing], ([canViewSales, marketing]) => {
  if ((!canViewSales || marketing) && canViewProspectSummary.value) activeDashboardTab.value = 'marketing'
}, { immediate: true })
const { error } = useNotify()
// Every fire-and-forget fetch below is a bare `if (...) store.fetchAll()` (no
// `await`, no caller-side try/catch); this dashboard has none of the loading
// components' own error handling, so a failed request would otherwise be a
// silent unhandled rejection with no user-facing feedback. Route every one
// through this so a network/API failure at least surfaces a toast.
const notifyFetchError = (err: unknown) => error(getApiErrorMessage(err, t('global.genericError')))

useHead({ title: t('crm.dashboard.pageTitle') })

const pipelineStagesStore = usePipelineStagesStore()
const leadSourcesStore = useLeadSourcesStore()
onMounted(() => {
  if (pipelineStagesStore.items.length === 0) pipelineStagesStore.fetchAll().catch(notifyFetchError)
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyFetchError)
})

// Admin-configurable stage/source lists (replaces the previously hardcoded
// DEAL_STAGE_OPTIONS/CHANNEL_OPTIONS constants).
const channelFilterOptions = computed(() => [
  { label: t('global.allChannels'), value: 'all' },
  ...leadSourcesStore.activeOptions,
])

const { $api } = useNuxtApp()
const { currencyCompact } = useFormatter()
const { lastContactInfo } = useLastContact()
const companiesStore = useCompaniesStore()
const dealsStore = useDealsStore()
const tasksStore = useTasksStore()
const teamMembersStore = useTeamMembersStore()
const notificationLogStore = useNotificationLogStore()
const projectsStore = useProjectsStore()

onMounted(() => {
  if (companiesStore.items.length === 0) companiesStore.fetchAll().catch(notifyFetchError)
  if (dealsStore.items.length === 0) dealsStore.fetchAll().catch(notifyFetchError)
  // Scoped to Operation only; no other role sees this widget, and
  // fetchAll's cross-company pull isn't worth firing for
  // everyone just to sit unused.
  if (canViewProductionWidgets.value && projectsStore.items.length === 0) projectsStore.fetchAll().catch(notifyFetchError)
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyFetchError)
  notificationLogStore.fetchRecent().catch(notifyFetchError)
})

// Deal-linked firings (deal/quote/contract/payment_installment/
// contract_expiry) and Company-linked ones (company/customer_product_renewal)
//: the Sales-pipeline alerts this widget exists for. Prospect firings
// (FR-CRM-107) stay out: they're Marketing's, with nothing here to act on.
// Each row links to the Deal tab / Company tab the alert is about
// (notificationAlertPath).
const recentAlerts = computed(() => notificationLogStore.items.filter(
  (item): item is typeof item & ({ deal_id: number, deal_title: string } | { company_id: number, company_name: string }) =>
    item.deal_id !== undefined || item.company_id !== undefined,
))

const PERIOD_PRESET_VALUES = ['all', 'month', 'quarter', 'year', 'last6', 'last12']

// Every Dashboard filter is URL-synced (design-system §5.4/§5.7), so a shared
// link, a refresh or a back-button return from a drill-down reopens the same
// view. The range travels as two YYYY-MM-DD strings straight from the picker /
// presetRange(); numbers travel as strings and are converted at use.
const dateFrom = useQuerySyncedRef('date_from', '')
const dateTo = useQuerySyncedRef('date_to', '')
const syncedDateRange = computed<{ start: string, end: string } | null>({
  get: () => (dateFrom.value && dateTo.value ? { start: dateFrom.value, end: dateTo.value } : null),
  set: (value) => {
    dateFrom.value = value?.start ?? ''
    dateTo.value = value?.end ?? ''
  },
})

const { dateRange, activePreset, applyPeriodPreset } = useDatePeriodFilter(() => dealsStore.items, PERIOD_PRESET_VALUES, syncedDateRange)

const PERIOD_PRESETS = computed(() => [
  { label: t('crm.dashboard.periodAll'), value: 'all' },
  { label: t('crm.dashboard.periodThisMonth'), value: 'month' },
  { label: t('crm.dashboard.periodThisQuarter'), value: 'quarter' },
  { label: t('crm.dashboard.periodThisYear'), value: 'year' },
  { label: t('crm.dashboard.periodLast6Months'), value: 'last6' },
  { label: t('crm.dashboard.periodLast12Months'), value: 'last12' },
])

const businessUnitFilter = useQuerySyncedRef('business_unit')
const channelFilter = useQuerySyncedRef('channel')
const salesRepFilter = useQuerySyncedRef('assigned_to')
const companyTagFilter = useQuerySyncedRef('company_tag', '')
// Upsell Opportunities widget's own filter (added 2026-09-09): independent
// of the Deal-side filters above (date range/business unit/channel/rep/tag),
// same reasoning as the widget itself being Company-centric, not Deal-scoped.
// Options mirror the request: 30/60/90/120 days, 6 months, 1 year+.
const upsellStaleDaysParam = useQuerySyncedRef('upsell_stale_days', '60', 0, ['30', '60', '90', '120', '180', '365'])
const upsellMinStaleDays = computed({
  get: () => Number(upsellStaleDaysParam.value),
  set: (value: number) => { upsellStaleDaysParam.value = String(value) },
})

// teamMembersStore.filterOptions already provides a correct "All Team
// Members" catch-all: reuse it instead of reimplementing it here (the
// previous local version mistakenly used the field's own label,
// "พนักงานขาย"/"Sales Rep", as the catch-all's label).
const salesRepOptions = useTeamMemberFilterOptions()
const businessUnitFilterOptions = useBusinessUnitFilterOptions()

// Company tag: a dropdown of the active tags (was free text, which matched
// only an exact, case-sensitive name and gave no hint what existed).
const tagsStore = useTagsStore()
onMounted(() => { if (tagsStore.items.length === 0) tagsStore.fetchAll().catch(notifyFetchError) })
const tagOptions = computed<Select[]>(() => [
  { label: t('crm.dashboard.allTags'), value: 'all' },
  ...tagsStore.items.filter(tag => tag.status === 'active').map(tag => ({ label: tag.name, value: tag.name })),
])

const clearFilters = () => {
  dateRange.value = null
  businessUnitFilter.value = 'all'
  channelFilter.value = 'all'
  salesRepFilter.value = 'all'
  companyTagFilter.value = ''
}

// The toolbar's "Showing X of Y deals" comes from the summary too
// (deals_count/total_deals_count), so it applies exactly the filters every
// widget does (Sales Rep and Company tag included) instead of re-filtering
// the capped deals cache client-side.
const summary = ref<DashboardSummary | null>(null)

// Filters can change faster than the summary answers (preset clicks, the
// debounced tag box): only the latest request may land, so a slow response
// for an older filter set can't overwrite a newer one; the same sequence
// guard as useScopedFetch.
let summaryRequestId = 0
// The KPI cards show skeletons while this is true and nothing has loaded
// yet; a later refetch keeps the previous figures on screen instead.
const summaryPending = ref(false)
// The same filters over the equally long window just before the range.
const previousSummary = ref<DashboardSummary | null>(null)
const summaryParams = (range: { start: string, end: string } | null) => ({
  date_from: range?.start,
  date_to: range?.end,
  business_unit: businessUnitFilter.value !== 'all' ? businessUnitFilter.value : undefined,
  channel: channelFilter.value !== 'all' ? channelFilter.value : undefined,
  assigned_to: salesRepFilter.value !== 'all' ? salesRepFilter.value : undefined,
  company_tag: companyTagFilter.value || undefined,
  upsell_min_stale_days: upsellMinStaleDays.value,
})
const fetchSummary = async () => {
  const requestId = ++summaryRequestId
  summaryPending.value = true
  try {
    const range = dateRange.value
    // The previous period only feeds the ▲/▼ deltas: a failure there just
    // leaves them out instead of failing the whole dashboard.
    const [response, previous] = await Promise.all([
      $api.get<ApiResponse<DashboardSummary>>('/dashboard/summary', { params: summaryParams(range) }),
      range
        ? $api.get<ApiResponse<DashboardSummary>>('/dashboard/summary', { params: summaryParams(previousPeriodRange(range)) }).catch(() => null)
        : Promise.resolve(null),
    ])
    if (requestId === summaryRequestId) {
      summary.value = response.data.data
      previousSummary.value = previous?.data.data ?? null
    }
  } catch (err) {
    if (requestId === summaryRequestId) notifyFetchError(err)
  } finally {
    if (requestId === summaryRequestId) summaryPending.value = false
  }
}

onMounted(fetchSummary)
watch([dateRange, businessUnitFilter, channelFilter, salesRepFilter, companyTagFilter, upsellMinStaleDays], fetchSummary)

// Marketing's own tab: deliberately its own fetch/params, not folded into
// fetchSummary above: this dashboard's date range/business-unit/channel/
// company-tag filter bar is Deal-specific (only shown on the "sales" tab),
// so the Prospect summary just refetches once on mount rather than reacting
// to filters that don't apply to it.
const prospectSummary = ref<ProspectDashboardSummary | null>(null)
const fetchProspectSummary = async () => {
  if (!canViewProspectSummary.value) return
  try {
    const response = await $api.get<ApiResponse<ProspectDashboardSummary>>('/dashboard/prospect-summary')
    prospectSummary.value = response.data.data
  } catch (err) {
    notifyFetchError(err)
  }
}
watch(canViewProspectSummary, (canView) => {
  if (canView && !prospectSummary.value) fetchProspectSummary()
}, { immediate: true })

// Lead stats: shown on the Sales tab (full, clickable). GET /dashboard/lead-summary itself isn't role-gated
// (same "frontend decides which tab" convention as prospect-summary/summary
// above), so either role can fetch it; deliberately its own fetch/params
// rather than folded into fetchSummary above, same reasoning as
// fetchProspectSummary: refetches once on mount rather than reacting to the
// Deal-specific filter bar above it.
const canViewLeadSummary = computed(() => canViewSalesPipelineWidgets.value || canViewProspectSummary.value)
const leadSummary = ref<LeadDashboardSummary | null>(null)
const fetchLeadSummary = async () => {
  if (!canViewLeadSummary.value) return
  try {
    const response = await $api.get<ApiResponse<LeadDashboardSummary>>('/dashboard/lead-summary')
    leadSummary.value = response.data.data
  } catch (err) {
    notifyFetchError(err)
  }
}
watch(canViewLeadSummary, (canView) => {
  if (canView && !leadSummary.value) fetchLeadSummary()
}, { immediate: true })


const openPipelineValue = computed(() => summary.value?.open_pipeline_value ?? 0)
const wonValue = computed(() => summary.value?.won_value ?? 0)
const winRate = computed(() => Math.round(summary.value?.win_rate ?? 0))
const openDealsCount = computed(() => summary.value?.open_deals_count ?? 0)
const forecastedRevenue = computed(() => summary.value?.forecasted_revenue ?? 0)
// ▲/▼ vs the previous period: only for figures counted by when they
// happened (won_at), and only with a date range set.
const wonDelta = computed(() => (previousSummary.value ? periodDelta(wonValue.value, previousSummary.value.won_value ?? 0, 'percent') : null))
const winRateDelta = computed(() => (previousSummary.value ? periodDelta(summary.value?.win_rate ?? 0, previousSummary.value.win_rate ?? 0, 'points') : null))
const forecastByCategory = computed(() => summary.value?.forecast_by_category ?? { commit: 0, best_case: 0, pipeline: 0 })
const avgDealSize = computed(() => summary.value?.avg_deal_size ?? 0)
const avgSalesCycleDays = computed(() => summary.value?.avg_sales_cycle_days ?? 0)
const pipelineCoverageRatio = computed(() => summary.value?.pipeline_coverage_ratio ?? 0)
const quarterlySalesTarget = computed(() => summary.value?.quarterly_sales_target ?? 0)
const isPipelineHealthy = computed(() => pipelineCoverageRatio.value >= 1)
const annualRevenueGoal = computed(() => summary.value?.annual_revenue_goal ?? 0)
const annualRevenueActual = computed(() => summary.value?.annual_revenue_actual ?? 0)
// Annual goal pace (2026-12-12): Won so far vs where a straight line to the
// goal would be by today (the elapsed share of the calendar year, the goal's
// period), coloured ahead / on pace / behind. Day-precise, so in mid-December
// it expects ~95%, where the Annual Goal Pace chart's month-end points
// expect the whole goal by the end of the month.
const goalPace = computed(() => annualGoalPace(annualRevenueActual.value, annualRevenueGoal.value))
const annualRevenueTrend = computed(() => summary.value?.annual_revenue_trend ?? [])
// "Not enough data yet" / "No target set" instead of a misleading zero
// (useDashboardKpis.ts; design-system §7).
const kpiAvailability = computed(() => dashboardKpiAvailability(
  {
    win_rate: summary.value?.win_rate ?? 0,
    won_value: wonValue.value,
    avg_deal_size: avgDealSize.value,
    avg_sales_cycle_days: avgSalesCycleDays.value,
    quarterly_sales_target: quarterlySalesTarget.value,
    annual_revenue_goal: annualRevenueGoal.value,
  },
  closedDealCounts(summary.value?.stage_breakdown ?? [], pipelineStagesStore.isWonStage, pipelineStagesStore.isLostStage),
))

const { resolveRelated } = useRelatedRecord()

// Managers' "Whole team" view in My Day: the team's pending tasks, soonest
// due first (overdue first). Was the separate "Upcoming follow-ups" card.
const TEAM_TASKS_LIMIT = 6
const teamTaskRows = ref<Task[]>([])
const fetchTeamTasks = async () => {
  try {
    const { items } = await tasksStore.fetchList({ status: 'pending', sort: 'due_date', per_page: TEAM_TASKS_LIMIT })
    teamTaskRows.value = items
  } catch (err) {
    notifyFetchError(err)
  }
}
// Role resolution can land after mount (hydrate-auth.client.ts).
watch(canViewRiskAlerts, (canView) => { if (canView) fetchTeamTasks() }, { immediate: true })
const teamTasks = computed(() => (canViewRiskAlerts.value
  ? teamTaskRows.value.map(task => ({
      ...task,
      ...resolveRelated(task.related_type, task.related_id),
      assignedToName: teamMembersStore.nameById(task.assigned_to),
    }))
  : null))

// ── My day (2026-09-25) ─────────────────────────────────────────
// The signed-in user's own overdue + due-today tasks (two exact server
// queries on the same due-date boundaries as the Tasks page's groups) and
// their stale open deals (same per-stage stale rule as the Overview
// Pipeline's "Stale" highlight). Independent of the Deal filter bar above:
// it's "what do I need to do today", not a pipeline metric.
const userStore = useUserStore()
const canViewMyDay = computed(() => hasRole(...TASK_ASSIGNEE_ROLES) && userStore.id > 0)
const MY_DAY_TASK_LIMIT = 6
// "Up next" in My Day: the user's next pending tasks after today. Replaces
// the team-wide "Upcoming follow-ups" card, which repeated My Day's list.
const MY_UP_NEXT_LIMIT = 3
const myOverdue = ref<Task[]>([])
const myToday = ref<Task[]>([])
const myOverdueTotal = ref(0)
const myTodayTotal = ref(0)
const myOpenDeals = ref<Deal[]>([])
const myUpNext = ref<Task[]>([])
const myDayLoading = ref(false)

const fetchMyDay = async () => {
  myDayLoading.value = true
  const me = String(userStore.id)
  try {
    const [overdue, today, upNext, deals] = await Promise.all([
      tasksStore.fetchList({ ...taskGroupQuery('overdue'), assigned_to: me, per_page: MY_DAY_TASK_LIMIT }),
      tasksStore.fetchList({ ...taskGroupQuery('today'), assigned_to: me, per_page: MY_DAY_TASK_LIMIT }),
      tasksStore.fetchList({ ...taskGroupQuery('upcoming'), assigned_to: me, per_page: MY_UP_NEXT_LIMIT }),
      canViewSalesPipelineWidgets.value
        ? dealsStore.fetchList({ assigned_to: me, status: 'open', per_page: 200 })
        : Promise.resolve(null),
    ])
    myOverdue.value = overdue.items
    myOverdueTotal.value = overdue.total
    myToday.value = today.items
    myTodayTotal.value = today.total
    myUpNext.value = upNext.items
    myOpenDeals.value = deals?.items ?? []
  } catch (err) {
    notifyFetchError(err)
  } finally {
    myDayLoading.value = false
  }
}
// Role/user resolution can land after mount (hydrate-auth.client.ts).
watch(canViewMyDay, (canView) => { if (canView) fetchMyDay() }, { immediate: true })

const myDayTasks = computed(() => [...myOverdue.value, ...myToday.value]
  .slice(0, MY_DAY_TASK_LIMIT)
  .map(task => ({
    ...task,
    ...resolveRelated(task.related_type, task.related_id),
  })))

const myUpNextTasks = computed(() => myUpNext.value.map(task => ({
  ...task,
  ...resolveRelated(task.related_type, task.related_id),
})))

const myStaleDeals = computed(() => myOpenDeals.value
  .map((deal) => {
    const stage = pipelineStagesStore.byName(deal.stage)
    if (stage?.is_won_stage || stage?.is_lost_stage) return null
    const timing = { stage_entered_at: deal.stage_entered_at ?? null, created_at: deal.created_at.toISOString() }
    if (!isStaleCard(timing, stage?.stale_days ?? OVERVIEW_STALE_DAYS)) return null
    return { id: deal.id, title: deal.title, stage: deal.stage, days: daysInStage(timing) }
  })
  .filter((deal): deal is NonNullable<typeof deal> => deal !== null)
  .sort((a, b) => b.days - a.days))

// GET /dashboard/summary's upsell_opportunities (dormant-company/upsell
// targeting, added 2026-09-04). **Updated 2026-09-09**: was always 3 fixed
// 60/90/120-day tiers; now a flat list filtered server-side by
// upsellMinStaleDays above, so this just maps each company into the
// candidate shape the widget renders; no more tier/label bucketing.
// The API only sends a subset of full Company fields (id/name/industry/
// last_activity_at): PipelineOpportunities.vue's template only dereferences
// candidate.company.id/name/industry, so that subset is cast to satisfy the
// prop's `Company` type rather than fetching the full record. The badge
// {color, label} is derived client-side from last_activity_at via
// useLastContact(), same tier logic used everywhere else (60/90/120 days):
// unrelated to (and unaffected by) the widget's own filter threshold above.
const upsellCandidates = computed(() => (summary.value?.upsell_opportunities ?? []).map(company => ({
  company: company as unknown as Company,
  contact: lastContactInfo(company.last_activity_at ? new Date(company.last_activity_at) : null),
})))
// Options for the widget's own filter dropdown; 30/60/90/120 days, 6
// months, 1 year+. Plain days everywhere (including the two calendar-unit
// entries) so the value stays a single number the API's ?upsell_min_stale_days
// takes directly, no unit conversion needed at the call site.
const UPSELL_STALE_DAYS_OPTIONS = computed(() => [
  { label: t('crm.dashboard.upsellStale30'), value: 30 },
  { label: t('crm.dashboard.upsellStale60'), value: 60 },
  { label: t('crm.dashboard.upsellStale90'), value: 90 },
  { label: t('crm.dashboard.upsellStale120'), value: 120 },
  { label: t('crm.dashboard.upsellStale180'), value: 180 },
  { label: t('crm.dashboard.upsellStale365'), value: 365 },
])

// Every stage always renders a bar (even at zero): the backend only returns rows for
// stages with at least one deal, so missing stages are filled in at zero here.
const stageBreakdown = computed(() => {
  const stats = new Map(pipelineStagesStore.activeOptions.map(stage => [stage.value, { value: 0, count: 0 }]))
  for (const row of summary.value?.stage_breakdown ?? []) {
    const stat = stats.get(row.stage)
    if (stat) { stat.value = row.value; stat.count = row.count }
  }
  const maxValue = Math.max(...[...stats.values()].map(s => s.value), 1)
  let openIndex = 0
  return pipelineStagesStore.activeOptions.map((stage) => {
    const stat = stats.get(stage.value)!
    const row = pipelineStagesStore.byName(String(stage.value))
    const barClass = row?.is_won_stage
      ? 'bg-(--color-success-toast)'
      : row?.is_lost_stage
        ? 'bg-(--color-chart-lost)'
        : (CHART_CATEGORICAL_COLORS[openIndex++] ?? CHART_FALLBACK_COLOR).bar
    return {
      stage: stage.label,
      value: stat.value,
      count: stat.count,
      percent: Math.round((stat.value / maxValue) * 100),
      barClass,
    }
  })
})

// Reuses stageBreakdown's already-built {stage, value, count, barClass} rows
// rather than re-deriving from summary.stage_breakdown a second time:
// funnelStages just drops the Lost-flagged stage(s) (a funnel shows forward
// progression; Lost is an exit, not a step in it) and switches from $ value
// to deal count, since a funnel's job is showing where deals drop off, not
// how much money sits in each stage (that's what the bar chart above is for).
const funnelStages = computed(() => stageBreakdown.value
  .filter(row => !pipelineStagesStore.byName(row.stage)?.is_lost_stage)
  .map(row => ({ label: row.stage, value: row.count, barClass: row.barClass })))

// Fallback stage labels for the empty-state preview only: used when there
// are no pipeline stages configured at all, so there's nothing in
// funnelStages to borrow real labels/colors from. Real deployments always
// have stages configured (FR-CRM-021), so this is purely illustrative.
const FUNNEL_PREVIEW_FALLBACK_STAGES = ['Lead', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won']

// Same stages/labels/colors as funnelStages, but with a fabricated
// decreasing count per stage so the empty state shows what a real funnel
// shape looks like instead of just a "no data" message.
const funnelStagesPreview = computed(() => {
  const base = funnelStages.value.length > 0
    ? funnelStages.value
    : FUNNEL_PREVIEW_FALLBACK_STAGES.map(label => ({ label, value: 0, barClass: undefined }))
  return base.map((stage, index) => ({ ...stage, value: Math.max(5, Math.round(100 * 0.6 ** index)) }))
})

// lostValue isn't in DashboardSummary directly; it's exactly the Lost-flagged
// stage's `value` in stage_breakdown (every deal in a terminal Lost stage is,
// by definition, closed-lost), summed in case more than one stage is flagged
// is_lost_stage. Reduces a second query round-trip to zero: stage_breakdown
// already has this, it just needed picking out.
const lostValue = computed(() => stageBreakdown.value
  .filter(row => pipelineStagesStore.isLostStage(row.stage))
  .reduce((sum, row) => sum + row.value, 0))

const outcomeTotal = computed(() => wonValue.value + lostValue.value + openPipelineValue.value)

// Won/Lost/Open are states, not identity: colored with the app's existing
// status tokens (success/danger/gray, already used for e.g. isPipelineHealthy)
// rather than the categorical chart palette, and each carries an icon +
// label in the legend so the state never reads from color alone.
const outcomeDonutSegments = computed(() => [
  {
    label: t('crm.dashboard.outcomeWon'),
    value: wonValue.value,
    valueLabel: currencyCompact(wonValue.value),
    colorVar: 'var(--color-success-toast)',
    icon: 'material-symbols:check-circle-outline',
  },
  {
    label: t('crm.dashboard.outcomeLost'),
    value: lostValue.value,
    valueLabel: currencyCompact(lostValue.value),
    colorVar: 'var(--color-danger-toast)',
    icon: 'material-symbols:cancel-outline',
  },
  {
    label: t('crm.dashboard.outcomeOpen'),
    value: openPipelineValue.value,
    valueLabel: currencyCompact(openPipelineValue.value),
    colorVar: 'var(--color-gray)',
    icon: 'material-symbols:radio-button-unchecked',
  },
])

// Illustrative Won/Lost/Open split for the empty-state preview only: real
// values are always 0 with no deals yet, so these are fabricated purely to
// show what the donut looks like once real data exists.
const OUTCOME_PREVIEW_SAMPLE_VALUES = [600000, 150000, 250000]
const outcomeDonutSegmentsPreview = computed(() => outcomeDonutSegments.value.map((seg, index) => {
  const sampleValue = OUTCOME_PREVIEW_SAMPLE_VALUES[index] ?? 100000
  return {
    ...seg,
    value: sampleValue,
    valueLabel: currencyCompact(sampleValue),
  }
}))
const outcomeTotalPreviewLabel = computed(() => currencyCompact(OUTCOME_PREVIEW_SAMPLE_VALUES.reduce((sum, v) => sum + v, 0)))

const revenueTrend = computed(() => {
  const points = summary.value?.revenue_trend ?? []
  const maxValue = Math.max(...points.map(p => p.value), 1)
  return points.map(p => ({ ...p, percent: Math.round((p.value / maxValue) * 100) }))
})

const forecastTrend = computed(() => {
  const points = summary.value?.forecast_trend ?? []
  const maxValue = Math.max(...points.map(p => p.value), 1)
  return points.map(p => ({ ...p, percent: Math.round((p.value / maxValue) * 100) }))
})

// Scaled against the full-year goal (not just this year's tallest month) so
// the bars visibly grow toward the goal_pace line as the year progresses,
// rather than each bucket being re-scaled to its own neighbors.
const annualRevenueTrendChart = computed(() => {
  const points = annualRevenueTrend.value
  const maxValue = Math.max(annualRevenueGoal.value, ...points.map(p => p.actual), 1)
  return points.map(p => ({
    ...p,
    actualPercent: Math.round((p.actual / maxValue) * 100),
    goalPacePercent: Math.round((p.goal_pace / maxValue) * 100),
  }))
})

const industryBreakdown = computed(() => {
  return (summary.value?.industry_breakdown ?? [])
    .map(row => ({ industry: row.industry, wonCount: row.won_count, winRate: Math.round(row.win_rate) }))
    .sort((a, b) => b.winRate - a.winRate)
    .map((row, index) => ({ ...row, barClass: (CHART_CATEGORICAL_COLORS[index] ?? CHART_FALLBACK_COLOR).bar }))
})

const teamPerformance = computed(() => {
  return (summary.value?.team_performance ?? [])
    .map(row => ({
      id: row.user_id,
      name: row.name,
      initials: row.name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase(),
      wonCount: row.won_count,
      wonValue: row.won_value,
      winRate: Math.round(row.win_rate),
      activityCount: row.activity_count,
    }))
    .sort((a, b) => b.wonValue - a.wonValue)
})
</script>
