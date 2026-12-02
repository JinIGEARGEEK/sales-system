<template>
  <div class="p-5">
    <AccessGate :can-access="canAccess">
      <PageHeader :title="t('crm.campaigns.new.heading')" @back="goBack()" />

      <!-- Simple, non-interactive step indicator — this page is one
           continuously scrolling form rather than gated wizard steps, so
           the three labels below just orient the reader to the sections
           beneath them. -->
      <div class="mb-4 flex flex-wrap items-center gap-2 text-sm text-(--color-gray)">
        <span class="font-medium text-(--color-primary)">1. {{ t('crm.campaigns.new.steps.who') }}</span>
        <UIcon name="material-symbols:chevron-right" />
        <span>2. {{ t('crm.campaigns.new.steps.setup') }}</span>
        <UIcon name="material-symbols:chevron-right" />
        <span>3. {{ t('crm.campaigns.new.steps.review') }}</span>
      </div>

      <ContainerTemplate class="mb-4">
        <CardTitle class="mb-3">{{ t('crm.campaigns.new.step1.heading') }}</CardTitle>
        <div class="flex flex-col gap-4">
          <div>
            <p class="mb-2 text-sm font-medium">{{ t('crm.campaigns.new.step1.entityTypeLabel') }}</p>
            <CrmStatusPill v-model="entityType" :options="entityTypeOptions" data-cy="campaign-entity-type" />
          </div>

          <template v-if="entityType === 'company'">
            <div>
              <p class="mb-2 text-sm font-medium">{{ t('crm.campaigns.new.step1.staleDaysLabel') }}</p>
              <CrmStatusPill v-model="staleDays" :options="staleDaysOptions" />
            </div>

            <div class="flex items-center gap-2">
              <UCheckbox v-model="hasWonDealOnly" data-cy="campaign-has-won-deal-checkbox" />
              <span class="text-sm">{{ t('crm.campaigns.new.step1.hasWonDealOnly') }}</span>
            </div>
          </template>
          <div v-else class="w-full sm:w-72">
            <InputText v-model="entitySearch" :placeholder="t('crm.campaigns.new.step1.searchPlaceholder')" name="entitySearch" />
          </div>

          <div>
            <p class="mb-2 text-sm font-medium" data-cy="campaign-match-count">
              {{ loadingMatches ? t('crm.campaigns.new.step1.matchCountLoading') : t('crm.campaigns.new.step1.matchCount', { count: matchedTotal }) }}
            </p>
            <UAlert
              v-if="!loadingMatches && matchesCapped"
              class="mb-2"
              color="warning"
              variant="subtle"
              icon="material-symbols:warning-outline"
              :title="t('crm.campaigns.new.step1.matchCappedTitle', { shown: matchedTargets.length, total: matchedTotal })"
              :description="t('crm.campaigns.new.step1.matchCappedBody', { shown: matchedTargets.length })"
              data-cy="campaign-match-capped"
            />
            <p v-if="!loadingMatches && matchedTargets.length === 0" class="text-sm text-(--color-gray)">
              {{ t('crm.campaigns.new.step1.noMatches') }}
            </p>
            <div v-else class="flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-lg border border-(--color-light-gray-2) p-3">
              <UBadge v-for="target in matchedTargets" :key="`${target.type}-${target.id}`" color="neutral" variant="subtle">{{ target.name }}</UBadge>
            </div>
          </div>
        </div>
      </ContainerTemplate>

      <ContainerTemplate class="mb-4">
        <CrmCampaignTaskSetupForm
          ref="setupForm"
          :targets="matchedTargets"
          :type-options="typeOptions"
          :name-default="defaultCampaignName"
          :due-date-default="defaultDueDate"
          :assigned-to-default="defaultAssignedTo"
          :setup-heading="t('crm.campaigns.new.steps.setup')"
          :review-heading="t('crm.campaigns.new.steps.review')"
          @submit="onSubmit"
        />
      </ContainerTemplate>

      <div class="flex flex-wrap justify-end gap-3">
        <ButtonPrimary :label="t('crm.campaigns.new.cancel')" cancel @click="goBack()" />
        <ButtonPrimary
          :label="t('crm.components.createCampaignModal.save')"
          :loading="submitting"
          data-cy="campaign-submit-button"
          @click="setupForm?.submit()"
        />
      </div>
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TASK_ROLES } from '~/constants/roles'

const { t, locale } = useI18n()

useHead({ title: t('crm.campaigns.new.pageTitle') })

// Same gating as /crm/campaigns and /crm/tasks — this is just a guided
// entry point for the same bulk-Task-creation action.
const { canAccess } = usePageAccess(...TASK_ROLES)

const { notifyApiError } = useApiErrorNotifier()
const { success, error } = useNotify()
const { buddhistYear, toDateInputValue } = useFormatter()
const companiesStore = useCompaniesStore()
const leadsStore = useLeadsStore()
const contactsStore = useContactsStore()
const campaignsStore = useCampaignsStore()
const userStore = useUserStore()
const { CONTACT_STALE_TIER_DAYS } = useLastContact()
const goBack = useBackNavigation('/crm/campaigns')

// --- Step 1: who to contact -------------------------------------------
// Company keeps its own dedicated stale-days/won-deal filter (FR-CRM-108
// targeting); Lead/Contact are a simple name search — no equivalent
// staleness concept defined for them yet (FR-CRM-112).
const entityTypeOptions = computed<Select[]>(() => [
  { label: t('crm.campaigns.new.step1.entityTypeCompany'), value: 'company' },
  { label: t('crm.campaigns.new.step1.entityTypeLead'), value: 'lead' },
  { label: t('crm.campaigns.new.step1.entityTypeContact'), value: 'contact' },
])
const entityType = ref<'company' | 'lead' | 'contact'>('company')
// Switching target entity resets the campaign type to that entity's own
// default rather than carrying over a choice (e.g. 'upsell') that wouldn't
// make sense for the newly-selected entity.
const typeOptions = computed<CampaignType[]>(() => (entityType.value === 'company' ? ['win_back', 'upsell'] : ['new_channel']))
// A leftover Lead/Contact search term would otherwise silently narrow the
// next entity type's results too (Company doesn't use it, but switching
// straight between Lead and Contact would carry it over invisibly).
watch(entityType, () => { entitySearch.value = '' })

const staleDaysOptions = computed<Select[]>(() => [
  { label: t('crm.campaigns.new.step1.staleDays60'), value: String(CONTACT_STALE_TIER_DAYS.tier1) },
  { label: t('crm.campaigns.new.step1.staleDays90'), value: String(CONTACT_STALE_TIER_DAYS.tier2) },
  { label: t('crm.campaigns.new.step1.staleDays120'), value: String(CONTACT_STALE_TIER_DAYS.tier3) },
])
const staleDays = ref(String(CONTACT_STALE_TIER_DAYS.tier1))
const hasWonDealOnly = ref(false)
const entitySearch = ref('')

const matchedTargets = ref<CampaignTarget[]>([])
// The API's total for the current filters. When it's above the 200 loaded,
// the rest would silently get no task, so the page says so.
const matchedTotal = ref(0)
const matchesCapped = computed(() => matchedTotal.value > matchedTargets.value.length)
const loadingMatches = ref(false)

// Capped at the same 200-row per_page ceiling documented on
// stores/companies.ts's fetchAll (the backend's own hard limit) — fine for
// a marketing push, which targets a bounded segment rather than the full
// customer/lead/contact base.
//
// entityType/staleDays/hasWonDealOnly fire this immediately while
// entitySearch fires it debounced (see below) — two in-flight calls can
// race (e.g. switching entity type right after typing a search), so a
// request token guards against an older response overwriting a newer one.
let matchesRequestId = 0
const fetchMatches = async () => {
  const requestId = ++matchesRequestId
  loadingMatches.value = true
  try {
    let targets: CampaignTarget[]
    let total: number
    if (entityType.value === 'company') {
      const result = await companiesStore.fetchList({
        stale_days: staleDays.value,
        has_won_deal: hasWonDealOnly.value ? 'true' : undefined,
        per_page: 200,
      })
      targets = result.items.map(company => ({ type: 'company' as const, id: company.id, name: company.name }))
      total = result.total
    } else if (entityType.value === 'lead') {
      const result = await leadsStore.fetchList({ search: entitySearch.value || undefined, per_page: 200 })
      targets = result.items.map(lead => ({ type: 'lead' as const, id: lead.id, name: lead.name }))
      total = result.total
    } else {
      const result = await contactsStore.fetchList({ search: entitySearch.value || undefined, per_page: 200 })
      targets = result.items.map(contact => ({ type: 'contact' as const, id: contact.id, name: contact.name }))
      total = result.total
    }
    if (requestId === matchesRequestId) {
      matchedTargets.value = targets
      // ?? for a response without a total: then nothing is known to be cut off.
      matchedTotal.value = total ?? targets.length
    }
  } catch (err) {
    if (requestId === matchesRequestId) notifyApiError(err)
  } finally {
    if (requestId === matchesRequestId) loadingMatches.value = false
  }
}
watch([entityType, staleDays, hasWonDealOnly], fetchMatches, { immediate: true })
// Same manual setTimeout debounce composables/utils/useDebouncedSearch.ts
// uses elsewhere — this page's search box doubles as a filter for whichever
// entity is currently selected, rather than owning its own results cache,
// so it's simpler to debounce inline than to reuse that composable.
let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined
watch(entitySearch, () => {
  clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(fetchMatches, 400)
})

// --- Step 2 defaults -----------------------------------------------------
const now = new Date()
const defaultCampaignName = computed(() => {
  const monthName = new Intl.DateTimeFormat(locale.value === 'th' ? 'th-TH' : 'en-US', { month: 'long' }).format(now)
  return `${t(`crm.campaigns.index.type.${typeOptions.value[0]}`)} – ${monthName} ${buddhistYear(now.getFullYear())}`
})
const defaultDueDate = computed(() => {
  const due = new Date()
  due.setDate(due.getDate() + 7)
  return toDateInputValue(due)
})
const defaultAssignedTo = computed(() => (userStore.id ? String(userStore.id) : ''))

// --- Step 3: confirm -------------------------------------------------------
const setupForm = ref<{ submit: () => void, form: unknown } | null>(null)
const submitting = ref(false)

const { markClean } = useUnsavedChangesGuard(() => [entityType.value, staleDays.value, hasWonDealOnly.value, entitySearch.value, setupForm.value?.form])
// The setup form mounts after this snapshot is taken (and only once
// AccessGate lets it render) — re-baseline once its ref resolves so its
// prefilled defaults don't read as unsaved edits.
watch(setupForm, () => markClean(), { flush: 'post' })

const onSubmit = async (payload: CampaignTaskSetupSubmitPayload) => {
  submitting.value = true
  try {
    const campaign = await campaignsStore.submitCampaignTasks(matchedTargets.value, payload)
    success(t(payload.mode === 'existing' ? 'crm.campaigns.new.addSuccess' : 'crm.campaigns.new.createSuccess', { name: campaign.name, count: matchedTargets.value.length }))
    markClean()
    await navigateTo('/crm/campaigns')
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    submitting.value = false
  }
}
</script>
