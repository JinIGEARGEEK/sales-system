<template>
  <div>
    <div v-if="loading" class="flex flex-col gap-2" data-cy="attachments-loading">
      <USkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
    </div>
    <div v-else-if="attachments.length === 0" class="py-6 text-center text-sm text-(--color-gray)">
      {{ t('crm.components.attachmentList.noAttachments') }}
    </div>
    <div v-else class="flex flex-col gap-2">
      <div
        v-for="attachment in attachments"
        :key="attachment.id"
        class="flex items-center gap-3 rounded-lg border px-3 py-2.5"
        :class="missing.has(attachment.id) ? 'border-(--color-warning-hover) bg-(--color-warning-bg)' : 'border-(--color-light-gray-2)'"
        data-cy="attachment-row"
      >
        <CrmAttachmentThumb :attachment="attachment" @missing="markMissing(attachment.id)" />

        <div class="min-w-0 flex-1">
          <a
            v-if="attachment.external_url"
            :href="attachment.external_url"
            target="_blank"
            rel="noopener"
            class="block truncate text-sm font-medium hover:underline"
          >
            {{ attachment.file_name }}
          </a>
          <!-- An uploaded file needs the login token (useOpenUpload). -->
          <button
            v-else-if="attachment.file_url"
            type="button"
            class="flex max-w-full cursor-pointer items-center gap-1.5 text-left text-sm font-medium hover:underline disabled:cursor-wait disabled:no-underline"
            :disabled="!!opening"
            :aria-busy="opening === attachment.file_url"
            data-cy="attachment-open"
            @click="onOpen(attachment)"
          >
            <span class="truncate">{{ attachment.file_name }}</span>
            <UIcon v-if="opening === attachment.file_url" name="material-symbols:progress-activity" class="size-4 shrink-0 animate-spin text-(--color-gray)" data-cy="attachment-opening" />
          </button>
          <p v-else class="truncate text-sm font-medium">{{ attachment.file_name }}</p>
          <p v-if="attachment.caption" class="text-sm text-(--color-dark-gray)" data-cy="attachment-caption">{{ attachment.caption }}</p>
          <p class="truncate text-xs text-(--color-gray)">{{ dateFormat(attachment.created_at) }}</p>
          <!-- Under the name on a phone, where the row has no room for it. -->
          <UBadge color="neutral" variant="subtle" size="sm" class="mt-1 sm:hidden">{{ t(`crm.components.attachmentList.categories.${categoryKey(attachment.category)}`) }}</UBadge>
          <!-- The file is gone from storage (a 404): say so, and let whoever
               may delete it put a new copy in its place. -->
          <div v-if="missing.has(attachment.id)" class="mt-1.5 flex flex-wrap items-center gap-2" data-cy="attachment-missing">
            <span class="flex items-center gap-1 text-xs text-(--color-dark-gray)">
              <UIcon name="material-symbols:warning-outline" class="size-4 shrink-0 text-(--color-warning-hover)" />
              {{ t('crm.components.attachmentList.missing') }}
            </span>
            <UButton
              v-if="canDelete(attachment)"
              icon="material-symbols:upload"
              size="xs"
              color="neutral"
              variant="outline"
              :label="t('crm.components.attachmentList.uploadAgain')"
              :loading="replacingId === attachment.id"
              data-cy="attachment-upload-again"
              @click="pickReplacement(attachment)"
            />
          </div>
        </div>

        <UBadge color="neutral" variant="subtle" class="hidden shrink-0 sm:inline-flex">{{ t(`crm.components.attachmentList.categories.${categoryKey(attachment.category)}`) }}</UBadge>

        <UTooltip v-if="canDelete(attachment)" :text="t('crm.components.attachmentList.remove')">
          <UButton
            icon="material-symbols:delete-outline"
            variant="ghost"
            color="error"
            size="xs"
            :aria-label="t('crm.components.attachmentList.remove')"
            @click="requestDelete(attachment)"
          />
        </UTooltip>
      </div>
    </div>

    <input
      ref="replaceInput"
      type="file"
      class="hidden"
      :accept="ACCEPTED_ATTACHMENT_TYPES"
      data-cy="attachment-replace-input"
      @change="onReplacementPicked"
    >

    <CrmConfirmDeleteModal
      v-model:open="open"
      :name="target?.file_name || ''"
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ACCEPTED_ATTACHMENT_TYPES, MAX_ATTACHMENT_SIZE } from '~/constants/ui'

const { t } = useI18n()
const { dateFormat } = useFormatter()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { openUpload, opening } = useOpenUpload()
const { hasRole } = useRole()
const userStore = useUserStore()
const attachmentsStore = useAttachmentsStore()

defineProps<{
  attachments: Attachment[]
  // The first fetch is still running: skeleton rows instead of a false "no attachments".
  loading?: boolean
}>()

// Mirrors the backend's DELETE /attachments/:id check exactly; CanWrite(c,
// &attachment.UploadedByID) in internal/handlers/attachments.go: Admin/Sales
// Manager can delete any attachment, anyone else only the one they uploaded.
// Previously the button rendered for every role on every attachment
// (Operation included), so most clicks 403'd; this hides it instead.
const canDelete = (attachment: Attachment) => hasRole('Admin', 'Sales Manager') || attachment.uploaded_by === userStore.id

const emit = defineEmits<{
  remove: [id: number]
}>()

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Attachment>()

const onConfirmRemove = () => {
  if (target.value) emit('remove', target.value.id)
  closeDelete()
}

const categoryKey = (category: AttachmentCategory) => category.toLowerCase()

// Attachments whose file the server no longer has (opening or the
// thumbnail got a 404).
const missing = reactive(new Set<number>())
const markMissing = (id: number) => missing.add(id)

const onOpen = async (attachment: Attachment) => {
  if (await openUpload(attachment.file_url ?? '', attachment.file_name, attachment.mime_type) === 'missing') markMissing(attachment.id)
}

// Upload again: the picked file becomes a new attachment with the same
// category and caption, then the broken one is deleted.
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
const replacing = ref<Attachment | null>(null)
const replacingId = computed(() => replacing.value?.id ?? null)

const pickReplacement = (attachment: Attachment) => {
  replacing.value = attachment
  replaceInput.value?.click()
}

const onReplacementPicked = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const old = replacing.value
  if (!file || !old) {
    replacing.value = null
    return
  }
  if (file.size > MAX_ATTACHMENT_SIZE) {
    error(t('crm.components.addAttachmentModal.fileTooLarge'))
    replacing.value = null
    return
  }
  try {
    await attachmentsStore.addFromForm(old.related_type, old.related_id, { files: [file], category: old.category, caption: old.caption ?? null })
    await attachmentsStore.remove(old.id)
    missing.delete(old.id)
    success(t('crm.components.attachmentList.replaced'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    replacing.value = null
  }
}
</script>
