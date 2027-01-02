<template>
  <CrmListPage page-key="marketing-case-studies" :title="t('scoping.caseStudies.heading')" :description="t('scoping.caseStudies.subheading')" :actions="headerActions" :filter-count="activeCount" :can-access="canAccess" @clear-filters="clearFilters">
    <template #tabs><MarketingSectionTabs /></template>
    <template #filters>
      <InputText v-model="search" icon="material-symbols:search" :placeholder="t('scoping.caseStudies.search')" name="search" data-cy="case-study-search" />
    </template>

    <div v-if="loading" class="grid grid-cols-1 gap-4 md:grid-cols-2"><USkeleton v-for="n in 4" :key="n" class="h-40 w-full rounded-xl" /></div>
    <TableEmpty
      v-else-if="shown.length === 0"
      icon="material-symbols:workspace-premium-outline"
      :title="t(activeCount > 0 ? 'scoping.caseStudies.noMatch' : 'scoping.caseStudies.empty')"
      :description="activeCount > 0 ? undefined : t('scoping.caseStudies.emptyHint')"
      :filtered="activeCount > 0"
      @clear-filters="clearFilters"
    />
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2" data-cy="case-studies">
      <MarketingPanel v-for="study in shown" :key="study.id" :title="study.title" :hint="[study.client_name, study.industry].filter(Boolean).join(' · ')" :data-cy="`case-study-${study.id}`">
        <template #actions>
          <UDropdownMenu :items="menuOf(study)">
            <UButton size="sm" color="neutral" variant="ghost" icon="material-symbols:more-vert" :aria-label="t('scoping.caseStudies.actions', { name: study.title })" :data-cy="`case-study-menu-${study.id}`" />
          </UDropdownMenu>
        </template>
        <p v-if="study.summary" class="text-sm break-words whitespace-pre-line">{{ study.summary }}</p>
        <p v-if="study.result" class="mt-2 text-sm break-words text-(--color-dark-gray)">{{ study.result }}</p>
        <div class="mt-3 flex flex-wrap items-center gap-1.5">
          <UBadge v-if="!study.is_active" size="sm" color="neutral" variant="outline">{{ t('scoping.caseStudies.hidden') }}</UBadge>
          <UBadge v-for="type in study.work_types" :key="type" size="sm" color="neutral" variant="subtle">{{ workTypeLabel(type) }}</UBadge>
          <UButton v-if="study.url" size="xs" variant="link" icon="material-symbols:open-in-new" :to="study.url" target="_blank" rel="noopener" :label="t('scoping.caseStudies.open')" />
        </div>
      </MarketingPanel>
    </div>

    <template #modals>
      <MarketingCaseStudyModal v-model:open="modalOpen" :study="editing" @submit="onSave" />
      <CrmConfirmDeleteModal v-model:open="deleteOpen" :body="t('scoping.caseStudies.deleteBody', { name: deleteTarget?.title ?? '' })" @confirm="onDelete" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

// Finished work Sales can show a customer; a Deal's Brief & estimate tab
// suggests the ones that fit (CrmDealCaseStudiesCard).
const { t } = useI18n()
useHead({ title: t('scoping.caseStudies.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { copyText } = useCopyText()
const { workTypeLabel } = useScopingLabels()
const scopingStore = useScopingStore()

const search = useQuerySyncedRef('search', '', 400)
const { activeCount, clear: clearFilters } = useListFilters({ search, filters: [] })
const shown = computed(() => {
  const wanted = search.value.trim().toLowerCase()
  return scopingStore.caseStudies.filter(study =>
    [study.title, study.client_name, study.industry, study.summary, study.result, ...study.work_types.map(workTypeLabel)].join(' ').toLowerCase().includes(wanted))
})

const loading = ref(true)
const load = async () => {
  try {
    await scopingStore.fetchCaseStudies()
  } catch (err) {
    notifyApiError(err, load)
  } finally {
    loading.value = false
  }
}
guardMounted(load)

const modalOpen = ref(false)
const editing = ref<CaseStudy | null>(null)
const openEdit = (study: CaseStudy | null) => {
  editing.value = study
  modalOpen.value = true
}
const onSave = async (payload: CaseStudyPayload) => {
  try {
    if (editing.value) await scopingStore.patchCaseStudy(editing.value.id, payload)
    else await scopingStore.addCaseStudy(payload)
    success(t(editing.value ? 'scoping.caseStudies.updated' : 'scoping.caseStudies.added'))
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}
const { open: deleteOpen, target: deleteTarget, requestDelete, closeDelete } = useDeleteConfirm<CaseStudy>()
const onDelete = async () => {
  if (!deleteTarget.value) return
  try {
    await scopingStore.removeCaseStudy(deleteTarget.value.id)
    success(t('scoping.caseStudies.deleted'))
  } catch (err) {
    notifyApiError(err)
  }
  closeDelete()
}
const menuOf = (study: CaseStudy): DropdownMenuItem[] => [
  { label: t('scoping.caseStudies.copy'), icon: 'material-symbols:content-copy-outline', onSelect: () => { copyText(caseStudyMessage(study), t('scoping.caseStudies.copied')) } },
  { label: t('scoping.caseStudies.edit'), icon: 'material-symbols:edit-outline', onSelect: () => openEdit(study) },
  { label: t('scoping.caseStudies.delete'), icon: 'material-symbols:delete-outline', color: 'error', onSelect: () => requestDelete(study) },
]

const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'add', label: t('scoping.caseStudies.add'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'case-study-add', onSelect: () => openEdit(null) },
])
</script>
