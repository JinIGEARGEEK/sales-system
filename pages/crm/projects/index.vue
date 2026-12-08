<template>
  <div class="p-5">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-xl font-medium">{{ t('crm.projects.index.heading') }}</h2>
      <CrmFilterToggle :open="filtersOpen" :count="activeFilterCount" controls="projects-filter-bar" @toggle="toggleFilters" />
    </div>

    <UTabs v-model="activeTab" :items="tabItems" class="mb-4" />

    <div v-if="activeTab === 'projects'">
      <CrmFiltersHiddenHint :open="filtersOpen" :count="activeFilterCount" @show="toggleFilters" @clear="clearProjectFilters" />
      <CrmFilterBar v-show="filtersOpen" id="projects-filter-bar" class="mb-4">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div class="flex-1">
            <InputText v-model="search" icon="material-symbols:search" :placeholder="t('crm.projects.index.searchPlaceholder')" name="search" />
          </div>
          <div class="w-full sm:w-48">
            <InputSelect v-model="statusFilter" :options="statusFilterOptions" :placeholder="t('crm.projects.index.statusPlaceholder')" name="statusFilter" />
          </div>
          <ButtonPrimary
            v-if="canExport"
            outline
            size="sm"
            :label="t('crm.projects.index.exportCsv')"
            icon="material-symbols:download"
            @click="onExportProjects"
          />
          <ButtonPrimary
            v-if="canManageProjects"
            :label="t('crm.projects.index.addProject')"
            icon="material-symbols:add"
            size="sm"
            @click="openAddProject"
          />
        </div>
      </CrmFilterBar>

      <TableData
        v-model:page="projectPage"
        :columns="projectColumns"
        :rows="projectRows"
        :total="projectRows.length"
        :total-page="projectTotalPage"
        :per-page="projectPerPage"
        :loading="projectsLoading"
        :empty-title="t('crm.projects.index.emptyTitle')"
        :empty-description="t('crm.projects.index.emptyDescription')"
        empty-icon="material-symbols:folder-open-outline"
        :empty-action-label="canManageProjects ? t('crm.projects.index.addProject') : undefined"
        :filtered="hasActiveProjectFilters"
        :sort-field="projectSortField"
        :sort-dir="projectSortDir"
        @empty-action="openAddProject"
        @clear-filters="clearProjectFilters"
        @change-page="onChangeProjectPage"
        @change-per-page="onChangeProjectPerPage"
        @sort="onSortProjects"
        @view-detail="onViewCompany"
        @edit="openEditProject"
        @close-job="openCloseJob"
      />

      <CrmAddProjectModal
        v-model:open="addProjectOpen"
        :project="editingProject"
        show-company-picker
        @submit="onSaveProject"
        @close-job="openCloseJob"
      />

      <CrmCompleteProjectModal
        v-model:open="closeJobOpen"
        :project="closingProject"
        @submit="onCloseJob"
      />
    </div>

    <div v-else-if="activeTab === 'products'">
      <CrmFiltersHiddenHint :open="filtersOpen" :count="activeFilterCount" @show="toggleFilters" @clear="clearProductFilters" />
      <CrmFilterBar v-show="filtersOpen" id="projects-filter-bar" class="mb-4">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div class="flex-1">
            <InputText v-model="productSearch" icon="material-symbols:search" :placeholder="t('admin.products.searchPlaceholder')" name="productSearch" />
          </div>
          <div class="w-full sm:w-48">
            <InputSelect v-model="productStatusFilter" :options="productStatusFilterOptions" :placeholder="t('admin.products.statusPlaceholder')" name="productStatusFilter" />
          </div>
          <ButtonPrimary
            v-if="canExport"
            outline
            size="sm"
            :label="t('admin.products.exportCsv')"
            icon="material-symbols:download"
            @click="onExportProducts"
          />
          <ButtonPrimary
            v-if="canManageProducts"
            :label="t('admin.products.addProduct')"
            icon="material-symbols:add"
            size="sm"
            @click="openAddProduct"
          />
        </div>
      </CrmFilterBar>

      <TableData
        v-model:page="productPage"
        :columns="productColumns"
        :rows="productRows"
        :total="productRows.length"
        :total-page="productTotalPage"
        :per-page="productPerPage"
        :loading="productsLoading"
        :empty-title="t('admin.products.emptyTitle')"
        :empty-description="t('admin.products.emptyDescription')"
        empty-icon="material-symbols:inventory-2-outline"
        :empty-action-label="canManageProducts ? t('admin.products.addProduct') : undefined"
        :filtered="hasActiveProductFilters"
        @empty-action="openAddProduct"
        @clear-filters="clearProductFilters"
        @change-page="onChangeProductPage"
        @change-per-page="onChangeProductPerPage"
        @edit="openEditProduct"
        @deactivate="requestDeactivate"
      />

      <CrmAddProductModal
        v-model:open="addProductOpen"
        :product="editingProduct"
        @submit="onSaveProduct"
      />

      <CrmConfirmDeleteModal
        v-model:open="deactivateOpen"
        :title="t('admin.products.deactivateModalTitle')"
        :body="deactivateTarget ? t('admin.products.deactivateModalBody', { name: deactivateTarget.name }) : ''"
        :confirm-label="t('admin.products.deactivate')"
        confirm-color="warning"
        @confirm="confirmDeactivate"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES, PRODUCT_CATALOG_ROLES, SALES_PIPELINE_ROLES } from '~/constants/roles'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

const { t } = useI18n()

useHead({ title: t('crm.projects.index.pageTitle') })

const { dateFormat, toBadge } = useFormatter()
const { activeBadge } = useActiveStatusBadge()
const { projectStatusBadgeColor, projectStatusLabel, projectStatusOptions } = useProjectStatusColor()
const { success, error } = useNotify()
const { companyName } = useCompanyName()
const { notifyApiError } = useApiErrorNotifier()
const { hasRole } = useRole()
const downloadCsvBlob = useDownloadCsvBlob()
const projectsStore = useProjectsStore()
const productsStore = useProductsStore()
const dealsStore = useDealsStore()
const productCategoryOptionsStore = useProductCategoryOptionsStore()

// Matches the backend's Project Create RBAC (Admin/Sales Rep/Sales Manager,
// not Operation); same check as the company detail page's Projects tab.
// Same role set as SALES_PIPELINE_ROLES, so reuse it rather than re-listing.
const canManageProjects = computed(() => hasRole(...SALES_PIPELINE_ROLES))

// Matches the backend's /projects/export and /products/export RBAC (Admin/Sales Manager).
const canExport = computed(() => hasRole(...MANAGER_ROLES))
// Matches the backend's catalog write RBAC (Admin/Sales Manager/Marketing).
const canManageProducts = computed(() => hasRole(...PRODUCT_CATALOG_ROLES))
// Operation is 403 on /companies* (spec §1.7); the list already carries
// company_name, so only the "View company" jump goes.
const canViewCompany = computed(() => hasRole(...SALES_PIPELINE_ROLES))
const onExportProjects = () => downloadCsvBlob('/projects/export', 'projects.csv')
const onExportProducts = () => downloadCsvBlob('/products/export', 'products.csv')

const projectsLoading = ref(false)
const productsLoading = ref(false)

const route = useRoute()
// ?edit=<project id> deep-links straight into that Project's edit modal:
// Projects have no per-record detail route, only this list + a modal, so a
// raw id from elsewhere (the Dashboard's Operation widget) can't resolve on
// its own without this. Only meaningful once projectsStore is populated,
// hence living after the fetch below rather than a plain onMounted check.
const openEditProjectFromQuery = () => {
  const editId = route.query.edit ? Number(route.query.edit) : null
  if (!editId) return
  const project = projectsStore.items.find(p => p.id === editId)
  if (project) openEditProject(project)
}

onMounted(async () => {
  if (projectsStore.items.length === 0) {
    projectsLoading.value = true
    await projectsStore.fetchAll().catch(notifyApiError)
    projectsLoading.value = false
  }
  openEditProjectFromQuery()
  if (productsStore.items.length === 0) {
    productsLoading.value = true
    productsStore.fetchAll().catch(notifyApiError).finally(() => { productsLoading.value = false })
  }
  // No blanket dealsStore.fetchAll() here anymore: CrmAddProjectModal's own
  // Deal picker scopes its fetch to the chosen Company itself now, and each
  // row's linked-Deal display below (dealName) ensures its own Deal is
  // loaded via the filteredProjects watcher just above it.
  // Needed for CrmAddProductModal's category picker.
  if (productCategoryOptionsStore.items.length === 0) productCategoryOptionsStore.fetchAll().catch(notifyApiError)
})

const activeTab = useQuerySyncedRef('tab', 'projects', 0, ['projects', 'products'])
const tabItems = computed(() => [
  { label: t('crm.projects.index.tabs.projects'), value: 'projects' },
  { label: t('crm.projects.index.tabs.products'), value: 'products' },
])

// ── Projects tab ──────────────────────────────────────────────

const search = useQuerySyncedRef('search', '', 400)
// URL-synced from ?status= (the Dashboard's own Operation widget deep-links
// a stat card here, e.g. ?status=Not+Started) and written back as it changes,
// so refresh/back-forward restore it too.
const statusFilter = useQuerySyncedRef('status')

const { hasActive: hasActiveProjectFilters, activeCount: activeProjectFilterCount, clear: clearProjectFilters } = useListFilters({
  search,
  filters: [{ ref: statusFilter }],
})

const statusFilterOptions = computed(() => [
  { label: t('crm.projects.index.allStatuses'), value: 'all' },
  ...projectStatusOptions.value,
])

const filteredProjects = computed(() => {
  return projectsStore.items.filter((project) => {
    const matchSearch = !search.value
      || project.name.toLowerCase().includes(search.value.toLowerCase())
      || (project.company_name || '').toLowerCase().includes(search.value.toLowerCase())
    const matchStatus = statusFilter.value === 'all' || project.status === statusFilter.value
    return matchSearch && matchStatus
  })
})

// dealsStore.fetchAll() above is capped at 200 rows, newest-first (see
// stores/companies.ts's fetchAll doc) and can miss an older Deal entirely:
// ensure every visible Project's own linked Deal is actually loaded rather
// than silently showing "#id" for one that happens to be older/uncached.
watch(filteredProjects, (visibleProjects) => {
  for (const project of visibleProjects) {
    if (project.deal_id && !dealsStore.items.some(d => d.id === project.deal_id)) {
      dealsStore.fetchOne(project.deal_id).catch(notifyApiError)
    }
  }
}, { immediate: true })

// Sorted client-side (this tab loads the full set via fetchAll, unlike the
// server-paginated list pages): field -> a comparable value, since the
// column itself often shows a formatted string (dates) or badge, not
// something directly comparable.
const PROJECT_SORT_VALUE: Record<string, (p: Project) => string | number> = {
  name: p => p.name.toLowerCase(),
  company_name: p => (p.company_name || '').toLowerCase(),
  targetEndDateDisplay: p => p.target_end_date ? p.target_end_date.getTime() : 0,
}

// Client-side sort, still kept in the URL (`?sort=`) like the server lists.
const { sortField: projectSortField, sortDir: projectSortDir, onSort: onSortProjects } = useQuerySyncedSort()

const projectRows = computed(() => {
  const rows = filteredProjects.value.map(project => ({
    ...project,
    // Blank for a Company created by converting a company-less Prospect:
    // the placeholder keeps the cell identifiable. (Absent entirely only
    // when the endpoint didn't join it: left alone then.)
    company_name: project.company_name === undefined ? undefined : companyName(project.company_name),
    statusBadge: toBadge(projectStatusLabel(project.status), projectStatusBadgeColor(project.status)),
    targetEndDateDisplay: project.target_end_date ? dateFormat(project.target_end_date.toISOString()) : '-',
    expectedProposalDateDisplay: project.expected_proposal_date ? dateFormat(project.expected_proposal_date.toISOString()) : '-',
    expectedStartDateDisplay: project.expected_start_date ? dateFormat(project.expected_start_date.toISOString()) : '-',
    // deal_id is settable at creation (AddProjectModal's optional Deal picker)
    // but was previously never surfaced anywhere afterward; resolve it here
    // so the list is the one place a rep can see which Deal a Project came from.
    dealName: project.deal_id ? (dealsStore.items.find(d => d.id === project.deal_id)?.title ?? `#${project.deal_id}`) : '-',
  }))

  const getValue = PROJECT_SORT_VALUE[projectSortField.value]
  if (!getValue) return rows
  return [...rows].sort((a, b) => {
    const av = getValue(a)
    const bv = getValue(b)
    if (av === bv) return 0
    const cmp = av < bv ? -1 : 1
    return projectSortDir.value === 'asc' ? cmp : -cmp
  })
})

const projectColumns = computed<TableDataColumn[]>(() => [
  { label: t('crm.projects.index.columns.name'), align: 'left', field: 'name', isSort: true },
  { label: t('crm.projects.index.columns.company'), align: 'left', field: 'company_name', isSort: true },
  { label: t('crm.projects.index.columns.deal'), align: 'left', field: 'dealName' },
  { label: t('crm.projects.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS },
  { label: t('crm.projects.index.columns.expectedProposalDate'), align: 'left', field: 'expectedProposalDateDisplay' },
  { label: t('crm.projects.index.columns.expectedStartDate'), align: 'left', field: 'expectedStartDateDisplay' },
  { label: t('crm.projects.index.columns.targetEndDate'), align: 'left', field: 'targetEndDateDisplay', isSort: true },
  {
    label: t('crm.projects.index.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      // Operation gets 403 on every /companies* route, so no company link.
      ...(canViewCompany.value ? [{ label: t('crm.projects.index.viewCompany'), emitName: 'viewDetail', isBorderBottom: false }] : []),
      { label: t('crm.projects.index.edit'), emitName: 'edit', isBorderBottom: false },
      ...(canCloseJobs.value
        ? [{ label: t('crm.components.completeProjectModal.action'), emitName: 'closeJob', isBorderBottom: false, hideIf: (row: TableRowData) => !isProjectClosable(row as unknown as Project) }]
        : []),
    ],
  },
])

const onViewCompany = (row: Project) => {
  navigateTo(`/crm/companies/${row.company_id}`)
}

const {
  open: addProjectOpen,
  editing: editingProject,
  openAdd: openAddProject,
  openEdit: openEditProject,
  onSubmit: onSaveProject,
} = useProjectModal(null, 'crm.projects.index.addProjectSuccess', 'crm.projects.index.updateProjectSuccess')

// Close job (note + evidence), from the project modal or a row action.
const {
  isClosable: isProjectClosable,
  canClose: canCloseJobs,
  open: closeJobOpen,
  closing: closingProject,
  openClose: openCloseJob,
  onSubmit: onCloseJob,
} = useProjectClosure()

const {
  page: projectPage,
  perPage: projectPerPage,
  totalPage: projectTotalPage,
  onChangePage: onChangeProjectPage,
  onChangePerPage: onChangeProjectPerPage,
} = useTablePagination(() => filteredProjects.value.length)

// ── Products tab ──────────────────────────────────────────────

const productSearch = useQuerySyncedRef('productSearch', '', 400)
const productStatusFilter = useQuerySyncedRef('productStatus')

const { hasActive: hasActiveProductFilters, activeCount: activeProductFilterCount, clear: clearProductFilters } = useListFilters({
  search: productSearch,
  filters: [{ ref: productStatusFilter }],
})

// One Filters toggle for both tabs; its badge counts the shown tab's filters.
const activeFilterCount = computed(() => (activeTab.value === 'products' ? activeProductFilterCount.value : activeProjectFilterCount.value))
// The filter bar can be hidden for more table room (remembered per viewer).
const { open: filtersOpen, toggle: toggleFilters } = useFilterBarVisibility('projects')

const productStatusFilterOptions = computed(() => [
  { label: t('admin.products.allStatuses'), value: 'all' },
  { label: t('admin.products.statusActive'), value: 'active' },
  { label: t('admin.products.statusInactive'), value: 'inactive' },
])

const filteredProducts = computed(() => {
  return productsStore.items.filter((product) => {
    const matchSearch = !productSearch.value
      || product.name.toLowerCase().includes(productSearch.value.toLowerCase())
      || product.category.toLowerCase().includes(productSearch.value.toLowerCase())
    const matchStatus = productStatusFilter.value === 'all'
      || (productStatusFilter.value === 'active' && product.is_active)
      || (productStatusFilter.value === 'inactive' && !product.is_active)
    return matchSearch && matchStatus
  })
})

const productRows = computed(() => filteredProducts.value.map(product => ({
  ...product,
  statusBadge: activeBadge(product.is_active, t('admin.products.statusActive'), t('admin.products.statusInactive')),
})))

const productColumns = computed<TableDataColumn[]>(() => [
  { label: t('admin.products.columns.name'), align: 'left', field: 'name' },
  { label: t('admin.products.columns.category'), align: 'left', field: 'category', width: 160 },
  { label: t('admin.products.columns.description'), align: 'left', field: 'description' },
  { label: t('admin.products.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 140 },
  ...(canManageProducts.value
    ? [{
        label: t('admin.products.columns.action'),
        align: 'left' as const,
        field: 'action',
        type: TABLE_CARD_TYPE.ACTION,
        actions: [
          { label: t('admin.products.edit'), emitName: 'edit', isBorderBottom: true },
          { label: t('admin.products.deactivate'), emitName: 'deactivate', isBorderBottom: false },
        ],
      }]
    : []),
])

const {
  page: productPage,
  perPage: productPerPage,
  totalPage: productTotalPage,
  onChangePage: onChangeProductPage,
  onChangePerPage: onChangeProductPerPage,
} = useTablePagination(() => filteredProducts.value.length)

const addProductOpen = ref(false)
const editingProduct = ref<Product | null>(null)

const openAddProduct = () => {
  editingProduct.value = null
  addProductOpen.value = true
}

const openEditProduct = (product: Product) => {
  editingProduct.value = product
  addProductOpen.value = true
}

const onSaveProduct = async (product: { name: string, category: string, description: string, price: number }) => {
  try {
    if (editingProduct.value) {
      await productsStore.update(editingProduct.value.id, product)
      success(t('admin.products.updateSuccess'))
    } else {
      await productsStore.add(product)
      success(t('admin.products.addSuccess'))
    }
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return false
  }
}

const {
  open: deactivateOpen,
  target: deactivateTarget,
  requestDelete: requestDeactivate,
  closeDelete: closeDeactivate,
} = useDeleteConfirm<Product>()

const confirmDeactivate = async () => {
  if (deactivateTarget.value) {
    try {
      await productsStore.deactivate(deactivateTarget.value.id)
      success(t('admin.products.deactivateSuccess'))
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDeactivate()
}
</script>
