<template>
  <CrmListPage
    page-key="campaigns"
    :title="t('crm.campaigns.index.heading')"
    :description="t('crm.campaigns.index.subheading')"
    :actions="headerActions"
    :filter-count="activeFilterCount"
    :can-access="canAccess"
    @clear-filters="clearFilters"
  >
    <template #filters>
      <div class="flex flex-wrap items-center gap-2">
        <div class="w-full sm:w-72">
          <InputText v-model="search" icon="material-symbols:search" :placeholder="t('crm.campaigns.index.searchPlaceholder')" name="campaignSearch" data-cy="campaign-search" />
        </div>
        <!-- A dropdown, not pills: nine types (long in Thai) don't fit one row. -->
        <div class="w-full sm:w-72">
          <InputSelect v-model="typeFilter" :options="typeFilterOptions" name="campaignTypeFilter" data-cy="campaign-type-filter" />
        </div>
      </div>
    </template>

      <div v-if="loading" class="flex flex-col gap-3">
        <USkeleton v-for="i in 3" :key="`campaign-skeleton-${i}`" class="h-20 w-full rounded-lg" />
      </div>

      <!-- Not a TableData page (campaigns render as cards), so it carries
      its own copy of the list pages' empty state: icon, what this list is
      for, and the same create action as the header button. -->
      <div
        v-else-if="campaignsStore.items.length === 0"
        class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-(--color-light-gray-2) px-4 py-10 text-center"
        data-cy="campaigns-empty"
      >
        <GlassIcon name="material-symbols:campaign-outline" />
        <p class="text-base font-medium">{{ t('crm.campaigns.index.emptyTitle') }}</p>
        <p class="max-w-md text-sm text-(--color-gray)">{{ t('crm.campaigns.index.emptyDescription') }}</p>
        <ButtonPrimary
          class="mt-2"
          fit-content
          icon="material-symbols:add"
          :label="t('crm.campaigns.index.startCampaign')"
          @click="navigateTo('/crm/campaigns/new')"
        />
      </div>

      <div v-else class="flex flex-col gap-3">
        <p class="text-xs text-(--color-gray)">{{ t('crm.campaigns.results.hint') }}</p>

        <p v-if="visibleCampaigns.length === 0" class="py-6 text-center text-sm text-(--color-gray)" data-cy="campaigns-no-results">
          {{ t('crm.campaigns.index.noResults') }}
        </p>

        <ContainerTemplate v-for="campaign in visibleCampaigns" :key="campaign.id">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0">
              <NuxtLink :to="`/crm/tasks?campaign_id=${campaign.id}`" class="text-base font-medium hover:underline" :data-cy="`campaign-link-${campaign.id}`">
                {{ campaign.name }}
              </NuxtLink>
              <p class="text-xs text-(--color-gray)">
                {{ t(`crm.campaigns.index.type.${campaign.type}`) }} · {{ dateFormat(campaign.created_at) }}
              </p>
            </div>
            <div class="flex shrink-0 flex-wrap gap-2">
              <ButtonPrimary
                outline
                small
                fit-content
                icon="material-symbols:person-add-outline"
                :label="t('crm.campaigns.index.addPeople')"
                :data-cy="`campaign-add-people-${campaign.id}`"
                @click="navigateTo({ path: '/crm/campaigns/new', query: { campaign_id: campaign.id } })"
              />
              <ButtonPrimary
                outline
                small
                fit-content
                icon="material-symbols:checklist"
                :label="t('crm.campaigns.index.viewTasks')"
                @click="navigateTo(`/crm/tasks?campaign_id=${campaign.id}`)"
              />
            </div>
          </div>

          <CrmCampaignResults v-if="progressFor(campaign.id)" class="mt-4" :progress="progressFor(campaign.id)!" />
          <USkeleton v-else class="mt-4 h-24 w-full" />
        </ContainerTemplate>
      </div>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TASK_ROLES } from '~/constants/roles'

const { t } = useI18n()

useHead({ title: t('crm.campaigns.index.pageTitle') })

// Same gating as /crm/tasks: Campaigns are just a bulk-creation entry point
// for Tasks, so anyone who can see Tasks can see Campaigns.
const { canAccess, guardMounted } = usePageAccess(...TASK_ROLES)

const { notifyApiError } = useApiErrorNotifier()
const { dateFormat } = useFormatter()
const campaignsStore = useCampaignsStore()

const progressByCampaign = ref<Record<number, CampaignProgress>>({})
const loading = ref(false)

guardMounted(async () => {
  loading.value = true
  await campaignsStore.fetchAll().catch(notifyApiError).finally(() => { loading.value = false })
  for (const campaign of campaignsStore.items) {
    campaignsStore.fetchProgress(campaign.id)
      .then((progress) => { progressByCampaign.value[campaign.id] = progress })
      .catch(notifyApiError)
  }
})

// Client-side: the list is one fetch of up to 200 rows, so filtering in
// place keeps the progress already loaded for each card.
const search = ref('')
// USelect can't hold '' as an item value, so "All types" is a sentinel.
const ALL_TYPES = 'all'
const typeFilter = ref(ALL_TYPES)
const typeFilterOptions = computed<Select[]>(() => [
  { label: t('crm.campaigns.index.allTypes'), value: ALL_TYPES },
  ...campaignFilterTypes(campaignsStore.items).map(type => ({ label: t(`crm.campaigns.index.type.${type}`), value: type })),
])
const visibleCampaigns = computed(() => {
  const term = search.value.trim().toLowerCase()
  return campaignsStore.items.filter(campaign =>
    (typeFilter.value === ALL_TYPES || campaign.type === typeFilter.value)
    && (!term || campaign.name.toLowerCase().includes(term)))
})

const headerActions = computed<CrmHeaderAction[]>(() => [
  {
    key: 'start',
    label: t('crm.campaigns.index.startCampaign'),
    mobileLabel: t('layout.headerActions.add'),
    icon: 'material-symbols:campaign-outline',
    primary: true,
    dataCy: 'start-campaign-button',
    onSelect: () => navigateTo('/crm/campaigns/new'),
  },
])

const activeFilterCount = computed(() => (search.value.trim() ? 1 : 0) + (typeFilter.value !== ALL_TYPES ? 1 : 0))
const clearFilters = () => {
  search.value = ''
  typeFilter.value = ALL_TYPES
}

const progressFor = (campaignId: number): CampaignProgress | undefined => progressByCampaign.value[campaignId]
</script>
