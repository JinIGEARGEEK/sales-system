<template>
  <UModal :open="open" :title="t('crm.components.addAttachmentModal.title')" @update:open="onUpdateOpen">
    <template #body>
      <div class="flex flex-col gap-3">
        <div class="flex gap-2">
          <ButtonPrimary :label="t('crm.components.addAttachmentModal.uploadTab')" :outline="mode !== 'file'" small fit-content @click="mode = 'file'" />
          <ButtonPrimary :label="t('crm.components.addAttachmentModal.linkTab')" :outline="mode !== 'link'" small fit-content @click="mode = 'link'" />
        </div>

        <Form ref="formRef" @submit="onSubmit">
          <div class="grid grid-cols-1 gap-3">
            <InputSelect v-model="form.category" :options="categoryOptions" :label="t('crm.components.addAttachmentModal.category')" name="category" rules="required" />

            <template v-if="mode === 'file'">
              <!-- sr-only, not `hidden`: see ImportContactsModal. -->
              <label
                class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-(--color-light-gray-2) p-6 text-center hover:bg-(--color-light-gray-1) has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-(--color-focus)"
              >
                <UIcon name="material-symbols:upload-file-outline" class="size-8 text-(--color-gray)" />
                <span class="text-sm font-medium">{{ fileName || t('crm.components.addAttachmentModal.chooseFile') }}</span>
                <span class="text-xs text-(--color-gray)">{{ t('crm.components.addAttachmentModal.acceptedFormats') }}</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.csv"
                  class="sr-only"
                  :aria-invalid="!!fileError || undefined"
                  :aria-describedby="fileError ? 'attachment-file-error' : undefined"
                  @change="onFileChange"
                >
              </label>
              <p v-if="fileError" id="attachment-file-error" class="text-xs text-(--color-danger-text)">{{ fileError }}</p>
            </template>

            <template v-else>
              <InputText v-model="form.file_name" :label="t('crm.components.addAttachmentModal.linkName')" name="file_name" rules="required" />
              <InputText v-model="form.external_url" :label="t('crm.components.addAttachmentModal.linkUrl')" name="external_url" rules="required" />
            </template>

            <InputText
              v-model="form.caption"
              :label="t('crm.components.addAttachmentModal.caption')"
              :placeholder="t('crm.components.addAttachmentModal.captionPlaceholder')"
              name="caption"
              rules="max:255"
              data-cy="attachment-caption"
            />
          </div>
        </Form>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('crm.components.addAttachmentModal.cancel')" cancel data-cy="attachment-cancel" @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('crm.components.addAttachmentModal.save')" :loading="loading" data-cy="attachment-save" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: AttachmentFormSubmit]
}>()

const mode = ref<'file' | 'link'>('file')
const selectedFile = ref<File | null>(null)
const fileName = ref('')
const fileError = ref('')

const categoryOptions = computed(() => ([
  { label: t('crm.components.addAttachmentModal.categories.quotation'), value: 'Quotation' },
  { label: t('crm.components.addAttachmentModal.categories.proposal'), value: 'Proposal' },
  { label: t('crm.components.addAttachmentModal.categories.estimation'), value: 'Estimation' },
  { label: t('crm.components.addAttachmentModal.categories.plan'), value: 'Plan' },
  { label: t('crm.components.addAttachmentModal.categories.support'), value: 'Support' },
  { label: t('crm.components.addAttachmentModal.categories.other'), value: 'Other' },
]))

const emptyForm = () => ({
  category: 'Quotation' as AttachmentCategory,
  file_name: '',
  external_url: '',
  caption: '',
})

const { form, formRef, validateThenSubmit, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm, {
  extraState: () => selectedFile.value?.name ?? null,
})

watch(() => props.open, (value) => {
  if (value) {
    mode.value = 'file'
    selectedFile.value = null
    fileName.value = ''
    fileError.value = ''
  }
})

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Mirrors the backend's 10 MB cap (utils.MaxUploadSize) so an oversized file
// is rejected client-side instead of round-tripping to get a 413.
const MAX_FILE_SIZE = 10 * 1024 * 1024

const onFileChange = (event: Event) => {
  fileError.value = ''
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > MAX_FILE_SIZE) {
    fileError.value = t('crm.components.addAttachmentModal.fileTooLarge')
    selectedFile.value = null
    fileName.value = ''
    return
  }
  selectedFile.value = file
  fileName.value = file.name
}

// Awaits the caller's upload: Save spins until it lands, the guard turns
// away a second click, and the dialog stays open (form intact) if the
// handler resolves `false` or throws.
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false))
const onSubmit = guard(async () => {
  const caption = form.caption.trim() || null
  if (mode.value === 'file') {
    if (!selectedFile.value) {
      fileError.value = t('crm.components.addAttachmentModal.fileRequired')
      return
    }
    await submitAndClose({ category: form.category, caption, file: selectedFile.value })
  } else {
    await submitAndClose({ category: form.category, caption, fileName: form.file_name, externalUrl: form.external_url })
  }
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
