<template>
  <!-- A card's files: the app's own attachment list and add dialog, with the
  related type `team_card`. -->
  <div class="flex flex-col gap-3" data-cy="team-card-files">
    <div class="flex justify-end">
      <ButtonPrimary :label="t('crm.teamBoard.files.add')" icon="material-symbols:attach-file" small fit-content data-cy="team-card-file-add" @click="addOpen = true" />
    </div>
    <div v-if="loading" class="flex flex-col gap-2">
      <USkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
    </div>
    <CrmAttachmentList v-else :attachments="attachments" @remove="onRemove" />
    <CrmAddAttachmentModal v-model:open="addOpen" @submit="onAdd" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ cardId: number }>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const attachmentsStore = useAttachmentsStore()
const teamBoardStore = useTeamBoardStore()

const loading = ref(true)
const addOpen = ref(false)
const attachments = computed(() => attachmentsStore.forRelated('team_card', props.cardId))

const load = async () => {
  loading.value = true
  try {
    const fetched = await attachmentsStore.fetchForRelated('team_card', props.cardId)
    // The list is the truth: bring the card's counter into line with it.
    const card = teamBoardStore.items.find(item => item.id === props.cardId)
    if (card) card.attachment_count = fetched.length
  } catch (err) {
    notifyApiError(err, load)
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(() => props.cardId, load)

const onAdd = async (payload: AttachmentFormSubmit) => {
  try {
    const created = await attachmentsStore.addFromForm('team_card', props.cardId, payload)
    teamBoardStore.adjustCount(props.cardId, 'attachment_count', created.length)
    success(t('crm.teamBoard.files.added'))
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}

const onRemove = async (id: number) => {
  try {
    await attachmentsStore.remove(id)
    teamBoardStore.adjustCount(props.cardId, 'attachment_count', -1)
    success(t('crm.teamBoard.files.removed'))
  } catch (err) {
    notifyApiError(err)
  }
}
</script>
