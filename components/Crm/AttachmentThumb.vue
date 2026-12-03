<template>
  <!-- An image attachment's thumbnail (fetched with the login token, so not
       a plain <img src>); the type icon for everything else, and while/if
       the image can't load. A 404 emits `missing`, so the list can flag the
       file before anyone clicks it. -->
  <img
    v-if="src"
    :src="src"
    :alt="attachment.file_name"
    class="size-10 shrink-0 rounded-md object-cover ring-1 ring-(--color-light-gray-2)"
    data-cy="attachment-thumb"
  >
  <span v-else class="grid size-10 shrink-0 place-items-center rounded-md bg-(--color-light-gray-1)">
    <UIcon :name="icon" class="size-5 text-(--color-gray)" />
  </span>
</template>

<script setup lang="ts">
const props = defineProps<{ attachment: Attachment }>()
const emit = defineEmits<{ missing: [] }>()

const fetchBlob = useUploadBlob()
const src = ref<string | null>(null)

const icon = computed(() => {
  const a = props.attachment
  if (a.external_url) return 'material-symbols:link'
  const type = uploadMimeType(a.file_name, a.mime_type)
  if (type.startsWith('image/')) return 'material-symbols:image-outline'
  if (type === 'application/pdf') return 'material-symbols:picture-as-pdf-outline'
  return 'material-symbols:description-outline'
})

onMounted(async () => {
  const a = props.attachment
  if (!a.file_url || a.external_url || !isImageUpload(a.file_name, a.mime_type)) return
  try {
    src.value = URL.createObjectURL(await fetchBlob(a.file_url, uploadMimeType(a.file_name, a.mime_type)))
  } catch (err) {
    if (getApiErrorStatus(err) === 404) emit('missing')
  }
})

onBeforeUnmount(() => {
  if (src.value) URL.revokeObjectURL(src.value)
})
</script>
