<template>
  <!-- The three ways results get in (a post, a day's totals, a file), shared
  by the Overview and Analytics. The page opens them through a ref and
  reloads on `changed`. -->
  <div>
    <MarketingSocialPostModal v-model:open="postOpen" :post="editingPost" :channel="channel" @submit="onPost" />
    <MarketingSocialStatModal v-model:open="statOpen" :channel="channel" @saved="emit('changed')" />
    <MarketingSocialImportModal v-model:open="importOpen" :default-channel="channel" @imported="emit('changed')" />
    <CrmConfirmDeleteModal
      v-model:open="deleteOpen"
      :title="t('marketing.postModal.deleteTitle')"
      :body="t('marketing.postModal.deleteBody', { title: deleteTarget?.title ?? '' })"
      @confirm="onDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ channel?: SocialChannel }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const resultsStore = useMarketingResultsStore()

const postOpen = ref(false)
const statOpen = ref(false)
const importOpen = ref(false)
const editingPost = ref<SocialPost | null>(null)

const onPost = async (payload: SocialPostPayload) => {
  try {
    if (editingPost.value) await resultsStore.patchPost(editingPost.value.id, payload)
    else await resultsStore.addPost(payload)
    success(t(editingPost.value ? 'marketing.postModal.updated' : 'marketing.postModal.added'))
    emit('changed')
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}

const { open: deleteOpen, target: deleteTarget, requestDelete, closeDelete } = useDeleteConfirm<SocialPost>()
const onDelete = async () => {
  if (!deleteTarget.value) return
  try {
    await resultsStore.removePost(deleteTarget.value.id)
    success(t('marketing.postModal.deleted'))
    emit('changed')
  } catch (err) {
    notifyApiError(err)
  }
  closeDelete()
}

defineExpose({
  openPost: (post: SocialPost | null = null) => {
    editingPost.value = post
    postOpen.value = true
  },
  openStat: () => { statOpen.value = true },
  openImport: () => { importOpen.value = true },
  deletePost: requestDelete,
})
</script>
