<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.leads.create.heading')"
      :subtitle="t('crm.leads.create.subheading')"
      @back="goBack()"
    />

    <CrmDuplicateConflictAlert
      v-if="conflict"
      :conflict="conflict"
      entity="lead"
      base-path="/crm/leads"
      :name-of="id => leadsStore.items.find(l => l.id === id)?.name"
      :loading="loading"
      @create-anyway="createAnyway"
      @dismiss="dismiss"
    />
    <UAlert
      v-else-if="duplicateLeads.length > 0"
      class="mb-4"
      color="warning"
      variant="subtle"
      icon="material-symbols:warning-outline"
      :title="t('crm.leads.create.duplicateWarningTitle')"
    >
      <template #description>
        <p>{{ t('crm.leads.create.duplicateWarningBody') }}</p>
        <ul class="mt-2 list-disc pl-5">
          <li v-for="dup in duplicateLeads" :key="dup.id">
            <NuxtLink :to="`/crm/leads/${dup.id}`" class="font-medium hover:underline">{{ dup.name }}</NuxtLink>
            <span class="text-(--color-gray)"> · {{ dup.email }}</span>
          </li>
        </ul>
      </template>
    </UAlert>

    <ContainerTemplate>
      <Form @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <InputText v-model="form.name" :label="t('crm.leads.create.fullName')" :placeholder="t('crm.leads.create.fullNamePlaceholder')" name="name" rules="required" />
          <InputCompanySelect
            v-model="form.company_id"
            :label="t('crm.leads.create.companyName')"
            :placeholder="t('crm.leads.create.companyNamePlaceholder')"
            name="company_id"
          />
          <InputText v-model="form.email" :label="t('crm.leads.create.email')" :placeholder="t('crm.leads.create.emailPlaceholder')" name="email" />
          <InputText v-model="form.phone" :label="t('crm.leads.create.phone')" :placeholder="t('crm.leads.create.phonePlaceholder')" name="phone" />
          <InputText v-model="form.line_id" :label="t('crm.leads.create.lineId')" :placeholder="t('crm.prospects.create.lineIdPlaceholder')" name="line_id" rules="max:64" data-cy="lead-line-id" />
          <InputSelect v-model="form.source" :options="leadSourcesStore.activeOptions" :label="t('crm.leads.create.source')" :placeholder="t('crm.leads.create.sourcePlaceholder')" name="source" rules="required" />
          <CrmReferredByField
            v-model:type="form.referred_by_type"
            v-model:id="form.referred_by_id"
            :source="form.source"
          />
          <InputSelect
            v-model="form.status"
            :options="leadStagesStore.activeOptions"
            :label="t('crm.leads.create.status')"
            :placeholder="t('crm.leads.create.statusPlaceholder')"
            name="status"
            rules="required"
          />
          <CrmTeamMemberSelect
            v-model="form.assigned_to"
            name="assigned_to"
            :placeholder="t('crm.leads.create.assignedToPlaceholder')"
          />
          <div class="grid grid-cols-1 gap-3 rounded-lg border border-sky-300 bg-sky-50 p-3 md:col-span-2 md:grid-cols-2">
            <InputSelect
              v-model="form.business_unit"
              :options="BUSINESS_UNIT_OPTIONS"
              :label="t('crm.leads.create.businessUnit')"
              :placeholder="t('crm.leads.create.businessUnitPlaceholder')"
              name="business_unit"
            />
            <CrmBusinessUnitItemField
              v-if="form.business_unit"
              v-model="form.business_unit_item"
              :business-unit="form.business_unit"
              :company-id="form.company_id"
              :options="businessUnitItemOptions"
              early-stage
            />
          </div>
          <!-- Fit facts used by lead scoring. -->
          <div class="grid grid-cols-1 gap-3 rounded-lg border border-(--color-light-gray-2) p-3 md:col-span-2 md:grid-cols-2" data-cy="lead-scoring-fields">
            <p class="text-xs text-(--color-gray) md:col-span-2">{{ t('crm.leads.detail.scoringFieldsHelp') }}</p>
            <InputText v-model="form.job_title" :label="t('crm.leads.detail.jobTitle')" :placeholder="t('crm.leads.detail.jobTitlePlaceholder')" name="job_title" />
            <InputText v-model="form.location" :label="t('crm.leads.detail.location')" :placeholder="t('crm.leads.detail.locationPlaceholder')" name="location" />
            <UCheckbox v-model="form.is_decision_maker" :label="t('crm.leads.detail.isDecisionMaker')" />
            <UCheckbox v-model="form.budget_identified" :label="t('crm.leads.detail.budgetIdentified')" />
          </div>
          <CrmAdAttributionFields v-model="form.attribution" />
          <div class="md:col-span-2">
            <CrmRichTextEditor v-model="form.notes" :label="t('crm.leads.create.notes')" :placeholder="t('crm.leads.create.notesPlaceholder')" name="notes" rows="4" :mentions="false" :hint="false" data-cy="lead-notes" />
          </div>
        </div>

        <div class="mt-4 flex gap-3">
          <ButtonPrimary :label="t('crm.leads.create.createLead')" type="submit" :loading="loading" data-cy="lead-create-submit" />
          <ButtonPrimary :label="t('crm.leads.create.cancel')" cancel data-cy="lead-create-cancel" @click="goBack()" />
        </div>
      </Form>
    </ContainerTemplate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { findDuplicateLeads, BUSINESS_UNIT_OPTIONS } from '~/constants/mockData'

const { t } = useI18n()

useHead({ title: t('crm.leads.create.pageTitle') })

const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const leadsStore = useLeadsStore()
const leadSourcesStore = useLeadSourcesStore()
const leadStagesStore = useLeadStagesStore()
const goBack = useBackNavigation('/crm/leads')

onMounted(() => {
  if (leadsStore.items.length === 0) leadsStore.fetchAll().catch(notifyApiError)
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
  // Statuses are Admin-configurable: once loaded, swap the starting status
  // for the configured default unless the user already picked one.
  const initialStatus = form.status
  leadStagesStore.ensureLoaded().then(() => {
    if (form.status === initialStatus) form.status = leadStagesStore.defaultStatus
  })
  // Companies aren't fetched here: InputCompanySelect below loads its own
  // options and handles creating a new Company on demand.
})

const form = reactive({
  name: '',
  company_id: null as number | null,
  email: '',
  phone: '',
  line_id: '',
  source: '',
  status: leadStagesStore.defaultStatus,
  assigned_to: '',
  business_unit: '' as BusinessUnit | '',
  business_unit_item: '',
  notes: '',
  referred_by_type: '',
  referred_by_id: '',
  job_title: '',
  location: '',
  is_decision_maker: false,
  budget_identified: false,
  attribution: emptyAdAttribution(),
})

const businessUnitItemOptions = useBusinessUnitItemOptions(
  toRef(form, 'business_unit'),
  toRef(form, 'company_id'),
  toRef(form, 'business_unit_item'),
)

const duplicateLeads = computed(() => findDuplicateLeads(leadsStore.items, form.email, form.phone))

const { markClean } = useUnsavedChangesGuard(() => form)

// A same-email/phone 409 shows CrmDuplicateConflictAlert above (links to the
// match + "Create anyway"); a 422 (e.g. an inactive assigned_to) lands on the
// field itself: see useCreateWithDuplicateCheck.
const { conflict, loading, onSubmit, createAnyway, dismiss } = useCreateWithDuplicateCheck({
  create: allowDuplicate => leadsStore.add({
    name: form.name,
    company_id: form.company_id,
    email: form.email,
    phone: form.phone,
    line_id: form.line_id.trim() || null,
    source: form.source as LeadSource,
    status: form.status,
    notes: form.notes,
    assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
    business_unit: form.business_unit || null,
    business_unit_item: form.business_unit_item || null,
    ...toReferredByPayload(form),
    job_title: form.job_title,
    location: form.location,
    is_decision_maker: form.is_decision_maker,
    budget_identified: form.budget_identified,
    ...adAttributionPayload(form.attribution),
    converted_deal_id: null,
    created_at: new Date(),
  }, { allowDuplicate }),
  onCreated: (created) => {
    success(t('crm.leads.create.createSuccess'))
    markClean()
    navigateTo(`/crm/leads/${created.id}`)
  },
  resetOn: () => [form.email, form.phone],
})
</script>
