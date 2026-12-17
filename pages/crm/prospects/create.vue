<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.prospects.create.heading')"
      :subtitle="t('crm.prospects.create.subheading')"
      @back="goBack()"
    />

    <CrmDuplicateConflictAlert
      v-if="conflict"
      :conflict="conflict"
      entity="prospect"
      base-path="/crm/prospects"
      :name-of="id => prospectsStore.items.find(p => p.id === id)?.name"
      :loading="loading"
      @create-anyway="createAnyway"
      @dismiss="dismiss"
    />
    <UAlert
      v-else-if="duplicateProspects.length > 0"
      class="mb-4"
      color="warning"
      variant="subtle"
      icon="material-symbols:warning-outline"
      :title="t('crm.prospects.create.duplicateWarningTitle')"
    >
      <template #description>
        <p>{{ t('crm.prospects.create.duplicateWarningBody') }}</p>
        <ul class="mt-2 list-disc pl-5">
          <li v-for="dup in duplicateProspects" :key="dup.id">
            <NuxtLink :to="`/crm/prospects/${dup.id}`" class="font-medium hover:underline">{{ dup.name }}</NuxtLink>
            <span class="text-(--color-gray)"> · {{ dup.email }}</span>
          </li>
        </ul>
      </template>
    </UAlert>

    <ContainerTemplate>
      <Form @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <InputText v-model="form.name" :label="t('crm.prospects.create.fullName')" :placeholder="t('crm.prospects.create.fullNamePlaceholder')" name="name" rules="required|record_name" data-cy="prospect-name" />
          <InputCompanySelect
            v-model="form.company_id"
            :label="t('crm.prospects.create.companyName')"
            :placeholder="t('crm.prospects.create.companyNamePlaceholder')"
            name="company_id"
          />
          <InputText v-model="form.email" :label="t('crm.prospects.create.email')" :placeholder="t('crm.prospects.create.emailPlaceholder')" name="email" />
          <InputText v-model="form.phone" :label="t('crm.prospects.create.phone')" :placeholder="t('crm.prospects.create.phonePlaceholder')" name="phone" />
          <InputText v-model="form.line_id" :label="t('crm.prospects.create.lineId')" :placeholder="t('crm.prospects.create.lineIdPlaceholder')" name="line_id" rules="max:64" data-cy="prospect-line-id" />
          <InputSelect v-model="form.source" :options="leadSourcesStore.activeOptions" :label="t('crm.prospects.create.source')" :placeholder="t('crm.prospects.create.sourcePlaceholder')" name="source" rules="required" />
          <InputSelect
            v-model="form.status"
            :options="prospectStagesStore.activeOptions"
            :label="t('crm.prospects.create.status')"
            :placeholder="t('crm.prospects.create.statusPlaceholder')"
            name="status"
            rules="required"
          />
          <CrmTeamMemberSelect
            v-model="form.assigned_to"
            name="assigned_to"
            :placeholder="t('crm.prospects.create.assignedToPlaceholder')"
          />
          <div class="grid grid-cols-1 gap-3 rounded-lg border border-sky-300 bg-sky-50 p-3 md:col-span-2 md:grid-cols-2">
            <InputSelect
              v-model="form.business_unit"
              :options="BUSINESS_UNIT_OPTIONS"
              :label="t('crm.prospects.create.businessUnit')"
              :placeholder="t('crm.prospects.create.businessUnitPlaceholder')"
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
          <CrmAdAttributionFields v-model="form.attribution" />
          <div class="md:col-span-2">
            <CrmRichTextEditor v-model="form.notes" :label="t('crm.prospects.create.notes')" :placeholder="t('crm.prospects.create.notesPlaceholder')" name="notes" rows="4" :mentions="false" :hint="false" data-cy="prospect-notes" />
          </div>
        </div>

        <div class="mt-4 flex gap-3">
          <ButtonPrimary :label="t('crm.prospects.create.createProspect')" type="submit" :loading="loading" data-cy="prospect-create-submit" />
          <ButtonPrimary :label="t('crm.prospects.create.cancel')" cancel data-cy="prospect-create-cancel" @click="goBack()" />
        </div>
      </Form>
    </ContainerTemplate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { findDuplicateProspects, BUSINESS_UNIT_OPTIONS } from '~/constants/mockData'

const { t } = useI18n()

useHead({ title: t('crm.prospects.create.pageTitle') })

const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const route = useRoute()
const prospectsStore = useProspectsStore()
const leadSourcesStore = useLeadSourcesStore()
const prospectStagesStore = useProspectStagesStore()
const goBack = useBackNavigation('/crm/prospects')

onMounted(() => {
  if (prospectsStore.items.length === 0) prospectsStore.fetchAll().catch(notifyApiError)
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
  if (prospectStagesStore.items.length === 0) prospectStagesStore.fetchAll().catch(notifyApiError)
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
  // Pre-selected from the Kanban board's "add in column" click (see
  // pages/crm/prospects/index.vue's onAddInColumn); falls back to the
  // default 'New' stage when reached any other way (header "+ Add" button,
  // direct nav).
  status: typeof route.query.status === 'string' ? route.query.status : 'New',
  assigned_to: '',
  business_unit: '' as BusinessUnit | '',
  business_unit_item: '',
  notes: '',
  attribution: emptyAdAttribution(),
})

const businessUnitItemOptions = useBusinessUnitItemOptions(
  toRef(form, 'business_unit'),
  toRef(form, 'company_id'),
  toRef(form, 'business_unit_item'),
)

const duplicateProspects = computed(() => findDuplicateProspects(prospectsStore.items, form.email, form.phone))

const { markClean } = useUnsavedChangesGuard(() => form)

// Same server-side duplicate/422 handling as pages/crm/leads/create.vue.
const { conflict, loading, onSubmit, createAnyway, dismiss } = useCreateWithDuplicateCheck({
  create: allowDuplicate => prospectsStore.add({
    name: form.name.trim(),
    company_id: form.company_id,
    email: form.email,
    phone: form.phone,
    line_id: form.line_id.trim() || null,
    source: form.source,
    status: form.status,
    notes: form.notes,
    assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
    business_unit: form.business_unit || null,
    business_unit_item: form.business_unit_item || null,
    ...adAttributionPayload(form.attribution),
    converted_lead_id: null,
    created_at: new Date(),
  }, { allowDuplicate }),
  onCreated: (created) => {
    success(t('crm.prospects.create.createSuccess'))
    markClean()
    navigateTo(`/crm/prospects/${created.id}`)
  },
  resetOn: () => [form.email, form.phone],
})
</script>
