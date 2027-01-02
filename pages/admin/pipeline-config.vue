<template>
  <div class="p-5">
    <AccessGate :can-access="canAccess">
    <div class="mb-4">
      <h2 class="text-xl font-medium">{{ t('admin.pipelineConfig.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ t('admin.pipelineConfig.subheading') }}</p>
    </div>

    <UCard class="mb-4" :ui="GLASS_PANEL_UI">
      <div class="flex items-center justify-between">
        <div>
          <CardTitle>{{ t('admin.pipelineConfig.relatedConfig.heading') }}</CardTitle>
          <p class="text-sm text-(--color-gray)">{{ t('admin.pipelineConfig.relatedConfig.tagsHint') }}</p>
        </div>
        <!-- open-in-new (not sell-outline); this card sits above the tab bar
        and could otherwise read as one more tab, when it actually navigates
        clean away to a whole separate page; the icon signals that at a
        glance instead of relying on the hint text alone. -->
        <ButtonPrimary
          :label="t('admin.pipelineConfig.relatedConfig.manageTags')"
          icon="material-symbols:open-in-new"
          outline
          fit-content
          @click="navigateTo('/crm/tags')"
        />
      </div>
    </UCard>

    <!-- Small screens: the one-row tab strip. lg+: a grouped sub-navigation
         on the left (8 sections overflowed the strip). Both are tablists, so
         `?tab=` deep links and getByRole('tab') work at any width. -->
    <TabStrip v-model="activeTab" class="mb-4 lg:hidden" :items="tabItems" data-cy="pipeline-config-tabs" />

    <div class="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-5">
    <nav
      class="sticky top-4 hidden rounded-xl bg-white p-2 shadow-sm lg:block"
      :aria-label="t('admin.pipelineConfig.nav.label')"
      data-cy="pipeline-config-subnav"
    >
      <div role="tablist" aria-orientation="vertical" class="flex flex-col gap-3" @keydown="onSubnavKeydown">
        <div v-for="group in NAV_GROUPS" :key="group.key" class="flex flex-col gap-0.5">
          <p class="px-2 pt-1 text-xs text-(--color-gray)" aria-hidden="true">{{ t(`admin.pipelineConfig.nav.groups.${group.key}`) }}</p>
          <button
            v-for="tab in group.tabs"
            :key="tab"
            type="button"
            role="tab"
            :aria-selected="activeTab === tab"
            :tabindex="activeTab === tab ? 0 : -1"
            class="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-(--color-primary)"
            :class="activeTab === tab ? 'bg-(--color-primary-bg) font-medium text-(--color-primary)' : 'text-(--color-dark-gray) hover:bg-(--color-light-gray-1)'"
            :data-cy="`pipeline-config-nav-${tab}`"
            @click="activeTab = tab"
          >
            <UIcon :name="TAB_ICONS[tab]" class="size-4 shrink-0" aria-hidden="true" />
            <span class="min-w-0">{{ t(`admin.pipelineConfig.tabs.${tab}`) }}</span>
          </button>
        </div>
      </div>
    </nav>
    <div class="min-w-0">

    <div v-if="activeTab === 'stages'">
      <AdminPipelineConfigStagesPanel :loading="stagesLoading" />
    </div>

    <div v-else-if="activeTab === 'revenue'">
      <AdminPipelineConfigSalesQuotaCard />
      <AdminPipelineConfigWeeklyDigestCard />
      <AdminPipelineConfigSalesTargetsPanel :loading="targetsLoading" />
    </div>

    <div v-else-if="activeTab === 'leads'">
      <AdminPipelineConfigLeadStagesPanel :loading="leadStagesLoading" />
      <AdminPipelineConfigLeadSourcesPanel :loading="sourcesLoading" />
      <AdminPipelineConfigLeadScoringPanel :loading="criteriaLoading" />
      <AdminPipelineConfigCampaignLimitCard />
    </div>

    <div v-else-if="activeTab === 'prospects'">
      <AdminPipelineConfigProspectStagesPanel :loading="prospectStagesLoading" />
    </div>

    <div v-else-if="activeTab === 'company'">
      <AdminPipelineConfigIndustriesPanel :loading="industriesLoading" />
      <AdminPipelineConfigCompanySizesPanel :loading="companySizesLoading" />
      <AdminPipelineConfigRevenueSizesPanel :loading="revenueSizesLoading" />
      <AdminPipelineConfigJobTitlesPanel :loading="jobTitlesLoading" />
      <AdminPipelineConfigProductCategoriesPanel :loading="productCategoriesLoading" />
    </div>

    <div v-else-if="activeTab === 'notifications'">
      <!-- Email is optional: alerts always land as Tasks for the owner and in
           the dashboard's Recent Alerts, so "no SMTP" is neutral info, not a
           warning. -->
      <UAlert
        v-if="appSettingsStore.settings"
        class="mb-4"
        :color="appSettingsStore.settings.smtp_configured ? 'success' : 'info'"
        variant="subtle"
        :icon="appSettingsStore.settings.smtp_configured ? 'material-symbols:mark-email-read-outline' : 'material-symbols:info-outline'"
        :title="appSettingsStore.settings.smtp_configured
          ? t('admin.pipelineConfig.notifications.smtpConfigured')
          : t('admin.pipelineConfig.notifications.smtpNotConfigured')"
        data-cy="notifications-email-status"
      />
      <AdminPipelineConfigNotificationRulesPanel :loading="rulesLoading" />
    </div>

    <div v-else-if="activeTab === 'customFields'">
      <AdminPipelineConfigCustomFieldsPanel :loading="customFieldsLoading" />
    </div>
    <div v-else-if="activeTab === 'documents'">
      <AdminPipelineConfigCompanyProfileCard />
    </div>
    <div v-else-if="activeTab === 'estimateRates'">
      <AdminPipelineConfigEstimateRolesPanel :loading="ratesLoading" />
    </div>
    <div v-else-if="activeTab === 'teamBoard'">
      <AdminPipelineConfigTeamBoardLanesPanel :loading="teamLanesLoading" />
    </div>
    </div>
    </div>
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GLASS_PANEL_UI } from '~/constants/ui'

const { t } = useI18n()
const route = useRoute()

useHead({ title: t('admin.pipelineConfig.pageTitle') })

// Admin-only page: gated by layouts/default.vue's nav `roles` filter, this
// page's own `canAccess` guard below (paired with <AccessGate> in the
// template, so a non-Admin who navigates here directly sees an explicit "no
// access" state instead of a page full of components whose data-fetches
// silently 403), and (the real security boundary) every underlying
// /admin/* backend endpoint requiring Admin via RequireRoles.
const { canAccess, guardMounted } = usePageAccess('Admin')

const { notifyApiError } = useApiErrorNotifier()
const pipelineStagesStore = usePipelineStagesStore()
const leadSourcesStore = useLeadSourcesStore()
const prospectStagesStore = useProspectStagesStore()
const leadStagesStore = useLeadStagesStore()
const appSettingsStore = useAppSettingsStore()
const salesTargetsStore = useSalesTargetsStore()
const leadScoringCriteriaStore = useLeadScoringCriteriaStore()
const notificationRulesStore = useNotificationRulesStore()
const industryOptionsStore = useIndustryOptionsStore()
const companySizeOptionsStore = useCompanySizeOptionsStore()
const revenueSizeOptionsStore = useRevenueSizeOptionsStore()
const jobTitleOptionsStore = useJobTitleOptionsStore()
const productCategoryOptionsStore = useProductCategoryOptionsStore()
const customFieldsStore = useCustomFieldsStore()
const teamBoardLanesStore = useTeamBoardLanesStore()
const scopingStore = useScopingStore()

// One section at a time (no child routes), picked by the tab strip (small
// screens) or the grouped sub-navigation (lg+). `?tab=` selects it, so a
// shortcut elsewhere (e.g. the Dashboard's `?tab=revenue`, the Leads pills'
// `?tab=leads`) lands on the right section, and switching rewrites it
// (replace, not push) so a reload or a shared link keeps the section.
// TAB_VALUES is the single list of sections: the strip's items and the
// sub-nav's groups derive from it, so a deep link can't drift out of sync.
const TAB_VALUES = ['stages', 'revenue', 'leads', 'prospects', 'company', 'customFields', 'notifications', 'documents', 'estimateRates', 'teamBoard'] as const
type TabValue = typeof TAB_VALUES[number]
const isTab = (value: unknown): value is TabValue => typeof value === 'string' && TAB_VALUES.includes(value as TabValue)

const NAV_GROUPS: { key: string, tabs: TabValue[] }[] = [
  { key: 'salesPipeline', tabs: ['stages', 'revenue'] },
  { key: 'leads', tabs: ['leads', 'prospects'] },
  { key: 'data', tabs: ['company', 'customFields'] },
  { key: 'automation', tabs: ['notifications'] },
  { key: 'documents', tabs: ['documents'] },
  { key: 'estimates', tabs: ['estimateRates'] },
  { key: 'team', tabs: ['teamBoard'] },
]
const TAB_ICONS: Record<TabValue, string> = {
  stages: 'material-symbols:view-kanban-outline',
  revenue: 'material-symbols:target',
  leads: 'material-symbols:person-search-outline',
  prospects: 'material-symbols:group-add-outline',
  company: 'material-symbols:domain',
  customFields: 'material-symbols:dataset-outline',
  notifications: 'material-symbols:notifications-outline',
  documents: 'material-symbols:description-outline',
  estimateRates: 'material-symbols:calculate-outline',
  teamBoard: 'material-symbols:dashboard-outline',
}

const router = useRouter()
const activeTab = ref<string>(isTab(route.query.tab) ? route.query.tab : 'stages')
watch(activeTab, (tab) => {
  if (route.query.tab !== tab) router.replace({ query: { ...route.query, tab } })
})
// Back/forward or a link to another section while on this page.
watch(() => route.query.tab, (tab) => {
  if (isTab(tab) && tab !== activeTab.value) activeTab.value = tab
})

const tabItems = computed(() => TAB_VALUES.map(value => ({ label: t(`admin.pipelineConfig.tabs.${value}`), value })))

// Arrow keys move between the sub-nav's sections (a vertical tablist).
const onSubnavKeydown = (event: KeyboardEvent) => {
  const keys: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 }
  let index = TAB_VALUES.indexOf(activeTab.value as TabValue)
  if (event.key in keys) index = (index + keys[event.key]! + TAB_VALUES.length) % TAB_VALUES.length
  else if (event.key === 'Home') index = 0
  else if (event.key === 'End') index = TAB_VALUES.length - 1
  else return
  event.preventDefault()
  const list = event.currentTarget as HTMLElement | null
  activeTab.value = TAB_VALUES[index]!
  nextTick(() => list?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus())
}

const stagesLoading = ref(false)
const sourcesLoading = ref(false)
const prospectStagesLoading = ref(false)
const leadStagesLoading = ref(false)
const targetsLoading = ref(false)
const criteriaLoading = ref(false)
const rulesLoading = ref(false)
const industriesLoading = ref(false)
const companySizesLoading = ref(false)
const revenueSizesLoading = ref(false)
const jobTitlesLoading = ref(false)
const productCategoriesLoading = ref(false)
const customFieldsLoading = ref(false)
const teamLanesLoading = ref(false)
const ratesLoading = ref(false)

guardMounted(async () => {
  stagesLoading.value = true
  pipelineStagesStore.fetchAll().catch(notifyApiError).finally(() => { stagesLoading.value = false })
  sourcesLoading.value = true
  leadSourcesStore.fetchAll().catch(notifyApiError).finally(() => { sourcesLoading.value = false })
  leadStagesLoading.value = true
  leadStagesStore.fetchAll().catch(notifyApiError).finally(() => { leadStagesLoading.value = false })
  prospectStagesLoading.value = true
  prospectStagesStore.fetchAll().catch(notifyApiError).finally(() => { prospectStagesLoading.value = false })
  targetsLoading.value = true
  salesTargetsStore.fetchAll().catch(notifyApiError).finally(() => { targetsLoading.value = false })
  criteriaLoading.value = true
  leadScoringCriteriaStore.fetchAll().catch(notifyApiError).finally(() => { criteriaLoading.value = false })
  rulesLoading.value = true
  notificationRulesStore.fetchAll().catch(notifyApiError).finally(() => { rulesLoading.value = false })
  industriesLoading.value = true
  industryOptionsStore.fetchAll().catch(notifyApiError).finally(() => { industriesLoading.value = false })
  companySizesLoading.value = true
  companySizeOptionsStore.fetchAll().catch(notifyApiError).finally(() => { companySizesLoading.value = false })
  revenueSizesLoading.value = true
  revenueSizeOptionsStore.fetchAll().catch(notifyApiError).finally(() => { revenueSizesLoading.value = false })
  jobTitlesLoading.value = true
  jobTitleOptionsStore.fetchAll().catch(notifyApiError).finally(() => { jobTitlesLoading.value = false })
  productCategoriesLoading.value = true
  productCategoryOptionsStore.fetchAll().catch(notifyApiError).finally(() => { productCategoriesLoading.value = false })
  customFieldsLoading.value = true
  customFieldsStore.fetchAll().catch(notifyApiError).finally(() => { customFieldsLoading.value = false })
  ratesLoading.value = true
  scopingStore.fetchRoles().catch(notifyApiError).finally(() => { ratesLoading.value = false })
  teamLanesLoading.value = true
  teamBoardLanesStore.fetchAll(true).catch(notifyApiError).finally(() => { teamLanesLoading.value = false })
  try {
    await appSettingsStore.fetchAll()
  } catch (err) {
    notifyApiError(err)
  }
})
</script>
