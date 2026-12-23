<template>
  <CrmListPage
    page-key="prospects"
    :title="t('crm.prospects.index.heading')"
    :description="t('crm.prospects.index.description')"
    :actions="headerActions"
    :can-access="canAccess"
  >
    <template #header-leading>
      <!-- View switcher: shared component; see CrmViewModeToggle. -->
      <CrmViewModeToggle v-model="viewMode" :kanban-label="t('crm.prospects.index.viewKanban')" :list-label="t('crm.prospects.index.viewList')" />
    </template>

    <!-- No hideable filter bar (#filters) here. One row so the board gets
    the screen: search stays inline, and status/source/assignee (plus the conversion note and the Admin's stage
    settings shortcut) live in the Filters dialog. -->
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <div class="min-w-48 flex-1">
        <InputText v-model="search" icon="material-symbols:search" :placeholder="t('crm.prospects.index.searchPlaceholder')" :aria-label="t('crm.prospects.index.searchPlaceholder')" name="search" />
      </div>
      <UButton
        color="neutral"
        :variant="filterCount ? 'soft' : 'outline'"
        icon="material-symbols:filter-list"
        :label="t('crm.prospects.index.filters')"
        data-cy="prospects-filters-toggle"
        @click="() => { filtersOpen = true }"
      >
        <template v-if="filterCount" #trailing>
          <UBadge size="sm" color="primary" variant="solid" :label="String(filterCount)" data-cy="prospects-filters-count" />
        </template>
      </UButton>
      <UButton
        v-if="hasActiveFilters"
        color="neutral"
        variant="link"
        icon="material-symbols:filter-alt-off-outline"
        :label="t('crm.prospects.index.clearFilters')"
        @click="clearFilters"
      />
    </div>

    <UModal v-model:open="filtersOpen" :title="t('crm.prospects.index.filters')" :description="t('crm.prospects.index.filtersDescription')">
      <template #body>
        <div class="flex flex-col gap-4" data-cy="prospects-filters">
          <div class="flex flex-col gap-1.5">
            <span class="text-sm">{{ t('crm.prospects.index.statusLabel') }}</span>
            <CrmStatusPill v-model="statusFilter" class="flex-wrap" :options="[{ label: t('crm.prospects.index.allStatus'), value: 'all' }, ...prospectStagesStore.activeOptions]" />
          </div>
          <InputSelect v-model="sourceFilter" :options="[{ label: t('crm.prospects.index.allSources'), value: 'all' }, ...leadSourcesStore.optionsWith(sourceFilter === 'all' ? null : sourceFilter)]" :label="t('crm.prospects.index.sourceLabel')" :placeholder="t('crm.prospects.index.sourcePlaceholder')" name="sourceFilter" />
          <InputSelect v-model="assigneeFilter" :options="teamMemberFilterOptions" :label="t('crm.prospects.index.assigneeLabel')" :placeholder="t('crm.prospects.index.assigneePlaceholder')" name="assigneeFilter" />
          <UAlert
            color="info"
            variant="subtle"
            icon="material-symbols:info-outline"
            :description="t('crm.prospects.index.convertInfoBody')"
            :ui="{ root: 'p-2', icon: 'size-4', description: 'text-xs text-(--color-black)' }"
          />
          <AdminPipelineConfigShortcut v-if="hasRole('Admin')" class="self-start" tab="prospects" :tooltip="t('crm.prospects.index.manageStages')" />
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-3">
          <ButtonPrimary v-if="hasActiveFilters" :label="t('crm.prospects.index.clearFilters')" cancel @click="clearFilters" />
          <ButtonPrimary :label="t('crm.prospects.index.filtersDone')" data-cy="prospects-filters-done" @click="filtersOpen = false" />
        </div>
      </template>
    </UModal>

    <CrmPipelineBoard
      v-if="viewMode === 'kanban'"
      entity="prospect"
      :columns="boardColumns"
      :items="pipelineItems"
      :column-counts="{ [CONVERTED]: convertedCount }"
      :locked-columns="[CONVERTED]"
      allow-quick-add
      @move="onMove"
      @select="onSelect"
      @add-in-column="onAddInColumn"
    >
      <template #card="{ item }">
        <div>
          <!-- Same layout as the Deals board's Lead cards: the name gets the
               full width (Thai full names run long), chips wrap underneath.
               No status chip: the lane already says it. -->
          <p class="line-clamp-2 text-sm font-medium break-words">{{ item.name }}</p>
          <p v-if="companyCardLine(item.company_id)" class="mt-1 truncate text-xs text-(--color-gray)">{{ companyCardLine(item.company_id) }}</p>
          <div v-if="item.source || item.business_unit_item" class="mt-2 flex flex-wrap items-center gap-1.5">
            <UBadge
              v-if="item.source"
              size="sm"
              color="neutral"
              variant="subtle"
              icon="material-symbols:campaign-outline"
              class="max-w-full rounded-full"
              :title="`${t('crm.prospects.index.sourceLabel')}: ${item.source}`"
            >
              <span class="truncate">{{ item.source }}</span>
            </UBadge>
            <UBadge
              v-if="item.business_unit_item"
              size="sm"
              color="info"
              variant="subtle"
              icon="material-symbols:category-outline"
              class="max-w-full rounded-full"
              :title="item.business_unit_item"
            >
              <span class="truncate">{{ item.business_unit_item }}</span>
            </UBadge>
          </div>
        </div>
        <!-- Open cards: how long it has sat in this stage, with the same
             stale chip and per-stage threshold as the Overview Pipeline. Not
             on Converted or Disqualified cards (closed lanes). -->
        <div v-if="isOpenProspect(item)" class="mt-2 flex flex-wrap items-center gap-1">
          <CrmStageAgeChip
            :stage="item.status"
            :entered-at="item.stage_entered_at"
            :created-at="item.created_at"
            :stale-days="prospectStagesStore.byName(item.status)?.stale_days"
            size="sm"
          />
        </div>
        <!-- When it converted (stage_entered_at, restamped by Convert), so the
             newest hand-offs are easy to spot; the full date on hover. -->
        <p
          v-if="item.converted_lead_id && convertedAt(item)"
          class="mt-2 flex items-center gap-1 text-xs text-(--color-success-text)"
          :title="dateFormat(convertedAt(item)!)"
          data-cy="prospect-card-converted-at"
        >
          <UIcon name="material-symbols:check-circle-outline" class="size-3.5 shrink-0" aria-hidden="true" />
          {{ convertedAgo(convertedAt(item)!) }}
        </p>
        <div class="mt-2 flex items-center gap-1.5 border-t border-(--color-light-gray-2) pt-2">
          <UIcon name="material-symbols:person" class="size-3.5 shrink-0 text-(--color-gray)" />
          <p class="min-w-0 flex-1 truncate text-xs text-(--color-gray)">{{ teamMembersStore.nameById(item.assigned_to) }}</p>
          <!-- A converted card opens its Lead, where the work went on. -->
          <span v-if="item.converted_lead_id" class="flex shrink-0 items-center gap-0.5 text-xs text-(--color-success-text)" data-cy="prospect-card-open-lead">
            {{ t('crm.prospects.index.openLead') }}
            <UIcon name="material-symbols:arrow-forward" class="size-3.5" />
          </span>
        </div>
      </template>
      <template #column-footer="{ column }">
        <!-- The Converted lane holds the latest few; the rest are in the list. -->
        <div v-if="column.value === CONVERTED && convertedTotal > convertedProspects.length" class="flex flex-col items-center gap-0.5 py-1 text-xs text-(--color-gray)" data-cy="prospects-converted-more">
          {{ t('crm.prospects.index.convertedShowing', { shown: convertedProspects.length, total: convertedTotal }) }}
          <NuxtLink :to="{ query: { view: 'list', status: CONVERTED } }" class="text-(--color-primary) underline">{{ t('crm.prospects.index.convertedViewAll') }}</NuxtLink>
        </div>
      </template>
    </CrmPipelineBoard>

    <template v-else>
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
        :empty-title="t('crm.prospects.index.emptyTitle')"
        :empty-description="t('crm.prospects.index.emptyDescription')"
        empty-icon="material-symbols:person-add-outline"
        :empty-action-label="t('crm.prospects.index.addProspect')"
        empty-action-to="/crm/prospects/create"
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
        @view-lead="onViewLead"
        @delete="requestDelete"
      >
        <template #cell-companyName="{ row }">
          <CrmCompanyLabel :company-id="Number(row.company_id) || null" />
        </template>
      </TableData>

      <CrmBulkActionBar
        v-if="selectedIds.length > 0"
        :selected-ids="selectedIds"
        :entity-label="t('crm.prospects.index.entityLabel')"
        @reassign="onBulkReassign"
        @tag="onBulkTag"
        @archive="onBulkArchive"
        @cancel="selected = []"
      />
    </template>

    <template #modals>
      <CrmConfirmDeleteModal
        v-model:open="open"
        :name="target?.name || ''"
        restorable
        @confirm="confirmDelete"
      />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES, PROSPECT_ROLES } from '~/constants/roles'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { matchesAssigneeFilter, PROSPECT_CONVERTED_STATUS } from '~/constants/mockData'

const { t } = useI18n()

useHead({ title: t('crm.prospects.index.pageTitle') })

const { dateFormat, toBadge } = useFormatter()
const { success, error, warning } = useNotify()
const { notifyDeletedWithUndo } = useUndoDelete()
const { companyLabelById, companyCardLine } = useCompanyName()
const { notifyApiError } = useApiErrorNotifier()
const { hasRole } = useRole()
// Matches the backend's RequireRoles(Admin, Marketing, Sales Manager) gate on
// /prospects*: a Sales Rep/Operation user reaching this URL directly (nav
// hides the link, but nothing else blocks it) gets an explicit "no access"
// state instead of a page whose fetches silently 403.
const { canAccess, guardMounted } = usePageAccess(...PROSPECT_ROLES)
const prospectsStore = useProspectsStore()
const leadsStore = useLeadsStore()
const teamMembersStore = useTeamMembersStore()
const teamMemberFilterOptions = useTeamMemberFilterOptions()
const leadSourcesStore = useLeadSourcesStore()
const prospectStagesStore = useProspectStagesStore()
// Still being worked: not converted, not in the Disqualified stage.
const isOpenProspect = (prospect: Prospect) => !prospect.converted_lead_id && prospect.status !== prospectStagesStore.disqualifiedStageName
const companiesStore = useCompaniesStore()
const { statusBadgeColor } = useProspectStageColor()

// Bulk reassign/tag/archive endpoints are Admin/Sales Manager only on the
// backend, same as Leads': Marketing itself has no bulk access.
const canBulkManage = computed(() => hasRole(...MANAGER_ROLES))

// URL-synced (useQuerySyncedRef): the Marketing dashboard tab's status/source
// breakdown rows deep-link here via these same query params, and a
// filter/search/view picked by hand is written back so refresh and
// back/forward restore it too.
const search = useQuerySyncedRef('search', '', 400)
const statusFilter = useQuerySyncedRef('status')
const sourceFilter = useQuerySyncedRef('source')
const assigneeFilter = useQuerySyncedRef('assigned_to')

// Status/source/assignee sit in the Filters dialog; its button shows how
// many are set.
const filtersOpen = ref(false)
const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [
    { ref: statusFilter },
    { ref: sourceFilter, secondary: true },
    { ref: assigneeFilter, secondary: true },
  ],
})

// Status/source/assignee filters are visible and functional in both views
// now (CrmStatusPill above used to be List-only): pipelineItems below is
// already derived from the same filteredProspects the List view uses, so
// Kanban has always technically respected these filters, it just had no
// visible controls to set them while filters were List-only. A deep link no
// longer needs to force List view to make its filter visible; it stays on
// Kanban, Marketing's primary view, with the filter already applied.
const filterCount = computed(() => (statusFilter.value && statusFilter.value !== 'all' ? 1 : 0) + secondaryFilterCount.value)
const viewMode = useQuerySyncedRef<'kanban' | 'list'>('view', 'kanban', 0, ['kanban', 'list'])

// ── Kanban ─────────────────────────────────────────────────────────────
// Prospect volume doesn't warrant Deals' per-stage server-paginated bucket
// machinery: a single fetchAll (capped 200, newest-first, same as Lead
// cards on the Deals board) is enough; Prospect.status IS the column value
// directly, no lane-mapping needed (unlike Lead's leadLane() on that board).

// ── Converted lane ──
// A converted Potential Customer leaves its stage for good (its status
// becomes the reserved "Converted"), which used to make it vanish from the
// board. The last lane shows the latest ones, read-only: nothing is dragged
// in or out (conversion happens through Convert), and a card opens its Lead.
const CONVERTED = PROSPECT_CONVERTED_STATUS
const CONVERTED_LANE_LIMIT = 50
const convertedProspects = ref<Prospect[]>([])
const convertedTotal = ref(0)
const loadConverted = () => prospectsStore.fetchConverted(CONVERTED_LANE_LIMIT)
  .then(({ items, total }) => {
    convertedProspects.value = items
    convertedTotal.value = total
  })
  .catch(notifyApiError)

// A converted card's "Converted today / yesterday / N days ago", counted in
// local calendar days.
const convertedAt = (prospect: Prospect) => prospect.stage_entered_at ?? null
const convertedAgo = (date: Date | string) => {
  const day = new Date(date)
  day.setHours(0, 0, 0, 0)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.max(0, Math.round((today.getTime() - day.getTime()) / 86400000))
  return t('crm.prospects.index.convertedAgo', { count: days }, days)
}
const boardColumns = computed(() => [
  ...prospectStagesStore.activeOptions,
  { label: t('crm.prospects.index.convertedLane'), value: CONVERTED },
])

// Most recently converted first (stage_entered_at is when it became Converted).
const filteredConverted = computed(() => convertedProspects.value
  .filter(prospect => !!prospect.converted_lead_id && matchesBoardFilters(prospect))
  .sort((a, b) => new Date(b.stage_entered_at ?? b.created_at).getTime() - new Date(a.stage_entered_at ?? a.created_at).getTime()))
// The server's total unless a board filter narrows the lane down.
const boardFiltered = computed(() => !!search.value || sourceFilter.value !== 'all' || assigneeFilter.value !== 'all')
const convertedCount = computed(() => (boardFiltered.value ? filteredConverted.value.length : convertedTotal.value))

guardMounted(() => {
  prospectsStore.fetchAll({ exclude_converted: true }).catch(notifyApiError)
  loadConverted()
  if (companiesStore.items.length === 0) companiesStore.fetchAll().catch(notifyApiError)
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
  if (prospectStagesStore.items.length === 0) prospectStagesStore.fetchAll().catch(notifyApiError)
})

// The board's search/source/assignee filters (its status filter is the lanes).
const matchesBoardFilters = (prospect: Prospect) => {
  const term = search.value.toLowerCase()
  const matchSearch = !term
    || prospect.name.toLowerCase().includes(term)
    || companiesStore.nameById(prospect.company_id).toLowerCase().includes(term)
  const matchSource = sourceFilter.value === 'all' || prospect.source === sourceFilter.value
  return matchSearch && matchSource && matchesAssigneeFilter(prospect.assigned_to, assigneeFilter.value)
}
const filteredProspects = computed(() => prospectsStore.items.filter(matchesBoardFilters))

const pipelineItems = computed(() => [
  ...filteredProspects.value.map(prospect => ({ ...prospect, _type: 'prospect' as const, _lane: prospect.status })),
  ...filteredConverted.value.map((prospect, index) => ({ ...prospect, _type: 'prospect' as const, _lane: CONVERTED, position: index })),
])

// companiesStore.fetchAll() above is a capped, point-in-time snapshot; it
// can miss a Prospect's Company outright, same class of gap fixed on every
// other list/board page. Prospect.company_id is nullable, so skip items with
// none rather than fetchOne(null).
watch(pipelineItems, (items) => {
  for (const item of items) {
    if (item.company_id && !companiesStore.items.some(c => c.id === item.company_id)) {
      companiesStore.fetchOne(item.company_id).catch(notifyApiError)
    }
  }
})

const onMove = async (item: Prospect & { _type: 'prospect' }, newStatus: string, position?: number) => {
  const statusChanged = item.status !== newStatus
  if (!statusChanged && position === undefined) return
  // The card moves now and goes back if the API refuses.
  const putBack = prospectsStore.previewStatus(item.id, newStatus, position)
  try {
    // PATCH /prospects/:id/status only ever touches status/position, unlike
    // the full-record PUT /prospects/:id; no risk of blanking the rest of
    // the record on a drag-move (see prospectsStore.updateStatus's own doc).
    await prospectsStore.updateStatus(item.id, newStatus, position)
    // A same-status drop is just a within-lane reorder: skip the "moved to
    // X" toast (misleading when nothing moved between columns).
    if (statusChanged) success(t('crm.prospects.index.prospectStatusUpdated', { status: newStatus }))
  } catch (err) {
    putBack()
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

const onSelect = (item: Prospect & { _type: 'prospect' }) => {
  navigateTo(item.converted_lead_id ? `/crm/leads/${item.converted_lead_id}` : `/crm/prospects/${item.id}`)
}

// Clicking a lane's own blank space (below its cards, or its empty state)
// jumps to Create with that lane's status pre-selected: see
// pages/crm/prospects/create.vue reading `?status=` off the route query.
const onAddInColumn = (status: string) => {
  navigateTo({ path: '/crm/prospects/create', query: { status } })
}

// ── List ───────────────────────────────────────────────────────────────

const SORT_FIELD_MAP: Record<string, string> = { createdDate: 'created_at', companyName: 'company_name' }

// In the URL (`?sort=`), so a refresh or a back-button return keeps it.
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => { if (viewMode.value === 'list') refetchFromStart() })

const buildParams = () => ({
  search: search.value || undefined,
  status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
  source: sourceFilter.value !== 'all' ? sourceFilter.value : undefined,
  assigned_to: assigneeFilter.value !== 'all' ? assigneeFilter.value : undefined,
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : undefined,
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
} = useServerListPage<Prospect>(params => prospectsStore.fetchList(params), buildParams, 10, { syncQuery: true })

// Load the table when the page opens already in list view (`?view=list`, e.g.
// Back from a Potential Customer's detail page), not only on a switch to it:
// the watch below never fires when the view doesn't change, which left the
// table empty until a refresh.
guardMounted(() => {
  if (viewMode.value === 'list' && rows.value.length === 0) fetch()
})
watch(viewMode, (mode) => {
  if (mode === 'list' && rows.value.length === 0) fetch()
})

watch(rows, (visibleProspects) => {
  for (const prospect of visibleProspects) {
    if (prospect.company_id && !companiesStore.items.some(c => c.id === prospect.company_id)) {
      companiesStore.fetchOne(prospect.company_id).catch(notifyApiError)
    }
  }
})

watch(search, () => { if (viewMode.value === 'list') refetchDebounced() })
watch([statusFilter, sourceFilter, assigneeFilter], () => { if (viewMode.value === 'list') refetchFromStart() })
watch([page, () => buildParams()], () => { selected.value = [] })

const displayRows = computed(() => rows.value.map(prospect => ({
  ...prospect,
  statusBadge: toBadge(prospect.status, statusBadgeColor(prospect.status)),
  createdDate: dateFormat(prospect.created_at.toISOString()),
  assignedToName: teamMembersStore.nameOrBlank(prospect.assigned_to),
  companyName: companyLabelById(prospect.company_id),
})))

const { isSelectMode, selected, selectedIds, toggleSelectMode } = useBulkSelection<Prospect>()

// Header buttons (CrmHeaderActions: inline from md, Add + a ⋮ menu on phones).
const headerActions = computed<CrmHeaderAction[]>(() => [
  ...(canBulkManage.value && viewMode.value === 'list'
    ? [{
        key: 'select',
        label: isSelectMode.value ? t('crm.components.tableSelect.cancelSelect') : t('crm.components.tableSelect.selectRows'),
        menuIcon: isSelectMode.value ? 'material-symbols:close' : 'material-symbols:checklist',
        disabled: !isSelectMode.value && rows.value.length === 0,
        onSelect: toggleSelectMode,
      }]
    : []),
  { key: 'report', label: t('crm.prospects.index.viewReport'), icon: 'material-symbols:query-stats', onSelect: () => navigateTo('/crm/reports/prospect-source') },
  { key: 'add', label: t('crm.prospects.index.addProspect'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, onSelect: () => navigateTo('/crm/prospects/create') },
])

const columns = computed<TableDataColumn[]>(() => [
  ...(isSelectMode.value ? [{ label: '', align: 'left', field: 'select', type: TABLE_CARD_TYPE.SELECTED }] : []),
  { label: t('crm.prospects.index.columns.name'), align: 'left', field: 'name', isSort: true, mobile: 'title', to: row => `/crm/prospects/${row.id}` },
  { label: t('crm.prospects.index.columns.company'), align: 'left', field: 'companyName', isSort: true, width: 180, mobile: 'subtitle' },
  { label: t('crm.prospects.index.columns.source'), align: 'left', field: 'source', mobile: 'subtitle' },
  { label: t('crm.prospects.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 140, mobile: 'chip' },
  { label: t('crm.prospects.index.columns.assignedTo'), align: 'left', field: 'assignedToName', mobile: 'meta', emptyText: t('crm.components.recordDetail.unassigned') },
  { label: t('crm.prospects.index.columns.created'), align: 'left', field: 'createdDate', fit: true, isSort: true, width: 130, mobile: 'meta' },
  {
    label: t('crm.prospects.index.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('crm.prospects.index.actions.viewDetail'), emitName: 'viewDetail', isBorderBottom: false },
      ...rowQuickActions.value,
      { label: t('crm.prospects.index.actions.convert'), emitName: 'convert', isBorderBottom: true, hideIf: row => !!row.converted_lead_id || row.status === prospectStagesStore.disqualifiedStageName },
      { label: t('crm.prospects.index.actions.viewLead'), emitName: 'viewLead', isBorderBottom: true, hideIf: row => !row.converted_lead_id },
      { label: t('crm.prospects.index.actions.delete'), emitName: 'delete', isBorderBottom: false },
    ],
  },
])

const onViewDetail = (row: Prospect) => {
  navigateTo(`/crm/prospects/${row.id}`)
}

const { rowQuickActions, onLogActivity, onAddTask } = useRowQuickActions('prospect')

const onConvert = async (row: Prospect) => {
  try {
    const { lead } = await prospectsStore.convert(row.id, {})
    row.converted_lead_id = lead.id
    leadsStore.receiveConverted(lead)
    success(t('crm.prospects.index.prospectConvertedToLead'))
    navigateTo(`/crm/leads/${lead.id}`)
  } catch (err) {
    if (getApiErrorCode(err) === 'CONFLICT' && await showAlreadyConverted(row.id)) return
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

// A 409 means someone else converted it since this list loaded. Refetching
// swaps the row's Convert action for View Lead (and drops it from the
// Kanban cache, which excludes converted Prospects); the toast links to the
// Lead too. Resolves false when the refetch doesn't show a Lead, so the
// caller toasts as usual.
const showAlreadyConverted = async (id: number): Promise<boolean> => {
  try {
    const { converted_lead_id: leadId } = await prospectsStore.fetchOne(id)
    if (!leadId) return false
    warning(t('crm.prospects.index.alreadyConverted'), {
      label: t('crm.prospects.index.actions.viewLead'),
      onClick: () => navigateTo(`/crm/leads/${leadId}`),
    })
    Promise.all([fetch(), prospectsStore.fetchAll({ exclude_converted: true })]).catch(notifyApiError)
    return true
  } catch {
    return false
  }
}

const onViewLead = (row: Prospect) => {
  navigateTo(`/crm/leads/${row.converted_lead_id}`)
}

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Prospect>()

const confirmDelete = async () => {
  if (target.value) {
    try {
      const { id, name } = target.value
      await prospectsStore.remove(id)
      notifyDeletedWithUndo({ id, name, restore: restoreId => prospectsStore.restore(restoreId), onRestored: () => Promise.all([fetch(), prospectsStore.fetchAll({ exclude_converted: true })]).then(() => {}) })
      await fetch()
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDelete()
}

const onBulkReassign = async (assignedTo: number | null) => {
  try {
    await prospectsStore.bulkReassign(selectedIds.value, assignedTo)
    success(t('crm.components.bulkActionBar.reassignSuccess', { count: selectedIds.value.length, entity: t('crm.prospects.index.entityLabel') }))
    selected.value = []
    await fetch()
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

const onBulkTag = async ({ tags, mode }: { tags: string[], mode: 'add' | 'set' }) => {
  try {
    await prospectsStore.bulkTag(selectedIds.value, tags, mode)
    success(t('crm.components.bulkActionBar.tagSuccess', { count: selectedIds.value.length, entity: t('crm.prospects.index.entityLabel') }))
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
    await prospectsStore.bulkArchive(ids)
    // Notify right after the archive itself succeeds (matching
    // onBulkReassign/onBulkTag above) rather than after the refetch below,
    // so a refetch failure can't misreport an already-successful archive as
    // a generic error with no success/undo feedback.
    selected.value = []
    notifyArchivedWithUndo({ ids, entity: t('crm.prospects.index.entityLabel'), restore: prospectsStore.restore, refetch: fetch })
    await fetch()
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}
</script>
