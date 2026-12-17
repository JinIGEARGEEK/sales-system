<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.companies.create.heading')"
      :subtitle="t('crm.companies.create.subheading')"
      @back="goBack()"
    />

    <ContainerTemplate>
      <Form @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <InputText
            v-model="form.name"
            :label="t('crm.companies.create.companyName')"
            :placeholder="t('crm.companies.create.companyNamePlaceholder')"
            name="name"
            rules="required"
          />
          <InputCombobox
            v-model="form.industry"
            :options="industryOptionsStore.activeOptions.map(o => String(o.value))"
            :label="t('crm.companies.create.industry')"
            :placeholder="t('crm.companies.create.industryPlaceholder')"
            name="industry"
            rules="required"
          />
          <CrmCompanyTaxFields
            v-model:tax-id="form.tax_id"
            v-model:branch-code="form.branch_code"
            v-model:postal-code="form.postal_code"
            autofill-head-office
          >
            <template #tax-id-action>
              <CrmCompanyRegistryLookup
                :tax-id="form.tax_id"
                :form="{ name: form.name, legal_name: form.legal_name, business_category: form.business_category, province: form.province, address: form.address }"
                @apply="changes => Object.assign(form, changes)"
                @found="rememberLookup"
              />
            </template>
          </CrmCompanyTaxFields>
          <InputText
            v-model="form.legal_name"
            :label="t('crm.companies.create.legalName')"
            :placeholder="t('crm.companies.create.legalNamePlaceholder')"
            name="legal_name"
          />
          <InputText
            v-model="form.business_category"
            :label="t('crm.companies.create.businessCategory')"
            :placeholder="t('crm.companies.create.businessCategoryPlaceholder')"
            name="business_category"
            rules="max:255"
            data-cy="company-business-category"
          />
          <InputSelect
            v-model="form.size"
            :options="companySizeOptionsStore.activeOptions"
            :label="t('crm.companies.create.companySize')"
            :placeholder="t('crm.companies.create.companySizePlaceholder')"
            name="size"
          />
          <InputSelect
            v-model="form.revenue_size"
            :options="revenueSizeOptionsStore.activeOptions"
            :label="t('crm.companies.create.revenueSize')"
            :placeholder="t('crm.companies.create.revenueSizePlaceholder')"
            name="revenue_size"
          />
          <InputText
            v-model="form.website"
            :label="t('crm.companies.create.website')"
            :placeholder="t('crm.companies.create.websitePlaceholder')"
            name="website"
          />
          <InputText
            v-model="form.tags"
            :label="t('crm.companies.create.tags')"
            :placeholder="t('crm.companies.create.tagsPlaceholder')"
            name="tags"
          />
          <InputSelect
            v-model="form.status"
            :options="statusOptions"
            :label="t('crm.companies.create.status')"
            :placeholder="t('crm.companies.create.statusPlaceholder')"
            name="status"
            rules="required"
          />
          <!-- The 77 provinces, or any name typed in. -->
          <InputCombobox
            v-model="form.province"
            :options="[...THAI_PROVINCES]"
            :label="t('crm.companies.create.province')"
            :placeholder="t('crm.companies.create.provincePlaceholder')"
            name="province"
            rules="max:64"
            data-cy="company-province"
          />
          <div class="md:col-span-2">
            <InputTextarea
              v-model="form.address"
              :label="t('crm.companies.create.address')"
              :placeholder="t('crm.companies.create.addressPlaceholder')"
              name="address"
              rows="3"
              autoresize
              maxrows="6"
            />
          </div>
          <div class="md:col-span-2">
            <CrmRichTextEditor
              v-model="form.notes"
              :label="t('crm.companies.create.notes')"
              :placeholder="t('crm.companies.create.notesPlaceholder')"
              name="notes"
              rows="4"
              :mentions="false"
              :hint="false"
              data-cy="company-notes"
            />
          </div>
          <CrmCustomFieldInputs v-model="form.custom_fields" entity="company" />
        </div>

        <div class="mt-4">
          <div class="mb-1 flex items-center justify-between">
            <CardTitle>{{ t('crm.companies.create.contactsHeading') }}</CardTitle>
            <ButtonPrimary
              :label="t('crm.companies.create.addContact')"
              icon="material-symbols:add"
              outline
              small
              @click="addContactRow"
            />
          </div>
          <p class="mb-3 text-sm text-(--color-gray)">{{ t('crm.companies.create.contactsSubheading') }}</p>

          <p v-if="contacts.length === 0" class="text-sm text-(--color-gray)">{{ t('crm.companies.create.noContacts') }}</p>

          <div v-for="(contact, index) in contacts" :key="contact.key" class="mb-3 rounded-lg border border-(--color-light-gray-1) p-3">
            <div class="mb-2 flex items-center justify-between">
              <span class="text-sm font-medium">{{ t('crm.companies.create.contactRowLabel', { index: index + 1 }) }}</span>
              <UButton
                icon="material-symbols:close"
                variant="ghost"
                color="error"
                size="xs"
                :aria-label="t('crm.companies.create.removeContact')"
                @click="removeContactRow(index)"
              />
            </div>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <InputText
                v-model="contact.name"
                :label="t('crm.contacts.create.fullName')"
                :placeholder="t('crm.contacts.create.fullNamePlaceholder')"
                :name="`contact-name-${contact.key}`"
                rules="required"
              />
              <InputText
                v-model="contact.role_title"
                :label="t('crm.contacts.create.roleTitle')"
                :placeholder="t('crm.contacts.create.roleTitlePlaceholder')"
                :name="`contact-role-${contact.key}`"
              />
              <InputText
                v-model="contact.email"
                :label="t('crm.contacts.create.email')"
                :placeholder="t('crm.contacts.create.emailPlaceholder')"
                :name="`contact-email-${contact.key}`"
              />
              <InputText
                v-model="contact.phone"
                :label="t('crm.contacts.create.phone')"
                :placeholder="t('crm.contacts.create.phonePlaceholder')"
                :name="`contact-phone-${contact.key}`"
              />
            </div>
          </div>
        </div>

        <div class="mt-4 flex gap-3">
          <ButtonPrimary :label="t('crm.companies.create.createCompany')" type="submit" :loading="loading" data-cy="company-create-submit" />
          <ButtonPrimary :label="t('crm.companies.create.cancel')" cancel data-cy="company-create-cancel" @click="goBack()" />
        </div>
      </Form>
    </ContainerTemplate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { THAI_PROVINCES } from '~/constants/thaiProvinces'

const { t } = useI18n()
const { formOptions: statusOptions } = useRecordStatusOptions()

useHead({ title: t('crm.companies.create.pageTitle') })

const { success, error, warning } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { parseTags } = useFormatter()
const companiesStore = useCompaniesStore()
const contactsStore = useContactsStore()
const industryOptionsStore = useIndustryOptionsStore()
const companySizeOptionsStore = useCompanySizeOptionsStore()
const revenueSizeOptionsStore = useRevenueSizeOptionsStore()
const goBack = useBackNavigation('/crm/companies')

onMounted(() => {
  if (industryOptionsStore.items.length === 0) industryOptionsStore.fetchAll().catch(notifyApiError)
  if (companySizeOptionsStore.items.length === 0) companySizeOptionsStore.fetchAll().catch(notifyApiError)
  if (revenueSizeOptionsStore.items.length === 0) revenueSizeOptionsStore.fetchAll().catch(notifyApiError)
})

const form = reactive({
  name: '',
  industry: '',
  size: '',
  revenue_size: '',
  website: '',
  tags: '',
  status: 'active',
  legal_name: '',
  address: '',
  tax_id: '',
  branch_code: '',
  postal_code: '',
  business_category: '',
  province: '',
  notes: '',
  custom_fields: {} as CustomFieldFormValues,
})
const { definitions: customFieldDefs } = useCustomFields('company')

let nextContactKey = 0
const contacts = ref<{ key: number, name: string, role_title: string, email: string, phone: string }[]>([])

const addContactRow = () => {
  contacts.value.push({ key: nextContactKey++, name: '', role_title: '', email: '', phone: '' })
}

const removeContactRow = (index: number) => {
  contacts.value.splice(index, 1)
}

const { markClean } = useUnsavedChangesGuard(() => [form, contacts.value])

const { loading, guard } = useSubmitGuard()
const showFormErrors = useApiFormErrors()

const { remember: rememberLookup, storeIfLookedUp } = useRegistrySnapshotOnSave()

const onSubmit = guard(async (values: Record<string, unknown>, { setErrors }: SubmissionContext) => {
  try {
    const company = await companiesStore.add({
      name: form.name,
      industry: form.industry,
      size: form.size,
      revenue_size: form.revenue_size,
      website: form.website,
      tags: parseTags(form.tags),
      notes: form.notes,
      status: form.status as ActiveArchivedStatus,
      legal_name: form.legal_name || null,
      address: form.address || null,
      tax_id: normalizeTaxId(form.tax_id) || null,
      branch_code: form.branch_code || null,
      postal_code: form.postal_code || null,
      business_category: form.business_category.trim() || null,
      province: form.province.trim() || null,
      custom_fields: customFieldCreateValues(customFieldDefs.value, form.custom_fields),
      created_at: new Date(),
      updated_at: new Date(),
      last_activity_at: null,
    })
    await storeIfLookedUp(company)

    const contactRows = contacts.value.filter(c => c.name.trim())
    const results = await Promise.allSettled(
      contactRows.map(c => contactsStore.add({
        name: c.name,
        company_id: company.id,
        role_title: c.role_title,
        email: c.email,
        phone: c.phone,
        tags: [],
        status: 'active',
        is_primary: false,
        created_at: new Date(),
      })),
    )

    success(t('crm.companies.create.createSuccess'))
    // A contact whose email/phone matches an existing one (in any Company)
    // is a 409 now: say so, rather than a vague "couldn't be added".
    const rejected = results.filter(r => r.status === 'rejected')
    const duplicateNames = contactRows
      .filter((_, i) => { const r = results[i]; return r?.status === 'rejected' && getDuplicateConflict(r.reason) })
      .map(c => c.name)
    if (duplicateNames.length > 0) {
      warning(t('crm.companies.create.contactDuplicateSkipped', { count: duplicateNames.length, names: duplicateNames.join(', ') }))
    }
    if (rejected.length > duplicateNames.length) {
      error(t('crm.companies.create.contactCreateFailed'))
    }
    markClean()
    navigateTo(`/crm/companies/${company.id}`)
  } catch (err) {
    // A 422 on the Company itself marks its inputs; anything else toasts.
    showFormErrors(err, setErrors, values)
  }
})
</script>
