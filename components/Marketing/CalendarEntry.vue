<template>
  <!-- One calendar line: a card's posts at one time. The icon says whether
  they are out, planned or failed. -->
  <button
    type="button"
    class="flex w-full min-w-0 cursor-pointer items-start gap-1 rounded px-1.5 py-1 text-left hover:bg-(--color-light-gray-1) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
    :class="[compact ? 'text-[11px]' : 'text-sm', { 'bg-(--color-danger-toast)/10': entry.status === 'failed' }]"
    :title="title"
    :data-cy="`calendar-entry-${entry.card.id}`"
    @click="emit('open', entry.card)"
  >
    <UIcon :name="POST_STATUS_ICONS[entry.status]" class="mt-px size-3.5 shrink-0" :class="POST_STATUS_CLASSES[entry.status]" aria-hidden="true" />
    <span class="min-w-0">
      <span class="sr-only">{{ t(`marketing.postStatus.${entry.status}`) }}</span>
      <span class="block text-(--color-dark-gray)">{{ withDate ? `${weekdayDay(entry.date)} ${entry.time}` : entry.time }}</span>
      <span class="line-clamp-2 break-words">{{ entry.card.title }}</span>
      <span class="flex flex-wrap gap-1 text-(--color-gray)">
        <UIcon v-for="post in entry.posts" :key="post.id" :name="SOCIAL_CHANNEL_ICONS[post.channel]" class="size-3.5" role="img" :aria-label="channelLabel(post.channel)" />
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { POST_STATUS_CLASSES, POST_STATUS_ICONS } from '~/constants/marketing'

const props = defineProps<{ entry: ContentCalendarEntry, compact?: boolean, withDate?: boolean }>()
const emit = defineEmits<{ open: [card: ContentCard] }>()

const { t } = useI18n()
const { channelLabel, weekdayDay } = useMarketingLabels()
const title = computed(() => `${props.entry.card.title}\n${props.entry.posts.map(post => channelLabel(post.channel)).join(', ')} · ${t(`marketing.postStatus.${props.entry.status}`)}`)
</script>
