import { useI18n } from 'vue-i18n'

const DAY_MS = 86400000

const startOfLocalDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

// Whole local days from today to `date` (0 = today, 1 = tomorrow, -1 = yesterday).
// Takes an ISO string too (the Deals board passes stage/close dates as-is).
export const daysFromToday = (date: Date | string, now = new Date()) =>
  Math.round((startOfLocalDay(new Date(date)).getTime() - startOfLocalDay(now).getTime()) / DAY_MS)

// A task's due date in words: "Due today", "Due in 3 days", "2 days overdue".
export const useTaskDueInWords = () => {
  const { t } = useI18n()
  return (dueDate: Date, now = new Date()) => {
    const days = daysFromToday(dueDate, now)
    if (days === 0) return t('crm.components.recordDetail.dueToday')
    if (days === 1) return t('crm.components.recordDetail.dueTomorrow')
    if (days > 1) return t('crm.components.recordDetail.dueInDays', { count: days }, days)
    return t('crm.components.recordDetail.overdueDays', { count: -days }, -days)
  }
}

// A record's next step: its open task due soonest (an overdue one first).
export const nextOpenTask = <T extends Pick<Task, 'status' | 'due_date' | 'id'>>(tasks: T[]): T | undefined =>
  tasks
    .filter(task => task.status !== 'done')
    .sort((a, b) => a.due_date.getTime() - b.due_date.getTime() || a.id - b.id)[0]

// The newest Activity's time, or null when nothing was logged.
export const lastActivityAt = (activities: Pick<Activity, 'created_at'>[]): Date | null => {
  if (activities.length === 0) return null
  return new Date(Math.max(...activities.map(a => a.created_at.getTime())))
}

// The facts a detail page's summary strip and right rail show about a
// record's follow-up: its next open task and its latest logged Activity.
// Reads the tasks/activities stores' per-record caches; the tasks fetch is
// shared with the page's own useTaskList (tasksStore dedupes in-flight
// requests). Activities are fetched only when `loadActivities` is set (the
// Lead and Company pages already load them for their own timelines).
export const useRecordFollowUp = (relatedType: ActivityRelatedType, relatedId: number, options: { loadActivities?: boolean } = {}) => {
  const tasksStore = useTasksStore()
  const activitiesStore = useActivitiesStore()
  const { notifyApiError } = useApiErrorNotifier()

  tasksStore.fetchForRelated(relatedType, relatedId).catch(notifyApiError)
  if (options.loadActivities) activitiesStore.fetchForRelated(relatedType, relatedId).catch(notifyApiError)

  const openTasks = computed(() => tasksStore.forRelated(relatedType, relatedId).filter(task => task.status !== 'done'))
  const nextTask = computed(() => nextOpenTask(openTasks.value))
  const activities = computed(() => [...activitiesStore.forRelated(relatedType, relatedId)]
    .sort((a, b) => b.created_at.getTime() - a.created_at.getTime()))
  const lastActivity = computed(() => lastActivityAt(activities.value))

  return { openTasks, nextTask, activities, lastActivity }
}
