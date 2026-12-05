<template>
  <!-- Closing a job: the only way a Project becomes Completed. Needs what
  was delivered / how it was confirmed, and evidence from whoever did the
  work (a signed delivery or acceptance document, handover photos). -->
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
            <!-- sr-only, not `hidden`: see ImportContactsModal. -->
            <label
              class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-5 text-center hover:bg-(--color-light-gray-1) has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-(--color-focus)"
              :class="fileError ? 'border-(--color-danger-toast)' : 'border-(--color-light-gray-2)'"
            >
              <UIcon :name="selectedFile ? 'material-symbols:task-outline' : 'material-symbols:upload-file-outline'" class="size-8 text-(--color-gray)" />
              <span class="text-sm font-medium">{{ selectedFile?.name || t('crm.components.completeProjectModal.chooseFile') }}</span>
              <span class="text-xs text-(--color-gray)">{{ t('crm.components.completeProjectModal.evidenceHint') }}</span>
              <input
                type="file"
                :accept="ACCEPTED_ATTACHMENT_TYPES"
                class="sr-only"
                :aria-label="t('crm.components.completeProjectModal.evidence')"
                :aria-invalid="!!fileError || undefined"
                :aria-describedby="fileError ? 'complete-project-file-error' : undefined"
                data-cy="complete-project-file"
                @change="onFileChange"
              >
            </label>
            <p v-if="fileError" id="complete-project-file-error" class="mt-1 text-xs text-(--color-danger-text)">{{ fileError }}</p>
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
import { ACCEPTED_ATTACHMENT_TYPES, MAX_ATTACHMENT_SIZE } from '~/constants/ui'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
  project: Project | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  // Resolves false (or a submitFailure) to keep the dialog open.
  submit: [payload: { note: string, file: File | null }]
}>()

const selectedFile = ref<File | null>(null)
const fileError = ref('')

const { form, formRef, validateThenSubmit, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({ note: '' }), {
  extraState: () => selectedFile.value?.name ?? null,
})

watch(() => props.open, (value) => {
  if (value) {
    selectedFile.value = null
    fileError.value = ''
  }
})

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const onFileChange = (event: Event) => {
  fileError.value = ''
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > MAX_ATTACHMENT_SIZE) {
    fileError.value = t('crm.components.completeProjectModal.fileTooLarge')
    selectedFile.value = null
    return
  }
  selectedFile.value = file
}

const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false))
// The evidence file is optional (a small job may have none).
const onSubmit = guard(async () => {
  if (fileError.value) return
  await submitAndClose({ note: form.note.trim(), file: selectedFile.value })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
