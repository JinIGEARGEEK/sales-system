<template>
  <div>
    <div v-if="canBulkManage" class="mb-3 flex justify-end">
      <ButtonPrimary
        outline
        small
        fit-content
        :label="isSelectMode ? t('crm.components.tableSelect.cancelSelect') : t('crm.components.tableSelect.selectRows')"
        @click="toggleSelectMode"
      />
    </div>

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
      :empty-title="emptyTitle"
      :empty-description="emptyDescription"
      :empty-icon="emptyIcon"
      :empty-action-label="emptyActionLabel"
      :empty-action-to="emptyActionTo"
      :filtered="filtered"
      :sort-field="sortField"
      :sort-dir="sortDir"
      @clear-filters="emit('clearFilters')"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
      @view-detail="onViewDetail"
      @log-activity="onLogActivity"
      @add-task="onAddTask"
      @create-quote="onCreateQuote"
      @delete="requestDelete"
    >
      <!-- Muted "Unnamed company" for a blank name (useCompanyName). -->
      <template #cell-companyName="{ row }">
        <CrmCompanyLabel :company-id="Number(row.company_id)" />
      </template>
    </TableData>

    <CrmBulkActionBar
      v-if="selectedIds.length > 0"
      :selected-ids="selectedIds"
      :entity-label="t('crm.deals.index.entityLabel')"
      @reassign="onBulkReassign"
      @tag="onBulkTag"
      @archive="onBulkArchive"
      @cancel="selected = []"
    />

    <CrmConfirmDeleteModal
      v-model:open="open"
      :name="target?.title || ''"
      restorable
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

// Filters are owned by the parent (pages/crm/deals/index.vue) so the same
// search/assignee/business-unit/channel inputs drive both this list view and
// the Kanban board's client-side filtering; this table just turns them into
// server query params for its own paginated fetch.
const props = defineProps<{
  search: string
  assigneeFilter: string
  businessUnitFilter: string
  channelFilter: string
  stageFilter?: string
  // Empty-state copy/CTA forwarded straight to TableData; the parent owns
  // them (it knows the create route and whether the viewer may create), and
  // `filtered` (any search/filter active) flips TableData into its "no
  // matches" state with a Clear filters button that emits `clearFilters`.
  emptyTitle?: string
  emptyDescription?: string
  emptyIcon?: string
  emptyActionLabel?: string
  emptyActionTo?: string
  filtered?: boolean
}>()

const emit = defineEmits<{
  clearFilters: []
}>()

const { t } = useI18n()
const { dateFormat, toBadge, currencyCompact } = useFormatter()
const { success, error } = useNotify()
const { notifyDeletedWithUndo } = useUndoDelete()
const { companyLabelById } = useCompanyName()
const { notifyApiError } = useApiErrorNotifier()
const { hasRole } = useRole()
const dealsStore = useDealsStore()
const companiesStore = useCompaniesStore()
const teamMembersStore = useTeamMembersStore()

onMounted(() => {
  fetch()
  if (companiesStore.items.length === 0) companiesStore.fetchAll().catch(notifyApiError)
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

// Bulk reassign/tag/archive endpoints are Admin/Sales Manager only on the backend.
const canBulkManage = computed(() => hasRole(...MANAGER_ROLES))

const { isSelectMode, selected, selectedIds, toggleSelectMode } = useBulkSelection<Deal>()

const { stageBadgeColor } = useDealStageColor()

// Maps a TableData column field to the `sort` query param GET /deals
// understands (created_at/title/value, plus the join-backed company_name).
const SORT_FIELD_MAP: Record<string, string> = { createdDate: 'created_at' }

// In the URL (`?sort=`), so a refresh or a back-button return keeps it.
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: props.search || undefined,
  assigned_to: props.assigneeFilter !== 'all' ? props.assigneeFilter : undefined,
  business_unit: props.businessUnitFilter !== 'all' ? props.businessUnitFilter : undefined,
  channel: props.channelFilter !== 'all' ? props.channelFilter : undefined,
  stage: props.stageFilter && props.stageFilter !== 'all' ? props.stageFilter : undefined,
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
} = useServerListPage<Deal>(params => dealsStore.fetchList(params), buildParams, 10, { syncQuery: true })

watch(() => props.search, () => refetchDebounced())
watch([() => props.assigneeFilter, () => props.businessUnitFilter, () => props.channelFilter, () => props.stageFilter], () => refetchFromStart())
// Selection is scoped to the currently visible page: a page/filter/sort
// change invalidates whatever was selected before it.
watch([page, () => buildParams()], () => { selected.value = [] })

// companiesStore.fetchAll() above is a capped, point-in-time snapshot (see
// its own doc in stores/companies.ts); it can miss a Deal's Company outright
// (past the 200-newest cutoff) or simply run before that Company existed.
// Without this, nameById renders "-" for any such Deal even though
// company_id is correctly set; same class of bug fixed for Contacts/Leads'
// own Company column (pages/crm/contacts/index.vue, pages/crm/leads/index.vue).
watch(rows, (visibleDeals) => {
  for (const deal of visibleDeals) {
    if (!companiesStore.items.some(c => c.id === deal.company_id)) {
      companiesStore.fetchOne(deal.company_id).catch(notifyApiError)
    }
  }
})

const displayRows = computed(() => rows.value.map(deal => ({
  ...deal,
  companyName: companyLabelById(deal.company_id),
  valueDisplay: currencyCompact(deal.value),
  stageBadge: toBadge(deal.stage, stageBadgeColor(deal.stage)),
  assignedToName: teamMembersStore.nameById(deal.assigned_to),
  createdDate: dateFormat(deal.created_at.toISOString()),
})))

const columns = computed<TableDataColumn[]>(() => [
  ...(isSelectMode.value ? [{ label: '', align: 'left', field: 'select', type: TABLE_CARD_TYPE.SELECTED }] : []),
  { label: t('crm.deals.table.columns.title'), align: 'left', field: 'title', isSort: true, mobile: 'title', mobileTo: row => `/crm/deals/${row.id}` },
  { label: t('crm.deals.table.columns.company'), align: 'left', field: 'companyName', isSort: true, mobile: 'subtitle' },
  { label: t('crm.deals.table.columns.value'), align: 'left', field: 'valueDisplay', mobile: 'subtitle' },
  { label: t('crm.deals.table.columns.stage'), align: 'left', field: 'stageBadge', type: TABLE_CARD_TYPE.STATUS, mobile: 'chip' },
  { label: t('crm.deals.table.columns.assignedTo'), align: 'left', field: 'assignedToName', mobile: 'meta' },
  { label: t('crm.deals.table.columns.created'), align: 'left', field: 'createdDate', isSort: true, mobile: 'meta' },
  {
    label: t('crm.deals.table.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('crm.deals.table.actions.viewDetail'), emitName: 'viewDetail', isBorderBottom: false },
      ...rowQuickActions.value,
      { label: t('crm.components.rowActions.createQuote'), emitName: 'createQuote', isBorderBottom: true },
      { label: t('crm.deals.table.actions.delete'), emitName: 'delete', isBorderBottom: false },
    ],
  },
])

const onViewDetail = (row: Deal) => {
  navigateTo(`/crm/deals/${row.id}`)
}

const { rowQuickActions, onLogActivity, onAddTask } = useRowQuickActions('deal')

const onCreateQuote = (row: Deal) => {
  navigateTo(`/crm/quotes/create?deal_id=${row.id}`)
}

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Deal>()
// A Won Deal with money attached: explained (non-manager) or asks a manager
// for the reason and retries.
const wonDealGuard = useWonDealGuard()

const confirmDelete = async () => {
  if (target.value) {
    try {
      const { id, title } = target.value
      closeDelete()
      if (!(await wonDealGuard.remove(id))) return
      notifyDeletedWithUndo({ id, name: title, restore: restoreId => dealsStore.restore(restoreId), onRestored: () => fetch() })
      await fetch()
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDelete()
}

const onBulkReassign = async (assignedTo: number | null) => {
  try {
    await dealsStore.bulkReassign(selectedIds.value, assignedTo)
    success(t('crm.components.bulkActionBar.reassignSuccess', { count: selectedIds.value.length, entity: t('crm.deals.index.entityLabel') }))
    selected.value = []
    await fetch()
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

const onBulkTag = async ({ tags, mode }: { tags: string[], mode: 'add' | 'set' }) => {
  try {
    await dealsStore.bulkTag(selectedIds.value, tags, mode)
    success(t('crm.components.bulkActionBar.tagSuccess', { count: selectedIds.value.length, entity: t('crm.deals.index.entityLabel') }))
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
    const titleById = new Map(rows.value.map(d => [d.id, d.title]))
    const result = await dealsStore.bulkArchive(ids)
    // Notify (and clear selection) right after the archive itself succeeds
    // (matching onBulkReassign/onBulkTag above) rather than after the refetch
    // below, so a refetch failure can't misreport an already-successful
    // archive as a generic error with no success/undo feedback. Undo covers
    // only what the server archived; protected Won deals come back as skipped.
    selected.value = []
    notifyArchivedWithUndo({
      ids: result.archived,
      skipped: result.skipped,
      nameOf: id => titleById.get(id),
      entity: t('crm.deals.index.entityLabel'),
      restore: dealsStore.restore,
      refetch: fetch,
    })
    await fetch()
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}
</script>
