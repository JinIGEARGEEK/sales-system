<template>
  <UModal
    :open="open"
    :title="t('scoping.changeRequests.cancelTitle')"
    :description="request ? t('scoping.changeRequests.cancelDescription', { name: changeRequestName(request) }) : undefined"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <InputTextarea v-model="form.reason" :label="t('scoping.changeRequests.reason')" name="reason" rows="3" :rules="`required|max:${SCOPING_LIMITS.cancel_reason}`" data-cy="change-cancel-reason" />
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('scoping.changeRequests.keep')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('scoping.changeRequests.cancelRequest')" color="error" :loading="loading" data-cy="change-cancel-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, request: ChangeRequest | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [reason: string] }>()

const { t } = useI18n()
const { changeRequestName } = useScopingLabels()
const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({ reason: '' }))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[string]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => { await submitAndClose(form.reason.trim()) })
</script>
