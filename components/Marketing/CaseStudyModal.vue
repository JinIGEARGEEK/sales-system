<template>
  <UModal :open="open" :title="t(study ? 'scoping.caseStudies.editTitle' : 'scoping.caseStudies.addTitle')" :ui="{ content: 'max-w-2xl' }" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputText v-model="form.title" class="sm:col-span-2" :label="t('scoping.caseStudies.title')" :placeholder="t('scoping.caseStudies.titlePlaceholder')" name="title" :rules="`required|max:${SCOPING_LIMITS.case_study_title}`" data-cy="case-study-title" />
          <div>
            <InputText v-model="form.client_name" :label="t('scoping.caseStudies.clientName')" name="client_name" :rules="`max:${SCOPING_LIMITS.brief_short}`" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('scoping.caseStudies.clientHint') }}</p>
          </div>
          <InputCombobox v-model="form.industry" :options="industryOptions" :label="t('scoping.caseStudies.industry')" name="industry" :rules="`max:${SCOPING_LIMITS.brief_short}`" data-cy="case-study-industry" />
          <CrmChipPicker v-model="form.work_types" class="sm:col-span-2" :options="workTypeOptions" :label="t('scoping.caseStudies.workTypes')" data-cy="case-study-work-types" />
          <InputTextarea v-model="form.summary" class="sm:col-span-2" :label="t('scoping.caseStudies.summary')" name="summary" rows="3" autoresize maxrows="8" :rules="`max:${SCOPING_LIMITS.case_study_summary}`" data-cy="case-study-summary" />
          <InputTextarea v-model="form.result" class="sm:col-span-2" :label="t('scoping.caseStudies.result')" :placeholder="t('scoping.caseStudies.resultPlaceholder')" name="result" rows="2" autoresize maxrows="6" :rules="`max:${SCOPING_LIMITS.case_study_result}`" />
          <InputText v-model="form.url" class="sm:col-span-2" :label="t('scoping.caseStudies.url')" name="url" inputmode="url" placeholder="https://" />
          <UCheckbox v-model="form.is_active" :label="t('scoping.caseStudies.isActive')" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('scoping.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('scoping.save')" :loading="loading" data-cy="case-study-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, study?: CaseStudy | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [payload: CaseStudyPayload] }>()

const { t } = useI18n()
const { workTypeOptions } = useScopingLabels()
// The same list a Company picks from, so the two match.
const industryOptionsStore = useIndustryOptionsStore()
const industryOptions = computed(() => industryOptionsStore.activeOptions.map(option => String(option.value)))

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({
  title: props.study?.title ?? '',
  client_name: props.study?.client_name ?? '',
  industry: props.study?.industry ?? '',
  work_types: [...props.study?.work_types ?? []],
  summary: props.study?.summary ?? '',
  result: props.study?.result ?? '',
  url: props.study?.url ?? '',
  is_active: props.study?.is_active ?? true,
}))
watch(() => props.open, (open) => {
  if (open && industryOptionsStore.items.length === 0) industryOptionsStore.fetchAll().catch(() => {})
})
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[CaseStudyPayload]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({
    ...form,
    title: form.title.trim(),
    client_name: form.client_name.trim(),
    industry: form.industry.trim(),
    summary: form.summary.trim(),
    result: form.result.trim(),
    url: form.url.trim(),
  })
})
</script>
