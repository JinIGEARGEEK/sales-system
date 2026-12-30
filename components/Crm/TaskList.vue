<template>
  <div>
    <div v-if="loading" class="flex flex-col gap-2">
      <USkeleton v-for="i in 5" :key="`task-skeleton-${i}`" class="h-14 w-full rounded-lg" />
    </div>
    <div v-else-if="tasks.length === 0">
      <slot name="empty">
        <div class="py-6 text-center text-sm text-(--color-gray)">
          {{ emptyMessage || t('crm.components.taskList.noTasks') }}
        </div>
      </slot>
    </div>
    <div v-else class="flex flex-col gap-2">
      <div v-if="selectable" class="flex items-center gap-3 px-4 py-1">
        <UCheckbox
          :model-value="isAllSelected"
          :aria-label="t('crm.components.taskList.selectAll')"
          @update:model-value="toggleSelectAll"
        />
        <span class="text-xs text-(--color-gray)">{{ t('crm.components.taskList.selectAll') }}</span>
      </div>
      <div
        v-for="task in tasks"
        :key="task.id"
        class="flex flex-wrap items-center gap-2 rounded-lg border border-(--color-light-gray-2) px-4 py-3"
      >
        <UCheckbox
          v-if="selectable"
          :model-value="selectedIds.includes(task.id)"
          :aria-label="t('crm.components.taskList.selectTask')"
          @update:model-value="toggleSelect(task.id)"
        />
        <!-- Done is a compact round check (the selection checkbox, when
        shown, is the square one); its name is the tooltip + aria-label.
        An open campaign follow-up asks how it went on the way to done
        (feeds the campaign's response rate); "Just mark done" skips it. -->
        <UTooltip v-if="asksOutcome(task)" :text="t('crm.components.taskList.markDoneTooltip')" class="shrink-0">
          <UDropdownMenu
            :items="outcomeItems(task)"
            :content="{ align: 'start' }"
          >
            <UButton
              icon="material-symbols:radio-button-unchecked"
              color="neutral"
              variant="ghost"
              size="sm"
              square
              :aria-label="t('crm.components.taskList.markDone')"
              :loading="busyIds.includes(task.id)"
              :ui="{ leadingIcon: 'size-5 text-(--color-gray)' }"
              data-cy="task-toggle-done"
            />
          </UDropdownMenu>
        </UTooltip>
        <UTooltip
          v-else
          :text="t(task.status === 'done' ? 'crm.components.taskList.markPending' : 'crm.components.taskList.markDoneTooltip')"
          class="shrink-0"
        >
          <UButton
            :icon="task.status === 'done' ? 'material-symbols:check-circle' : 'material-symbols:radio-button-unchecked'"
            :color="task.status === 'done' ? 'success' : 'neutral'"
            variant="ghost"
            size="sm"
            square
            :aria-label="t(task.status === 'done' ? 'crm.components.taskList.markPending' : 'crm.components.taskList.markDone')"
            :aria-pressed="task.status === 'done'"
            :loading="busyIds.includes(task.id)"
            :ui="{ leadingIcon: task.status === 'done' ? 'size-5' : 'size-5 text-(--color-gray)' }"
            data-cy="task-toggle-done"
            @click="onToggleClick(task)"
          />
        </UTooltip>

        <div class="min-w-35 flex-1">
          <button
            type="button"
            class="block w-full text-left"
            :aria-label="t('crm.components.taskList.editTask')"
            @click="emit('edit', task)"
          >
            <p class="truncate text-sm" :class="task.status === 'done' ? 'text-(--color-gray) line-through' : 'font-medium'">
              {{ task.title }}
            </p>
            <p v-if="plainText(task.description)" class="truncate text-xs text-(--color-gray)">{{ plainText(task.description).split('\n')[0] }}</p>
          </button>
          <p class="truncate text-xs text-(--color-gray)">
            <NuxtLink v-if="task.path" :to="task.path" class="hover:underline">{{ task.relatedLabel }}</NuxtLink>
            <span v-if="task.path"> · </span>
            {{ teamMembersStore.nameById(task.assigned_to) }}
          </p>
        </div>
        <UBadge
          v-if="task.status === 'done' && task.outcome"
          :color="REACHED_TASK_OUTCOMES.includes(task.outcome) ? 'success' : 'neutral'"
          variant="subtle"
          class="shrink-0"
          data-cy="task-outcome-badge"
        >
          {{ t(`crm.components.taskList.outcome.${task.outcome}`) }}
        </UBadge>
        <!-- An alert's task the API closed by itself (auto_closed_at). -->
        <UTooltip v-if="task.status === 'done' && task.auto_closed_at" :text="t('crm.components.taskList.autoClosedHint')" class="shrink-0">
          <UBadge color="neutral" variant="subtle" icon="material-symbols:auto-mode" data-cy="task-auto-closed">
            {{ t('crm.components.taskList.autoClosed') }}
          </UBadge>
        </UTooltip>
        <UBadge v-if="task.campaignLabel" color="info" variant="subtle" icon="material-symbols:campaign-outline" class="shrink-0">
          {{ task.campaignLabel }}
        </UBadge>
        <UBadge :color="taskPriorityColor(task.priority)" variant="subtle" class="shrink-0">
          {{ t(`crm.components.taskList.priority.${task.priority}`) }}
        </UBadge>
        <!-- The due date in words ("2 days overdue", "Due today"), the
        full date on hover; overdue keeps its icon and red, due today the
        primary accent. On an open task the badge is the reschedule menu. -->
        <UDropdownMenu
          v-if="task.status !== 'done'"
          :items="rescheduleItems(task)"
          :content="{ align: 'end' }"
        >
          <button
            type="button"
            class="shrink-0 cursor-pointer rounded-md"
            :title="t('crm.components.taskList.dueOn', { date: dateFormat(task.due_date) })"
            :aria-label="t('crm.components.taskList.reschedule.label', { due: dueText(task), date: dateFormat(task.due_date) })"
            :disabled="busyIds.includes(task.id)"
            data-cy="task-reschedule-trigger"
          >
            <UBadge
              :color="taskDueColor(task)"
              variant="subtle"
              :icon="taskDueBucket(task) === 'overdue' ? 'material-symbols:schedule-outline' : undefined"
              trailing-icon="material-symbols:expand-more"
              data-cy="task-due-badge"
            >
              {{ dueText(task) }}
            </UBadge>
          </button>
          <template #item-trailing="{ item }">
            <span v-if="'hint' in item && item.hint" class="ms-3 text-xs text-(--color-gray)">{{ item.hint }}</span>
          </template>
        </UDropdownMenu>
        <UBadge
          v-else
          :color="taskDueColor(task)"
          variant="subtle"
          class="shrink-0"
          :title="t('crm.components.taskList.dueOn', { date: dateFormat(task.due_date) })"
          data-cy="task-due-badge"
        >
          {{ dueText(task) }}
        </UBadge>
        <UDropdownMenu :items="rowMenuItems(task)" :content="{ align: 'end' }">
          <UButton
            icon="material-symbols:more-vert"
            variant="ghost"
            color="neutral"
            size="xs"
            square
            class="shrink-0"
            :aria-label="t('crm.components.taskList.rowMenu')"
            data-cy="task-row-menu"
          />
        </UDropdownMenu>
      </div>
    </div>

    <!-- "Pick a date..." from the reschedule menu. -->
    <UModal
      v-model:open="pickOpen"
      :title="t('crm.components.taskList.reschedule.pickTitle')"
      :description="pickTask ? t('crm.components.taskList.reschedule.pickDescription', { title: pickTask.title }) : undefined"
    >
      <template #body>
        <div class="flex justify-center" data-cy="task-reschedule-calendar">
          <InputCalendar :model-value="pickValue" @update:model-value="onPickDate" />
        </div>
      </template>
    </UModal>

    <CrmConfirmDeleteModal
      v-model:open="open"
      :name="target?.title || ''"
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DateValue } from '@internationalized/date'
import type { DropdownMenuItem } from '@nuxt/ui'
import { dateOnlyToLocalNoon } from '~/composables/utils/useDateOnly'
import { rescheduledDueDate, taskDueText, taskRescheduleOptions } from '~/composables/utils/useTaskDue'
import { taskDueBucket } from '~/composables/utils/useTaskGroups'
import { REACHED_TASK_OUTCOMES, TASK_OUTCOMES } from '~/composables/utils/useTaskQuickActions'

const { t, locale } = useI18n()
const { dateFormat } = useFormatter()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const teamMembersStore = useTeamMembersStore()
const tasksStore = useTasksStore()

onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

const props = defineProps<{
  // Callers that already know how to link back to the related record (e.g. the
  // all-tasks list or the dashboard widget) can enrich tasks with these before
  // passing them in: the detail-page call sites just pass plain Task[].
  tasks: (Task & { relatedLabel?: string, path?: string, campaignLabel?: string })[]
  // Bulk-select checkboxes, used only by the all-tasks page; the per-record
  // Tasks tabs (Deal/Contact/Company detail pages) never pass these.
  selectable?: boolean
  selectedIds?: number[]
  // Only the all-tasks page passes this; the per-record Tasks tabs load
  // their (already-fetched) parent record first, so their own task list is
  // effectively always available by the time this component mounts.
  loading?: boolean
  // Overrides the default "no follow-ups yet" copy; the all-tasks page has
  // its own filters (status/assignee/campaign/...) active by default, so an
  // empty result there usually means "nothing matches your filters", not
  // "this record truly has none", which is what the default copy implies.
  emptyMessage?: string
}>()

const emit = defineEmits<{
  // Emitted after a saved done toggle (or its Undo) or reschedule, for a caller
  // that must refresh a server-paged list (the all-tasks page): the store's
  // cached `items` (the detail pages' Tasks tabs) are updated in place.
  changed: [id: number]
  // Emitted after a successful delete, for a caller that must refresh a
  // server-paged list (the all-tasks page).
  removed: [id: number]
  edit: [task: Task]
  'update:selectedIds': [ids: number[]]
}>()

const selectedIds = computed(() => props.selectedIds ?? [])

const toggleSelect = (id: number) => {
  const next = selectedIds.value.includes(id)
    ? selectedIds.value.filter(selectedId => selectedId !== id)
    : [...selectedIds.value, id]
  emit('update:selectedIds', next)
}

const isAllSelected = computed(() => props.tasks.length > 0 && props.tasks.every(task => selectedIds.value.includes(task.id)))

const toggleSelectAll = () => {
  emit('update:selectedIds', isAllSelected.value ? [] : props.tasks.map(task => task.id))
}

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Task>()

// The list runs the delete itself so the success toast only shows once the
// API call has succeeded.
const onConfirmRemove = async () => {
  // ConfirmDeleteModal awaits this handler, so its button spins meanwhile.
  const task = target.value
  if (!task) return closeDelete()
  try {
    await tasksStore.remove(task.id)
    success(t('crm.components.taskList.removeSuccess'))
    emit('removed', task.id)
  } catch (err) {
    notifyApiError(err)
  } finally {
    closeDelete()
  }
}

// Marking done saves at once and toasts an Undo (no confirm); the
// reschedule menu moves an open task's due date (useTaskQuickActions).
const { toggleDone, reschedule } = useTaskQuickActions(id => emit('changed', id))

// Rows with a save in flight: blocks a double-click from toggling twice.
const busyIds = ref<number[]>([])

const runBusy = async (id: number, action: () => Promise<unknown>) => {
  if (busyIds.value.includes(id)) return
  busyIds.value = [...busyIds.value, id]
  try {
    await action()
  } finally {
    busyIds.value = busyIds.value.filter(busyId => busyId !== id)
  }
}

const onToggleClick = (task: Task) => runBusy(task.id, () => toggleDone(task))

const asksOutcome = (task: Task) => task.status === 'pending' && !!task.campaign_id

const outcomeItems = (task: Task) => [
  [{ type: 'label' as const, label: t('crm.components.taskList.outcomeMenuTitle') }],
  TASK_OUTCOMES.map(outcome => ({
    label: t(`crm.components.taskList.outcome.${outcome}`),
    onSelect: () => runBusy(task.id, () => toggleDone(task, outcome)),
  })),
  [{
    label: t('crm.components.taskList.outcomeSkip'),
    icon: 'material-symbols:check',
    onSelect: () => runBusy(task.id, () => toggleDone(task)),
  }],
]

const dueText = (task: Task) => taskDueText(task, t, dateFormat)

// "Mon 14 Dec" beside each reschedule target, so Next Monday isn't a guess.
const shortDay = (date: Date) => new Intl.DateTimeFormat(locale.value === 'th' ? 'th-TH' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(date)

const rescheduleTo = (task: Task, dueDate: Date) => runBusy(task.id, () => reschedule(task, dueDate))

const rescheduleItems = (task: Task): DropdownMenuItem[][] => [
  [{ type: 'label' as const, label: t('crm.components.taskList.reschedule.menuTitle') }],
  taskRescheduleOptions(task).map((option) => {
    const dueDate = rescheduledDueDate(option)
    return {
      label: t(`crm.components.taskList.reschedule.${option}`),
      icon: 'material-symbols:event-upcoming-outline',
      hint: shortDay(dueDate),
      onSelect: () => rescheduleTo(task, dueDate),
    }
  }),
  [{
    label: t('crm.components.taskList.reschedule.pick'),
    icon: 'material-symbols:calendar-month-outline',
    onSelect: () => openPicker(task),
  }],
]

const pickOpen = ref(false)
const pickTask = ref<Task | null>(null)
const pickValue = ref<DateValue | undefined>(undefined)

const openPicker = (task: Task) => {
  pickTask.value = task
  pickValue.value = undefined
  pickOpen.value = true
}

// Picking a day saves it at once (local noon, like the quick targets).
const onPickDate = (value: DateValue | DateValue[] | null | undefined) => {
  const task = pickTask.value
  if (!task || !value || Array.isArray(value)) return
  pickOpen.value = false
  rescheduleTo(task, dateOnlyToLocalNoon(value.toString()))
}

const rowMenuItems = (task: Task): DropdownMenuItem[][] => [
  [{
    label: t('crm.components.taskList.edit'),
    icon: 'material-symbols:edit-outline',
    onSelect: () => emit('edit', task),
  }],
  [{
    label: t('crm.components.taskList.removeTask'),
    icon: 'material-symbols:delete-outline',
    color: 'error' as const,
    onSelect: () => requestDelete(task),
  }],
]
</script>
