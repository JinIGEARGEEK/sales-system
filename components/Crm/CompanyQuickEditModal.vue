<template>
  <!-- Edits a linked Company's general details without leaving the record
       (Potential Customer / Lead detail): name, industry, province, size,
       revenue, business category, website, address. Everything else (tax
       ID, tags, status, notes, custom fields) is kept as saved: Save sends
       PATCH /companies/:id with only the fields changed here. Everything
       else stays on the Company page. -->
  <UModal
    :open="open"
    :title="t('crm.components.companyQuickEdit.title')"
    :description="company?.name || t('crm.components.companyQuickEdit.description')"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form v-if="company" ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2" data-cy="company-quick-edit">
          <InputText v-model="form.name" :label="t('crm.companies.detail.companyName')" name="name" rules="required" data-cy="company-quick-edit-name" />
          <InputCombobox
            v-model="form.industry"
            :options="industryOptionsStore.activeOptions.map(o => String(o.value))"
            :label="t('crm.companies.detail.industry')"
            :placeholder="t('crm.companies.create.industryPlaceholder')"
            name="industry"
          />
          <InputCombobox
            v-model="form.province"
            :options="[...THAI_PROVINCES]"
            :label="t('crm.companies.detail.province')"
            :placeholder="t('crm.companies.create.provincePlaceholder')"
            name="province"
            rules="max:64"
            data-cy="company-quick-edit-province"
          />
          <InputText v-model="form.business_category" :label="t('crm.companies.detail.businessCategory')" name="business_category" rules="max:255" />
          <InputSelect v-model="form.size" :options="withCurrent(companySizeOptionsStore.activeOptions, company.size)" :label="t('crm.companies.detail.companySize')" name="size" />
          <InputSelect v-model="form.revenue_size" :options="withCurrent(revenueSizeOptionsStore.activeOptions, company.revenue_size)" :label="t('crm.companies.detail.revenueSize')" name="revenue_size" />
          <div class="sm:col-span-2">
            <InputText v-model="form.website" :label="t('crm.companies.detail.website')" name="website" />
          </div>
          <div class="sm:col-span-2">
            <InputTextarea v-model="form.address" :label="t('crm.companies.detail.address')" name="address" rows="3" />
          </div>
        </div>
      </Form>
      <div v-else class="py-8 text-center text-sm text-(--color-gray)">
        {{ fetching ? t('crm.components.companyPreviewModal.loading') : t('crm.components.companyPreviewModal.notFound') }}
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-3">
        <UButton
          v-if="companyId"
          variant="link"
          color="neutral"
          class="px-0"
          icon="material-symbols:open-in-new"
          :label="t('crm.components.companyPreviewModal.viewFullPage')"
          :to="`/crm/companies/${companyId}`"
          target="_blank"
        />
        <div class="ml-auto flex gap-3">
          <ButtonPrimary :label="t('crm.components.companyQuickEdit.cancel')" cancel @click="onUpdateOpen(false)" />
          <ButtonPrimary
            :label="t('crm.components.companyQuickEdit.save')"
            :loading="loading"
            :disabled="!company"
            data-cy="company-quick-edit-save"
            @click="validateThenSubmit(onSubmit)"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { THAI_PROVINCES } from '~/constants/thaiProvinces'

const props = defineProps<{
  open: boolean
  companyId: number | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  // The saved Company, after the success toast.
  saved: [company: Company]
}>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFormErrors = useApiFormErrors()
const companiesStore = useCompaniesStore()
const industryOptionsStore = useIndustryOptionsStore()
const companySizeOptionsStore = useCompanySizeOptionsStore()
const revenueSizeOptionsStore = useRevenueSizeOptionsStore()

const company = computed(() => companiesStore.items.find(c => c.id === props.companyId))

const fromCompany = () => ({
  name: company.value?.name ?? '',
  industry: company.value?.industry ?? '',
  province: company.value?.province ?? '',
  business_category: company.value?.business_category ?? '',
  size: company.value?.size ?? '',
  revenue_size: company.value?.revenue_size ?? '',
  website: company.value?.website ?? '',
  address: company.value?.address ?? '',
})

const { form, formRef, validateThenSubmit, loading, guard, guardDismiss, markClean } = useModalForm(() => props.open, fromCompany)
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// A size/revenue the record holds but an Admin has since deactivated stays
// pickable, so opening the form doesn't silently blank it.
const withCurrent = (active: Select[], current: string | null | undefined): Select[] =>
  (!current || active.some(o => o.value === current) ? active : [...active, { label: current, value: current }])

// The linked Company may not be cached yet (fetchAll keeps the newest 200),
// and the option lists may not be loaded on a Lead/Prospect page.
const fetching = ref(false)
watch(() => [props.open, props.companyId] as const, async ([isOpen, id]) => {
  if (!isOpen || !id) return
  if (!industryOptionsStore.items.length) industryOptionsStore.fetchAll().catch(notifyApiError)
  if (!companySizeOptionsStore.items.length) companySizeOptionsStore.fetchAll().catch(notifyApiError)
  if (!revenueSizeOptionsStore.items.length) revenueSizeOptionsStore.fetchAll().catch(notifyApiError)
  if (company.value) return
  fetching.value = true
  try {
    await companiesStore.fetchOne(id)
    Object.assign(form, fromCompany())
    markClean()
  } catch (err) {
    notifyApiError(err)
  } finally {
    fetching.value = false
  }
}, { immediate: true })

const onSubmit = guard(async () => {
  const current = company.value
  if (!current) return
  try {
    const edited: CompanyPatchPayload = {
      name: form.name.trim(),
      industry: form.industry,
      province: form.province.trim() || null,
      business_category: form.business_category.trim() || null,
      size: form.size,
      revenue_size: form.revenue_size,
      website: form.website.trim(),
      address: form.address.trim() || null,
    }
    // Only what differs from the saved record: an untouched field (say a
    // size option an Admin has since deactivated) isn't resent or re-checked.
    const changes = Object.fromEntries(Object.entries(edited)
      .filter(([key, value]) => value !== (current[key as keyof Company] ?? null))) as CompanyPatchPayload
    if (!Object.keys(changes).length) {
      markClean()
      emit('update:open', false)
      return
    }
    const saved = await companiesStore.patch(current.id, changes)
    success(t('crm.companies.detail.updateSuccess'))
    markClean()
    emit('saved', saved)
    emit('update:open', false)
  } catch (err) {
    if (formRef.value) showFormErrors(err, formRef.value.setErrors, formRef.value.getValues())
    else notifyApiError(err)
  }
})
</script>
