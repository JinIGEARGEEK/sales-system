<template>
  <CrmListPage
    page-key="deals"
    phone-filters-collapsed
    :title="t('crm.deals.index.heading')"
    :description="t('crm.deals.index.description')"
    :actions="headerActions"
    :filter-count="activeFilterCount"
    @clear-filters="clearFilters"
  >
    <template #header-leading>
      <CrmViewModeToggle v-model="viewMode" :kanban-label="t('crm.deals.index.viewKanban')" :list-label="t('crm.deals.index.viewList')" />
    </template>

    <template #filters>
      <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <div class="flex-1 sm:min-w-48">
          <InputText v-model="search" icon="material-symbols:search" :placeholder="t('crm.deals.index.searchPlaceholder')" name="search" />
        </div>
        <div class="w-full sm:w-56">
          <InputSelect v-model="assigneeFilter" :options="teamMemberFilterOptions" :placeholder="t('crm.deals.index.assigneePlaceholder')" name="assigneeFilter" />
        </div>
        <CrmMoreFilters :count="secondaryFilterCount">
          <div class="w-full sm:w-48">
            <InputSelect v-model="businessUnitFilter" :options="businessUnitFilterOptions" :placeholder="t('crm.dashboard.filterBusinessUnit')" name="businessUnitFilter" />
          </div>
          <div class="w-full sm:w-44">
            <InputSelect v-model="channelFilter" :options="channelFilterOptions" :placeholder="t('crm.dashboard.filterChannel')" name="channelFilter" />
          </div>
          <div class="w-full sm:w-48">
            <InputSelect v-model="stageFilter" :options="stageFilterOptions" :placeholder="t('crm.dashboard.filterStage')" name="stageFilter" />
          </div>
        </CrmMoreFilters>
      </div>
    </template>

    <!-- Small, low-emphasis Admin-only shortcut to this board's stage
    config: sits just above the lanes it configures rather than in the
    header action row, so it reads as "settings for what's below" instead
    of competing with the primary Export/Add actions up top. -->
    <div v-if="viewMode === 'kanban' && hasRole('Admin')" class="mb-1">
      <AdminPipelineConfigShortcut tab="stages" :tooltip="t('crm.deals.index.manageStages')" />
    </div>

    <CrmPipelineBoard
      v-if="viewMode === 'kanban'"
      entity="deal"
      :columns="pipelineStagesStore.activeOptions"
      :items="pipelineItems"
      :column-counts="columnCounts"
      :loading="boardLoading"
      allow-quick-add
      @move="onMove"
      @select="onSelect"
      @add-in-column="onAddInColumn"
    >
      <!-- Lane money: total deal value and, on open stages, the weighted
           value (value x win probability). Leads sharing the first lane have
           no value and aren't counted. Totals cover the loaded cards; a lane
           with more to load says so ("of N loaded"). -->
      <template #column-summary="{ column }">
        <span
          v-if="laneSummaries[String(column.value)]"
          class="mt-0.5 text-xs font-medium text-white tabular-nums"
          :title="laneSummaryTitle(String(column.value))"
          :data-cy="`pipeline-lane-total-${column.value}`"
        >
          {{ laneSummaryText(String(column.value)) }}
          <span v-if="hasMoreDeals(String(column.value))" class="block font-normal text-white/80">{{ t('crm.deals.index.laneOfLoaded', { count: laneSummaries[String(column.value)]!.count }) }}</span>
        </span>
      </template>
      <template #column-footer="{ column }">
        <button
          v-if="hasMoreDeals(String(column.value))"
          type="button"
          class="mt-1 shrink-0 cursor-pointer rounded-md border border-dashed border-(--color-light-gray-2) py-1.5 text-xs text-(--color-gray) transition-colors hover:text-(--color-black) disabled:cursor-not-allowed disabled:opacity-60"
          :disabled="loadingMoreStage === String(column.value)"
          @click="loadMoreDeals(String(column.value))"
        >
          {{ loadingMoreStage === String(column.value) ? t('global.loading') : t('crm.deals.index.loadMoreDeals', { count: remainingDealsCount(String(column.value)) }) }}
        </button>
      </template>
      <template #card="{ item }">
        <template v-if="item._type === 'deal'">
          <div>
            <p class="line-clamp-2 text-sm font-medium">{{ item.title }}</p>
            <p v-if="companyCardLine(item.company_id)" class="mt-1 truncate text-xs text-(--color-gray)">{{ companyCardLine(item.company_id) }}</p>
          </div>
          <p class="mt-2 text-sm font-medium text-(--color-primary) tabular-nums">
            {{ currencyCompact(item.value) }}
            <span v-if="item.status === 'open' && item.probability !== null" class="text-xs font-normal text-(--color-gray)">· {{ item.probability }}%</span>
          </p>
          <!-- Open deals only: when it should close (warning when past or
               missing), how long it has sat in this stage (same chip and
               stale rule as the Overview Pipeline), and its next open task. -->
          <template v-if="item.status === 'open'">
            <div class="mt-2 flex flex-wrap items-center gap-1">
              <UBadge
                size="sm"
                variant="subtle"
                :color="closeDateBadge(item).color"
                :icon="closeDateBadge(item).icon"
                :label="closeDateBadge(item).label"
                :title="closeDateBadge(item).title"
                :data-cy="`deal-card-close-${item.id}`"
              />
              <CrmStageAgeChip
                :stage="item.stage"
                :entered-at="item.stage_entered_at"
                :created-at="item.created_at"
                :stale-days="pipelineStagesStore.byName(item.stage)?.stale_days"
                size="sm"
              />
            </div>
            <p
              v-if="nextTasks.get(item.id)"
              class="mt-1.5 flex items-center gap-1 text-xs"
              :class="nextTaskOverdue(item.id) ? 'text-(--color-danger-text)' : 'text-(--color-gray)'"
              :title="nextTaskTitle(item.id)"
              :data-cy="`deal-card-next-task-${item.id}`"
            >
              <UIcon name="material-symbols:task-alt" class="size-3.5 shrink-0" aria-hidden="true" />
              <span class="truncate">{{ nextTasks.get(item.id)!.title }}</span>
              <span class="shrink-0">· {{ dueLabel(nextTasks.get(item.id)!.due_date) }}</span>
            </p>
            <p
              v-else-if="nextTasksComplete"
              class="mt-1.5 flex items-center gap-1 text-xs text-(--color-gray)"
              :data-cy="`deal-card-no-next-task-${item.id}`"
            >
              <UIcon name="material-symbols:assignment-late-outline" class="size-3.5 shrink-0" aria-hidden="true" />
              {{ t('crm.deals.index.card.noNextStep') }}
            </p>
          </template>
          <div class="mt-2 flex items-center gap-1.5 border-t border-(--color-light-gray-2) pt-2">
            <UIcon name="material-symbols:person" class="size-3.5 shrink-0 text-(--color-gray)" />
            <p class="truncate text-xs text-(--color-gray)">{{ teamMembersStore.nameById(item.assigned_to) }}</p>
          </div>
        </template>
        <template v-else>
          <div>
            <!-- Name gets the full card width (Thai full names run long);
                 the chips wrap onto their own row underneath. -->
            <p class="line-clamp-2 text-sm font-medium break-words">{{ item.name }}</p>
            <p v-if="companyCardLine(item.company_id)" class="mt-1 truncate text-xs text-(--color-gray)">{{ companyCardLine(item.company_id) }}</p>
            <div class="mt-2 flex flex-wrap items-center gap-1.5">
              <UBadge size="sm" :color="leadStatusColor(item.status)" variant="subtle" class="rounded-full">
                <span class="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
                {{ leadStagesStore.isDisqualifiedStage(item.status) ? t('crm.deals.index.disqualifiedLeadBadge') : item.status }}
              </UBadge>
              <!-- Score band (Cold…Hot / A–D) in words first, the number
                   quieter after it; a Lead that never scored shows none. -->
              <CrmLeadScoreChip v-if="item.score_band || item.classification !== 'none'" :lead="item" />
            </div>
          </div>
          <div class="mt-2 flex items-center gap-1.5 border-t border-(--color-light-gray-2) pt-2">
            <UIcon name="material-symbols:person" class="size-3.5 shrink-0 text-(--color-gray)" />
            <p class="truncate text-xs text-(--color-gray)">{{ teamMembersStore.nameById(item.assigned_to) }}</p>
          </div>
        </template>
      </template>
    </CrmPipelineBoard>

    <CrmDealsTable
      v-else
      v-model:select-mode="dealsSelectMode"
      :search="search"
      :assignee-filter="assigneeFilter"
      :business-unit-filter="businessUnitFilter"
      :channel-filter="channelFilter"
      :stage-filter="stageFilter"
      :empty-title="t('crm.deals.index.emptyTitle')"
      :empty-description="t('crm.deals.index.emptyDescription')"
      empty-icon="material-symbols:handshake-outline"
      :empty-action-label="t('crm.deals.index.addDeal')"
      empty-action-to="/crm/deals/create"
      :filtered="hasActiveFilters"
      @clear-filters="clearFilters"
    />
    <template #modals>
    <CrmDealReopenConfirmModal
      :deal="pendingReopen?.item"
      :stage="pendingReopen?.newStage"
      @cancel="pendingReopen = null"
      @confirm="onConfirmReopen"
    />
    <CrmWonHandoffModals :handoff="wonHandoff" />
    <CrmDealFollowUpModal
      :open="!!pendingFollowUp"
      :deal="pendingFollowUp?.item"
      :stage="pendingFollowUp?.newStage"
      :needs="pendingFollowUp?.needs"
      @update:open="(value: boolean) => { if (!value) pendingFollowUp = null }"
      @submit="onConfirmFollowUp"
    />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { isAxiosError } from 'axios'
import { MANAGER_ROLES } from '~/constants/roles'
import type { DealFollowUpNeeds, DealFollowUpSubmit, LaneValueSummary } from '~/composables/utils/useDealPipelineInsights'
import {
  matchesAssigneeFilter,
} from '~/constants/mockData'

const { t } = useI18n()
const { leadStatusColor } = useLeadStatusColor()

useHead({ title: t('crm.deals.index.pageTitle') })

const { currencyCompact, dateFormat } = useFormatter()
const { companyCardLine } = useCompanyName()
const { success, error, warning } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { hasRole } = useRole()
const downloadCsvBlob = useDownloadCsvBlob()
const companiesStore = useCompaniesStore()
const dealsStore = useDealsStore()
const leadsStore = useLeadsStore()
const teamMembersStore = useTeamMembersStore()
const teamMemberFilterOptions = useTeamMemberFilterOptions()
const businessUnitFilterOptions = useBusinessUnitFilterOptions()
const pipelineStagesStore = usePipelineStagesStore()
const leadStagesStore = useLeadStagesStore()
const leadSourcesStore = useLeadSourcesStore()
const tasksStore = useTasksStore()

// Admin-configurable stage/source lists (replaces the previously hardcoded
// DEAL_STAGE_OPTIONS/CHANNEL_OPTIONS constants): the Kanban board's columns
// and this filter both read from the same store.
const channelFilterOptions = computed(() => [
  { label: t('global.allChannels'), value: 'all' },
  ...leadSourcesStore.activeOptions,
])

// Matches the backend's /deals/export RBAC (Admin/Sales Manager); same
// bulkRoles gate as the Deals bulk-action bar (components/Crm/DealsTable.vue).
const canExport = computed(() => hasRole(...MANAGER_ROLES))
const onExport = () => downloadCsvBlob('/deals/export', 'deals.csv')

// Header buttons (CrmHeaderActions: inline from md, Add + a ⋮ menu on phones).
// List view's row selection for bulk reassign/tag/archive (Admin/Sales
// Manager, like those endpoints); CrmDealsTable owns the selection itself.
const canBulkManage = computed(() => hasRole(...MANAGER_ROLES))
const dealsSelectMode = ref(false)

const headerActions = computed<CrmHeaderAction[]>(() => [
  ...(viewMode.value === 'list' && canBulkManage.value
    ? [{
        key: 'select',
        label: dealsSelectMode.value ? t('crm.components.tableSelect.cancelSelect') : t('crm.components.tableSelect.selectRows'),
        menuIcon: dealsSelectMode.value ? 'material-symbols:close' : 'material-symbols:checklist',
        dataCy: 'deals-select-toggle',
        onSelect: () => { dealsSelectMode.value = !dealsSelectMode.value },
      }]
    : []),
  ...(canExport.value
    ? [{ key: 'export', label: t('crm.deals.index.exportCsv'), icon: 'material-symbols:download', onSelect: onExport, attrs: { fitContent: true, ui: { base: 'h-9' } } }]
    : []),
  { key: 'add', label: t('crm.deals.index.addDeal'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, onSelect: () => navigateTo('/crm/deals/create'), attrs: { ui: { base: 'h-9' } } },
])

// The Kanban board no longer loads Deals via dealsStore.fetchAll() (capped at
// per_page: 200; would silently truncate columns once Deal volume exceeds
// that). Instead each active pipeline stage is fetched as its own bounded,
// paginated page via dealsStore.fetchList({ stage, ... }), which does NOT
// touch dealsStore.items/total: kept fully local to this page in
// `dealStageBuckets` below. Other pages/composables that read
// dealsStore.items (Deal detail, dropdowns, duplicate-deal checks, Global
// Search, dashboard, etc.) all guard with `if (dealsStore.items.length === 0)
// dealsStore.fetchAll()` themselves, so not populating it here doesn't break
// them; they simply fetch their own copy on demand.
const DEALS_PAGE_SIZE = 40

interface DealStageBucket {
  items: Deal[]
  total: number
  page: number
}

const dealStageBuckets = ref<Record<string, DealStageBucket>>({})
const loadingMoreStage = ref<string | null>(null)

const fetchStageDeals = async (stageName: string, page = 1) => {
  const result = await dealsStore.fetchList({ stage: stageName, search: search.value || undefined, per_page: DEALS_PAGE_SIZE, page, sort: 'position' })
  const bucket = dealStageBuckets.value[stageName] ?? { items: [], total: 0, page: 0 }
  bucket.items = page === 1 ? result.items : [...bucket.items, ...result.items]
  bucket.total = result.total
  bucket.page = result.page
  dealStageBuckets.value[stageName] = bucket
  return result
}

const loadAllStageDeals = async () => {
  await Promise.all(pipelineStagesStore.activeOptions.map(option => fetchStageDeals(option.value as string, 1)))
}

// Re-fetches every page currently loaded for a stage (1..bucket.page), not
// just page 1: a plain `fetchStageDeals(stage, 1)` would silently overwrite
// `bucket.items` with only that first page, discarding any "Load more" pages
// a user had already fetched for that column. Used after a move/conversion,
// where we need the column's contents to stay correct without losing state
// the user had already paged into. Pages are independent requests, fetched
// in parallel rather than one at a time: order is preserved by `Promise.all`
// resolving in input order regardless of completion order.
const refetchStageDeals = async (stageName: string) => {
  const pagesToRefetch = Math.max(dealStageBuckets.value[stageName]?.page ?? 0, 1)
  const pages = Array.from({ length: pagesToRefetch }, (_, i) => i + 1)
  const results = await Promise.all(
    pages.map(page => dealsStore.fetchList({ stage: stageName, search: search.value || undefined, per_page: DEALS_PAGE_SIZE, page, sort: 'position' })),
  )
  dealStageBuckets.value[stageName] = {
    items: results.flatMap(result => result.items),
    total: results.at(-1)?.total ?? 0,
    page: pagesToRefetch,
  }
}

// Puts a Deal in its stage's bucket, out of whichever held it, totals
// included: the board shows a move at once (and takes it back on failure).
const placeDeal = (deal: Deal) => {
  for (const bucket of Object.values(dealStageBuckets.value)) {
    const kept = bucket.items.filter(d => d.id !== deal.id)
    bucket.total -= bucket.items.length - kept.length
    bucket.items = kept
  }
  const target = (dealStageBuckets.value[deal.stage] ??= { items: [], total: 0, page: 1 })
  target.items = [...target.items, deal]
  target.total += 1
}
const endOfStage = (stage: string) => (dealStageBuckets.value[stage]?.items ?? []).reduce((max, deal) => Math.max(max, deal.position), 0) + 1

const hasMoreDeals = (stageName: string) => {
  const bucket = dealStageBuckets.value[stageName]
  return !!bucket && bucket.items.length < bucket.total
}

const remainingDealsCount = (stageName: string) => {
  const bucket = dealStageBuckets.value[stageName]
  return bucket ? bucket.total - bucket.items.length : 0
}

const loadMoreDeals = async (stageName: string) => {
  const bucket = dealStageBuckets.value[stageName]
  if (!bucket || loadingMoreStage.value) return
  loadingMoreStage.value = stageName
  try {
    await fetchStageDeals(stageName, bucket.page + 1)
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    loadingMoreStage.value = null
  }
}

// Skeleton cards until the first per-stage fetch settles, so an empty lane
// isn't shown as "no deals" while it's still loading.
const boardLoading = ref(true)

onMounted(async () => {
  leadStagesStore.ensureLoaded()
  try {
    if (pipelineStagesStore.items.length === 0) await pipelineStagesStore.fetchAll()
    await loadAllStageDeals()
  } catch (err) {
    notifyApiError(err)
  } finally {
    boardLoading.value = false
  }
  leadsStore.fetchAll({ exclude_converted: true }).catch(notifyApiError)
  loadNextTasks()
  if (companiesStore.items.length === 0) companiesStore.fetchAll().catch(notifyApiError)
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
})

// URL-synced (useQuerySyncedRef): Dashboard cards/breakdown rows (e.g. Team
// Performance's per-rep rows, Pipeline by Stage's bars) deep-link here via
// these same query params, and a filter/search/view picked by hand is
// written back so refresh and back/forward restore it too.
const search = useQuerySyncedRef('search', '', 400)
const assigneeFilter = useQuerySyncedRef('assigned_to')
const businessUnitFilter = useQuerySyncedRef('business_unit')
const channelFilter = useQuerySyncedRef('channel')
const stageFilter = useQuerySyncedRef('stage')

// The Kanban board shows every stage side by side, so a single-stage/assignee
// deep link reads better landing on the List view. List becomes the *default*
// then (not a one-off override), so a hand-picked Kanban is written to the URL
// as ?view=kanban and survives a refresh.
const hasDeepLinkFilter = assigneeFilter.value !== 'all' || businessUnitFilter.value !== 'all' || channelFilter.value !== 'all' || stageFilter.value !== 'all'
const viewMode = useQuerySyncedRef<'kanban' | 'list'>('view', hasDeepLinkFilter ? 'list' : 'kanban', 0, ['kanban', 'list'])
// The table (and its selection) goes away on the board.
watch(() => viewMode.value, () => { dealsSelectMode.value = false })

// Business unit/channel/stage collapse behind "More filters" below md
// (CrmMoreFilters); search + assignee stay visible.
const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, activeCount: activeFilterCount, clear: clearFilters } = useListFilters({
  search,
  filters: [
    { ref: assigneeFilter },
    { ref: businessUnitFilter, secondary: true },
    { ref: channelFilter, secondary: true },
    { ref: stageFilter, secondary: true },
  ],
})

// Kanban's own board fetch (fetchStageDeals) needs a re-fetch whenever
// `search` changes while Kanban is showing (debounced, same 400ms as List
// view's own independent useServerListPage.refetchDebounced), and an
// immediate resync when switching List -> Kanban (List's own debounce only
// refetches its own table, not Kanban's buckets, so a search typed while on
// List would otherwise leave Kanban's buckets stale until the next edit).
// One watcher covers both: always clears any pending timer first so a
// view-mode switch can't race a still-armed debounce into a duplicate fetch.
let kanbanRefreshDebounce: ReturnType<typeof setTimeout> | undefined
watch([search, viewMode], ([, mode], previous) => {
  clearTimeout(kanbanRefreshDebounce)
  if (mode !== 'kanban') return
  const modeJustChanged = mode !== previous?.[1]
  if (modeJustChanged) {
    loadAllStageDeals().catch(notifyApiError)
  } else {
    kanbanRefreshDebounce = setTimeout(() => {
      loadAllStageDeals().catch(notifyApiError)
    }, 400)
  }
})

const stageFilterOptions = computed(() => [
  { label: t('crm.dashboard.allStages'), value: 'all' },
  ...pipelineStagesStore.activeOptions,
])

// Flattens the currently-loaded pages across every stage bucket; this is
// what actually renders on the board, so a column only ever shows up to
// `DEALS_PAGE_SIZE` (+ any "Load more" pages fetched) Deals at once, never the
// column's full total.
const loadedDeals = computed(() => Object.values(dealStageBuckets.value).flatMap(bucket => bucket.items))

// `search` is already applied server-side per stage (see fetchStageDeals):
// matching it again here client-side would only re-narrow an already-search-
// filtered bucket, which is harmless but redundant; left out so this mirrors
// exactly what the server returned.
const filteredDeals = computed(() => {
  return loadedDeals.value.filter((deal) => {
    const matchAssignee = matchesAssigneeFilter(deal.assigned_to, assigneeFilter.value)
    if (businessUnitFilter.value !== 'all' && deal.business_unit !== businessUnitFilter.value) return false
    const matchChannel = channelFilter.value === 'all' || deal.channel === channelFilter.value
    const matchStage = stageFilter.value === 'all' || deal.stage === stageFilter.value
    return matchAssignee && matchChannel && matchStage
  })
})

// Leads gained their own business_unit tag alongside Deal's (2026-09-03):
// honor the same Business Unit filter here now. Leads have no channel field
// though, so channelFilter still only applies to filteredDeals above.
const filteredLeads = computed(() => {
  return leadsStore.items.filter((lead) => {
    const matchSearch = !search.value
      || lead.name.toLowerCase().includes(search.value.toLowerCase())
      || companiesStore.nameById(lead.company_id).toLowerCase().includes(search.value.toLowerCase())
    const matchAssignee = matchesAssigneeFilter(lead.assigned_to, assigneeFilter.value)
    if (businessUnitFilter.value !== 'all' && lead.business_unit !== businessUnitFilter.value) return false
    return matchSearch && matchAssignee
  })
})

// A Lead has no `stage`; this maps its status onto the board's DealStage
// lanes by the status's meaning (useLeadStagesStore; Lead statuses are
// Admin-configurable, so never by name):
// - disqualified → the lost-flagged column (pipelineStagesStore.lostStageName,
//   not the literal "Lost"), alongside real lost Deals (see the card badge);
// - qualified → the Deal stage named "Qualified" when it exists, else the
//   first open stage (it's coincidence the default Deal stage shares the name);
// - anything else (New, Contacted, parked, Admin-added) → the first open stage
//   by sort order (pipelineStagesStore.firstOpenStageName, seeded "Lead").
const qualifiedLane = computed(() => (pipelineStagesStore.activeOptions.some(o => o.value === 'Qualified')
  ? 'Qualified'
  : pipelineStagesStore.firstOpenStageName))
const leadLane = (lead: Lead): string => {
  if (leadStagesStore.isDisqualifiedStage(lead.status)) return pipelineStagesStore.lostStageName
  if (leadStagesStore.isQualifiedStage(lead.status)) return qualifiedLane.value
  return pipelineStagesStore.firstOpenStageName
}

// Status a Lead should take when dropped directly on one of its own lanes.
// Dropping past "Qualified" (Proposal Sent/Negotiation) instead triggers
// a real conversion: see the `else` branch of onMove below. Keyed by the
// same lane values leadLane() returns, so the lost-flagged column's key must
// also track pipelineStagesStore.lostStageName rather than a hardcoded "Lost".
// With no "Qualified" stage, qualifiedLane is the first lane too; the default
// status is listed last so it wins there, rather than a drop promoting a Lead.
const LEAD_STATUS_FOR_LANE = computed<Record<string, LeadStatus>>(() => ({
  [qualifiedLane.value]: leadStagesStore.qualifiedStageName,
  [pipelineStagesStore.firstOpenStageName]: leadStagesStore.defaultStatus,
  [pipelineStagesStore.lostStageName]: leadStagesStore.disqualifiedStageName,
}))

const pipelineItems = computed(() => [
  ...filteredDeals.value.map(deal => ({ ...deal, _type: 'deal' as const, _lane: deal.stage })),
  ...filteredLeads.value.map(lead => ({ ...lead, _type: 'lead' as const, _lane: leadLane(lead) })),
])

// companiesStore.fetchAll() above is a capped, point-in-time snapshot (see
// its own doc in stores/companies.ts); it can miss a Deal/Lead's Company
// outright (past the 200-newest cutoff) or simply run before that Company
// existed. Without this, every companiesStore.nameById(...) call on this page
// (both the Kanban cards' company label above and the search filter
// predicates in filteredDeals/filteredLeads) silently renders/matches "-" for
// any such row even though company_id is correctly set; same class of bug
// fixed for Contacts/Leads' own list pages. Leads' company_id is nullable, so
// skip items with none rather than fetchOne(null).
watch(pipelineItems, (items) => {
  for (const item of items) {
    if (item.company_id && !companiesStore.items.some(c => c.id === item.company_id)) {
      companiesStore.fetchOne(item.company_id).catch(notifyApiError)
    }
  }
})

// Real per-column count for the board header, even though only up to
// DEALS_PAGE_SIZE (+ any loaded "more" pages) Deals are actually rendered:
// stage's server-reported `total` (from the paginated fetch) plus however
// many Leads are currently sharing that lane (Leads are fully loaded via
// fetchAll, so filteredLeads is already a complete count, unlike Deals).
const columnCounts = computed(() => {
  const result: Record<string, number> = {}
  for (const option of pipelineStagesStore.activeOptions) {
    const stageName = option.value as string
    const dealTotal = dealStageBuckets.value[stageName]?.total ?? 0
    const leadCount = filteredLeads.value.filter(lead => leadLane(lead) === stageName).length
    result[stageName] = dealTotal + leadCount
  }
  return result
})

// Lane money (the #column-summary slot): totals of the Deals loaded in each
// lane, with the board's filters applied. GET /deals returns no per-stage
// sums, so a lane with more to load is marked "of N loaded" rather than
// passed off as the whole stage. Lanes with no Deal show nothing.
const laneSummaries = computed(() => {
  const byStage: Record<string, Deal[]> = {}
  for (const deal of filteredDeals.value) (byStage[deal.stage] ||= []).push(deal)
  const result: Record<string, LaneValueSummary> = {}
  for (const [stage, deals] of Object.entries(byStage)) {
    result[stage] = laneValueSummary(deals, pipelineStagesStore.defaultProbability)
  }
  return result
})
// Weighted only means something while the deals are open.
const showWeighted = (stage: string) => pipelineStagesStore.statusForStage(stage) === 'open'
const laneSummaryText = (stage: string) => {
  const summary = laneSummaries.value[stage]
  if (!summary) return ''
  const total = currencyCompact(summary.value)
  return showWeighted(stage) ? `${total} · ${t('crm.deals.index.laneWeighted', { value: currencyCompact(summary.weighted) })}` : total
}
const laneSummaryTitle = (stage: string) => {
  const summary = laneSummaries.value[stage]
  if (!summary) return ''
  const key = showWeighted(stage) ? 'crm.deals.index.laneTotalTitleWeighted' : 'crm.deals.index.laneTotalTitle'
  return t(key, { count: summary.count, value: currencyCompact(summary.value), weighted: currencyCompact(summary.weighted) })
}

// Each open Deal card's next step: the soonest-due pending Task, from one
// GET /tasks (every pending Deal task, soonest first; the API has no
// "these deal ids" filter, and a per-card request would be one per card).
// When that page didn't hold every pending task, a card with none listed
// may still have one, so "No next step" only shows when the list is whole.
const NEXT_TASKS_LIMIT = 200
const nextTasks = ref(new Map<number, Task>())
const nextTasksComplete = ref(false)
const loadNextTasks = async () => {
  try {
    const result = await tasksStore.fetchList({ related_type: 'deal', status: 'pending', sort: 'due_date', per_page: NEXT_TASKS_LIMIT })
    nextTasks.value = nextTaskByDeal(result.items)
    nextTasksComplete.value = result.total <= result.items.length
  } catch {
    // Only a card hint: leave the cards without it rather than toast.
    nextTasksComplete.value = false
  }
}
const nextTaskOverdue = (dealId: number) => {
  const task = nextTasks.value.get(dealId)
  return !!task && daysFromToday(task.due_date) < 0
}
const dueLabel = (due: Date) => {
  const days = daysFromToday(due)
  if (days < 0) return t('crm.deals.index.card.dueOverdue', { days: -days })
  if (days === 0) return t('crm.deals.index.card.dueToday')
  return t('crm.deals.index.card.dueIn', { days })
}
const nextTaskTitle = (dealId: number) => {
  const task = nextTasks.value.get(dealId)
  return task ? t('crm.deals.index.card.nextStepTitle', { title: task.title, date: dateFormat(task.due_date) }) : ''
}

// An open Deal's expected close date as a card chip: missing or past is a
// warning (a forecast can't count on it), due within a week is amber.
const closeDateBadge = (deal: Deal) => {
  const cue = closeDateCue(deal.expected_close_date)
  const title = deal.expected_close_date ? t('crm.deals.index.card.closeOn', { date: dateFormat(deal.expected_close_date) }) : t('crm.deals.index.card.noCloseDateHint')
  switch (cue.tone) {
    case 'missing':
      return { color: 'warning' as const, icon: 'material-symbols:event-busy-outline', label: t('crm.deals.index.card.noCloseDate'), title }
    case 'overdue':
      return { color: 'error' as const, icon: 'material-symbols:event-busy-outline', label: t('crm.deals.index.card.closeOverdue', { days: cue.days }), title }
    case 'today':
      return { color: 'warning' as const, icon: 'material-symbols:event-outline', label: t('crm.deals.index.card.closeToday'), title }
    default:
      return { color: 'neutral' as const, icon: 'material-symbols:event-outline', label: t('crm.deals.index.card.closeIn', { days: cue.days }), title }
  }
}

// Dragging (or, on phones, picking) a Deal into Won or Lost asks the Deal
// Outcome Factors review first (useOutcomePrompt), same as the Overview
// Pipeline's side panel and the detail page's stepper; the move only
// happens once it's filled in, and cancelling leaves the card where it was.
const outcomePrompt = useOutcomePrompt()
const wonHandoff = useDealWonHandoff()
const { onDealWon } = wonHandoff
const notifyStageChangeError = useStageChangeErrorNotifier()
const askOutcomeAndMove = async (item: Deal & { _type: 'deal' }, newStage: string, result: 'won' | 'lost', position?: number) => {
  const review = await outcomePrompt.ask(result, { name: item.title, stage: newStage })
  if (!review) return
  const updated = await moveDeal(item, newStage, position, {
    outcomeReview: review,
    lostReason: result === 'lost' ? lostReasonForOutcome(review.primary_reason) : undefined,
  })
  if (updated) await outcomePrompt.addCheckBackTask(updated)
}

// Dropping a Won/Lost deal on an open stage reopens it (the API sets status
// open and clears lost_reason): asked first, like the other hard-to-undo
// moves on this board.
const pendingReopen = ref<{ item: Deal & { _type: 'deal' }, newStage: string, position?: number } | null>(null)
const onConfirmReopen = async () => {
  const pending = pendingReopen.value
  pendingReopen.value = null
  if (pending) await moveDeal(pending.item, pending.newStage, pending.position)
}

const onMove = async (item: (Deal & { _type: 'deal' }) | (Lead & { _type: 'lead' }), newStage: string, position?: number) => {
  if (item._type === 'deal') {
    const stageChanged = item.stage !== newStage
    // Stages resolve by their row's Won/Lost flags (an Admin can rename them).
    if (stageChanged && pipelineStagesStore.isLostStage(newStage) && item.status !== 'lost') {
      await askOutcomeAndMove(item, newStage, 'lost', position)
      return
    }
    if (stageChanged && pipelineStagesStore.isWonStage(newStage) && item.status !== 'won') {
      await askOutcomeAndMove(item, newStage, 'won', position)
      return
    }
    if (stageChanged && item.status !== 'open' && pipelineStagesStore.statusForStage(newStage) === 'open') {
      pendingReopen.value = { item, newStage, position }
      return
    }
    if (await askFollowUp(item, newStage, position)) return
    await moveDeal(item, newStage, position)
    return
  }
  await moveLead(item, newStage, position)
}

// "Keep this deal moving": an open Deal moved to a later open stage with no
// expected close date or no open task asks for them first
// (dealFollowUpNeeds; never for Won/Lost targets or Leads). Nothing moves
// until Save, so Cancel leaves the card where it was. Open tasks: the
// board's next-task list says yes for sure; when it doesn't list one, one
// small GET for this Deal decides (a failed check counts as "has one", so a
// hiccup never blocks a move).
const pendingFollowUp = ref<{ item: Deal & { _type: 'deal' }, newStage: string, position?: number, needs: DealFollowUpNeeds } | null>(null)
const openStageNames = computed(() => openStageOrder(pipelineStagesStore.items))
const hasOpenTask = async (dealId: number) => {
  if (nextTasks.value.has(dealId)) return true
  try {
    const result = await tasksStore.fetchList({ related_type: 'deal', related_id: dealId, status: 'pending', per_page: 1 })
    return result.total > 0
  } catch {
    return true
  }
}
const askFollowUp = async (item: Deal & { _type: 'deal' }, newStage: string, position?: number) => {
  // Cheap check first: only a forward open move can need the prompt.
  if (!dealFollowUpNeeds({ ...item, expected_close_date: null }, newStage, openStageNames.value, false)) return false
  const needs = dealFollowUpNeeds(item, newStage, openStageNames.value, await hasOpenTask(item.id))
  if (!needs) return false
  pendingFollowUp.value = { item, newStage, position, needs }
  return true
}

// Save: the stage move as always (narrow PATCH), then the close date
// (PATCH /deals/:id with just expected_close_date), then the task. A failed move
// keeps the dialog open; a failed close date or task after a good move is
// toasted on its own (the move stands).
const onConfirmFollowUp = async (payload: DealFollowUpSubmit) => {
  const pending = pendingFollowUp.value
  if (!pending) return false
  let savedExtra = false
  const moved = await moveDeal(pending.item, pending.newStage, pending.position, {}, async (updated) => {
    if (payload.expected_close_date) {
      try {
        await dealsStore.patch(updated.id, { expected_close_date: dateOnlyToLocalNoon(payload.expected_close_date) })
        savedExtra = true
      } catch (err) {
        notifyApiError(err)
      }
    }
    if (payload.task) {
      try {
        const task = await tasksStore.add({
          related_type: 'deal',
          related_id: updated.id,
          title: payload.task.title,
          description: '',
          due_date: dateOnlyToLocalNoon(payload.task.due_date),
          priority: 'medium',
          assigned_to: updated.assigned_to,
        })
        const current = nextTasks.value.get(updated.id)
        if (!current || task.due_date < current.due_date) nextTasks.value = new Map(nextTasks.value).set(updated.id, task)
        savedExtra = true
      } catch (err) {
        notifyApiError(err)
      }
    }
  })
  if (!moved) return false
  if (savedExtra) success(t('crm.deals.index.followUp.saved'))
  return true
}

// Moving a Won deal with money attached out of Won: explained, or a
// manager is asked for a reason and the move retried (useWonDealGuard).
const wonDealGuard = useWonDealGuard()

// Resolves the moved Deal, or null when nothing moved. `afterMove` runs
// once the move has landed, before the lanes refetch (the follow-up's close
// date and task, so the refetched card already shows them).
const moveDeal = async (item: Deal & { _type: 'deal' }, newStage: string, position?: number, close: { lostReason?: LostReason, outcomeReview?: OutcomeReviewInput } = {}, afterMove?: (updated: Deal) => Promise<void>): Promise<Deal | null> => {
  const originStage = item.stage
  const stageChanged = originStage !== newStage
  if (!stageChanged && position === undefined) return null
  // The card moves now; `before` puts it back if the API doesn't agree.
  const before = loadedDeals.value.find(deal => deal.id === item.id)
  const putBack = () => { if (before) placeDeal(before) }
  if (before) placeDeal({ ...before, stage: newStage as DealStage, position: position ?? endOfStage(newStage) })
  try {
    const updated = await wonDealGuard.updateStage(item.id, newStage as DealStage, { position, ...close })
    // Explained or dismissed: nothing moved, the card goes back.
    if (!updated) {
      putBack()
      return null
    }
    placeDeal(updated)
    // A same-stage drop is just a within-lane reorder; no stage actually
    // changed, so skip the "moved to X" toast (misleading when nothing
    // moved between columns) and only refetch the one affected bucket.
    if (stageChanged) success(t('crm.deals.index.dealMovedTo', { stage: newStage }))
    // Board state for Deals lives in `dealStageBuckets`, keyed per stage;
    // safest way to keep both columns correct (including their
    // header totals) after a move is to refetch each affected stage rather
    // than hand-splice the moved card between local arrays. Origin and
    // destination may be the same bucket in edge cases (e.g. two rapid
    // drops), Promise.all still resolves both fine.
    // A drop into Won runs the same hand-off as the detail page's Mark Won
    // (follow-up task + Create Project prompt): keyed off the status the
    // API resolved, so a renamed Won stage still counts. Not awaited: it
    // reports its own errors, and the board refresh below shouldn't wait on
    // (or be skipped by) it.
    if (item.status !== 'won' && updated.status === 'won') onDealWon(updated)
    if (afterMove) await afterMove(updated)
    await Promise.all([
      refetchStageDeals(originStage),
      refetchStageDeals(newStage),
    ]).catch(notifyApiError)
    return updated
  } catch (err) {
    putBack()
    notifyStageChangeError(err)
    return null
  }
}

const leadStatusMove = useLeadStatusMove()
const moveLead = async (item: Lead & { _type: 'lead' }, newStage: string, position?: number) => {
  const lead = leadsStore.items.find(l => l.id === item.id)
  if (!lead) return

  // A drop inside the Lead's own lane is a reorder: it keeps its status
  // (e.g. Contacted, which shares the first lane with New).
  const newStatus = leadLane(lead) === newStage ? lead.status : LEAD_STATUS_FOR_LANE.value[newStage]
  if (newStatus) {
    const statusChanged = lead.status !== newStatus
    if (!statusChanged && position === undefined) return
    // Disqualified asks why, a parked status offers a revisit task
    // (useLeadStatusMove); cancelling leaves the card in its lane.
    const answer = statusChanged ? await leadStatusMove.ask(lead, newStatus) : {}
    if (!answer) return
    const putBack = leadsStore.previewStatus(lead.id, newStatus, position)
    try {
      // PATCH /leads/:id/status only ever touches status/position, unlike
      // the full-record PUT /leads/:id; no risk of blanking the rest of the
      // record on a drag-move (see leadsStore.updateStatus's own doc).
      await leadsStore.updateStatus(lead.id, newStatus, position, answer.disqualifiedReason, answer.outcomeReview)
      if (statusChanged) {
        const taskAdded = await leadStatusMove.addRevisitTask(lead, answer.revisit)
        success(t('crm.deals.index.leadStatusUpdated', { status: newStatus }), undefined, taskAdded ? { description: t('crm.leads.nurture.taskAdded') } : {})
      }
    } catch (err) {
      putBack()
      error(getApiErrorMessage(err, t('global.genericError')))
    }
    return
  }

  // Dropped on the Won lane: a Won Deal needs a real value and counts as
  // revenue the moment it exists, so don't auto-create one at value 0;
  // open the Deal create form prefilled from the Lead with the Won stage
  // (the same ?lead_id= conversion the Lead's own "Convert to Deal" uses).
  // Saving there converts the Lead and runs the Won hand-off.
  if (pipelineStagesStore.isWonStage(newStage)) {
    navigateTo({ path: '/crm/deals/create', query: { lead_id: String(lead.id), stage: newStage } })
    return
  }

  try {
    const { deal } = await leadsStore.convert(lead.id, {
      // company_id is deliberately omitted: the backend's Convert handler
      // already falls back to the Lead's own company_id when it's absent
      // (internal/handlers/leads.go), unlike assigned_to/channel below,
      // which it takes as-is from this request with no such fallback.
      deal: {
        title: lead.name,
        value: 0,
        stage: newStage as DealStage,
        assigned_to: lead.assigned_to,
        channel: lead.source,
      },
    })
    const index = leadsStore.items.findIndex(l => l.id === lead.id)
    if (index !== -1) leadsStore.items.splice(index, 1)
    dealsStore.receiveConverted(deal)
    // The newly-converted Deal needs to land in this page's own per-stage
    // bucket (dealsStore.receiveConverted only pushes to the global
    // dealsStore.items cache, which the board no longer reads from): refetch
    // that stage (preserving any already-loaded pages) so it appears with a
    // correct total.
    await refetchStageDeals(deal.stage)
    success(t('crm.deals.index.leadConvertedToDeal'))
    // Unlike the manual "Convert to Deal" button (which routes to
    // /crm/deals/create?lead_id=... and makes value/expected_close_date
    // required before the Deal even exists), a drag-convert creates the Deal
    // immediately with a placeholder value: 0; there's no form in the way of
    // the drag gesture. Land the rep straight on the new Deal's own edit page
    // right after, where value is a required field front and center, instead
    // of leaving a $0 Deal sitting unnoticed on the board.
    navigateTo(`/crm/deals/${deal.id}`)
  } catch (err) {
    if (isAxiosError(err) && err.response?.status === 409) {
      await notifyAlreadyConverted(lead.id)
      return
    }
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

// Converting a Lead that was converted meanwhile is a 409: say so, link to
// the Deal it became, and drop the stale card.
const notifyAlreadyConverted = async (leadId: number) => {
  const fresh = await leadsStore.fetchOne(leadId).catch(() => null)
  const dealId = fresh?.converted_deal_id ?? null
  leadsStore.items = leadsStore.items.filter(l => l.id !== leadId || !dealId)
  warning(
    t('crm.deals.create.alreadyConvertedToast'),
    dealId ? { label: t('crm.deals.create.openExistingDeal'), onClick: () => navigateTo(`/crm/deals/${dealId}`) } : undefined,
  )
}

const onSelect = (item: (Deal & { _type: 'deal' }) | (Lead & { _type: 'lead' })) => {
  navigateTo(item._type === 'deal' ? `/crm/deals/${item.id}` : `/crm/leads/${item.id}`)
}

// Clicking a lane's own blank space always creates a Deal at that stage
// (never a Lead, even though the lane may currently hold Lead cards too):
// see pages/crm/deals/create.vue reading `?stage=` off the route query.
const onAddInColumn = (stage: string) => {
  navigateTo({ path: '/crm/deals/create', query: { stage } })
}
</script>
