<template>
  <!-- The two follow-up facts every record's summary strip ends with: the
       next open task (title + when it's due) and when the last Activity was
       logged (useRecordFollowUp). -->
  <CrmSummaryItem
    :label="t('crm.components.recordDetail.nextTask')"
    icon="material-symbols:task-alt"
    :tone="nextTask ? (overdue ? 'error' : 'default') : 'muted'"
    data-cy="summary-next-task"
  >
    <template v-if="nextTask">
      <span class="max-w-56 truncate" :title="nextTask.title">{{ nextTask.title }}</span>
      <span class="text-xs" :class="overdue ? '' : 'text-(--color-gray)'">· {{ dueText }}</span>
    </template>
    <template v-else>{{ t('crm.components.recordDetail.noNextTask') }}</template>
  </CrmSummaryItem>
  <!-- `last-contact` (Contact, like Company): the latest Activity as the
       "Last contact" badge (useLastContact's tiers) instead of "N days ago". -->
  <CrmSummaryItem v-if="lastContact" :label="t('crm.components.recordDetail.lastContact')" icon="material-symbols:history" data-cy="summary-last-contact">
    <UBadge :color="lastContactBadge.color" variant="subtle" size="sm" class="whitespace-nowrap">{{ lastContactBadge.label }}</UBadge>
  </CrmSummaryItem>
  <CrmSummaryItem
    v-else
    :label="t('crm.components.recordDetail.lastActivity')"
    icon="material-symbols:history"
    :tone="lastActivity ? lastActivityTone : 'muted'"
    :value="lastActivityText"
    data-cy="summary-last-activity"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  nextTask?: Task
  lastActivity: Date | null
  lastContact?: boolean
}>()

const { t } = useI18n()
const { lastContactInfo } = useLastContact()

const dueDays = computed(() => (props.nextTask ? daysFromToday(props.nextTask.due_date) : 0))
const overdue = computed(() => Boolean(props.nextTask) && dueDays.value < 0)
const dueInWords = useTaskDueInWords()
const dueText = computed(() => (props.nextTask ? dueInWords(props.nextTask.due_date) : ''))

const lastActivityText = computed(() => {
  if (!props.lastActivity) return t('crm.components.recordDetail.noActivity')
  const days = -daysFromToday(props.lastActivity)
  if (days <= 0) return t('crm.components.recordDetail.activityToday')
  if (days === 1) return t('crm.components.recordDetail.activityYesterday')
  return t('crm.components.recordDetail.activityDaysAgo', { count: days }, days)
})
const lastContactBadge = computed(() => lastContactInfo(props.lastActivity))
// Quiet unless it's gone stale (useLastContact's tiers: amber from 60
// days, red from 120), design-system §5.7's "colour means severity".
const lastActivityTone = computed(() => {
  const color = lastContactInfo(props.lastActivity).color
  if (color === 'error') return 'error'
  if (color === 'warning') return 'warning'
  return 'default'
})
</script>
