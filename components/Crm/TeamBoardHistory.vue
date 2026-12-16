<template>
  <!-- A card's history, newest first: one line per audit entry. Lane keys show
  as the lane's name and user ids as the teammate's name. -->
  <div data-cy="team-card-history">
    <div v-if="loading" class="flex flex-col gap-2">
      <USkeleton v-for="n in 3" :key="n" class="h-10 w-full" />
    </div>
    <p v-else-if="loadFailed" class="py-4 text-center text-sm text-(--color-gray)">
      {{ t('crm.teamBoard.history.loadError') }}
      <UButton size="xs" variant="link" :label="t('global.retry')" @click="load" />
    </p>
    <p v-else-if="entries.length === 0" class="py-4 text-center text-sm text-(--color-gray)">{{ t('crm.teamBoard.history.empty') }}</p>
    <ol v-else class="flex flex-col gap-3 border-l border-(--color-light-gray-2) pl-4">
      <li v-for="entry in entries" :key="entry.id" class="relative" data-cy="team-card-history-entry">
        <span class="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-(--color-primary)" aria-hidden="true" />
        <p class="text-sm">{{ describe(entry) }}</p>
        <p class="text-xs text-(--color-gray)">{{ dateTimeFormat(entry.created_at.toISOString()) }}</p>
      </li>
    </ol>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ cardId: number }>()

const { t, te } = useI18n()
const { dateTimeFormat } = useFormatter()
const teamBoardStore = useTeamBoardStore()
const teamMembersStore = useTeamMembersStore()
const { nameOf: laneName } = useTeamBoardLanes()

const entries = ref<TeamBoardHistoryEntry[]>([])
const loading = ref(true)
const loadFailed = ref(false)

const load = async () => {
  loading.value = true
  loadFailed.value = false
  try {
    entries.value = await teamBoardStore.fetchHistory(props.cardId)
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  if (!teamMembersStore.items.length) teamMembersStore.fetchAll().catch(() => {})
  load()
})
watch(() => props.cardId, load)

const memberName = (id: unknown) => (id === null || id === undefined || id === '' ? '' : teamMembersStore.nameOrBlank(Number(id)) || `#${id}`)

const describe = (entry: TeamBoardHistoryEntry) => {
  const user = entry.user_name || memberName(entry.user_id) || t('crm.teamBoard.history.someone')
  const details = entry.details
  switch (entry.action) {
    case 'moved':
      return t('crm.teamBoard.history.moved', { user, from: laneName(details?.from), to: laneName(details?.to) })
    case 'reassigned': {
      // Current shape: { added, removed } user ids; older entries: { from, to }.
      if (details?.added || details?.removed) {
        const names = (ids: number[] | undefined) => (ids ?? []).map(memberName).join(', ')
        const added = names(details.added)
        const removed = names(details.removed)
        if (added && removed) return t('crm.teamBoard.history.addedRemoved', { user, added, removed })
        if (added) return t('crm.teamBoard.history.added', { user, added })
        if (removed) return t('crm.teamBoard.history.removed', { user, removed })
        return t('crm.teamBoard.history.updatedNoFields', { user })
      }
      const from = memberName(details?.from)
      const to = memberName(details?.to)
      if (!from && to) return t('crm.teamBoard.history.assigned', { user, to })
      if (from && !to) return t('crm.teamBoard.history.unassigned', { user, from })
      return t('crm.teamBoard.history.reassigned', { user, from: from || t('crm.teamBoard.history.nobody'), to: to || t('crm.teamBoard.history.nobody') })
    }
    case 'updated': {
      const fields = (details?.fields ?? []).map(field => (te(`crm.teamBoard.history.fields.${field}`) ? t(`crm.teamBoard.history.fields.${field}`) : field))
      return fields.length
        ? t('crm.teamBoard.history.updated', { user, fields: fields.join(', ') })
        : t('crm.teamBoard.history.updatedNoFields', { user })
    }
    default:
      return t(`crm.teamBoard.history.${entry.action}`, { user })
  }
}
</script>
