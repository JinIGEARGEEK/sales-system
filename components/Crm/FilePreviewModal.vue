<template>
  <!-- In-app preview of an uploaded PDF/image (useOpenUpload opens it
       through useOverlay, so no page places it). `url` is a blob URL the
       opener revokes once this closes. Download and Open in new tab are
       plain links to that blob — real clicks, so no pop-up blocker. -->
  <UModal
    :title="fileName"
    :description="t('crm.components.filePreview.description')"
    :ui="{ content: 'sm:max-w-5xl', body: 'p-0 sm:p-0' }"
  >
    <template #body>
      <div class="bg-(--color-light-gray-1)" data-cy="file-preview">
        <div v-if="type.startsWith('image/')" class="grid min-h-48 place-items-center p-4">
          <img
            :src="url"
            :alt="fileName"
            class="block max-h-[75vh] max-w-full object-contain"
            data-cy="file-preview-image"
          >
        </div>
        <!-- Most phone browsers can't show a PDF inside a page (the frame
             stays blank) — say so and point at the buttons below instead. -->
        <div v-else-if="!canShowPdf" class="flex flex-col items-center gap-2 px-6 py-10 text-center" data-cy="file-preview-pdf-unsupported">
          <UIcon name="material-symbols:picture-as-pdf-outline" class="size-10 text-(--color-gray)" />
          <p class="text-sm text-(--color-dark-gray)">{{ t('crm.components.filePreview.pdfUnsupported') }}</p>
        </div>
        <iframe
          v-else
          :src="url"
          :title="fileName"
          class="block h-[75vh] w-full border-0"
          data-cy="file-preview-pdf"
        />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton
          :href="url"
          :download="fileName"
          icon="material-symbols:download"
          color="neutral"
          variant="outline"
          :label="t('crm.components.filePreview.download')"
          data-cy="file-preview-download"
        />
        <UButton
          :href="url"
          target="_blank"
          icon="material-symbols:open-in-new"
          color="neutral"
          variant="outline"
          :label="t('crm.components.filePreview.openInNewTab')"
          data-cy="file-preview-new-tab"
        />
        <ButtonPrimary :label="t('crm.components.filePreview.close')" fit-content data-cy="file-preview-close" @click="emit('close')" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  url: string
  fileName: string
  type: string
}>()

const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()

// The browser's own report of whether it shows PDFs inline (false on most
// phones); assume yes where it isn't reported.
const canShowPdf = typeof navigator === 'undefined' || navigator.pdfViewerEnabled !== false
</script>
