<template>
  <!-- The right rail's "what happens next" for a record: its open task due
       soonest, with Mark done (saved at once, Undo in the toast, same as
       CrmTaskList) and Add task (the topbar Quick Add's modal, prefilled
       with this record via useQuickAdd). -->
  <UCard data-cy="next-step-card">
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <CardTitle>{{ t('crm.components.recordDetail.nextStep.title') }}</CardTitle>
        <UButton
          v-if="canAdd"
          icon="material-symbols:add"
          size="xs"
          variant="outline"
          color="neutral"
          :label="t('crm.components.recordDetail.nextStep.addTask')"
          data-cy="next-step-add-task"
          @click="openTask({ type: relatedType, id: relatedId })"
        />
      </div>
    </template>

    <div v-if="task" class="flex items-start gap-3" data-cy="next-step-task">
      <UButton
        icon="material-symbols:radio-button-unchecked"
        color="neutral"
        variant="ghost"
        size="sm"
        class="-ml-1 shrink-0"
        :aria-label="t('crm.components.recordDetail.nextStep.markDone')"
        :title="t('crm.components.recordDetail.nextStep.markDone')"
        :loading="busy"
        data-cy="next-step-mark-done"
        @click="onMarkDone"
      />
      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium wrap-anywhere">{{ task.title }}</p>
        <p v-if="plainText(task.description)" class="mt-0.5 line-clamp-2 text-xs whitespace-pre-line text-(--color-gray)">{{ plainText(task.description) }}</p>
        <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
          <UBadge
            :color="taskDueColor(task)"
            variant="subtle"
            :icon="taskDueColor(task) === 'error' ? 'material-symbols:schedule-outline' : undefined"
            data-cy="next-step-due"
          >
            {{ dueInWords(task.due_date) }} · {{ dateFormat(task.due_date) }}
          </UBadge>
          <span class="text-xs text-(--color-gray)">{{ teamMembersStore.nameById(task.assigned_to) }}</span>
        </div>
      </div>
    </div>
    <div v-else class="py-2 text-center" data-cy="next-step-empty">
      <p class="text-sm">{{ t('crm.components.recordDetail.nextStep.empty') }}</p>
      <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('crm.components.recordDetail.nextStep.emptyHint') }}</p>
    </div>

    <div v-if="moreCount > 0 || viewAll" class="mt-3 flex items-center justify-between gap-2 border-t border-(--color-light-gray-2) pt-2 text-xs text-(--color-gray)">
      <span>{{ moreCount > 0 ? t('crm.components.recordDetail.nextStep.moreOpen', { count: moreCount }, moreCount) : '' }}</span>
      <UButton
        v-if="viewAll"
        variant="link"
        size="xs"
        class="p-0"
        trailing-icon="material-symbols:chevron-right"
        :label="t('crm.components.recordDetail.nextStep.viewAll')"
        data-cy="next-step-view-all"
        @click="emit('viewAll')"
      />
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  relatedType: ActivityRelatedType
  relatedId: number
  // The record's open tasks (useRecordFollowUp's openTasks); the first due
  // is the one shown.
  openTasks: Task[]
  canAdd?: boolean
  // Show an "All tasks" link (emits viewAll; the page opens its Tasks tab).
  viewAll?: boolean
}>()

const emit = defineEmits<{ viewAll: [] }>()

const { t } = useI18n()
const { dateFormat } = useFormatter()
const dueInWords = useTaskDueInWords()
const teamMembersStore = useTeamMembersStore()
const { openTask } = useQuickAdd()
const { toggleDone } = useTaskQuickActions()
const { notifyApiError } = useApiErrorNotifier()

// The assignee's name (the store may not be loaded on this page yet).
onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

const task = computed(() => nextOpenTask(props.openTasks))
const moreCount = computed(() => Math.max(0, props.openTasks.length - 1))

const busy = ref(false)
const onMarkDone = async () => {
  if (!task.value || busy.value) return
  busy.value = true
  try {
    await toggleDone(task.value)
  } finally {
    busy.value = false
  }
}
</script>
