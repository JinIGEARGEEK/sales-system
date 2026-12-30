import { useI18n } from 'vue-i18n'

// One-click actions on a task row (CrmTaskList): the done toggle and the
// due-date reschedule (its targets are in useTaskDue.ts). Marking done
// doesn't ask first; it saves at once and the success toast offers an inline Undo that toggles it straight back,
// which is cheaper than a dialog on every tick (design-system.md §5.7).
// Bulk Mark done on the Tasks page still confirms with the count.

// In the order a campaign task's Done menu lists them: reached first.
export const TASK_OUTCOMES: TaskOutcome[] = ['interested', 'not_now', 'not_interested', 'no_answer', 'wrong_contact']

// The outcomes that mean the person was actually reached. A campaign's
// response rate is these over its follow-ups with an outcome (API: TaskOutcome.IsReached).
export const REACHED_TASK_OUTCOMES: TaskOutcome[] = ['interested', 'not_now', 'not_interested']

// `onChanged` runs after every saved change (toggle, undo, reschedule): e.g. the
// Tasks page re-reads its due-date groups, since the task may move between them.
export const useTaskQuickActions = (onChanged?: (id: number) => Promise<void> | void) => {
  const { t } = useI18n()
  const { success } = useNotify()
  const { notifyApiError } = useApiErrorNotifier()
  const { dateFormat } = useFormatter()
  const tasksStore = useTasksStore()

  const changed = async (id: number) => {
    try {
      await onChanged?.(id)
    } catch (err) {
      notifyApiError(err)
    }
  }

  // Returns false when the save failed (already toasted). outcome: how a
  // campaign follow-up went, sent only when this marks the task done.
  const toggleDone = async (task: Task, outcome?: TaskOutcome): Promise<boolean> => {
    const wasDone = task.status === 'done'
    try {
      if (wasDone) await tasksStore.toggleDone(task.id, 'pending')
      else await tasksStore.toggleDone(task.id, 'done', outcome)
    } catch (err) {
      notifyApiError(err)
      return false
    }
    await changed(task.id)
    // Reopening a done task is low-stakes and needs no toast; marking done
    // gets the Undo, which toggles it back to pending.
    if (!wasDone) {
      success(t('crm.components.taskList.markDoneSuccess'), {
        label: t('crm.components.taskList.undo'),
        onClick: async () => {
          try {
            await tasksStore.toggleDone(task.id, 'pending')
          } catch (err) {
            notifyApiError(err)
            return
          }
          await changed(task.id)
          success(t('crm.components.taskList.reopenSuccess'))
        },
      })
    }
    return true
  }

  // dueDate: rescheduledDueDate(option) or a picked day at local noon.
  const reschedule = async (task: Task, dueDate: Date): Promise<boolean> => {
    try {
      // PATCH /tasks/:id keeps every key it isn't sent: just the new date.
      await tasksStore.patch(task.id, { due_date: dueDate })
    } catch (err) {
      notifyApiError(err)
      return false
    }
    await changed(task.id)
    success(t('crm.components.taskList.reschedule.success', { date: dateFormat(dueDate) }))
    return true
  }

  return { toggleDone, reschedule }
}
