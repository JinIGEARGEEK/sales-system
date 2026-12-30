<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.deals.create.heading')"
      :subtitle="t('crm.deals.create.subheading')"
      @back="goBack()"
    />

    <UAlert
      v-if="duplicateDeals.length > 0"
      class="mb-4"
      color="warning"
      variant="subtle"
      icon="material-symbols:warning-outline"
      :title="t('crm.deals.create.duplicateWarningTitle')"
    >
      <template #description>
        <p>{{ t('crm.deals.create.duplicateWarningBody') }}</p>
        <ul class="mt-2 list-disc pl-5">
          <li v-for="dup in duplicateDeals" :key="dup.id">
            <NuxtLink :to="`/crm/deals/${dup.id}`" class="font-medium hover:underline">{{ dup.title }}</NuxtLink>
            <span class="text-(--color-gray)"> · {{ dup.stage }}</span>
          </li>
        </ul>
      </template>
    </UAlert>

    <!-- The Lead was converted meanwhile (another tab/user, or a double
         submit): converting again is a 409; point at the Deal it became. -->
    <UAlert
      v-if="alreadyConverted"
      class="mb-4"
      color="warning"
      variant="subtle"
      icon="material-symbols:info-outline"
      :title="t('crm.deals.create.alreadyConvertedTitle')"
      :description="t('crm.deals.create.alreadyConvertedBody')"
      :actions="alreadyConverted.dealId ? [{ label: t('crm.deals.create.openExistingDeal'), to: `/crm/deals/${alreadyConverted.dealId}`, color: 'primary', variant: 'solid', icon: 'material-symbols:open-in-new' }] : undefined"
      data-cy="deal-create-already-converted"
    />

    <ContainerTemplate>
      <Form @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <InputText v-model="form.title" :label="t('crm.deals.create.dealTitle')" :placeholder="t('crm.deals.create.dealTitlePlaceholder')" name="title" rules="required" />
          <InputCompanySelect v-model="form.company_id" :label="t('crm.deals.create.company')" :placeholder="t('crm.deals.create.companyPlaceholder')" name="company_id" rules="required" />
          <!-- Required (the API needs a contact_id), except when converting
               a Lead: the conversion creates the Contact from the Lead. A
               Company with no Contacts gets "Add contact" in place. -->
          <div>
            <InputSelect v-model="form.contact_id" :options="contactOptions" :label="t('crm.deals.create.primaryContact')" :placeholder="t('crm.deals.create.primaryContactPlaceholder')" name="contact_id" :rules="originatingLead ? '' : 'required'" :disable="!form.company_id || contactOptions.length === 0" />
            <p v-if="form.company_id && !contactsLoading && contactOptions.length === 0" class="mt-1 flex flex-wrap items-center gap-1 text-xs text-(--color-gray)" data-cy="deal-no-contacts">
              {{ t('crm.deals.create.noContactsYet') }}
              <UButton variant="link" size="xs" class="p-0" icon="material-symbols:person-add-outline" :label="t('crm.deals.create.addContact')" data-cy="deal-add-contact" @click="openAddContact" />
            </p>
          </div>
          <InputText v-model="form.value" thousands :decimals="2" :label="t('crm.deals.create.dealValue')" :placeholder="t('crm.deals.create.dealValuePlaceholder')" name="value" :rules="valueRules" />
          <InputSelect v-model="form.stage" :options="pipelineStagesStore.activeOptions" :label="t('crm.deals.create.stage')" :placeholder="t('crm.deals.create.stagePlaceholder')" name="stage" rules="required" />
          <div>
            <InputSelect v-model="form.forecast_category" :options="FORECAST_CATEGORY_OPTIONS" :label="t('crm.deals.create.forecastCategory')" name="forecast_category" />
            <UBadge v-if="form.forecast_category" class="mt-1" :color="forecastCategoryColor(form.forecast_category)" variant="subtle">{{ form.forecast_category }}</UBadge>
          </div>
          <InputDatePicker v-model="form.expected_close_date" :label="t('crm.deals.create.expectedCloseDate')" name="expected_close_date" :rules="closeDateRules" data-cy="deal-expected-close-date" />
          <CrmTeamMemberSelect v-model="form.assigned_to" name="assigned_to" />
          <div class="grid grid-cols-1 gap-3 rounded-lg border border-sky-300 bg-sky-50 p-3 md:col-span-2 md:grid-cols-2">
            <InputSelect
              v-model="form.business_unit"
              :options="BUSINESS_UNIT_OPTIONS"
              :label="t('crm.deals.create.businessUnit')"
              :placeholder="t('crm.deals.create.businessUnitPlaceholder')"
              name="business_unit"
            />
            <CrmBusinessUnitItemField
              v-if="form.business_unit"
              v-model="form.business_unit_item"
              :business-unit="form.business_unit"
              :company-id="form.company_id"
              :options="businessUnitItemOptions"
            />
          </div>
          <!-- Creating straight into a Lost stage needs the reason, same as
               moving a Deal there later (the API rejects it without one). -->
          <InputSelect
            v-if="pipelineStagesStore.isLostStage(form.stage)"
            v-model="form.lost_reason"
            :options="LOST_REASON_OPTIONS"
            :label="t('crm.deals.detail.lostReason')"
            :placeholder="t('crm.deals.detail.lostReasonPlaceholder')"
            name="lost_reason"
            rules="required"
            data-cy="deal-create-lost-reason"
          />
          <CrmAdAttributionFields v-model="form.attribution" />
          <CrmCustomFieldInputs v-model="form.custom_fields" entity="deal" />
        </div>

        <div class="mt-4 flex gap-3">
          <ButtonPrimary :label="t('crm.deals.create.createDeal')" type="submit" :loading="loading" data-cy="deal-create-submit" />
          <ButtonPrimary :label="t('crm.deals.create.cancel')" cancel data-cy="deal-create-cancel" @click="goBack()" />
        </div>
      </Form>
    </ContainerTemplate>

    <CrmQuickAddContactModal
      v-model:open="addContactOpen"
      :company-id="form.company_id ? Number(form.company_id) : null"
      :company-name="addContactCompanyName"
      @saved="onContactAdded"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { isAxiosError } from 'axios'
import { BUSINESS_UNIT_OPTIONS, FORECAST_CATEGORY_OPTIONS, LOST_REASON_OPTIONS, findDuplicateDeals, stageDefaultForecastCategory } from '~/constants/mockData'

const { t } = useI18n()
const showFieldErrors = useApiFieldErrors()

useHead({ title: t('crm.deals.create.pageTitle') })

const route = useRoute()
const { success } = useNotify()
const notifyStageChangeError = useStageChangeErrorNotifier()
const { notifyApiError } = useApiErrorNotifier()
const companiesStore = useCompaniesStore()
const contactsStore = useContactsStore()
const leadsStore = useLeadsStore()
const dealsStore = useDealsStore()
const productsStore = useProductsStore()
const pipelineStagesStore = usePipelineStagesStore()
const { definitions: customFieldDefs, fieldNames: customFieldNames } = useCustomFields('deal')

// Always back to the Deals list: see the matching note in
// pages/crm/deals/[id].vue for why this doesn't use useBackNavigation here.
const goBack = () => navigateTo('/crm/deals')

onMounted(() => {
  // Companies aren't preloaded here, InputCompanySelect below searches the
  // server as the rep types instead of filtering a capped preloaded list
  // (companiesStore.fetchAll() is capped at 200, newest-first, and can miss
  // an older Company entirely, see api-system-spec.md's NFR-003 note).
  // Contacts/Deals/Projects (for business-unit items) are scoped-fetched
  // per-Company below instead of a blanket fetchAll(), same reasoning.
  if (leadOriginId.value && !leadsStore.items.some(l => l.id === leadOriginId.value)) {
    leadsStore.fetchOne(leadOriginId.value).catch(notifyApiError)
  }
  if (productsStore.items.length === 0) productsStore.fetchAll().catch(notifyApiError)
  if (pipelineStagesStore.items.length === 0) pipelineStagesStore.fetchAll().catch(notifyApiError)
})

const leadOriginId = computed(() => route.query.lead_id ? Number(route.query.lead_id) : null)
// leadsStore.items is fetched asynchronously (onMounted, above), so on a
// fresh page load (e.g. a direct/bookmarked URL, or a hard refresh) it's
// still empty at setup time; this must stay reactive rather than a
// one-time lookup, or a direct load would silently miss that this Deal
// originates from a Lead.
const originatingLead = computed(() => leadOriginId.value
  ? leadsStore.items.find(l => l.id === leadOriginId.value)
  : null)

// Pre-selected from the Kanban board's "add in column" click (see
// pages/crm/deals/index.vue's onAddInColumn): falls back to the first open
// stage when reached any other way (header "+ Add Deal" button, direct nav,
// or a Lead-originated create via ?lead_id). That's seeded as "Lead" but an
// Admin can rename it, so it's resolved from the stage config (below, once
// it loads) rather than hardcoded.
const initialStage = typeof route.query.stage === 'string' ? route.query.stage : pipelineStagesStore.firstOpenStageName

// Pre-filled from Contact detail's "Add Deal" (?contact_id=&company_id=) or
// Company detail's (?company_id=); both optional.
const queryContactId = typeof route.query.contact_id === 'string' && Number(route.query.contact_id) > 0 ? route.query.contact_id : ''

const form = reactive({
  title: '',
  company_id: route.query.company_id ? Number(route.query.company_id) : null as number | null,
  contact_id: queryContactId,
  value: 0,
  stage: initialStage,
  forecast_category: stageDefaultForecastCategory(initialStage) as ForecastCategory | '',
  expected_close_date: '',
  assigned_to: '',
  business_unit: '' as BusinessUnit | '',
  business_unit_item: '',
  lost_reason: '' as LostReason | '',
  custom_fields: {} as CustomFieldFormValues,
  attribution: emptyAdAttribution(),
})

// The stage list may still be loading at setup; once it lands, swap an
// unset/stale default for the real first open stage (never overriding a
// stage the user already picked or came in with via ?stage=).
watch(() => pipelineStagesStore.firstOpenStageName, (first) => {
  if (typeof route.query.stage === 'string') return
  if (!pipelineStagesStore.activeOptions.some(o => o.value === form.stage)) {
    form.stage = first
    form.forecast_category = stageDefaultForecastCategory(first)
  }
})

// Declared here (before the Lead-hydration watch below) rather than at the
// bottom near onSubmit, so that watch can call `markClean()` once its async
// pre-fill settles; otherwise a Deal created from a Lead link would read as
// "dirty" the instant the page loads, before the rep has touched anything.
const { markClean } = useUnsavedChangesGuard(() => form)

// A bare ?contact_id= (no company) resolves the Contact's own Company first.
// Setting company_id trips the clear-contact watcher below, so the contact is
// put back once that has run.
if (queryContactId && !form.company_id) {
  contactsStore.fetchOne(Number(queryContactId)).then((contact) => {
    if (form.company_id || !contact.company_id) return
    form.company_id = contact.company_id
    nextTick(() => {
      form.contact_id = queryContactId
      markClean()
    })
  }).catch(notifyApiError)
}

// Scoped to the currently-picked Company, not the global contactsStore/
// dealsStore caches: see the onMounted comment above. useScopedFetch
// guards against a slow request for a previously-picked Company resolving
// after a faster one for the currently-picked Company and overwriting it
// with stale data.
const { result: companyContacts, loading: contactsLoading } = useScopedFetch(
  computed(() => form.company_id),
  async (companyId: number) => (await contactsStore.fetchList({ company_id: companyId, per_page: 200 })).items,
  [] as Contact[],
)
const { result: companyDeals } = useScopedFetch(
  computed(() => form.company_id),
  async (companyId: number) => (await dealsStore.fetchList({ company_id: companyId, status: 'open', per_page: 200 })).items,
  [] as Deal[],
)

const contactOptions = computed(() => companyContacts.value.map(c => ({ label: c.name, value: String(c.id) })))

const addContactOpen = ref(false)
const openAddContact = () => { addContactOpen.value = true }
const addContactCompanyName = computed(() => companiesStore.items.find(c => c.id === Number(form.company_id))?.name ?? '')
const onContactAdded = (contact: Contact) => {
  companyContacts.value = [...companyContacts.value, contact]
  form.contact_id = String(contact.id)
}

// The originating Lead's own Company may not be the one loaded/searched via
// InputCompanySelect above (its search is driven by whatever the rep types,
// not this Lead's link): fetchOne guarantees nameById below resolves a
// real name here regardless of companiesStore's own capped/lazy cache.
// Guards the business_unit/company_id watcher below from wiping
// business_unit_item right back out immediately after this pre-fills both
// together; that watcher exists to clear a stale item when the *rep*
// changes business_unit/company by hand, not when this effect sets them
// together atomically from the Lead.
let hydrating = false
watch(originatingLead, async (lead) => {
  if (!lead) return
  hydrating = true
  if (lead.company_id && !companiesStore.items.some(c => c.id === lead.company_id)) {
    await companiesStore.fetchOne(lead.company_id).catch(notifyApiError)
  }
  if (!form.title) form.title = `${companiesStore.nameById(lead.company_id)}: New Opportunity`
  // Pre-fill the actual Company field too, not just the title text; the
  // Lead already carries a real company_id (FR-CRM-001's migration off
  // free-text company_name), so a rep converting it shouldn't have to
  // re-pick or re-create the same Company by hand. Contact is deliberately
  // left for the rep to pick/create separately: a Lead has no linked
  // Contact record of its own (only free-text name/email/phone), and
  // leadsStore.convert() already creates one from that text server-side
  // when contact_id is omitted (api-system-spec.md §3's Convert row).
  if (!form.company_id && lead.company_id) form.company_id = lead.company_id
  // Same reasoning: the Lead already has an owner, so the resulting Deal
  // should default to the same rep instead of landing unassigned/on whoever
  // the form happens to default to; the rep converting it can still
  // reassign before saving if that's actually wrong.
  if (!form.assigned_to && lead.assigned_to) form.assigned_to = String(lead.assigned_to)
  // Same reasoning again: carry the Lead's own Project/Product interest tag
  // forward instead of making the rep re-pick it, same as channel/source
  // already are (see dealFields.channel below).
  if (!form.business_unit && lead.business_unit) form.business_unit = lead.business_unit
  if (!form.business_unit_item && lead.business_unit_item) form.business_unit_item = lead.business_unit_item
  // The Lead's ad attribution too (the API carries it over anyway; shown so
  // it can be corrected), unless some was already typed or restored.
  if (JSON.stringify(form.attribution) === JSON.stringify(emptyAdAttribution())) form.attribution = adAttributionOf(lead)
  nextTick(() => {
    hydrating = false
    markClean()
  })
}, { immediate: true })

// From a Company's "Create renewal deal" (?company_id=&renew_product=): the
// product, price, renewal date, and the original deal's owner and contact.
// Only fills what's still empty, like the Lead pre-fill above.
const renewProductId = Number(route.query.renew_product) || null
const { load: loadRenewal } = useRenewalDealPrefill()
if (renewProductId && form.company_id) {
  loadRenewal(form.company_id, renewProductId).then((prefill) => {
    if (!prefill) return
    hydrating = true
    form.title ||= prefill.title
    form.value ||= prefill.value
    if (!form.business_unit) {
      form.business_unit = prefill.business_unit
      form.business_unit_item = prefill.business_unit_item
    }
    form.expected_close_date ||= prefill.expected_close_date
    form.assigned_to ||= prefill.assigned_to
    form.contact_id ||= prefill.contact_id
    nextTick(() => {
      hydrating = false
      markClean()
    })
  }).catch(notifyApiError)
}

const businessUnitItemOptions = useBusinessUnitItemOptions(
  toRef(form, 'business_unit'),
  computed(() => form.company_id),
  toRef(form, 'business_unit_item'),
  () => hydrating,
)

const duplicateDeals = computed(() => findDuplicateDeals(companyDeals.value, form.company_id, form.contact_id))

// A contact picked before switching companies would otherwise belong to the
// wrong company and get submitted anyway: clear it so the field always
// reflects only the currently-selected company's contacts.
watch(() => form.company_id, () => {
  form.contact_id = ''
})

// Re-derives forecast_category's default whenever Stage changes; same
// reset-on-stage-change convention as the Deal detail page's own probability/
// forecast_category watcher, still freely editable afterwards.
watch(() => form.stage, (newStage) => {
  form.forecast_category = stageDefaultForecastCategory(newStage)
  if (!pipelineStagesStore.isLostStage(newStage)) form.lost_reason = ''
})

// Keyed by the originating Lead, renewed product or Contact (or 'new' for a
// plain create): a Deal
// created from a Lead is pre-filled with that Lead's own company/business
// unit/owner, so a stale draft left over from a *different* Lead (or a
// standalone create) must never be offered here; restoring it would
// silently overwrite the correct pre-filled data with unrelated one.
const draftScope = leadOriginId.value
  ?? (renewProductId ? `renew-${renewProductId}` : queryContactId ? `contact-${queryContactId}` : 'new')
const { discardDraft, offerRestoreIfFound } = useDraftAutosave(`crm-deal-create:${draftScope}`, () => form, saved => Object.assign(form, saved))
onMounted(offerRestoreIfFound)

// A Deal created straight into Won (e.g. a Lead dropped on the board's Won
// lane lands here with ?lead_id=&stage=) must carry a real value; that's
// the revenue the dashboard counts the moment it's saved.
// Required once the chosen stage is past the qualifying ones.
const closeDateRules = useDealCloseDateRules(() => form.stage)
const valueRules = computed(() => pipelineStagesStore.isWonStage(form.stage) ? 'required|positive_amount' : 'required')

// Saving into Won runs the same hand-off as every other path into Won: the
// follow-up task here, then Create Project on the new Deal's page.
const { onDealWon } = useDealWonHandoff()
const outcomePrompt = useOutcomePrompt()

const { loading, guard } = useSubmitGuard()

// The inputs above, by name: where a 422's `fields` can be shown.
const DEAL_FORM_FIELDS = ['title', 'company_id', 'contact_id', 'value', 'stage', 'forecast_category', 'expected_close_date', 'assigned_to', 'business_unit', 'lost_reason', ...AD_ATTRIBUTION_FIELD_NAMES]

// Set when converting the Lead answered 409 (already converted), with the
// Deal it became once the re-read Lead says which.
const alreadyConverted = ref<{ dealId: number | null } | null>(null)
const showAlreadyConverted = async (leadId: number) => {
  alreadyConverted.value = { dealId: null }
  try {
    const lead = await leadsStore.fetchOne(leadId)
    alreadyConverted.value = { dealId: lead.converted_deal_id ?? null }
  } catch {
    // The banner still explains it; there's just no link to offer.
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const onSubmit = guard(async (_values?: unknown, actions?: SubmissionContext) => {
  try {
    // Shared by both branches below; only company_id/contact_id/status/
    // lead_id differ between a plain create and a Lead-originated one.
    const dealFields = {
      title: form.title,
      value: form.value,
      stage: form.stage as DealStage,
      expected_close_date: form.expected_close_date ? new Date(form.expected_close_date) : null,
      assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      // Carries the originating Lead's own source forward instead of
      // discarding it; a manually-created Deal (no Lead at all) has no
      // source to inherit, so 'Other' stays the fallback for that case.
      channel: (originatingLead.value?.source ?? 'Other') as LeadSource,
      business_unit: form.business_unit || null,
      business_unit_item: form.business_unit_item || null,
      // The stage's server-side default (PipelineStage.default_probability);
      // null lets the API apply that same default itself.
      probability: pipelineStagesStore.defaultProbability(form.stage),
      lost_reason: pipelineStagesStore.isLostStage(form.stage) && form.lost_reason ? form.lost_reason : null,
      forecast_category: form.forecast_category || stageDefaultForecastCategory(form.stage),
      custom_fields: customFieldCreateValues(customFieldDefs.value, form.custom_fields),
      ...adAttributionPayload(form.attribution),
    }

    let created: Deal
    if (originatingLead.value) {
      // Route this through the same conversion endpoint the pipeline board's
      // drag-to-convert uses, so the Lead actually gets marked converted
      // (converted_deal_id set) instead of just creating an unrelated Deal
      // that happens to reference it; POST /deals has no idea Leads exist.
      const { deal } = await leadsStore.convert(originatingLead.value.id, {
        company_id: Number(form.company_id),
        contact_id: Number(form.contact_id) || undefined,
        deal: dealFields,
      })
      const convertedLead = leadsStore.items.find(l => l.id === originatingLead.value!.id)
      if (convertedLead) convertedLead.converted_deal_id = deal.id
      dealsStore.receiveConverted(deal)
      created = deal
    } else {
      created = await dealsStore.add({
        ...dealFields,
        company_id: Number(form.company_id),
        contact_id: Number(form.contact_id) || 0,
        status: pipelineStagesStore.statusForStage(form.stage),
        lead_id: null,
        created_at: new Date(),
      })
    }
    success(t('crm.deals.create.createSuccess'))
    markClean()
    discardDraft()
    // Created straight into Won/Lost (e.g. a Lead dropped on the Won lane):
    // the Deal Outcome Factors review, once it exists.
    const closedAs = dealOutcomeResult(created.status)
    if (closedAs) await outcomePrompt.askAndRecord('deal', created.id, closedAs, { name: created.title, stage: created.stage, assignedTo: created.assigned_to })
    // Keyed off the status the API resolved, so a renamed Won stage counts.
    if (created.status === 'won') {
      await onDealWon(created, { promptProject: false })
      navigateTo({ path: `/crm/deals/${created.id}`, query: { [WON_HANDOFF_QUERY]: '1' } })
      return
    }
    // Straight to the new Deal (also when opened from a Company/Contact's
    // "Add Deal"); that's where the next actions (quote, task, activity) are.
    navigateTo(`/crm/deals/${created.id}`)
  } catch (err) {
    if (originatingLead.value && isAxiosError(err) && err.response?.status === 409) {
      await showAlreadyConverted(originatingLead.value.id)
      return
    }
    // A 422's fields (assigned_to no longer an active sales user, a missing
    // lost_reason, …) go onto their inputs; the Won gate keeps its own toast.
    if (!apiErrorHasFieldCode(err, 'stage', 'requires_signed_contract')
      && actions && showFieldErrors(err, actions.setErrors, [...DEAL_FORM_FIELDS, ...customFieldNames.value], {
      messages: { assigned_to: t('crm.deals.create.assigneeInvalid') },
    })) return
    notifyStageChangeError(err)
  }
})
</script>
