<template>
  <UModal :open="open" :title="campaign ? t('crm.adCampaigns.modal.editTitle') : t('crm.adCampaigns.modal.addTitle')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputText
            v-model="form.name"
            class="sm:col-span-2"
            :label="t('crm.adCampaigns.modal.name')"
            :placeholder="t('crm.adCampaigns.modal.namePlaceholder')"
            name="name"
            rules="required|max:255"
            data-cy="ad-campaign-name"
          />
          <InputSelect
            v-model="form.platform"
            :options="platformOptions"
            :label="t('crm.adCampaigns.modal.platform')"
            name="platform"
            rules="required"
            data-cy="ad-campaign-platform"
          />
          <InputSelect
            v-model="form.status"
            :options="statusOptions"
            :label="t('crm.adCampaigns.modal.status')"
            name="status"
            rules="required"
            data-cy="ad-campaign-status"
          />
          <div class="sm:col-span-2">
            <InputText
              v-model="form.utm_campaign"
              :label="t('crm.adCampaigns.modal.utmCampaign')"
              :placeholder="t('crm.adCampaigns.modal.utmCampaignPlaceholder')"
              name="utm_campaign"
              rules="max:255"
              data-cy="ad-campaign-utm"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.adCampaigns.modal.utmCampaignHint') }}</p>
          </div>
          <InputDatePicker v-model="form.start_date" :label="t('crm.adCampaigns.modal.startDate')" name="start_date" data-cy="ad-campaign-start" />
          <InputDatePicker v-model="form.end_date" :label="t('crm.adCampaigns.modal.endDate')" name="end_date" data-cy="ad-campaign-end" />
          <InputText
            :model-value="form.budget ?? undefined"
            thousands
            :decimals="2"
            class="sm:col-span-2"
            :label="t('crm.adCampaigns.modal.budget')"
            name="budget"
            data-cy="ad-campaign-budget"
            @update:model-value="form.budget = typeof $event === 'number' ? $event : null"
          />
          <InputTextarea v-model="form.notes" class="sm:col-span-2" :label="t('crm.adCampaigns.modal.notes')" name="notes" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('crm.adCampaigns.modal.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('crm.adCampaigns.modal.save')" :loading="loading" data-cy="ad-campaign-save" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { platformOptions } = useAdPlatforms()

const props = defineProps<{
  open: boolean
  // An existing campaign switches this into edit mode.
  campaign?: AdCampaign | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: AdCampaignPayload]
}>()

const statusOptions = computed<Select[]>(() => [
  { label: t('crm.adCampaigns.statuses.active'), value: 'active' },
  { label: t('crm.adCampaigns.statuses.ended'), value: 'ended' },
])

const emptyForm = () => ({
  name: props.campaign?.name ?? '',
  platform: (props.campaign?.platform ?? 'facebook') as AdPlatform,
  utm_campaign: props.campaign?.utm_campaign ?? '',
  start_date: props.campaign?.start_date ?? '',
  end_date: props.campaign?.end_date ?? '',
  budget: (props.campaign?.budget ?? null) as number | null,
  status: (props.campaign?.status ?? 'active') as AdCampaignStatus,
  notes: props.campaign?.notes ?? '',
})

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// The parent's handler returns submitFailure(err) on a 422, so its fields
// land on these inputs.
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'submit', (err: unknown) => showApiFieldErrors(err))
const onSubmit = guard(async () => {
  // Date-only strings compare correctly as text.
  if (form.start_date && form.end_date && form.end_date < form.start_date) {
    formRef.value?.setErrors({ end_date: t('crm.adCampaigns.modal.endBeforeStart') })
    return
  }
  await submitAndClose({
    name: form.name.trim(),
    platform: form.platform,
    utm_campaign: form.utm_campaign.trim(),
    start_date: form.start_date || null,
    end_date: form.end_date || null,
    budget: typeof form.budget === 'number' ? roundSatang(form.budget) : null,
    status: form.status,
    notes: form.notes,
  })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
