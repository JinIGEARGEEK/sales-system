<template>
  <UModal :open="open" :title="t(role ? 'scoping.rates.editTitle' : 'scoping.rates.addTitle')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.name" :label="t('scoping.rates.name')" :placeholder="t('scoping.rates.namePlaceholder')" name="name" :rules="`required|max:${SCOPING_LIMITS.estimate_role_name}`" data-cy="rate-name" />
          <InputText v-model="form.day_rate" :label="t('scoping.rates.dayRate')" thousands :decimals="2" name="day_rate" rules="required" data-cy="rate-day-rate" />
          <div>
            <InputText v-model="form.day_cost" :label="t('scoping.rates.dayCost')" thousands :decimals="2" name="day_cost" data-cy="rate-day-cost" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('scoping.rates.dayCostHint') }}</p>
          </div>
          <UCheckbox v-if="role" v-model="form.is_active" :label="t('scoping.rates.isActive')" data-cy="rate-is-active" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('scoping.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('scoping.save')" :loading="loading" data-cy="rate-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, role?: EstimateRole | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [payload: EstimateRolePayload] }>()

const { t } = useI18n()
const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({
  name: props.role?.name ?? '',
  day_rate: (props.role?.day_rate ?? '') as number | string,
  // '' (null once cleared) = not known, which is not the same as 0.
  day_cost: (props.role?.day_cost ?? '') as number | string,
  is_active: props.role?.is_active ?? true,
}))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[EstimateRolePayload]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({
    name: form.name.trim(),
    day_rate: Number(form.day_rate) || 0,
    day_cost: form.day_cost === '' || form.day_cost == null ? null : Number(form.day_cost),
    is_active: form.is_active,
  })
})
</script>
