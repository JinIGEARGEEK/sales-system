<template>
  <!-- Picks up to MAX_FILES_PER_UPLOAD files of up to MAX_ATTACHMENT_SIZE
  each (the API's utils.MaxFilesPerUpload / MaxUploadSize): click or drop,
  pick again to add more, remove one with its x. A file that's too big, or
  one past the limit, is left out with a message; the rest are kept. -->
  <div>
    <!-- sr-only, not `hidden`: see ImportContactsModal. -->
    <label
      v-if="modelValue.length < MAX_FILES_PER_UPLOAD"
      class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-5 text-center hover:bg-(--color-light-gray-1) has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-(--color-focus)"
      :class="[shownError ? 'border-(--color-danger-toast)' : 'border-(--color-light-gray-2)', { 'bg-(--color-light-gray-1)': dragging }]"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <UIcon name="material-symbols:upload-file-outline" class="size-8 text-(--color-gray)" />
      <span class="text-sm font-medium">
        {{ modelValue.length ? t('crm.components.multiFilePicker.addMore') : t('crm.components.multiFilePicker.choose', { max: MAX_FILES_PER_UPLOAD }) }}
      </span>
      <span v-if="hint" class="text-xs text-(--color-gray)">{{ hint }}</span>
      <input
        ref="inputRef"
        type="file"
        multiple
        :accept="ACCEPTED_ATTACHMENT_TYPES"
        class="sr-only"
        :aria-label="label"
        :aria-invalid="!!shownError || undefined"
        :aria-describedby="shownError ? errorId : undefined"
        :data-cy="dataCy"
        @change="onChange"
      >
    </label>

    <ul v-if="modelValue.length" class="mt-2 flex flex-col gap-1" :data-cy="dataCy ? `${dataCy}-list` : undefined">
      <li
        v-for="(file, index) in modelValue"
        :key="`${file.name}-${file.size}-${index}`"
        class="flex items-center gap-2 rounded-md border border-(--color-light-gray-2) px-2 py-1 text-sm"
      >
        <UIcon name="material-symbols:draft-outline" class="size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
        <span class="min-w-0 flex-1 truncate" :title="file.name">{{ file.name }}</span>
        <span class="shrink-0 text-xs text-(--color-gray)">{{ formatSize(file.size) }}</span>
        <UButton
          icon="material-symbols:close"
          variant="ghost"
          color="neutral"
          size="xs"
          :aria-label="t('crm.components.multiFilePicker.remove', { name: file.name })"
          @click="removeAt(index)"
        />
      </li>
    </ul>
    <p v-if="modelValue.length" class="mt-1 text-xs text-(--color-gray)">
      {{ t('crm.components.multiFilePicker.count', { count: modelValue.length, max: MAX_FILES_PER_UPLOAD }) }}
    </p>
    <p v-if="shownError" :id="errorId" class="mt-1 text-xs text-(--color-danger-text)">{{ shownError }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ACCEPTED_ATTACHMENT_TYPES, MAX_ATTACHMENT_SIZE, MAX_FILES_PER_UPLOAD } from '~/constants/ui'

const props = defineProps<{
  modelValue: File[]
  // The input's accessible name.
  label: string
  // Shown under the prompt (what to upload, formats).
  hint?: string
  // The parent's own error (e.g. "choose a file"), shown when the picker has none.
  error?: string
  dataCy?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [files: File[]] }>()

const { t } = useI18n()
const inputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const ownError = ref('')
const shownError = computed(() => ownError.value || props.error || '')
const errorId = useId()

const MAX_MB = MAX_ATTACHMENT_SIZE / (1024 * 1024)
const formatSize = (bytes: number) => bytes >= 1024 * 1024
  ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  : `${Math.max(1, Math.round(bytes / 1024))} KB`

const add = (picked: File[]) => {
  ownError.value = ''
  const next = [...props.modelValue]
  const tooLarge: string[] = []
  let overLimit = false
  for (const file of picked) {
    if (file.size > MAX_ATTACHMENT_SIZE) {
      tooLarge.push(file.name)
      continue
    }
    // The same file picked twice is listed once.
    if (next.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) continue
    if (next.length >= MAX_FILES_PER_UPLOAD) {
      overLimit = true
      continue
    }
    next.push(file)
  }
  const messages: string[] = []
  if (tooLarge.length) messages.push(t('crm.components.multiFilePicker.tooLarge', { names: tooLarge.join(', '), max: MAX_MB }))
  if (overLimit) messages.push(t('crm.components.multiFilePicker.tooMany', { max: MAX_FILES_PER_UPLOAD }))
  ownError.value = messages.join(' ')
  emit('update:modelValue', next)
}

const onChange = (event: Event) => {
  const input = event.target as HTMLInputElement
  add(Array.from(input.files ?? []))
  // Cleared so picking the same file again (after removing it) still fires.
  input.value = ''
}

const onDrop = (event: DragEvent) => {
  dragging.value = false
  add(Array.from(event.dataTransfer?.files ?? []))
}

const removeAt = (index: number) => {
  ownError.value = ''
  emit('update:modelValue', props.modelValue.filter((_, i) => i !== index))
}

// A reopened dialog starts clean.
watch(() => props.modelValue.length, (length) => { if (length === 0) ownError.value = '' })
</script>
