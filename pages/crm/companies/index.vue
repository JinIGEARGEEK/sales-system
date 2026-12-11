<template>
  <div class="p-5">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-xl font-medium">{{ t('crm.companies.index.heading') }}</h2>
      <CrmHeaderActions
        :actions="headerActions"
        :filters="{ open: filtersOpen, count: activeFilterCount, controls: 'companies-filter-bar' }"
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
    <CrmFilterBar v-show="filtersOpen" id="companies-filter-bar" class="mb-4">
      <div class="flex flex-wrap items-center gap-2">
        <CrmStatusPill v-model="statusFilter" :options="statusOptions" />
        <div class="flex min-w-0 grow flex-col gap-2 sm:flex-row sm:flex-wrap">
          <div class="w-full sm:w-64 sm:grow">
            <InputText
              v-model="search"
              icon="material-symbols:search"
              :placeholder="t('crm.companies.index.searchPlaceholder')"
              name="search"
            />
          </div>
          <CrmMoreFilters :count="secondaryFilterCount">
            <div class="w-full sm:w-48">
              <InputSelect
                v-model="industryFilter"
                :options="[{ label: t('crm.companies.index.allIndustries'), value: 'all' }, ...industryOptionsStore.activeOptions]"
                :placeholder="t('crm.companies.index.industryPlaceholder')"
                name="industryFilter"
              />
            </div>
            <div class="w-full sm:w-48">
              <InputSelect
                v-model="tagFilter"
                :options="[{ label: t('crm.companies.index.allTags'), value: 'all' }, ...tagOptions]"
                :placeholder="t('crm.companies.index.tagPlaceholder')"
                name="tagFilter"
              />
            </div>
            <div class="w-full sm:w-56">
              <InputSelect
                v-model="staleDaysFilter"
                :options="STALE_DAYS_OPTIONS"
                :placeholder="t('crm.companies.index.staleDaysPlaceholder')"
                name="staleDaysFilter"
              />
            </div>
            <div class="w-full sm:w-56">
              <InputSelect
                v-model="hasWonDealFilter"
                :options="HAS_WON_DEAL_OPTIONS"
                :placeholder="t('crm.companies.index.hasWonDealPlaceholder')"
                name="hasWonDealFilter"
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
      :rows="displayCompanies"
      :total="total"
      :total-page="totalPage"
      :per-page="perPage"
      :loading="loading"
      :is-show-select="isSelectMode"
      :empty-title="t('crm.companies.index.emptyTitle')"
      :empty-description="t('crm.companies.index.emptyDescription')"
      empty-icon="material-symbols:domain"
      :empty-action-label="t('crm.companies.index.addCompany')"
      empty-action-to="/crm/companies/create"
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
      @add-to-campaign="(row: Company) => openCampaignModal([row])"
      @delete="requestDelete"
    />

    <CrmCampaignBulkActionBar
      v-if="selectedIds.length > 0"
      :selected-ids="selectedIds"
      :entity-label="t('crm.companies.index.entityLabel')"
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
      entity="company"
      :candidates="mergeCandidates"
      @merged="onMerged"
    />

    <CrmConfirmDeleteModal
      v-model:open="open"
      :name="target ? companyName(target.name) : ''"
      restorable
      @confirm="confirmDelete"
    />

    <CrmCreateCampaignModal
      v-model:open="createCampaignOpen"
      :targets="campaignTargets"
      :default-type="CAMPAIGN_DEFAULT_TYPE.company"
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

useHead({ title: t('crm.companies.index.pageTitle') })

const { dateFormat, toBadge } = useFormatter()
const { activeBadge } = useActiveStatusBadge()
const { lastContactInfo, CONTACT_STALE_TIER_DAYS } = useLastContact()
const { success, error } = useNotify()
const { notifyDeletedWithUndo } = useUndoDelete()
const { companyName } = useCompanyName()
const { notifyApiError } = useApiErrorNotifier()
const { hasRole } = useRole()
const downloadCsvBlob = useDownloadCsvBlob()
const companiesStore = useCompaniesStore()
const industryOptionsStore = useIndustryOptionsStore()

// Matches the backend's /companies/export RBAC (Admin/Sales Manager).
const canExport = computed(() => hasRole(...MANAGER_ROLES))
const canDelete = computed(() => hasRole(...MANAGER_ROLES))

// Query-synced (not a plain ref) so a search/filter set by hand survives a
// back-button return to this list: see useQuerySyncedRef's own doc comment.
const search = useQuerySyncedRef('search', '', 400)
const industryFilter = useQuerySyncedRef('industry')
const statusFilter = useQuerySyncedRef('status')
const tagFilter = useQuerySyncedRef('tag')
// Reuses the same 60/90/120 tiers as useLastContact's CONTACT_STALE_TIER_DAYS
// (dormant-company/upsell targeting, FR-CRM-108) rather than inventing a
// separate set of thresholds for this filter.
const STALE_DAYS_OPTIONS: Select[] = [
  { label: t('crm.companies.index.staleDaysAny'), value: 'all' },
  { label: t('crm.companies.index.staleDays60'), value: String(CONTACT_STALE_TIER_DAYS.tier1) },
  { label: t('crm.companies.index.staleDays90'), value: String(CONTACT_STALE_TIER_DAYS.tier2) },
  { label: t('crm.companies.index.staleDays120'), value: String(CONTACT_STALE_TIER_DAYS.tier3) },
]
const staleDaysFilter = useQuerySyncedRef('stale_days')
const HAS_WON_DEAL_OPTIONS: Select[] = [
  { label: t('crm.companies.index.hasWonDealAny'), value: 'all' },
  { label: t('crm.companies.index.hasWonDealYes'), value: 'true' },
]
const hasWonDealFilter = useQuerySyncedRef('has_won_deal')

// Everything but the status pill and search collapses behind "More filters"
// below md (CrmMoreFilters); this badge count keeps an active hidden filter
// from going unnoticed while collapsed.
const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, activeCount: activeFilterCount, clear: clearFilters } = useListFilters({
  search,
  filters: [
    { ref: statusFilter },
    { ref: industryFilter, secondary: true },
    { ref: tagFilter, secondary: true },
    { ref: staleDaysFilter, secondary: true },
    { ref: hasWonDealFilter, secondary: true },
  ],
})
// The filter bar can be hidden for more table room (remembered per viewer).
const { open: filtersOpen, toggle: toggleFilters } = useFilterBarVisibility('companies')

const onExport = () => downloadCsvBlob('/companies/export', 'companies.csv')

// Header buttons (CrmHeaderActions: inline from md, Add + a ⋮ menu on phones).
// Import's choices come from the (trigger-less) CrmImportMenu, which owns
// the import dialogs.
const importMenu = useTemplateRef<{ items: DropdownMenuItem[] }>('importMenu')
const headerActions = computed<CrmHeaderAction[]>(() => [
  {
    key: 'select',
    label: isSelectMode.value ? t('crm.components.tableSelect.cancelSelect') : t('crm.components.tableSelect.selectRows'),
    menuIcon: isSelectMode.value ? 'material-symbols:close' : 'material-symbols:checklist',
    disabled: !isSelectMode.value && displayCompanies.value.length === 0,
    dataCy: 'companies-select-mode-toggle',
    onSelect: toggleSelectMode,
  },
  ...(canExport.value
    ? [{ key: 'export', label: t('crm.companies.index.exportCsv'), icon: 'material-symbols:download', onSelect: onExport }]
    : []),
  { key: 'import', label: t('crm.companies.index.import'), icon: 'material-symbols:upload-file-outline', children: importMenu.value?.items ?? [], dataCy: 'import-menu' },
  { key: 'add', label: t('crm.companies.index.addCompany'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, onSelect: () => navigateTo('/crm/companies/create') },
])

onMounted(() => {
  fetch()
  // A full (up to 200) fetch is kept purely to derive the tag filter's option
  // list below; there's no "distinct tags" endpoint, so this stays separate
  // from the server-paginated `rows` that the table itself renders.
  if (companiesStore.items.length === 0) companiesStore.fetchAll().catch(notifyApiError)
  if (industryOptionsStore.items.length === 0) industryOptionsStore.fetchAll().catch(notifyApiError)
})

const tagOptions = computed(() => [...new Set(companiesStore.items.flatMap(c => c.tags))].sort().map(tag => ({ label: tag, value: tag })))

// Maps a TableData column field to the `sort` query param GET /companies
// understands (created_at/name/industry).
const SORT_FIELD_MAP: Record<string, string> = { createdDate: 'created_at' }

// In the URL (`?sort=`), so a refresh or a back-button return keeps it.
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  industry: industryFilter.value !== 'all' ? industryFilter.value : undefined,
  status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
  tag: tagFilter.value !== 'all' ? tagFilter.value : undefined,
  stale_days: staleDaysFilter.value !== 'all' ? staleDaysFilter.value : undefined,
  has_won_deal: hasWonDealFilter.value !== 'all' ? hasWonDealFilter.value : undefined,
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
} = useServerListPage<Company>(params => companiesStore.fetchList(params), buildParams, 10, { syncQuery: true })

watch(search, () => refetchDebounced())
watch([industryFilter, statusFilter, tagFilter, staleDaysFilter, hasWonDealFilter], () => refetchFromStart())
// Selection is scoped to the currently visible page: a page/filter/sort
// change invalidates whatever was selected before it (same as Leads' own
// list page).
watch([page, () => buildParams()], () => { selected.value = [] })

const displayCompanies = computed(() => rows.value.map((company) => {
  // Server-computed last_activity_at (most recent company-scoped Activity's
  // created_at, or null): authoritative list-wide, unlike the previous
  // client-cache-derived version which only reflected activity already
  // cached from visiting a company's detail page.
  const contact = lastContactInfo(company.last_activity_at ? new Date(company.last_activity_at) : null)
  return {
    ...company,
    name: companyName(company.name),
    tagsDisplay: company.tags?.join(', ') || '-',
    statusBadge: activeBadge(company.status === 'active', t('crm.companies.index.statusActive'), t('crm.companies.index.statusArchived')),
    createdDate: dateFormat(company.created_at.toISOString()),
    lastContactBadge: toBadge(contact.label, contact.color),
  }
}))

const { isSelectMode, selected, selectedIds, toggleSelectMode, clearSelection } = useBulkSelection<Company>()

const { createCampaignOpen, campaignTargets, openCampaignModal: openCampaignModalFor, onSubmitCampaign } = useCampaignTargeting(
  { create: 'crm.companies.index.campaignCreateSuccess', add: 'crm.companies.index.campaignAddSuccess' },
  clearSelection,
)
const openCampaignModal = (companies: Company[]) => openCampaignModalFor(companies.map(company => ({ type: 'company', id: company.id, name: companyName(company.name) })))

// Bulk "Merge" (Admin/Sales Manager); the list reloads after a merge.
const { canMerge, mergeOpen, mergeCandidates, openBulkMerge } = useBulkMerge(selected, row => companyMergeRecord(row, t('global.unnamedCompany')))
const onMerged = () => {
  clearSelection()
  fetch()
}

const columns = computed<TableDataColumn[]>(() => [
  ...(isSelectMode.value ? [{ label: '', align: 'left' as const, field: 'select', type: TABLE_CARD_TYPE.SELECTED }] : []),
  { label: t('crm.companies.index.columns.name'), align: 'left', field: 'name', isSort: true, mobile: 'title', mobileTo: row => `/crm/companies/${row.id}` },
  { label: t('crm.companies.index.columns.industry'), align: 'left', field: 'industry', isSort: true, width: 160, mobile: 'subtitle' },
  { label: t('crm.companies.index.columns.size'), align: 'left', field: 'size', width: 140, mobile: 'subtitle' },
  { label: t('crm.companies.index.columns.tags'), align: 'left', field: 'tagsDisplay', width: 160, mobile: 'meta' },
  { label: t('crm.companies.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 140, mobile: 'chip' },
  { label: t('crm.companies.index.columns.created'), align: 'left', field: 'createdDate', isSort: true, width: 130, mobile: 'meta' },
  { label: t('crm.companies.index.columns.lastContact'), align: 'left', field: 'lastContactBadge', type: TABLE_CARD_TYPE.STATUS, width: 160, mobile: 'chip' },
  {
    label: t('crm.companies.index.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('crm.companies.index.actions.viewDetail'), emitName: 'viewDetail', isBorderBottom: false },
      ...rowQuickActions.value,
      { label: t('crm.companies.index.actions.addToCampaign'), emitName: 'addToCampaign', isBorderBottom: canDelete.value },
      // DELETE is Admin/Sales Manager only (403 for Sales Rep/Marketing).
      ...(canDelete.value ? [{ label: t('crm.companies.index.actions.delete'), emitName: 'delete', isBorderBottom: false }] : []),
    ],
  },
])

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Company>()

const onViewDetail = (row: Company) => {
  navigateTo(`/crm/companies/${row.id}`)
}

const { rowQuickActions, onLogActivity, onAddTask } = useRowQuickActions('company')

const confirmDelete = async () => {
  if (target.value) {
    try {
      const { id, name } = target.value
      await companiesStore.remove(id)
      notifyDeletedWithUndo({ id, name: companyName(name), restore: restoreId => companiesStore.restore(restoreId), onRestored: () => fetch() })
      await fetch()
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDelete()
}

const onImported = ({ companies: companyCount, contacts: contactCount }: { companies: number, contacts: number }) => {
  success(t('crm.companies.index.importSuccess', { companies: companyCount, contacts: contactCount }))
  fetch()
}
</script>
