<template>
  <!-- Closing a job: the only way a Project becomes Completed. Needs what
  was delivered / how it was confirmed, and optional evidence from whoever
  did the work (up to 5 files: a signed delivery or acceptance document,
  handover photos). -->
  <UModal
    :open="open"
    :title="t('crm.components.completeProjectModal.title')"
    :description="project ? t('crm.components.completeProjectModal.description', { name: project.name }) : undefined"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="flex flex-col gap-3">
          <InputTextarea
            v-model="form.note"
            :label="t('crm.components.completeProjectModal.note')"
            :placeholder="t('crm.components.completeProjectModal.notePlaceholder')"
            name="note"
            rules="required"
            data-cy="complete-project-note"
          />

          <div>
            <p class="mb-1 text-sm">
              {{ t('crm.components.completeProjectModal.evidence') }}
              <span class="text-xs text-(--color-gray)">({{ t('crm.components.completeProjectModal.optional') }})</span>
            </p>
            <CrmMultiFilePicker
              v-model="selectedFiles"
              :label="t('crm.components.completeProjectModal.evidence')"
              :hint="t('crm.components.completeProjectModal.evidenceHint')"
              data-cy="complete-project-file"
            />
          </div>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('crm.components.completeProjectModal.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('crm.components.completeProjectModal.save')" icon="material-symbols:task-alt" :loading="loading" data-cy="complete-project-save" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
  project: Project | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  // Resolves false (or a submitFailure) to keep the dialog open.
  submit: [payload: { note: string, files: File[] }]
}>()

const selectedFiles = ref<File[]>([])

const { form, formRef, validateThenSubmit, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({ note: '' }), {
  extraState: () => selectedFiles.value.map(f => f.name).join('|') || null,
})

watch(() => props.open, (value) => {
  if (value) {
    selectedFiles.value = []
  }
})

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false))
// Evidence is optional (a small job may have none).
const onSubmit = guard(async () => {
  await submitAndClose({ note: form.note.trim(), files: selectedFiles.value })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
