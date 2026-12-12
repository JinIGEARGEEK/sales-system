<template>
  <div class="p-5">
    <div class="mb-1 flex items-center justify-between">
      <h2 class="text-xl font-medium">{{ t('crm.leads.index.heading') }}</h2>
      <CrmHeaderActions
        :actions="headerActions"
        :filters="{ open: filtersOpen, count: activeFilterCount, controls: 'leads-filter-bar' }"
        @toggle-filters="toggleFilters"
      />
    </div>
    <!-- What this stage of the funnel is, like the Potential Customers page. -->
    <p class="mb-4 max-w-4xl text-sm text-(--color-gray)" data-cy="leads-description">{{ t('crm.leads.index.description') }}</p>

    <!-- Active/Converted is a view switch (which set of records you're
    looking at), not another same-weight filter dimension alongside status:
    given its own UTabs row, same convention as the Projects/Products
    switcher (pages/crm/projects/index.vue), so it reads as visually
    distinct from the status pill filter inside the card below. -->
    <UTabs v-model="scopeFilter" :items="LEAD_SCOPE_TABS" class="mb-4" />

    <!-- Hidden behind the header's Filters toggle when the viewer wants the
    room for the table; while hidden, a line says filters still apply. -->
    <CrmFiltersHiddenHint :open="filtersOpen" :count="activeFilterCount" @show="toggleFilters" @clear="clearFilters" />
    <CrmFilterBar v-show="filtersOpen" id="leads-filter-bar" class="mb-4">
      <div class="flex flex-wrap items-center gap-2">
        <!-- Lead status (Admin-configurable, useLeadStagesStore) only filters
        the Active scope: a converted Lead's status is frozen at conversion
        (see leadStatusColor's own note) so it's not a useful filter once
        you're looking at the Converted tab. -->
        <!-- Each pill shows its status's count under the other filters
        (search/source/assignee), so the backlog per status is visible
        without clicking through each one. -->
        <!-- Statuses are Admin-configurable (Pipeline Config → Leads); an
        Admin gets a shortcut there at the end of the row. -->
        <div v-if="scopeFilter === 'active'" class="flex min-w-0 max-w-full items-center gap-2">
          <CrmStatusPill v-model="statusFilter" class="min-w-0" :options="statusPillOptions">
            <template #option="{ option }">
              {{ option.label }}
              <span v-if="statusCounts" class="text-xs tabular-nums opacity-70" data-cy="lead-status-count">
                {{ statusCountOf(String(option.value)) }}
              </span>
            </template>
          </CrmStatusPill>
          <UTooltip v-if="isAdmin" :text="t('crm.leads.index.manageStatuses')">
            <UButton
              icon="material-symbols:settings-outline"
              color="neutral"
              variant="ghost"
              size="xs"
              class="shrink-0"
              :aria-label="t('crm.leads.index.manageStatuses')"
              to="/admin/pipeline-config?tab=leads"
              data-cy="lead-status-manage"
            />
          </UTooltip>
        </div>
        <div class="flex min-w-0 grow flex-col gap-2 sm:flex-row sm:flex-wrap">
          <div class="w-full sm:w-64 sm:grow">
            <InputText v-model="search" icon="material-symbols:search" :placeholder="t('crm.leads.index.searchPlaceholder')" name="search" />
          </div>
          <CrmMoreFilters :count="secondaryFilterCount">
            <div class="w-full sm:w-48">
              <InputSelect v-model="sourceFilter" :options="[{ label: t('crm.leads.index.allSources'), value: 'all' }, ...leadSourcesStore.activeOptions]" :placeholder="t('crm.leads.index.sourcePlaceholder')" name="sourceFilter" />
            </div>
            <div class="w-full sm:w-48">
              <InputSelect v-model="assigneeFilter" :options="teamMemberFilterOptions" :placeholder="t('crm.leads.index.assigneePlaceholder')" name="assigneeFilter" />
            </div>
            <div class="w-full sm:w-48">
              <InputSelect v-model="adCampaignFilter" :options="adCampaignFilterOptions" :aria-label="t('crm.adCampaigns.attribution.adCampaign')" name="adCampaignFilter" data-cy="leads-ad-campaign-filter" />
            </div>
          </CrmMoreFilters>
        </div>
      </div>
    </CrmFilterBar>

    <TableData
      v-model:page="page"
      v-model:select-value="selected"
      server-paginated
      :columns="columns"
      :rows="displayRows"
      :total="total"
      :total-page="totalPage"
      :per-page="perPage"
      :loading="loading"
      :is-show-select="isSelectMode"
      :empty-title="scopeFilter === 'converted' ? t('crm.leads.index.emptyConvertedTitle') : t('crm.leads.index.emptyTitle')"
      :empty-description="scopeFilter === 'converted' ? t('crm.leads.index.emptyConvertedDescription') : t('crm.leads.index.emptyDescription')"
      :empty-icon="scopeFilter === 'converted' ? 'material-symbols:handshake-outline' : 'material-symbols:person-search-outline'"
      :empty-action-label="scopeFilter === 'converted' ? undefined : t('crm.leads.index.addLead')"
      :empty-action-to="scopeFilter === 'converted' ? undefined : '/crm/leads/create'"
      :filtered="hasActiveFilters"
      :sort-field="sortField"
      :sort-dir="sortDir"
      @clear-filters="clearFilters"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
      @view-detail="onViewDetail"
      @log-activity="onLogActivity"
      @add-task="onAddTask"
      @convert="onConvert"
      @view-deal="onViewDeal"
      @add-to-campaign="(row: Lead) => openCampaignModal([row])"
      @delete="requestDelete"
    >
      <!-- Status changes inline instead of opening each Lead. A converted
      Lead's status is frozen at conversion, so it keeps the plain badge. -->
      <template #cell-statusBadge="{ row, isMobile }">
        <CrmLeadStatusSelect
          v-if="canManageLead && !row.converted_deal_id"
          :lead="row as unknown as Lead"
          @updated="onStatusUpdated"
        />
        <TableCardType v-else :type="TABLE_CARD_TYPE.STATUS" :item="row.statusBadge" :is-mobile="isMobile" />
      </template>
    </TableData>

    <CrmBulkActionBar
      v-if="canBulkManage && selectedIds.length > 0"
      :selected-ids="selectedIds"
      :entity-label="t('crm.leads.index.entityLabel')"
      :show-create-campaign="canCreateCampaign"
      @reassign="onBulkReassign"
      @tag="onBulkTag"
      @archive="onBulkArchive"
      @create-campaign="openCampaignModal(selected)"
      @cancel="selected = []"
    />

    <CrmCampaignBulkActionBar
      v-else-if="canCreateCampaign && selectedIds.length > 0"
      :selected-ids="selectedIds"
      :entity-label="t('crm.leads.index.entityLabel')"
      @create-campaign="openCampaignModal(selected)"
      @cancel="selected = []"
    />

    <CrmConfirmDeleteModal
      v-model:open="open"
      :name="target?.name || ''"
      restorable
      @confirm="confirmDelete"
    />

    <CrmCreateCampaignModal
      v-model:open="createCampaignOpen"
      :targets="campaignTargets"
      :default-type="CAMPAIGN_DEFAULT_TYPE.lead"
      @submit="onSubmitCampaign"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES, SALES_PIPELINE_ROLES, TASK_ROLES } from '~/constants/roles'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

const { t } = useI18n()

useHead({ title: t('crm.leads.index.pageTitle') })

const { dateFormat, toBadge } = useFormatter()
const { success, error } = useNotify()
const { notifyDeletedWithUndo } = useUndoDelete()
const { companyLabelById } = useCompanyName()
const { notifyApiError } = useApiErrorNotifier()
const { hasRole } = useRole()
const leadsStore = useLeadsStore()
const teamMembersStore = useTeamMembersStore()
const teamMemberFilterOptions = useTeamMemberFilterOptions()
const leadSourcesStore = useLeadSourcesStore()
const companiesStore = useCompaniesStore()
const dealsStore = useDealsStore()
const { stageBadgeColor } = useDealStageColor()

// Icons give the two tabs a distinct at-a-glance identity (a person still
// being worked vs. one that already became a Deal) beyond just label text:
// TabsItem (not Select) since UTabs supports icon/slot fields Select doesn't.
// computed (not a plain const), matching `columns` below and the other
// t()-derived UTabs items in the app (pages/crm/projects/index.vue's
// tabItems, pages/index.vue's dashboardTabItems): a plain const would
// freeze these labels in whichever locale was active at setup instead of
// updating live when SwitchLang changes it.
const LEAD_SCOPE_TABS = computed(() => [
  { label: t('crm.leads.index.scopeActive'), value: 'active', icon: 'material-symbols:person-search-outline' },
  { label: t('crm.leads.index.scopeConverted'), value: 'converted', icon: 'material-symbols:handshake-outline' },
])

// Bulk reassign/tag/archive endpoints are Admin/Sales Manager only on the backend.
const canBulkManage = computed(() => hasRole(...MANAGER_ROLES))
// Campaigns (FR-CRM-112) have no backend role gate; same TASK_ROLES set as
// the Campaigns/Tasks nav entries, not MANAGER_ROLES.
const canCreateCampaign = computed(() => hasRole(...TASK_ROLES))
// PATCH /leads/:id/status is SALES_PIPELINE_ROLES on the backend, same as
// the detail page's Save; a Sales Rep changing another rep's Lead gets the
// API's 403, said in CrmLeadStatusSelect's toast.
const canManageLead = computed(() => hasRole(...SALES_PIPELINE_ROLES))
const isAdmin = computed(() => hasRole('Admin'))

// Lead statuses are Admin-configurable (useLeadStagesStore).
const leadStagesStore = useLeadStagesStore()
const statusPillOptions = computed(() => [{ label: t('crm.leads.index.allStatus'), value: 'all' }, ...leadStagesStore.activeOptions])

// Query-synced (not a plain ref) so a search/filter set by hand survives a
// back-button return to this list: see useQuerySyncedRef's own doc comment.
const search = useQuerySyncedRef('search', '', 400)
const scopeFilter = useQuerySyncedRef('scope', 'active')
const statusFilter = useQuerySyncedRef('status')
const sourceFilter = useQuerySyncedRef('source')
const assigneeFilter = useQuerySyncedRef('assigned_to')
// Leads linked to one ad campaign (the Ad performance report's numbers).
const adCampaignFilter = useQuerySyncedRef('ad_campaign_id')
const adCampaignsStore = useAdCampaignsStore()
const adCampaignFilterOptions = computed<Select[]>(() => [
  { label: t('crm.adCampaigns.filterAll'), value: 'all' },
  ...adCampaignsStore.options.map(option => ({ ...option, value: String(option.value) })),
])

// Source/assignee collapse behind "More filters" below md (CrmMoreFilters);
// search + the status pill stay visible. Active/Converted is a view switch,
// not a filter, so neither counts nor gets reset by Clear filters.
const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, activeCount: activeFilterCount, clear: clearFilters } = useListFilters({
  search,
  filters: [
    { ref: statusFilter, enabled: () => scopeFilter.value === 'active' },
    { ref: sourceFilter, secondary: true },
    { ref: assigneeFilter, secondary: true },
    { ref: adCampaignFilter, secondary: true },
  ],
})
// The filter bar can be hidden for more table room (remembered per viewer).
const { open: filtersOpen, toggle: toggleFilters } = useFilterBarVisibility('leads')

// Maps a TableData column field to the `sort` query param the backend
// understands (see GET /leads: created_at/name/score plain columns, company_name
// a join-based special case since Lead.company_id replaced the free-text
// column it used to be; same join pattern as Deal/Contact's own
// company_name sort).
const SORT_FIELD_MAP: Record<string, string> = { createdDate: 'created_at', companyName: 'company_name', classificationBadge: 'score', statusBadge: 'status' }

// In the URL (`?sort=`), so a refresh or a back-button return keeps it.
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  // The status pill is only shown (and only meaningful) on the Active
  // scope, see the template, so ignore it once scoped to Converted rather
  // than mutating statusFilter itself to keep the two in sync.
  status: scopeFilter.value === 'active' && statusFilter.value !== 'all' ? statusFilter.value : undefined,
  source: sourceFilter.value !== 'all' ? sourceFilter.value : undefined,
  assigned_to: assigneeFilter.value !== 'all' ? assigneeFilter.value : undefined,
  ad_campaign_id: adCampaignFilter.value !== 'all' ? adCampaignFilter.value : undefined,
  exclude_converted: scopeFilter.value === 'active' ? true : undefined,
  only_converted: scopeFilter.value === 'converted' ? true : undefined,
  // No column picked: group by status (the configured status order, newest
  // first within each); the list's default order.
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : 'status',
})

const {
  rows,
  total,
  totalPage,
  page,
  perPage,
  loading,
  fetch,
  refetchFromStart,
  refetchDebounced,
  onChangePage,
  onChangePerPage,
} = useServerListPage<Lead>((params) => {
  // The pill counts follow every list fetch: filter changes (debounced
  // with the search like the list), deletes and archives alike.
  fetchStatusCounts()
  return leadsStore.fetchList(params)
}, buildParams, 10, { syncQuery: true })

onMounted(() => {
  fetch()
  leadStagesStore.ensureLoaded()
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
  // The ad campaign filter's options; Operation (no access) just has none.
  adCampaignsStore.ensureLoaded().catch(() => {})
  // Resolves each row's company_id to a display name below (companyName).
  // Only seeds the cache: a Lead whose Company falls outside this capped
  // 200-newest snapshot (or was created after this ran) still needs the
  // per-row fetchOne fallback below; see that watcher's own comment.
  if (companiesStore.items.length === 0) companiesStore.fetchAll().catch(notifyApiError)
})

// The `fetchAll` seed above is a capped, point-in-time snapshot (see its own
// doc in stores/companies.ts); it can miss a Lead's Company outright (past
// the 200-newest cutoff) or simply run before that Company existed. Without
// this, nameById renders "-" for any such Lead even though company_id is
// correctly set; same class of bug already fixed for Contacts' own Company
// column (pages/crm/contacts/index.vue). company_id is nullable here (unlike
// Contact's), so skip rows with no Company at all rather than fetchOne(null).
//
// The linked Deal (for the Converted tab's outcome caption below) needs the
// exact same fallback-fetch shape, so it's resolved in this same pass rather
// than a second watcher re-walking the same rows; one id-set build per
// store instead of an O(rows × store size) `.some()` scan per row.
watch(rows, (visibleLeads) => {
  const knownCompanyIds = new Set(companiesStore.items.map(c => c.id))
  const knownDealIds = new Set(dealsStore.items.map(d => d.id))
  for (const lead of visibleLeads) {
    if (lead.company_id && !knownCompanyIds.has(lead.company_id)) {
      companiesStore.fetchOne(lead.company_id).catch(notifyApiError)
    }
    if (lead.converted_deal_id && !knownDealIds.has(lead.converted_deal_id)) {
      dealsStore.fetchOne(lead.converted_deal_id).catch(notifyApiError)
    }
  }
})

watch(search, () => refetchDebounced())
watch([scopeFilter, statusFilter, sourceFilter, assigneeFilter, adCampaignFilter], () => refetchFromStart())

// Status-pill counts (GET /leads/status-counts) under the list's filters,
// `null` until loaded or on the Converted tab (no pills there). A newer
// request supersedes one still in flight; a failure just hides the counts,
// since the list's own fetch reports errors.
const statusCounts = ref<Record<string, number> | null>(null)
let statusCountsRequest = 0
const fetchStatusCounts = async () => {
  const request = ++statusCountsRequest
  if (scopeFilter.value !== 'active') {
    statusCounts.value = null
    return
  }
  try {
    const counts = await leadsStore.fetchStatusCounts({ ...buildParams(), status: undefined, sort: undefined })
    if (request === statusCountsRequest) statusCounts.value = counts
  } catch {
    if (request === statusCountsRequest) statusCounts.value = null
  }
}
// 'all' is the total; a status with no Leads is absent from the response.
const statusCountOf = (value: string) => {
  const counts = statusCounts.value ?? {}
  if (value === 'all') return Object.values(counts).reduce((sum: number, n) => sum + (n ?? 0), 0)
  return counts[value] ?? 0
}

// Swapped in place rather than refetched, so a row that no longer matches
// the status filter doesn't vanish from under the pointer; the next fetch
// drops it.
const onStatusUpdated = (updated: Lead) => {
  rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
  fetchStatusCounts()
}

// Selection is scoped to the currently visible page: a page/filter/sort
// change invalidates whatever was selected before it.
watch([page, () => buildParams()], () => { selected.value = [] })

// Hides the Classification column while Lead Scoring is unused.
const { showScore: showScoreColumn } = useLeadScoreVisibility(() => rows.value)

const displayRows = computed(() => {
  const dealsById = new Map(dealsStore.items.map(deal => [deal.id, deal]))
  return rows.value.map(lead => ({
    ...lead,
    statusBadge: dealOutcomeBadge(lead, dealsById),
    classificationBadge: classificationBadge(lead),
    createdDate: dateFormat(lead.created_at.toISOString()),
    assignedToName: teamMembersStore.nameById(lead.assigned_to),
    companyName: companyLabelById(lead.company_id),
  }))
})

// Lead Scoring (FR-CRM-006/007): this column's header ("Score") previously
// showed only the MQL/SQL classification badge, never the numeric score
// itself (already computed/fetched on every Lead row, just never rendered
// anywhere in the UI); the badge title now leads with the number so the column
// lives up to its name; a 'none' Lead shows the bare score (neutral badge)
// instead of "-", since there's always a real number to show, just one that
// hasn't crossed the MQL threshold yet.
// Same chip as the Deals board's Lead cards: the band's temperature icon and
// name in its colour (useLeadScoreBadge), the number quieter after it, ★ for a
// manual Sales Ready mark. A Lead with no band yet shows the gauge + number.
const scoreBadge = useLeadScoreBadge()
const classificationBadge = (lead: Lead) => {
  const badge = scoreBadge(lead)
  return {
    ...toBadge(badge.name, badge.color),
    badgeIcon: badge.icon,
    detail: lead.sales_ready ? `${badge.score} ★` : String(badge.score),
    hint: t('leadScoring.scoreOutOf', { score: badge.score }),
  }
}

const { leadStatusColor } = useLeadStatusColor()

// The Lead's own status badge always stays as-is (frozen at conversion per
// FR-CRM-004/020: a converted Lead's status is never rewritten). A second,
// visually subordinate caption line surfaces the linked Deal's own live
// stage instead of conflating the two, reusing the exact same
// stageBadgeColor already used by the Deal detail header/DealsTable/Kanban.
const dealOutcomeBadge = (lead: Lead, dealsById: Map<number, Deal>) => {
  const badge = toBadge(lead.status, leadStatusColor(lead.status))
  if (!lead.converted_deal_id) return badge
  const deal = dealsById.get(lead.converted_deal_id)
  if (!deal) return badge
  return {
    ...badge,
    caption: t('crm.leads.index.dealOutcomeCaption', { stage: deal.stage }),
    captionColor: stageBadgeColor(deal.stage),
  }
}

const { isSelectMode, selected, selectedIds, toggleSelectMode } = useBulkSelection<Lead>()

// Header buttons (CrmHeaderActions: inline from md, Add + a ⋮ menu on phones).
const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'scoring-guide', label: t('crm.leads.index.scoringGuide'), icon: 'material-symbols:menu-book-outline', to: '/crm/lead-scoring', variant: 'ghost', dataCy: 'leads-scoring-guide-link' },
  ...(canBulkManage.value || canCreateCampaign.value
    ? [{
        key: 'select',
        label: isSelectMode.value ? t('crm.components.tableSelect.cancelSelect') : t('crm.components.tableSelect.selectRows'),
        menuIcon: isSelectMode.value ? 'material-symbols:close' : 'material-symbols:checklist',
        disabled: !isSelectMode.value && displayRows.value.length === 0,
        onSelect: toggleSelectMode,
      }]
    : []),
  { key: 'add', label: t('crm.leads.index.addLead'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, onSelect: () => navigateTo('/crm/leads/create') },
])

const columns = computed<TableDataColumn[]>(() => [
  ...(isSelectMode.value ? [{ label: '', align: 'left', field: 'select', type: TABLE_CARD_TYPE.SELECTED }] : []),
  { label: t('crm.leads.index.columns.name'), align: 'left', field: 'name', isSort: true, mobile: 'title', mobileTo: row => `/crm/leads/${row.id}` },
  { label: t('crm.leads.index.columns.company'), align: 'left', field: 'companyName', isSort: true, width: 180, mobile: 'subtitle' },
  { label: t('crm.leads.index.columns.source'), align: 'left', field: 'source', width: 140, mobile: 'subtitle' },
  { label: t('crm.leads.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, isSort: true, width: 140, mobile: 'chip' },
  ...(showScoreColumn.value
    ? [{
        label: t('crm.leads.index.columns.classification'),
        align: 'left' as const,
        field: 'classificationBadge',
        type: TABLE_CARD_TYPE.STATUS,
        isSort: true,
        tooltip: t('crm.leads.index.columns.classificationTooltip'),
        width: 160,
        mobile: 'chip' as const,
      }]
    : []),
  { label: t('crm.leads.index.columns.assignedTo'), align: 'left', field: 'assignedToName', width: 160, mobile: 'meta' },
  { label: t('crm.leads.index.columns.created'), align: 'left', field: 'createdDate', isSort: true, width: 130, mobile: 'meta' },
  {
    label: t('crm.leads.index.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('crm.leads.index.actions.viewDetail'), emitName: 'viewDetail', isBorderBottom: false },
      ...rowQuickActions.value,
      { label: t('crm.leads.index.actions.convert'), emitName: 'convert', isBorderBottom: false, hideIf: row => !!row.converted_deal_id },
      { label: t('crm.leads.index.actions.viewDeal'), emitName: 'viewDeal', isBorderBottom: false, hideIf: row => !row.converted_deal_id },
      { label: t('crm.leads.index.actions.addToCampaign'), emitName: 'addToCampaign', isBorderBottom: true },
      { label: t('crm.leads.index.actions.delete'), emitName: 'delete', isBorderBottom: false },
    ],
  },
])

const onViewDetail = (row: Lead) => {
  navigateTo(`/crm/leads/${row.id}`)
}

const { rowQuickActions, onLogActivity, onAddTask } = useRowQuickActions('lead')

const onConvert = (row: Lead) => {
  navigateTo(`/crm/deals/create?lead_id=${row.id}`)
}

const onViewDeal = (row: Lead) => {
  navigateTo(`/crm/deals/${row.converted_deal_id}`)
}

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Lead>()

const confirmDelete = async () => {
  if (target.value) {
    try {
      const { id, name } = target.value
      await leadsStore.remove(id)
      notifyDeletedWithUndo({ id, name, restore: restoreId => leadsStore.restore(restoreId), onRestored: () => fetch() })
      await fetch()
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDelete()
}

const onBulkReassign = async (assignedTo: number | null) => {
  try {
    await leadsStore.bulkReassign(selectedIds.value, assignedTo)
    success(t('crm.components.bulkActionBar.reassignSuccess', { count: selectedIds.value.length, entity: t('crm.leads.index.entityLabel') }))
    selected.value = []
    await fetch()
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

const onBulkTag = async ({ tags, mode }: { tags: string[], mode: 'add' | 'set' }) => {
  try {
    await leadsStore.bulkTag(selectedIds.value, tags, mode)
    success(t('crm.components.bulkActionBar.tagSuccess', { count: selectedIds.value.length, entity: t('crm.leads.index.entityLabel') }))
    selected.value = []
    await fetch()
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

const { notifyArchivedWithUndo } = useBulkArchiveUndo()

const onBulkArchive = async () => {
  const ids = [...selectedIds.value]
  try {
    await leadsStore.bulkArchive(ids)
    // Notify right after the archive itself succeeds (matching
    // onBulkReassign/onBulkTag above) rather than after the refetch below,
    // so a refetch failure can't misreport an already-successful archive as
    // a generic error with no success/undo feedback.
    selected.value = []
    notifyArchivedWithUndo({ ids, entity: t('crm.leads.index.entityLabel'), restore: leadsStore.restore, refetch: fetch })
    await fetch()
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

const { createCampaignOpen, campaignTargets, openCampaignModal: openCampaignModalFor, onSubmitCampaign } = useCampaignTargeting(
  { create: 'crm.leads.index.campaignCreateSuccess', add: 'crm.leads.index.campaignAddSuccess' },
  () => { selected.value = [] },
)
const openCampaignModal = (leads: Lead[]) => openCampaignModalFor(leads.map(lead => ({ type: 'lead', id: lead.id, name: lead.name, opted_out: lead.marketing_consent === false })))
</script>
