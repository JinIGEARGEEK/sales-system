<template>
  <div class="p-5">
    <div class="mb-4 flex items-center justify-between">
      <h2 class="text-xl font-medium">{{ t('crm.tags.index.heading') }}</h2>
      <div class="flex items-center gap-2">
        <CrmFilterToggle :open="filtersOpen" :count="activeFilterCount" controls="tags-filter-bar" @toggle="toggleFilters" />
        <ButtonPrimary
          :label="t('crm.tags.index.addTag')"
          icon="material-symbols:add"
          @click="navigateTo('/crm/tags/create')"
        />
      </div>
    </div>

    <CrmFiltersHiddenHint :open="filtersOpen" :count="activeFilterCount" @show="toggleFilters" @clear="clearFilters" />
    <CrmFilterBar v-show="filtersOpen" id="tags-filter-bar" class="mb-4">
      <div class="flex flex-wrap items-center gap-2">
        <CrmStatusPill v-model="statusFilter" :options="TAG_STATUS_OPTIONS" />
        <div class="flex min-w-0 grow flex-col gap-2 sm:flex-row sm:flex-wrap">
          <div class="w-full sm:w-64 sm:grow">
            <InputText
              v-model="search"
              icon="material-symbols:search"
              :placeholder="t('crm.tags.index.searchPlaceholder')"
              name="search"
            />
          </div>
          <div class="w-full sm:w-48">
            <InputSelect
              v-model="categoryFilter"
              :options="[{ label: t('crm.tags.index.allCategories'), value: 'all' }, ...TAG_CATEGORY_OPTIONS]"
              :placeholder="t('crm.tags.index.categoryPlaceholder')"
              name="categoryFilter"
            />
          </div>
        </div>
      </div>
    </CrmFilterBar>

    <TableData
      v-model:page="page"
      server-paginated
      :columns="columns"
      :rows="displayTags"
      :total="total"
      :total-page="totalPage"
      :per-page="perPage"
      :loading="loading"
      :empty-title="t('crm.tags.index.emptyTitle')"
      :empty-description="t('crm.tags.index.emptyDescription')"
      empty-icon="material-symbols:sell-outline"
      :empty-action-label="t('crm.tags.index.addTag')"
      empty-action-to="/crm/tags/create"
      :filtered="hasActiveFilters"
      :sort-field="sortField"
      :sort-dir="sortDir"
      @clear-filters="clearFilters"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
      @view-detail="onViewDetail"
      @delete="requestDelete"
    />

    <CrmConfirmDeleteModal
      v-model:open="open"
      :name="target?.name || ''"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { TAG_CATEGORY_OPTIONS, TAG_STATUS_OPTIONS } from '~/constants/mockData'

const { t } = useI18n()

useHead({ title: t('crm.tags.index.pageTitle') })

const { dateFormat, toBadge } = useFormatter()
const { activeBadge } = useActiveStatusBadge()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const tagsStore = useTagsStore()

// Query-synced (not a plain ref) so a search/filter set by hand survives a
// back-button return to this list: see useQuerySyncedRef's own doc comment.
const search = useQuerySyncedRef('search', '', 400)
const categoryFilter = useQuerySyncedRef('category')
const statusFilter = useQuerySyncedRef('status')

const { hasActive: hasActiveFilters, activeCount: activeFilterCount, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: categoryFilter }, { ref: statusFilter }],
})
// The filter bar can be hidden for more table room (remembered per viewer).
const { open: filtersOpen, toggle: toggleFilters } = useFilterBarVisibility('tags')

// Matches the backend's ApplySort allowlist for GET /tags (name/created_at only).
const SORT_FIELD_MAP: Record<string, string> = { createdDate: 'created_at' }

// In the URL (`?sort=`), so a refresh or a back-button return keeps it.
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  category: categoryFilter.value !== 'all' ? categoryFilter.value : undefined,
  status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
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
} = useServerListPage<Tag>(params => tagsStore.fetchList(params), buildParams, 10, { syncQuery: true })

onMounted(fetch)

watch(search, () => refetchDebounced())
watch([categoryFilter, statusFilter], () => refetchFromStart())

const displayTags = computed(() => rows.value.map(tag => ({
  ...tag,
  categoryBadge: toBadge(tag.category),
  statusBadge: activeBadge(tag.status === 'active', t('crm.tags.index.statusActive'), t('crm.tags.index.statusInactive')),
  createdDate: dateFormat(tag.created_at.toISOString()),
})))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('crm.tags.index.columns.name'), align: 'left', field: 'name', isSort: true },
  { label: t('crm.tags.index.columns.category'), align: 'left', field: 'categoryBadge', type: TABLE_CARD_TYPE.STATUS, width: 140 },
  { label: t('crm.tags.index.columns.description'), align: 'left', field: 'description' },
  { label: t('crm.tags.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 140 },
  { label: t('crm.tags.index.columns.created'), align: 'left', field: 'createdDate', isSort: true, width: 130 },
  {
    label: t('crm.tags.index.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('crm.tags.index.actions.viewDetail'), emitName: 'viewDetail', isBorderBottom: true },
      { label: t('crm.tags.index.actions.delete'), emitName: 'delete', isBorderBottom: false },
    ],
  },
])

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Tag>()

const onViewDetail = (row: Tag) => {
  navigateTo(`/crm/tags/${row.id}`)
}

const confirmDelete = async () => {
  try {
    if (target.value) {
      await tagsStore.remove(target.value.id)
      success(t('crm.tags.index.deleteSuccess'))
      await fetch()
    }
  } catch (err) {
    notifyApiError(err)
  } finally {
    closeDelete()
  }
}
</script>
