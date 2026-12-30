<template>
  <!-- A content card's facts as chips: format, why it is worth doing, a
  failed post, how often it repeats, the due date. -->
  <div class="flex flex-wrap items-center gap-1.5">
    <UBadge color="neutral" variant="subtle" size="sm" class="gap-1">
      <UIcon :name="CONTENT_FORMAT_ICONS[card.format]" class="size-3.5" aria-hidden="true" />{{ formatLabel(card.format) }}
    </UBadge>
    <UBadge v-if="card.hot_reason && (card.stage === 'idea' || card.stage === 'script')" color="info" variant="subtle" size="sm" class="gap-1" :title="card.hot_reason">
      <UIcon name="material-symbols:star-outline" class="size-3.5" aria-hidden="true" />{{ t('marketing.content.worthDoing') }}
    </UBadge>
    <UBadge v-if="failed" color="error" variant="subtle" size="sm" class="gap-1">
      <UIcon name="material-symbols:error-outline" class="size-3.5" aria-hidden="true" />{{ t('marketing.content.postFailed') }}
    </UBadge>
    <UBadge v-if="card.repeat !== 'none'" color="neutral" variant="subtle" size="sm" class="gap-1" :data-cy="`content-repeat-${card.id}`">
      <UIcon name="material-symbols:repeat" class="size-3.5" aria-hidden="true" />{{ t(`marketing.repeats.${card.repeat}`) }}
    </UBadge>
    <UBadge v-if="tone && card.due_date" :color="tone === 'overdue' ? 'error' : tone === 'soon' ? 'warning' : 'neutral'" variant="subtle" size="sm" class="gap-1" :title="dateFormat(card.due_date)" :data-tone="tone" :data-cy="`content-due-${card.id}`">
      <UIcon :name="tone === 'overdue' ? 'material-symbols:warning-outline' : 'material-symbols:event-outline'" class="size-3.5" aria-hidden="true" />{{ dueText }}
    </UBadge>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ card: ContentCard }>()

const { t } = useI18n()
const { dateFormat } = useFormatter()
const { formatLabel, shortDay } = useMarketingLabels()

const failed = computed(() => hasFailedPost(props.card))
const tone = computed(() => contentDueTone(props.card))
const dueText = computed(() => {
  const days = daysUntilDateOnly(props.card.due_date!)
  if (days < 0) return t('marketing.content.due.overdue', { days: -days }, -days)
  if (days === 0) return t('marketing.content.due.today')
  if (days === 1) return t('marketing.content.due.tomorrow')
  return t('marketing.content.due.on', { date: shortDay(props.card.due_date!) })
})
</script>
