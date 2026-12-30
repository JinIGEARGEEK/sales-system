<template>
  <!-- The card dialog with its saving, moving, dropping and deleting, shared by the
  board, the ideas, the calendar and the research pages. A page opens it
  through a ref; cards it changes land in the content store. -->
  <div>
    <MarketingContentCardModal
      v-model:open="modalOpen"
      :card="card"
      :draft="draft"
      :tab="tab"
      @submit="onCreate"
      @update="onUpdate"
      @schedule="goSchedule"
      @delete="requestDelete"
      @drop="card => drop([card])"
      @again="card => openAdd(anotherLike(card))"
    />
    <MarketingDropIdeaModal v-model:open="dropOpen" :cards="dropping" @submit="onDrop" />
    <CrmConfirmDeleteModal
      v-model:open="deleteOpen"
      :title="t('marketing.card.deleteTitle')"
      :body="t('marketing.card.deleteBody', { title: deleteTarget?.title ?? '' })"
      @confirm="onDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const emit = defineEmits<{ created: [card: ContentCard], changed: [] }>()

const { t } = useI18n()
const { success, info } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const contentStore = useMarketingContentStore()
const { approveIdea, dropCards, moveTo } = useContentActions()

const modalOpen = ref(false)
const draft = ref<Partial<ContentCardCreate> | null>(null)
const tab = ref<'details' | 'script' | 'file' | 'posts' | 'history' | undefined>()
// The store's copy, so a post marked in the dialog shows at once; the last
// one seen while a page reload is replacing the list.
const card = shallowRef<ContentCard | null>(null)
watch(() => contentStore.items, (items) => {
  if (card.value) card.value = items.find(item => item.id === card.value!.id) ?? card.value
}, { deep: true })

const openCard = (target: ContentCard, onTab?: typeof tab.value) => {
  card.value = target
  draft.value = null
  tab.value = onTab
  modalOpen.value = true
}
const openAdd = (from: Partial<ContentCardCreate> = {}) => {
  card.value = null
  draft.value = from
  tab.value = undefined
  modalOpen.value = true
}
// A link to a card (`?card=`): the loaded copy, else the API's.
const openById = async (id: number) => {
  const known = contentStore.items.find(item => item.id === id)
  if (known) return openCard(known)
  try {
    openCard(await contentStore.fetchOne(id))
  } catch (err) {
    if (getApiErrorStatus(err) === 404) info(t('marketing.content.cardNotFound'))
    else notifyApiError(err)
  }
}
const goSchedule = (target: ContentCard) => navigateTo({ path: '/marketing/scheduler', query: { card: target.id } })

// The board's one button: does the step, or opens the dialog where something
// is still missing.
const busyId = ref<number | null>(null)
const next = async (target: ContentCard) => {
  if (busyId.value !== null) return
  const step = contentNextStep(target)
  if (step === 'schedule') return goSchedule(target)
  if (step === 'mark_posted' || step === 'retry' || step === 'add_results') return openCard(target, 'posts')
  if (step === 'approve_script' && contentMoveNeeds(target, 'production')) return openCard(target, 'script')
  if (step === 'add_file' && contentMoveNeeds(target, 'ready')) return openCard(target, 'file')
  busyId.value = target.id
  try {
    if (step === 'approve') await approveIdea(target)
    else if (step === 'approve_script') await moveTo(target, 'production')
    else if (step === 'add_file') await moveTo(target, 'ready')
    else if (step === 'restore') await moveTo(target, 'idea')
    emit('changed')
  } finally {
    busyId.value = null
  }
}

const onCreate = async (payload: ContentCardCreate) => {
  try {
    const created = await contentStore.add(payload)
    success(t(payload.stage === 'script' ? 'marketing.content.toast.scriptAdded' : 'marketing.content.toast.ideaAdded'))
    emit('created', created)
    emit('changed')
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}
const onUpdate = async (payload: ContentCardPatch) => {
  if (!card.value) return
  const changes = contentChanges(payload, card.value)
  if (Object.keys(changes).length === 0) return
  try {
    await contentStore.patch(card.value.id, changes)
    success(changes.stage ? t(`marketing.content.toast.moved.${changes.stage}`) : t('marketing.content.toast.saved'))
    emit('changed')
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}

// Someone in Sales is waiting to hear about an idea they sent in, so those
// ask for a reason; the team's own ideas just go.
const dropOpen = ref(false)
const dropping = shallowRef<ContentCard[]>([])
const drop = async (cards: ContentCard[]) => {
  if (cards.some(item => item.requested_by)) {
    dropping.value = cards
    dropOpen.value = true
    return
  }
  await dropCards(cards)
  emit('changed')
}
const onDrop = async (reason: string) => {
  const done = await dropCards(dropping.value, reason)
  // Stopped halfway: trying again is about the ones still there.
  if (!done) dropping.value = dropping.value.filter(item => contentStore.items.find(row => row.id === item.id)?.stage !== 'dropped')
  emit('changed')
  return done
}

const { open: deleteOpen, target: deleteTarget, requestDelete, closeDelete } = useDeleteConfirm<ContentCard>()
const onDelete = async () => {
  if (!deleteTarget.value) return
  try {
    await contentStore.remove(deleteTarget.value.id)
    success(t('marketing.content.toast.deleted'))
    modalOpen.value = false
    emit('changed')
  } catch (err) {
    notifyApiError(err)
  }
  closeDelete()
}

defineExpose({ openCard, openAdd, openById, next, drop, busyId, requestDelete })
</script>
