<template>
  <!-- Who at the customer said yes, when, and when they'll pay. Saving adds
  the payment to the Deal's schedule (POST /change-requests/:id/approve). -->
  <UModal
    :open="open"
    :title="t('scoping.changeRequests.approveTitle')"
    :description="request ? t('scoping.changeRequests.approveDescription', { name: changeRequestName(request), total: priced ? currency(request.total_amount) : t('scoping.changeRequests.free') }) : undefined"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.approved_by_name" :label="t('scoping.changeRequests.approvedByName')" :placeholder="t('scoping.changeRequests.approvedByPlaceholder')" name="approved_by_name" :rules="`required|max:${SCOPING_LIMITS.brief_short}`" data-cy="approve-name" />
          <InputDatePicker v-model="form.approved_on" :label="t('scoping.changeRequests.approvedOn')" name="approved_on" rules="required|not_future_date" data-cy="approve-on" />
          <div v-if="priced && request">
            <InputDatePicker v-model="form.due_date" :label="t('scoping.changeRequests.dueDate')" name="due_date" rules="required" data-cy="approve-due" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('scoping.changeRequests.dueHint', { total: currency(request.total_amount) }) }}</p>
          </div>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('scoping.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('scoping.changeRequests.approveSave')" :loading="loading" data-cy="approve-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// New work is usually paid within a month.
const DEFAULT_DUE_DAYS = 30

const props = defineProps<{ open: boolean, request: ChangeRequest | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [approval: ChangeRequestApproval] }>()

const { t } = useI18n()
const { currency, toDateInputValue } = useFormatter()
const { changeRequestName } = useScopingLabels()
const priced = computed(() => (props.request?.total_amount ?? 0) > 0)

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({
  approved_by_name: '',
  approved_on: toDateInputValue(new Date()),
  due_date: toDateInputValue(addDays(new Date(), DEFAULT_DUE_DAYS)),
}))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[ChangeRequestApproval]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({
    approved_by_name: form.approved_by_name.trim(),
    approved_on: form.approved_on,
    due_date: priced.value ? form.due_date : null,
  })
})
</script>
