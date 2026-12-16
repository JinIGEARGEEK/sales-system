<template>
  <!-- What one Team Board card shows (the board's #card slot): title, labels,
  priority/due/progress chips, then the assignee. Read-only; the board owns the click. -->
  <div class="flex min-h-20 flex-col justify-between gap-2">
    <p class="line-clamp-3 text-sm font-medium break-words" :data-cy="`team-card-title-${card.id}`">{{ card.title }}</p>
    <div v-if="labels.shown.length" class="flex flex-wrap items-center gap-1" :data-cy="`team-card-labels-${card.id}`">
      <UBadge v-for="label in labels.shown" :key="label" color="primary" variant="subtle" size="sm" class="max-w-full">
        <span class="truncate">{{ label }}</span>
      </UBadge>
      <UBadge v-if="labels.more" color="neutral" variant="subtle" size="sm" :aria-label="t('crm.teamBoard.card.moreLabels', { count: labels.more })">+{{ labels.more }}</UBadge>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      <UBadge v-if="card.priority === 'high'" :color="taskPriorityColor(card.priority)" variant="subtle" size="sm">
        {{ t(`crm.teamBoard.priority.${card.priority}`) }}
      </UBadge>
      <UBadge v-if="card.due_date" :color="dueColor" variant="subtle" size="sm" class="gap-1" :data-cy="`team-card-due-${card.id}`" :data-tone="dueTone">
        <UIcon :name="overdue ? 'material-symbols:warning-outline' : 'material-symbols:event-outline'" class="size-3.5" />
        <template v-if="overdue">{{ t('crm.teamBoard.card.overdue') }}</template>
        <template v-else-if="dueSoon">{{ t('crm.teamBoard.card.dueSoon') }}</template>
        {{ dateFormat(card.due_date) }}
      </UBadge>
      <UBadge
        v-if="progress"
        :color="progress.done === progress.total ? 'success' : 'neutral'"
        variant="subtle"
        size="sm"
        class="gap-1"
        :aria-label="t('crm.teamBoard.card.checklist', progress)"
        :data-cy="`team-card-checklist-${card.id}`"
      >
        <UIcon name="material-symbols:check-circle-outline" class="size-3.5" />
        {{ progress.done }}/{{ progress.total }}
      </UBadge>
      <UIcon
        v-if="card.recurrence !== 'none'"
        name="material-symbols:repeat"
        class="size-4 text-(--color-gray)"
        :title="t('crm.teamBoard.card.repeats', { recurrence: t(`crm.teamBoard.recurrence.${card.recurrence}`) })"
        role="img"
        :aria-label="t('crm.teamBoard.card.repeats', { recurrence: t(`crm.teamBoard.recurrence.${card.recurrence}`) })"
        :data-cy="`team-card-repeat-${card.id}`"
      />
      <span v-if="card.comment_count" class="flex items-center gap-0.5 text-xs text-(--color-gray)" :aria-label="t('crm.teamBoard.card.comments', { count: card.comment_count })" :data-cy="`team-card-comments-${card.id}`">
        <UIcon name="material-symbols:chat-bubble-outline" class="size-3.5" />{{ card.comment_count }}
      </span>
      <span v-if="card.attachment_count" class="flex items-center gap-0.5 text-xs text-(--color-gray)" :aria-label="t('crm.teamBoard.card.files', { count: card.attachment_count })">
        <UIcon name="material-symbols:attach-file" class="size-3.5" />{{ card.attachment_count }}
      </span>
    </div>
    <div v-if="assignees.shown.length" class="flex items-center" role="group" :aria-label="assigneesLabel" :data-cy="`team-card-assignees-${card.id}`">
      <!-- A Nuxt UI tooltip with no open delay: the native `title` waits
      about a second, too slow for reading who is on a card. -->
      <UTooltip v-for="id in assignees.shown" :key="id" :text="nameOf(id)" :delay-duration="0" :content="{ side: 'top' }">
        <span
          class="-ml-1.5 flex size-6 items-center justify-center rounded-full bg-(--color-primary) text-[10px] text-white ring-2 ring-white first:ml-0"
          role="img"
          :aria-label="nameOf(id)"
          :data-cy="`team-card-assignee-${card.id}`"
        >{{ initialsOf(nameOf(id)) || '?' }}</span>
      </UTooltip>
      <UTooltip v-if="assignees.more" :text="moreNames" :delay-duration="0" :content="{ side: 'top' }">
        <span
          class="-ml-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-(--color-light-gray-2) px-1 text-[10px] ring-2 ring-white"
          role="img"
          :aria-label="moreNames"
          :data-cy="`team-card-assignees-more-${card.id}`"
        >+{{ assignees.more }}</span>
      </UTooltip>
    </div>
    <div v-else class="flex items-center gap-1.5 text-xs text-(--color-gray)">
      <UIcon name="material-symbols:person-outline" class="size-4 shrink-0" />
      <span class="truncate">{{ t('crm.teamBoard.card.unassigned') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ card: TeamBoardCard }>()

const { t } = useI18n()
const { dateFormat } = useFormatter()
const teamMembersStore = useTeamMembersStore()
const lanesStore = useTeamBoardLanesStore()

const overdue = computed(() => isTeamBoardCardOverdue(props.card, lanesStore.isDone))
const dueSoon = computed(() => isTeamBoardCardDueSoon(props.card, lanesStore.isDone))
const dueTone = computed(() => (overdue.value ? 'overdue' : dueSoon.value ? 'soon' : 'normal'))
const dueColor = computed(() => (overdue.value ? 'error' : dueSoon.value ? 'warning' : 'neutral'))
const progress = computed(() => checklistProgress(props.card.checklist))
const labels = computed(() => visibleLabels(props.card.labels))
const assignees = computed(() => visibleAssignees(props.card.assignee_ids))
const nameOf = (id: number) => teamMembersStore.nameOrBlank(id) || `#${id}`
const assigneesLabel = computed(() => t('crm.teamBoard.card.assignedTo', { names: (props.card.assignee_ids ?? []).map(nameOf).join(', ') }))
const moreNames = computed(() => (props.card.assignee_ids ?? []).slice(assignees.value.shown.length).map(nameOf).join(', '))
</script>
