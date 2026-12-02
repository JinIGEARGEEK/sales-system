<template>
  <UCard class="mb-4" :ui="GLASS_PANEL_UI" data-cy="company-profile-card">
    <template #header>
      <CardTitle>{{ t('admin.pipelineConfig.companyProfile.heading') }}</CardTitle>
      <p class="mt-1 text-sm text-(--color-gray)">{{ t('admin.pipelineConfig.companyProfile.help') }}</p>
    </template>

    <Form @submit="onSubmit">
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <InputText
          v-model="form.company_name"
          :label="t('admin.pipelineConfig.companyProfile.companyName')"
          :placeholder="t('admin.pipelineConfig.companyProfile.companyNamePlaceholder')"
          name="company_name"
          rules="max:200"
          maxlength="200"
          data-cy="company-profile-name"
        />
        <InputText
          v-model="form.company_name_en"
          :label="t('admin.pipelineConfig.companyProfile.companyNameEn')"
          :placeholder="t('admin.pipelineConfig.companyProfile.companyNameEnPlaceholder')"
          name="company_name_en"
          rules="max:200"
          maxlength="200"
          data-cy="company-profile-name-en"
        />
        <div class="md:col-span-2">
          <InputTextarea
            v-model="form.company_address"
            :label="t('admin.pipelineConfig.companyProfile.address')"
            :placeholder="t('admin.pipelineConfig.companyProfile.addressPlaceholder')"
            name="company_address"
            rules="max:500"
            maxlength="500"
            rows="2"
            data-cy="company-profile-address"
          />
        </div>
        <InputText
          v-model="form.company_tax_id"
          :label="t('admin.pipelineConfig.companyProfile.taxId')"
          :placeholder="t('admin.pipelineConfig.companyProfile.taxIdPlaceholder')"
          name="company_tax_id"
          rules="tax_id"
          maxlength="17"
          inputmode="numeric"
          data-cy="company-profile-tax-id"
        />
        <InputText
          v-model="form.company_branch_code"
          :label="t('admin.pipelineConfig.companyProfile.branchCode')"
          :placeholder="t('admin.pipelineConfig.companyProfile.branchCodePlaceholder')"
          name="company_branch_code"
          rules="digits:5"
          maxlength="5"
          inputmode="numeric"
          data-cy="company-profile-branch-code"
        />
        <InputText
          v-model="form.company_phone"
          :label="t('admin.pipelineConfig.companyProfile.phone')"
          name="company_phone"
          rules="max:200"
          maxlength="200"
          data-cy="company-profile-phone"
        />
        <InputText
          v-model="form.company_email"
          :label="t('admin.pipelineConfig.companyProfile.email')"
          name="company_email"
          rules="email|max:200"
          maxlength="200"
          data-cy="company-profile-email"
        />
        <InputText
          v-model="form.company_website"
          :label="t('admin.pipelineConfig.companyProfile.website')"
          name="company_website"
          rules="max:200"
          maxlength="200"
          data-cy="company-profile-website"
        />
        <div class="md:col-span-2">
          <InputTextarea
            v-model="form.quote_terms"
            :label="t('admin.pipelineConfig.companyProfile.quoteTerms')"
            :placeholder="t('admin.pipelineConfig.companyProfile.quoteTermsPlaceholder')"
            name="quote_terms"
            rules="max:3000"
            maxlength="3000"
            rows="5"
            counter
            data-cy="company-profile-quote-terms"
          />
          <p class="mt-1 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.companyProfile.quoteTermsHelp') }}</p>
        </div>
      </div>
      <div class="mt-4 flex justify-end">
        <ButtonPrimary
          :label="t('admin.pipelineConfig.companyProfile.save')"
          type="submit"
          fit-content
          :loading="loading"
          :disabled="!appSettings"
          data-cy="company-profile-save"
        />
      </div>
    </Form>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { GLASS_PANEL_UI } from '~/constants/ui'

// Our own company's letterhead on the Quote PDF (FR-CRM-042): name, address,
// tax ID/branch, contact details and the standard terms printed on every
// quote. Saved through the same settings PATCH as the revenue figures, which
// it has to resend unchanged.
const { t } = useI18n()
const { success } = useNotify()
const appSettingsStore = useAppSettingsStore()
const { settings: appSettings } = storeToRefs(appSettingsStore)

const PROFILE_KEYS = [
  'company_name', 'company_name_en', 'company_address', 'company_tax_id', 'company_branch_code',
  'company_phone', 'company_email', 'company_website', 'quote_terms',
] as const satisfies ReadonlyArray<keyof CompanyProfile>

const blankProfile = (): CompanyProfile => ({
  company_name: '', company_name_en: '', company_address: '', company_tax_id: '', company_branch_code: '',
  company_phone: '', company_email: '', company_website: '', quote_terms: '',
})
const profileOf = (settings: AppSettings): CompanyProfile => {
  const profile = blankProfile()
  for (const key of PROFILE_KEYS) profile[key] = settings[key] ?? ''
  return profile
}

const form = reactive<CompanyProfile>(blankProfile())
const { markClean } = useUnsavedChangesGuard(() => form)

// Seeded from the store once the page's settings fetch lands (or straight
// away when it already has, e.g. on switching back to this tab).
watch(appSettings, (settings) => {
  if (!settings) return
  Object.assign(form, profileOf(settings))
  markClean()
}, { immediate: true })

const { loading, guard } = useSubmitGuard()
const showFormErrors = useApiFormErrors()

const onSubmit = guard(async (values: Record<string, unknown>, { setErrors }: SubmissionContext) => {
  const current = appSettings.value
  if (!current) return
  try {
    const saved = await appSettingsStore.update({
      quarterly_sales_target: current.quarterly_sales_target,
      annual_revenue_goal: current.annual_revenue_goal,
      ...form,
      company_tax_id: normalizeTaxId(form.company_tax_id),
    })
    Object.assign(form, profileOf(saved))
    markClean()
    success(t('admin.pipelineConfig.companyProfile.saveSuccess'))
  } catch (err) {
    showFormErrors(err, setErrors, values)
  }
})
</script>
