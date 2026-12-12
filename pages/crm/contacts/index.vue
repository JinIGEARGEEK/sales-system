<template>
  <div class="p-5">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-xl font-medium">{{ t('crm.contacts.index.heading') }}</h2>
      <CrmHeaderActions
        :actions="headerActions"
        :filters="{ open: filtersOpen, count: activeFilterCount, controls: 'contacts-filter-bar' }"
        @toggle-filters="toggleFilters"
      />
      <!-- Hosts the import dialogs; its button is the header's Import action. -->
      <CrmImportMenu
        ref="importMenu"
        hide-trigger
        @imported="onImported"
        @mapped-imported="fetch()"
      />
    </div>

    <CrmFiltersHiddenHint :open="filtersOpen" :count="activeFilterCount" @show="toggleFilters" @clear="clearFilters" />
    <CrmFilterBar v-show="filtersOpen" id="contacts-filter-bar" class="mb-4">
      <div class="flex flex-wrap items-center gap-2">
        <CrmStatusPill v-model="statusFilter" :options="statusOptions" />
        <div class="flex min-w-0 grow flex-col gap-2 sm:flex-row sm:flex-wrap">
          <div class="w-full sm:w-64 sm:grow">
            <InputText
              v-model="search"
              icon="material-symbols:search"
              :placeholder="t('crm.contacts.index.searchPlaceholder')"
              name="search"
            />
          </div>
          <CrmMoreFilters :count="secondaryFilterCount">
            <div class="w-full sm:w-48">
              <USelectMenu
                v-model="companyFilter"
                v-model:search-term="companySearchTerm"
                :items="[{ label: t('crm.contacts.index.allCompanies'), value: 'all' }, ...companyOptions]"
                ignore-filter
                size="sm"
                value-key="value"
                label-key="label"
                :loading="companySearching"
                :placeholder="t('crm.contacts.index.companyPlaceholder')"
                class="w-full"
              />
            </div>
            <div class="w-full sm:w-48">
              <InputSelect
                v-model="tagFilter"
                :options="[{ label: t('crm.contacts.index.allTags'), value: 'all' }, ...tagOptions]"
                :placeholder="t('crm.contacts.index.tagPlaceholder')"
                name="tagFilter"
              />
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
      :rows="displayContacts"
      :total="total"
      :total-page="totalPage"
      :per-page="perPage"
      :loading="loading"
      :is-show-select="isSelectMode"
      :empty-title="t('crm.contacts.index.emptyTitle')"
      :empty-description="t('crm.contacts.index.emptyDescription')"
      empty-icon="material-symbols:contacts-outline"
      :empty-action-label="t('crm.contacts.index.addContact')"
      empty-action-to="/crm/contacts/create"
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
      @add-to-campaign="(row: Contact) => openCampaignModal([row])"
      @delete="requestDelete"
    />

    <CrmCampaignBulkActionBar
      v-if="selectedIds.length > 0"
      :selected-ids="selectedIds"
      :entity-label="t('crm.contacts.index.entityLabel')"
      @create-campaign="openCampaignModal(selected)"
      @cancel="clearSelection"
    >
      <!-- Two or more picked: fold them into one (Admin/Sales Manager). -->
      <ButtonPrimary
        v-if="canMerge && selectedIds.length >= 2"
        outline
        small
        fit-content
        icon="material-symbols:merge"
        :label="t('crm.components.mergeDuplicates.bulkMerge')"
        data-cy="bulk-merge-button"
        @click="openBulkMerge"
      />
    </CrmCampaignBulkActionBar>

    <CrmMergeDuplicatesModal
      v-if="canMerge"
      v-model:open="mergeOpen"
      entity="contact"
      :candidates="mergeCandidates"
      @merged="onMerged"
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
      :default-type="CAMPAIGN_DEFAULT_TYPE.contact"
      @submit="onSubmitCampaign"
    />
  </div>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

const { t } = useI18n()
const { filterOptions: statusOptions } = useRecordStatusOptions()

useHead({ title: t('crm.contacts.index.pageTitle') })

const { phoneFormat } = useFormatter()
const { activeBadge } = useActiveStatusBadge()
const { success, error } = useNotify()
const { notifyDeletedWithUndo } = useUndoDelete()
const { companyName, companyLabelById } = useCompanyName()
const { notifyApiError } = useApiErrorNotifier()
const { hasRole } = useRole()
const downloadCsvBlob = useDownloadCsvBlob()
const companiesStore = useCompaniesStore()
const contactsStore = useContactsStore()

// Matches the backend's /contacts/export RBAC (Admin/Sales Manager).
const canExport = computed(() => hasRole(...MANAGER_ROLES))
const canDelete = computed(() => hasRole(...MANAGER_ROLES))

onMounted(() => {
  fetch()
  // A full (up to 200) fetch is kept purely to derive the tag filter's option
  // list below; there's no "distinct tags" endpoint, so this stays separate
  // from the server-paginated `rows` that the table itself renders.
  if (contactsStore.items.length === 0) contactsStore.fetchAll().catch(notifyApiError)
  runCompanySearch('')
})

// Query-synced (not a plain ref) so a search/filter set by hand survives a
// back-button return to this list: see useQuerySyncedRef's own doc comment.
const search = useQuerySyncedRef('search', '', 400)
const companyFilter = useQuerySyncedRef('company_id')
const statusFilter = useQuerySyncedRef('status')
const tagFilter = useQuerySyncedRef('tag')

// Company/tag collapse behind "More filters" below md (CrmMoreFilters);
// this badge count keeps an active hidden filter visible while collapsed.
const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, activeCount: activeFilterCount, clear: clearFilters } = useListFilters({
  search,
  filters: [
    { ref: statusFilter },
    { ref: companyFilter, secondary: true },
    { ref: tagFilter, secondary: true },
  ],
})
// The filter bar can be hidden for more table room (remembered per viewer).
const { open: filtersOpen, toggle: toggleFilters } = useFilterBarVisibility('contacts')

const onExport = () => downloadCsvBlob('/contacts/export', 'contacts.csv')

// Header buttons (CrmHeaderActions: inline from md, Add + a ⋮ menu on phones).
// Import's choices come from the (trigger-less) CrmImportMenu, which owns
// the import dialogs.
const importMenu = useTemplateRef<{ items: DropdownMenuItem[] }>('importMenu')
const headerActions = computed<CrmHeaderAction[]>(() => [
  {
    key: 'select',
    label: isSelectMode.value ? t('crm.components.tableSelect.cancelSelect') : t('crm.components.tableSelect.selectRows'),
    menuIcon: isSelectMode.value ? 'material-symbols:close' : 'material-symbols:checklist',
    disabled: !isSelectMode.value && displayContacts.value.length === 0,
    dataCy: 'contacts-select-mode-toggle',
    onSelect: toggleSelectMode,
  },
  ...(canExport.value
    ? [{ key: 'export', label: t('crm.contacts.index.exportCsv'), icon: 'material-symbols:download', onSelect: onExport }]
    : []),
  { key: 'import', label: t('crm.contacts.index.import'), icon: 'material-symbols:upload-file-outline', children: importMenu.value?.items ?? [], dataCy: 'import-menu' },
  { key: 'add', label: t('crm.contacts.index.addContact'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, onSelect: () => navigateTo('/crm/contacts/create') },
])

// The Company filter searches the server as the rep types instead of
// filtering a capped preloaded list (companiesStore.fetchAll() is capped at
// 200 rows, newest-first, and can miss an older Company entirely, see
// stores/companies.ts's fetchAll doc for the full explanation), same
// pattern as components/Input/CompanySelect.vue, just inlined here since
// this is a filter (with an "All Companies" sentinel option) rather than a
// plain Company picker.
const {
  term: companySearchTerm,
  loading: companySearching,
  results: companySearchResults,
  run: runCompanySearch,
} = useDebouncedSearch(async (term: string) => {
  const { items } = await companiesStore.fetchList({ search: term || undefined, per_page: 20, sort: 'name' })
  return items
})
const companyOptions = computed<Select[]>(() => companySearchResults.value.map(c => ({ label: companyName(c.name), value: String(c.id) })))

const tagOptions = computed(() => [...new Set(contactsStore.items.flatMap(c => c.tags))].sort().map(tag => ({ label: tag, value: tag })))

// Maps a TableData column field to the `sort` query param GET /contacts
// understands (created_at/name/email, plus the join-backed company_name).
const SORT_FIELD_MAP: Record<string, string> = { companyName: 'company_name' }

// In the URL (`?sort=`), so a refresh or a back-button return keeps it.
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  company_id: companyFilter.value !== 'all' ? companyFilter.value : undefined,
  status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
  tag: tagFilter.value !== 'all' ? tagFilter.value : undefined,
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
} = useServerListPage<Contact>(params => contactsStore.fetchList(params), buildParams, 10, { syncQuery: true })

watch(search, () => refetchDebounced())
watch([companyFilter, statusFilter, tagFilter], () => refetchFromStart())
// Selection is scoped to the currently visible page: a page/filter/sort
// change invalidates whatever was selected before it (same as
// Companies'/Leads' own list pages).
watch([page, () => buildParams()], () => { selected.value = [] })

// Companies aren't broadly preloaded anymore (see the filter's own comment
// above), so the Company column needs each visible page's Contacts' own
// companies fetched on demand; otherwise nameById would show "-" for any
// Company outside whatever the filter search happened to load.
watch(rows, (visibleContacts) => {
  for (const contact of visibleContacts) {
    if (!companiesStore.items.some(c => c.id === contact.company_id)) {
      companiesStore.fetchOne(contact.company_id).catch(notifyApiError)
    }
  }
})

const displayContacts = computed(() => rows.value.map(contact => ({
  ...contact,
  companyName: companyLabelById(contact.company_id),
  phone: contact.phone ? phoneFormat(contact.phone) : contact.phone,
  statusBadge: activeBadge(contact.status === 'active', t('crm.contacts.index.statusActive'), t('crm.contacts.index.statusArchived')),
  // Compact star icon rather than a full text pill; scans faster in a dense
  // table column than "Primary" repeated down the page (see Status.vue's icon
  // branch). `title` isn't rendered visibly here, only as the icon's
  // screen-reader label, so removing the visible pill doesn't also remove
  // what gets announced for this cell. Non-primary rows stay blank via
  // isNoData, same as before.
  primaryBadge: contact.is_primary
    ? { icon: 'material-symbols:star', color: 'warning', title: t('crm.contacts.index.primaryBadge') }
    : { isNoData: true },
})))

const { isSelectMode, selected, selectedIds, toggleSelectMode, clearSelection } = useBulkSelection<Contact>()

// Bulk "Merge" (Admin/Sales Manager); the list reloads after a merge.
const { canMerge, mergeOpen, mergeCandidates, openBulkMerge } = useBulkMerge(selected, row => contactMergeRecord(row))
const onMerged = () => {
  clearSelection()
  fetch()
}

const columns = computed<TableDataColumn[]>(() => [
  ...(isSelectMode.value ? [{ label: '', align: 'left' as const, field: 'select', type: TABLE_CARD_TYPE.SELECTED }] : []),
  { label: t('crm.contacts.index.columns.name'), align: 'left', field: 'name', isSort: true, mobile: 'title', mobileTo: row => `/crm/contacts/${row.id}` },
  { label: t('crm.contacts.index.columns.primary'), align: 'left', field: 'primaryBadge', type: TABLE_CARD_TYPE.STATUS, width: 100, mobile: 'chip' },
  { label: t('crm.contacts.index.columns.company'), align: 'left', field: 'companyName', isSort: true, width: 180, mobile: 'subtitle' },
  { label: t('crm.contacts.index.columns.role'), align: 'left', field: 'role_title', width: 160, mobile: 'subtitle' },
  { label: t('crm.contacts.index.columns.email'), align: 'left', field: 'email', isSort: true, width: 200, mobile: 'meta' },
  { label: t('crm.contacts.index.columns.phone'), align: 'left', field: 'phone', width: 140, mobile: 'meta' },
  { label: t('crm.contacts.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 140, mobile: 'chip' },
  {
    label: t('crm.contacts.index.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('crm.contacts.index.actions.viewDetail'), emitName: 'viewDetail', isBorderBottom: false },
      ...rowQuickActions.value,
      { label: t('crm.contacts.index.actions.addToCampaign'), emitName: 'addToCampaign', isBorderBottom: canDelete.value },
      // DELETE is Admin/Sales Manager only (403 for Sales Rep/Marketing).
      ...(canDelete.value ? [{ label: t('crm.contacts.index.actions.delete'), emitName: 'delete', isBorderBottom: false }] : []),
    ],
  },
])

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Contact>()

const onViewDetail = (row: Contact) => {
  navigateTo(`/crm/contacts/${row.id}`)
}

const { rowQuickActions, onLogActivity, onAddTask } = useRowQuickActions('contact')

const confirmDelete = async () => {
  if (target.value) {
    try {
      const { id, name } = target.value
      await contactsStore.remove(id)
      notifyDeletedWithUndo({ id, name, restore: restoreId => contactsStore.restore(restoreId), onRestored: () => fetch() })
      await fetch()
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDelete()
}

const onImported = ({ companies: companyCount, contacts: contactCount }: { companies: number, contacts: number }) => {
  success(t('crm.contacts.index.importSuccess', { companies: companyCount, contacts: contactCount }))
  fetch()
}

const { createCampaignOpen, campaignTargets, openCampaignModal: openCampaignModalFor, onSubmitCampaign } = useCampaignTargeting(
  { create: 'crm.contacts.index.campaignCreateSuccess', add: 'crm.contacts.index.campaignAddSuccess' },
  clearSelection,
)
const openCampaignModal = (contacts: Contact[]) => openCampaignModalFor(contacts.map(contact => ({ type: 'contact', id: contact.id, name: contact.name, opted_out: contact.marketing_consent === false })))
</script>
