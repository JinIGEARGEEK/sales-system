<template>
  <UModal :open="open" :title="t(request ? 'scoping.changeRequests.editTitle' : 'scoping.changeRequests.addTitle')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.title" :label="t('scoping.changeRequests.name')" :placeholder="t('scoping.changeRequests.namePlaceholder')" name="title" :rules="`required|max:${SCOPING_LIMITS.change_request_title}`" data-cy="change-title" />
          <InputTextarea v-model="form.description" :label="t('scoping.changeRequests.description')" :placeholder="t('scoping.changeRequests.descriptionPlaceholder')" name="description" rows="4" :rules="`max:${SCOPING_LIMITS.change_request_text}`" data-cy="change-description" />
          <div>
            <InputText v-model="form.amount" :label="t('scoping.changeRequests.amount')" thousands :decimals="2" name="amount" rules="required" data-cy="change-amount" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('scoping.changeRequests.amountHint') }}</p>
          </div>
          <UCheckbox v-model="form.vat_enabled" :label="t('scoping.changeRequests.vat')" data-cy="change-vat" />
          <p class="text-sm font-medium" data-cy="change-total">
            {{ total > 0 ? t('scoping.changeRequests.total', { total: currency(total) }) : t('scoping.changeRequests.free') }}
          </p>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('scoping.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('scoping.save')" :loading="loading" data-cy="change-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, request?: ChangeRequest | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [payload: ChangeRequestPayload] }>()

const { t } = useI18n()
const { currency } = useFormatter()

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({
  title: props.request?.title ?? '',
  description: props.request?.description ?? '',
  amount: (props.request?.amount ?? '') as number | string,
  vat_enabled: props.request?.vat_enabled ?? true,
}))
const total = computed(() => changeRequestTotal(Number(form.amount) || 0, form.vat_enabled))

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[ChangeRequestPayload]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({
    title: form.title.trim(),
    description: form.description.trim(),
    amount: Number(form.amount) || 0,
    vat_enabled: form.vat_enabled,
  })
})
</script>
