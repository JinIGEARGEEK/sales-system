<template>
  <!-- One line from Sales to Marketing: lands on the Ideas page with the
  sender's name, and rings their bell once the post is live. Opened by
  CrmQuickAdd (the "+" menu and the record pages' Send idea button). -->
  <UModal
    :open="open"
    :title="t('marketing.sendIdea.title')"
    :description="t('marketing.sendIdea.description')"
    :ui="{ content: 'max-w-lg' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" class="flex flex-col gap-3" @submit="onSubmit">
        <InputText v-model="form.title" :label="t('marketing.sendIdea.idea')" :placeholder="t('marketing.sendIdea.placeholder')" name="title" :rules="`required|max:${CONTENT_LIMITS.max_title_length}`" data-cy="send-idea-title" />
        <InputTextarea v-model="form.note" :label="t('marketing.sendIdea.note')" name="note" rows="3" autoresize maxrows="10" :rules="`max:${CONTENT_LIMITS.max_note_length}`" data-cy="send-idea-note" />
        <UCheckbox v-if="target" v-model="form.link" :label="t(`marketing.sendIdea.cameUpOn.${target.type}`)" data-cy="send-idea-link" />
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.sendIdea.send')" :loading="loading" data-cy="send-idea-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  open: boolean
  // The record it came up on; the sender can untick it.
  target?: QuickAddTarget | null
}>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const salesStore = useMarketingSalesStore()
const { sentIdeas } = useQuickAdd()

const emptyForm = () => ({ title: '', note: '', link: true })
const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const onSubmit = guard(async () => {
  try {
    await salesStore.sendIdea({
      title: form.title.trim(),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
      ...(props.target && form.link ? { related_type: props.target.type, related_id: props.target.id } : {}),
    })
    success(t('marketing.sendIdea.sent'))
    sentIdeas.value++
    emit('update:open', false)
  } catch (err) {
    notifyApiError(err)
    showApiFieldErrors(err)
  }
})
</script>
