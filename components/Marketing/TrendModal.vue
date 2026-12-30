<template>
  <UModal :open="open" :title="t(trend ? 'marketing.trends.modal.editTitle' : 'marketing.trends.modal.addTitle')" :description="t('marketing.trends.modal.description')" :ui="{ content: 'max-w-2xl' }" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputText v-model="form.title" class="sm:col-span-2" :label="t('marketing.trends.title')" name="title" rules="required|max:200" data-cy="trend-title" />
          <InputText v-model="form.category" :label="t('marketing.trends.category')" :placeholder="t('marketing.trends.categoryPlaceholder')" name="category" rules="max:60" />
          <InputDatePicker v-model="form.spotted_on" :label="t('marketing.trends.spottedOn')" name="spotted_on" rules="required|not_future_date" />
          <InputText v-model="form.source_name" :label="t('marketing.trends.sourceName')" name="source_name" rules="max:200" />
          <InputText v-model="form.source_url" :label="t('marketing.trends.sourceUrl')" name="source_url" inputmode="url" placeholder="https://" />
          <InputTextarea v-model="form.note" class="sm:col-span-2" :label="t('marketing.trends.note')" name="note" rows="3" autoresize maxrows="8" rules="max:2000" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.common.save')" :loading="loading" data-cy="trend-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, trend?: MarketingTrend | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [payload: Omit<MarketingTrendPayload, 'decision'>] }>()

const { t } = useI18n()
const { toDateInputValue } = useFormatter()

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({
  title: props.trend?.title ?? '',
  category: props.trend?.category ?? '',
  source_name: props.trend?.source_name ?? '',
  source_url: props.trend?.source_url ?? '',
  note: props.trend?.note ?? '',
  spotted_on: toDateOnly(props.trend?.spotted_on) ?? toDateInputValue(new Date()),
}))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[Omit<MarketingTrendPayload, 'decision'>]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({
    title: form.title.trim(),
    category: form.category.trim(),
    source_name: form.source_name.trim(),
    source_url: form.source_url.trim(),
    note: form.note.trim(),
    spotted_on: form.spotted_on,
  })
})
</script>
