<template>
  <div class="p-5">
    <AccessGate :can-access="canAccess">
      <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="text-xl font-medium">{{ t('crm.adCampaigns.index.heading') }}</h2>
          <p class="max-w-3xl text-sm text-(--color-gray)">{{ t('crm.adCampaigns.index.subheading') }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <CrmFilterToggle :open="filtersOpen" :count="activeFilterCount" controls="ad-campaigns-filter-bar" @toggle="toggleFilters" />
          <ButtonPrimary
            :label="t('crm.adCampaigns.index.performanceReport')"
            icon="material-symbols:query-stats"
            outline
            data-cy="ad-campaigns-report"
            @click="navigateTo('/crm/reports/ad-performance')"
          />
          <ButtonPrimary
            :label="t('crm.adCampaigns.index.importSpend')"
            icon="material-symbols:upload-file-outline"
            outline
            data-cy="ad-campaigns-import"
            @click="importOpen = true"
          />
          <ButtonPrimary
            :label="t('crm.adCampaigns.index.addCampaign')"
            icon="material-symbols:add"
            data-cy="ad-campaigns-add"
            @click="openAdd"
          />
        </div>
      </div>

      <CrmFiltersHiddenHint :open="filtersOpen" :count="activeFilterCount" @show="toggleFilters" @clear="clearFilters" />
      <CrmFilterBar v-show="filtersOpen" id="ad-campaigns-filter-bar" class="mb-4">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div class="flex-1">
            <InputText
              v-model="search"
              icon="material-symbols:search"
              :placeholder="t('crm.adCampaigns.index.searchPlaceholder')"
              name="search"
              data-cy="ad-campaigns-search"
            />
          </div>
          <div class="w-full sm:w-48">
            <InputSelect v-model="platformFilter" :options="platformFilterOptions" :aria-label="t('crm.adCampaigns.index.columns.platform')" name="platformFilter" />
          </div>
          <div class="w-full sm:w-48">
            <InputSelect v-model="statusFilter" :options="statusFilterOptions" :aria-label="t('crm.adCampaigns.index.columns.status')" name="statusFilter" />
          </div>
        </div>
      </CrmFilterBar>

      <TableData
        v-model:page="page"
        :columns="columns"
        :rows="rows"
        :total="rows.length"
        :total-page="totalPage"
        :per-page="perPage"
        :loading="loading"
        :empty-title="t('crm.adCampaigns.index.emptyTitle')"
        :empty-description="t('crm.adCampaigns.index.emptyDescription')"
        empty-icon="material-symbols:ads-click"
        :empty-action-label="t('crm.adCampaigns.index.addCampaign')"
        :filtered="hasActiveFilters"
        data-cy="ad-campaigns-table"
        @empty-action="openAdd"
        @clear-filters="clearFilters"
        @change-page="onChangePage"
        @change-per-page="onChangePerPage"
        @edit="openEdit"
        @spend="openSpend"
        @delete="requestDelete"
      />

      <CrmAdCampaignModal v-model:open="editOpen" :campaign="editing" @submit="onSave" />
      <CrmAdSpendModal v-model:open="spendOpen" :campaign="spendCampaign" @update:open="onSpendClosed" />
      <CrmAdSpendImportModal v-model:open="importOpen" @imported="fetchList" />
      <CrmConfirmDeleteModal
        v-model:open="deleteOpen"
        :name="deleteTarget?.name || ''"
        :body="deleteTarget ? t('crm.adCampaigns.index.deleteBody', { name: deleteTarget.name }) : undefined"
        @confirm="confirmDelete"
      />
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { AD_CAMPAIGN_ROLES } from '~/constants/roles'

// Ad campaigns (2026-12-05): Marketing's list of the ads it runs, with
// monthly spend (typed in per campaign or imported from the platform's CSV
// export). Records are linked to a campaign through their attribution
// fields (CrmAdAttributionFields); the Ad performance report sets the spend
// against what they brought in.
const { t } = useI18n()

useHead({ title: t('crm.adCampaigns.index.pageTitle') })

const { currency, dateFormat } = useFormatter()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { platformLabel, platformOptions } = useAdPlatforms()
const adCampaignsStore = useAdCampaignsStore()

const { canAccess, guardMounted } = usePageAccess(...AD_CAMPAIGN_ROLES)

const search = useQuerySyncedRef('search', '', 400)
const platformFilter = useQuerySyncedRef('platform')
const statusFilter = useQuerySyncedRef('status')

const { hasActive: hasActiveFilters, activeCount: activeFilterCount, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: platformFilter }, { ref: statusFilter }],
})
// The filter bar can be hidden for more table room (remembered per viewer).
const { open: filtersOpen, toggle: toggleFilters } = useFilterBarVisibility('ad-campaigns')

const platformFilterOptions = computed<Select[]>(() => [
  { label: t('crm.adCampaigns.index.allPlatforms'), value: 'all' },
  ...platformOptions.value,
])
const statusFilterOptions = computed<Select[]>(() => [
  { label: t('crm.adCampaigns.index.allStatuses'), value: 'all' },
  { label: t('crm.adCampaigns.statuses.active'), value: 'active' },
  { label: t('crm.adCampaigns.statuses.ended'), value: 'ended' },
])

const loading = ref(false)
const fetchList = async () => {
  if (!canAccess.value) return
  loading.value = true
  try {
    await adCampaignsStore.fetchAll({
      search: search.value || undefined,
      platform: platformFilter.value !== 'all' ? platformFilter.value as AdPlatform : undefined,
      status: statusFilter.value !== 'all' ? statusFilter.value as AdCampaignStatus : undefined,
    })
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}

guardMounted(fetchList)
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(fetchList, 400)
})
watch([platformFilter, statusFilter], fetchList)
onBeforeUnmount(() => clearTimeout(searchTimer))

const formatDay = (value: string) => dateFormat(dateOnlyToLocalNoon(value))
const datesText = (campaign: AdCampaign) => {
  if (campaign.start_date && campaign.end_date) return t('crm.adCampaigns.index.dateRange', { from: formatDay(campaign.start_date), to: formatDay(campaign.end_date) })
  if (campaign.start_date) return t('crm.adCampaigns.index.dateFrom', { from: formatDay(campaign.start_date) })
  if (campaign.end_date) return t('crm.adCampaigns.index.dateUntil', { to: formatDay(campaign.end_date) })
  return '-'
}

const rows = computed(() => adCampaignsStore.items.map(campaign => ({
  ...campaign,
  platformBadge: { title: platformLabel(campaign.platform), color: 'info', isNoData: false },
  utmDisplay: campaign.utm_campaign || '-',
  datesDisplay: datesText(campaign),
  budgetDisplay: campaign.budget === null ? '-' : currency(campaign.budget),
  spendDisplay: currency(campaign.total_spend),
  statusBadge: {
    title: t(`crm.adCampaigns.statuses.${campaign.status}`),
    color: campaign.status === 'active' ? 'success' : 'neutral',
    isNoData: false,
  },
})))

const { page, perPage, totalPage, onChangePage, onChangePerPage } = useTablePagination(() => rows.value.length)

const columns = computed<TableDataColumn[]>(() => [
  { label: t('crm.adCampaigns.index.columns.name'), align: 'left', field: 'name' },
  { label: t('crm.adCampaigns.index.columns.platform'), align: 'left', field: 'platformBadge', type: TABLE_CARD_TYPE.STATUS, width: 120 },
  { label: t('crm.adCampaigns.index.columns.utmCampaign'), align: 'left', field: 'utmDisplay', width: 160 },
  { label: t('crm.adCampaigns.index.columns.dates'), align: 'left', field: 'datesDisplay', width: 210 },
  { label: t('crm.adCampaigns.index.columns.budget'), align: 'left', field: 'budgetDisplay', width: 130 },
  { label: t('crm.adCampaigns.index.columns.totalSpend'), align: 'left', field: 'spendDisplay', width: 130 },
  { label: t('crm.adCampaigns.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 110 },
  {
    label: t('crm.adCampaigns.index.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('crm.adCampaigns.index.actions.edit'), emitName: 'edit', isBorderBottom: true },
      { label: t('crm.adCampaigns.index.actions.spend'), emitName: 'spend', isBorderBottom: true },
      { label: t('crm.adCampaigns.index.actions.delete'), emitName: 'delete', isBorderBottom: false },
    ],
  },
])

// Add / Edit
const editOpen = ref(false)
const editing = ref<AdCampaign | null>(null)
const openAdd = () => {
  editing.value = null
  editOpen.value = true
}
const openEdit = (row: AdCampaign) => {
  editing.value = adCampaignsStore.items.find(c => c.id === row.id) ?? null
  editOpen.value = true
}

const onSave = async (payload: AdCampaignPayload) => {
  try {
    if (editing.value) {
      await adCampaignsStore.update(editing.value.id, payload)
      success(t('crm.adCampaigns.index.updateSuccess'))
    } else {
      await adCampaignsStore.create(payload)
      success(t('crm.adCampaigns.index.createSuccess'))
    }
  } catch (err) {
    // A utm_campaign another campaign already uses is a 409 with
    // fields.utm_campaign ["duplicate"]; a 422 has its own fields. Either way
    // the modal marks them (submitFailure).
    error(getApiErrorStatus(err) === 409 ? t('crm.adCampaigns.index.utmTaken') : getApiErrorMessage(err, t('global.genericError')))
    return submitFailure(err)
  }
}

// Import
const importOpen = ref(false)

// Spend
const spendOpen = ref(false)
const spendCampaign = ref<AdCampaign | null>(null)
const openSpend = (row: AdCampaign) => {
  spendCampaign.value = adCampaignsStore.items.find(c => c.id === row.id) ?? null
  spendOpen.value = true
}
const onSpendClosed = (open: boolean) => {
  if (!open) spendCampaign.value = null
}

// Delete
const { open: deleteOpen, target: deleteTarget, requestDelete, closeDelete } = useDeleteConfirm<AdCampaign>()
const confirmDelete = async () => {
  if (deleteTarget.value) {
    try {
      await adCampaignsStore.remove(deleteTarget.value.id)
      success(t('crm.adCampaigns.index.deleteSuccess'))
    } catch (err) {
      notifyApiError(err)
    }
  }
  closeDelete()
}
</script>
