<template>
  <div class="flex flex-col gap-3">
    <div>
      <div class="mb-1 flex items-center justify-between gap-2 text-xs text-(--color-gray)">
        <span data-cy="campaign-followups">{{ t('crm.campaigns.results.followUps', { done: progress.done, total: progress.total }) }}</span>
        <span>{{ donePercent }}%</span>
      </div>
      <UProgress :model-value="donePercent" size="sm" />
    </div>

    <!-- What Marketing reports on: did we reach people, did they care, and
    what did it turn into in baht (pre-VAT Deal value, like every revenue
    figure in the app). -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div v-for="stat in stats" :key="stat.key" class="rounded-lg bg-(--color-light-gray-1) px-3 py-2" :data-cy="`campaign-stat-${stat.key}`">
        <p class="text-xs text-(--color-gray)">{{ stat.label }}</p>
        <p class="text-base font-medium">{{ stat.value }}</p>
        <p class="truncate text-xs text-(--color-gray)">{{ stat.hint }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { REACHED_TASK_OUTCOMES } from '~/composables/utils/useTaskQuickActions'

const props = defineProps<{
  progress: CampaignProgress
}>()

const { t } = useI18n()
const { currency } = useFormatter()

const donePercent = computed(() => (props.progress.total === 0 ? 0 : Math.round((props.progress.done / props.progress.total) * 100)))

// Response rate is over the follow-ups that have an outcome recorded, not
// every done task. A task ticked off with "Just mark done" says nothing
// about whether the person answered.
const recorded = computed(() => Object.values(props.progress.outcomes ?? {}).reduce((sum, n) => sum + n, 0))
const reached = computed(() => REACHED_TASK_OUTCOMES.reduce((sum, outcome) => sum + (props.progress.outcomes?.[outcome] ?? 0), 0))

const stats = computed(() => [
  {
    key: 'response',
    label: t('crm.campaigns.results.responseRate'),
    value: recorded.value === 0 ? '–' : `${Math.round((reached.value / recorded.value) * 100)}%`,
    hint: recorded.value === 0
      ? t('crm.campaigns.results.responseRateEmpty')
      : t('crm.campaigns.results.responseRateHint', { reached: reached.value, recorded: recorded.value }),
  },
  {
    key: 'interested',
    label: t('crm.campaigns.results.interested'),
    value: String(props.progress.outcomes?.interested ?? 0),
    hint: t('crm.campaigns.results.interestedHint'),
  },
  {
    key: 'pipeline',
    label: t('crm.campaigns.results.pipeline'),
    value: currency(props.progress.pipeline_value ?? 0),
    hint: t('crm.campaigns.results.openDeals', { count: props.progress.open_deals ?? 0 }),
  },
  {
    key: 'won',
    label: t('crm.campaigns.results.won'),
    value: currency(props.progress.won_value ?? 0),
    hint: t('crm.campaigns.results.wonDeals', { count: props.progress.won_deals ?? 0 }),
  },
])
</script>
