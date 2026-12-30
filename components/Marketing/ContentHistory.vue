<template>
  <!-- What happened to a card, newest first. -->
  <div data-cy="content-history">
    <div v-if="loading" class="flex flex-col gap-2"><USkeleton v-for="n in 3" :key="n" class="h-10 w-full" /></div>
    <p v-else-if="failed" class="py-4 text-center text-sm text-(--color-gray)">
      {{ t('marketing.history.loadError') }}
      <UButton size="xs" variant="link" :label="t('global.retry')" @click="load" />
    </p>
    <p v-else-if="entries.length === 0" class="py-4 text-center text-sm text-(--color-gray)">{{ t('marketing.history.empty') }}</p>
    <ol v-else class="flex flex-col gap-3 border-l border-(--color-light-gray-2) pl-4">
      <li v-for="entry in entries" :key="entry.id" class="relative">
        <span class="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-(--color-primary)" aria-hidden="true" />
        <p class="text-sm">{{ describe(entry) }}</p>
        <p class="text-xs text-(--color-gray)">{{ dateTimeFormat(entry.created_at) }}</p>
      </li>
    </ol>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ cardId: number }>()

const { t, te } = useI18n()
const { dateTimeFormat } = useFormatter()
const { channelLabel, stageLabel, count } = useMarketingLabels()
const contentStore = useMarketingContentStore()
const teamMembersStore = useTeamMembersStore()

const entries = ref<ContentHistoryEntry[]>([])
const loading = ref(true)
const failed = ref(false)
const load = async () => {
  loading.value = true
  failed.value = false
  try {
    entries.value = await contentStore.fetchHistory(props.cardId)
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
watch(() => props.cardId, load, { immediate: true })

const names = (ids: number[] | undefined) => (ids ?? []).map(id => teamMembersStore.nameOrBlank(id) || `#${id}`).join(', ')

const describe = (entry: ContentHistoryEntry) => {
  const user = entry.user_name || t('marketing.history.someone')
  const details = entry.details ?? {}
  switch (entry.action) {
    case 'moved':
      return [t('marketing.history.moved', { user, from: details.from ? stageLabel(details.from) : '-', to: details.to ? stageLabel(details.to) : '-' }), details.reason].filter(Boolean).join(': ')
    case 'reassigned': {
      const [added, removed] = [names(details.added), names(details.removed)]
      if (added && removed) return t('marketing.history.swapped', { user, added, removed })
      return added ? t('marketing.history.added', { user, names: added }) : t('marketing.history.removed', { user, names: removed })
    }
    case 'updated': {
      const fields = (details.fields ?? []).map(field => (te(`marketing.history.fields.${field}`) ? t(`marketing.history.fields.${field}`) : field))
      return t('marketing.history.updated', { user, fields: fields.join(', ') || '-' })
    }
    case 'post_posted':
    case 'post_failed':
    case 'post_rescheduled':
      return t(`marketing.history.${entry.action}`, { user, channel: channelLabel(details.channel ?? '') })
    case 'results_saved':
      return t('marketing.history.results_saved', { user, channel: channelLabel(details.channel ?? ''), views: count(details.views) })
    default:
      return te(`marketing.history.${entry.action}`) ? t(`marketing.history.${entry.action}`, { user }) : `${user}: ${entry.action}`
  }
}
</script>
