<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.contacts.create.heading')"
      :subtitle="t('crm.contacts.create.subheading')"
      @back="goBack()"
    />

    <CrmDuplicateConflictAlert
      v-if="conflict"
      :conflict="conflict"
      entity="contact"
      base-path="/crm/contacts"
      :name-of="id => contactsStore.items.find(c => c.id === id)?.name"
      :loading="loading"
      @create-anyway="createAnyway"
      @dismiss="dismiss"
    />

    <ContainerTemplate>
      <Form @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <InputText
            v-model="form.name"
            :label="t('crm.contacts.create.fullName')"
            :placeholder="t('crm.contacts.create.fullNamePlaceholder')"
            name="name"
            rules="required"
          />
          <InputCompanySelect
            v-model="form.company_id"
            :label="t('crm.contacts.create.company')"
            :placeholder="t('crm.contacts.create.companyPlaceholder')"
            name="company_id"
            rules="required"
          />
          <InputSelect
            v-model="form.role_title"
            :options="jobTitleOptionsStore.activeOptions"
            :label="t('crm.contacts.create.roleTitle')"
            :placeholder="t('crm.contacts.create.roleTitlePlaceholder')"
            name="role_title"
          />
          <InputText
            v-model="form.email"
            :label="t('crm.contacts.create.email')"
            :placeholder="t('crm.contacts.create.emailPlaceholder')"
            name="email"
          />
          <InputText
            v-model="form.phone"
            :label="t('crm.contacts.create.phone')"
            :placeholder="t('crm.contacts.create.phonePlaceholder')"
            name="phone"
          />
          <InputText
            v-model="form.line_id"
            :label="t('crm.contacts.create.lineId')"
            :placeholder="t('crm.prospects.create.lineIdPlaceholder')"
            name="line_id"
            rules="max:64"
            data-cy="contact-line-id"
          />
          <InputText
            v-model="form.tags"
            :label="t('crm.contacts.create.tags')"
            :placeholder="t('crm.contacts.create.tagsPlaceholder')"
            name="tags"
          />
          <UCheckbox v-model="form.is_primary" :label="t('crm.contacts.create.isPrimary')" />
          <CrmCustomFieldInputs v-model="form.custom_fields" entity="contact" />
        </div>

        <div class="mt-4 flex gap-3">
          <ButtonPrimary :label="t('crm.contacts.create.createContact')" type="submit" :loading="loading" data-cy="contact-create-submit" />
          <ButtonPrimary :label="t('crm.contacts.create.cancel')" cancel data-cy="contact-create-cancel" @click="goBack()" />
        </div>
      </Form>
    </ContainerTemplate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

useHead({ title: t('crm.contacts.create.pageTitle') })

const route = useRoute()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { parseTags } = useFormatter()
const contactsStore = useContactsStore()
const jobTitleOptionsStore = useJobTitleOptionsStore()
const goBack = useBackNavigation('/crm/contacts')

onMounted(() => {
  // Companies aren't preloaded here — InputCompanySelect below searches the
  // server as the rep types instead of filtering a capped preloaded list
  // (companiesStore.fetchAll() is capped at 200, newest-first, and can miss
  // an older Company entirely — see api-system-spec.md's NFR-003 note).
  if (jobTitleOptionsStore.items.length === 0) jobTitleOptionsStore.fetchAll().catch(notifyApiError)
})

const form = reactive({
  name: '',
  company_id: route.query.company_id ? Number(route.query.company_id) : null as number | null,
  role_title: '',
  email: '',
  phone: '',
  line_id: '',
  tags: '',
  is_primary: false,
  custom_fields: {} as CustomFieldFormValues,
})
const { definitions: customFieldDefs } = useCustomFields('contact')

const { markClean } = useUnsavedChangesGuard(() => form)

// Contacts are checked for duplicates across every Company — same flow as
// pages/crm/leads/create.vue.
const { conflict, loading, onSubmit, createAnyway, dismiss } = useCreateWithDuplicateCheck({
  create: allowDuplicate => contactsStore.add({
    name: form.name,
    company_id: form.company_id ?? 0,
    role_title: form.role_title,
    email: form.email,
    phone: form.phone,
    line_id: form.line_id.trim() || null,
    tags: parseTags(form.tags),
    status: 'active',
    is_primary: form.is_primary,
    custom_fields: customFieldCreateValues(customFieldDefs.value, form.custom_fields),
    created_at: new Date(),
  }, { allowDuplicate }),
  onCreated: (created) => {
    success(t('crm.contacts.create.createSuccess'))
    markClean()
    navigateTo(`/crm/contacts/${created.id}`)
  },
  resetOn: () => [form.email, form.phone],
})
</script>
