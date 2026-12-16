<template>
  <!-- What one Team Board card shows (the board's #card slot): title, then
  priority/due chips, then the assignee. Read-only; the board owns the click. -->
  <div class="flex min-h-20 flex-col justify-between gap-2">
    <p class="line-clamp-3 text-sm font-medium break-words" :data-cy="`team-card-title-${card.id}`">{{ card.title }}</p>
    <div class="flex flex-wrap items-center gap-1.5">
      <UBadge v-if="card.priority === 'high'" :color="taskPriorityColor(card.priority)" variant="subtle" size="sm">
        {{ t(`crm.teamBoard.priority.${card.priority}`) }}
      </UBadge>
      <UBadge v-if="card.due_date" :color="overdue ? 'error' : 'neutral'" variant="subtle" size="sm" class="gap-1">
        <UIcon :name="overdue ? 'material-symbols:warning-outline' : 'material-symbols:event-outline'" class="size-3.5" />
        {{ overdue ? t('crm.teamBoard.card.overdue') : '' }}
        {{ dateFormat(card.due_date) }}
      </UBadge>
    </div>
    <div class="flex items-center gap-1.5 text-xs text-(--color-gray)">
      <UIcon name="material-symbols:person-outline" class="size-4 shrink-0" />
      <span class="truncate">{{ assigneeName || t('crm.teamBoard.card.unassigned') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ card: TeamBoardCard }>()

const { t } = useI18n()
const { dateFormat } = useFormatter()
const teamMembersStore = useTeamMembersStore()

const overdue = computed(() => isTeamBoardCardOverdue(props.card))
const assigneeName = computed(() => teamMembersStore.nameOrBlank(props.card.assigned_to))
</script>
