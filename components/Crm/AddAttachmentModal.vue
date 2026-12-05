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

            <CrmMultiFilePicker
              v-if="mode === 'file'"
              v-model="selectedFiles"
              :label="t('crm.components.addAttachmentModal.chooseFile')"
              :hint="t('crm.components.addAttachmentModal.acceptedFormats')"
              :error="fileError"
              data-cy="attachment-files"
            />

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
const selectedFiles = ref<File[]>([])
// "Choose a file" on Save with none; size/count errors are the picker's own.
const fileError = ref('')
watch(() => selectedFiles.value.length, () => { fileError.value = '' })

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
  extraState: () => selectedFiles.value.map(f => f.name).join('|') || null,
})

watch(() => props.open, (value) => {
  if (value) {
    mode.value = 'file'
    selectedFiles.value = []
    fileError.value = ''
  }
})

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))


// Awaits the caller's upload: Save spins until it lands, the guard turns
// away a second click, and the dialog stays open (form intact) if the
// handler resolves `false` or throws.
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false))
const onSubmit = guard(async () => {
  const caption = form.caption.trim() || null
  if (mode.value === 'file') {
    if (!selectedFiles.value.length) {
      fileError.value = t('crm.components.addAttachmentModal.fileRequired')
      return
    }
    await submitAndClose({ category: form.category, caption, files: selectedFiles.value })
  } else {
    await submitAndClose({ category: form.category, caption, fileName: form.file_name, externalUrl: form.external_url })
  }
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
