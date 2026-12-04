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
              <CrmStatusPill v-model="staleDays" :options="staleDaysOptions" data-cy="campaign-stale-days" />
            </div>

            <div class="flex items-center gap-2">
              <UCheckbox v-model="hasWonDealOnly" data-cy="campaign-has-won-deal-checkbox" />
              <span class="text-sm">{{ t('crm.campaigns.new.step1.hasWonDealOnly') }}</span>
            </div>
          </template>
          <div v-else-if="entityType === 'lead'">
            <p class="mb-2 text-sm font-medium">{{ t('crm.campaigns.new.step1.scoreLabel') }}</p>
            <CrmStatusPill v-model="scoreBand" :options="scoreBandOptions" data-cy="campaign-score-band" />
          </div>
          <div v-if="entityType !== 'company'">
            <p class="mb-2 text-sm font-medium">{{ t('crm.campaigns.new.step1.consentLabel') }}</p>
            <CrmStatusPill v-model="consent" :options="consentOptions" data-cy="campaign-consent" />
          </div>

          <!-- Narrow the group further: name, plus the same tag/industry/
          status the list pages filter on. "All" leaves a filter off. -->
          <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <div class="w-full sm:w-64">
              <InputText v-model="entitySearch" :placeholder="t('crm.campaigns.new.step1.searchPlaceholder')" name="entitySearch" data-cy="campaign-search-input" />
            </div>
            <div v-if="entityType === 'company'" class="w-full sm:w-48">
              <InputSelect
                v-model="industry"
                :options="[{ label: t('crm.campaigns.new.step1.allIndustries'), value: ALL }, ...industryOptionsStore.activeOptions]"
                name="campaignIndustry"
                data-cy="campaign-industry-filter"
              />
            </div>
            <div v-if="entityType === 'lead'" class="w-full sm:w-48">
              <InputSelect
                v-model="leadStatus"
                :options="[{ label: t('crm.campaigns.new.step1.allStatuses'), value: ALL }, ...leadStagesStore.activeOptions]"
                name="campaignLeadStatus"
                data-cy="campaign-lead-status-filter"
              />
            </div>
            <div class="w-full sm:w-48">
              <InputSelect
                v-model="tag"
                :options="[{ label: t('crm.campaigns.new.step1.allTags'), value: ALL }, ...tagOptions]"
                name="campaignTag"
                data-cy="campaign-tag-filter"
              />
            </div>
          </div>

          <div>
            <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <p class="text-sm font-medium" data-cy="campaign-match-count">
                <template v-if="loadingMatches">{{ t('crm.campaigns.new.step1.matchCountLoading') }}</template>
                <template v-else-if="excludedCount > 0">{{ t('crm.campaigns.new.step1.selectedCount', { selected: selectedTargets.length, count: matchedTotal }) }}</template>
                <template v-else>{{ t('crm.campaigns.new.step1.matchCount', { count: matchedTotal }) }}</template>
              </p>
              <UButton
                v-if="!loadingMatches && excludedCount > 0"
                variant="link"
                size="sm"
                class="p-0"
                :label="t('crm.campaigns.new.step1.addAllBack')"
                data-cy="campaign-add-all-back"
                @click="addAllBack"
              />
            </div>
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
            <template v-else>
              <p class="mb-2 text-xs text-(--color-gray)">{{ t('crm.campaigns.new.step1.removeHint') }}</p>
              <!-- Each match is a chip that can be taken out of (and put back
              into) this campaign: the filters find the group, the chips let
              Marketing drop the odd record that shouldn't get a task. -->
              <div class="flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-lg border border-(--color-light-gray-2) p-3">
                <button
                  v-for="target in matchedTargets"
                  :key="targetKey(target)"
                  type="button"
                  class="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-xs"
                  :class="isExcluded(target)
                    ? 'border border-dashed border-(--color-light-gray-2) text-(--color-gray) line-through'
                    : 'border border-(--color-light-gray-2) bg-(--color-light-gray-1) text-(--color-black)'"
                  :aria-pressed="!isExcluded(target)"
                  :aria-label="t(isExcluded(target) ? 'crm.campaigns.new.step1.addBack' : 'crm.campaigns.new.step1.remove', { name: target.name })"
                  :data-cy="`campaign-target-${targetKey(target)}`"
                  @click="toggleTarget(target)"
                >
                  {{ target.name }}
                  <UIcon :name="isExcluded(target) ? 'material-symbols:add' : 'material-symbols:close'" class="size-3.5" />
                </button>
              </div>
            </template>
          </div>
        </div>
      </ContainerTemplate>

      <ContainerTemplate class="mb-4">
        <CrmCampaignTaskSetupForm
          ref="setupForm"
          :targets="selectedTargets"
          :default-type="defaultType"
          :campaign-id-default="campaignIdFromQuery"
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
import { LEAD_SCORE_GRADES, LEAD_SCORE_STAGES } from '~/composables/utils/useLeadScoring'

const { t, locale } = useI18n()

useHead({ title: t('crm.campaigns.new.pageTitle') })

// Same gating as /crm/campaigns and /crm/tasks — this is just a guided
// entry point for the same bulk-Task-creation action.
const { canAccess } = usePageAccess(...TASK_ROLES)

const { notifyApiError } = useApiErrorNotifier()
const { success, error } = useNotify()
const { buddhistYear, toDateInputValue } = useFormatter()
const companiesStore = useCompaniesStore()
const tagsStore = useTagsStore()
const industryOptionsStore = useIndustryOptionsStore()
const leadStagesStore = useLeadStagesStore()
const leadScoringStore = useLeadScoringCriteriaStore()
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
// Only a suggestion: the setup form offers every campaign type for any
// target, and keeps the user's own pick once they've made one.
const defaultType = computed<CampaignType>(() => (entityType.value === 'company' ? 'win_back' : 'new_channel'))
// Leftover filters or removed chips would otherwise silently carry over to
// the next entity type's results.
watch(entityType, () => {
  entitySearch.value = ''
  tag.value = ALL
  industry.value = ALL
  leadStatus.value = ALL
  scoreBand.value = ''
  excludedKeys.value = new Set()
})

// "Add people" on the Campaigns list lands here with ?campaign_id= so the
// setup form starts in "Add to existing campaign" with it picked.
const route = useRoute()
const campaignIdFromQuery = Number(route.query.campaign_id) || undefined

const staleDaysOptions = computed<Select[]>(() => [
  { label: t('crm.campaigns.new.step1.staleDaysAny'), value: '' },
  { label: t('crm.campaigns.new.step1.staleDays60'), value: String(CONTACT_STALE_TIER_DAYS.tier1) },
  { label: t('crm.campaigns.new.step1.staleDays90'), value: String(CONTACT_STALE_TIER_DAYS.tier2) },
  { label: t('crm.campaigns.new.step1.staleDays120'), value: String(CONTACT_STALE_TIER_DAYS.tier3) },
])
const staleDays = ref(String(CONTACT_STALE_TIER_DAYS.tier1))
const hasWonDealOnly = ref(false)
const entitySearch = ref('')

// Audience filters, all optional (ALL = off). Options come from the same
// stores the list pages use; every one maps onto an existing list-API filter.
const ALL = 'all'
const tag = ref(ALL)
const industry = ref(ALL)
const leadStatus = ref(ALL)
const scoreBand = ref('')
const tagOptions = computed<Select[]>(() =>
  tagsStore.items.filter(item => item.status === 'active').map(item => ({ label: item.name, value: item.name })))
// Bands follow the configured scoring style (Cold to Hot, or A to D), hottest first.
const scoreBandOptions = computed<Select[]>(() => {
  const bands = leadScoringStore.model?.band_style === 'grades' ? LEAD_SCORE_GRADES : LEAD_SCORE_STAGES
  return [
    { label: t('crm.campaigns.new.step1.anyScore'), value: '' },
    ...[...bands].reverse().map(band => ({ label: t(`leadScoring.bands.${band.key}.name`), value: band.key })),
  ]
})
// PDPA: people who opted out of marketing are left out unless the user
// narrows further to only those who agreed. Leads/Contacts only; Companies
// carry no consent of their own.
const consent = ref<'not_declined' | 'true'>('not_declined')
const consentOptions = computed<Select[]>(() => [
  { label: t('crm.campaigns.new.step1.consentNotDeclined'), value: 'not_declined' },
  { label: t('crm.campaigns.new.step1.consentAgreedOnly'), value: 'true' },
])
const optional = (value: string) => (value && value !== ALL ? value : undefined)

onMounted(() => {
  if (tagsStore.items.length === 0) tagsStore.fetchAll().catch(notifyApiError)
  if (industryOptionsStore.items.length === 0) industryOptionsStore.fetchAll().catch(notifyApiError)
  leadStagesStore.ensureLoaded()
  // Only labels the band pills; without it they fall back to Cold to Hot.
  if (!leadScoringStore.model) leadScoringStore.fetchModel({ skipErrorRedirect: true }).catch(() => {})
})

const matchedTargets = ref<CampaignTarget[]>([])
// The API's total for the current filters. When it's above the 200 loaded,
// the rest would silently get no task, so the page says so.
const matchedTotal = ref(0)
const matchesCapped = computed(() => matchedTotal.value > matchedTargets.value.length)
const loadingMatches = ref(false)

// Matches the user took out by hand, keyed `${type}-${id}` so a removal
// survives a refetch (e.g. typing in the search box) and only clears on
// "Add all back" or an entity-type switch.
const excludedKeys = ref(new Set<string>())
const targetKey = (target: CampaignTarget) => `${target.type}-${target.id}`
const isExcluded = (target: CampaignTarget) => excludedKeys.value.has(targetKey(target))
const toggleTarget = (target: CampaignTarget) => {
  const next = new Set(excludedKeys.value)
  if (!next.delete(targetKey(target))) next.add(targetKey(target))
  excludedKeys.value = next
}
const addAllBack = () => { excludedKeys.value = new Set() }
const selectedTargets = computed(() => matchedTargets.value.filter(target => !isExcluded(target)))
const excludedCount = computed(() => matchedTargets.value.length - selectedTargets.value.length)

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
        stale_days: staleDays.value || undefined,
        search: entitySearch.value || undefined,
        tag: optional(tag.value),
        industry: optional(industry.value),
        has_won_deal: hasWonDealOnly.value ? 'true' : undefined,
        per_page: 200,
      })
      targets = result.items.map(company => ({ type: 'company' as const, id: company.id, name: company.name }))
      total = result.total
    } else if (entityType.value === 'lead') {
      const result = await leadsStore.fetchList({
        search: entitySearch.value || undefined,
        tag: optional(tag.value),
        status: optional(leadStatus.value),
        score_band: optional(scoreBand.value),
        marketing_consent: consent.value,
        per_page: 200,
      })
      targets = result.items.map(lead => ({ type: 'lead' as const, id: lead.id, name: lead.name }))
      total = result.total
    } else {
      const result = await contactsStore.fetchList({ search: entitySearch.value || undefined, tag: optional(tag.value), marketing_consent: consent.value, per_page: 200 })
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
watch([entityType, staleDays, hasWonDealOnly, tag, industry, leadStatus, scoreBand, consent], fetchMatches, { immediate: true })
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
  return `${t(`crm.campaigns.index.type.${defaultType.value}`)} – ${monthName} ${buddhistYear(now.getFullYear())}`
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

const { markClean } = useUnsavedChangesGuard(() => [entityType.value, staleDays.value, hasWonDealOnly.value, entitySearch.value, tag.value, industry.value, leadStatus.value, scoreBand.value, consent.value, [...excludedKeys.value], setupForm.value?.form])
// The setup form mounts after this snapshot is taken (and only once
// AccessGate lets it render) — re-baseline once its ref resolves so its
// prefilled defaults don't read as unsaved edits.
watch(setupForm, () => markClean(), { flush: 'post' })

const onSubmit = async (payload: CampaignTaskSetupSubmitPayload) => {
  const targets = selectedTargets.value
  if (targets.length === 0) {
    error(t('crm.campaigns.new.noneSelected'))
    return
  }
  submitting.value = true
  try {
    const campaign = await campaignsStore.submitCampaignTasks(targets, payload)
    success(t(payload.mode === 'existing' ? 'crm.campaigns.new.addSuccess' : 'crm.campaigns.new.createSuccess', { name: campaign.name, count: targets.length }))
    markClean()
    await navigateTo('/crm/campaigns')
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    submitting.value = false
  }
}
</script>
