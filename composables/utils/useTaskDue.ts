import { addDays } from '~/composables/utils/useDateOnly'

// A task's due date in words ("Due today", "In 3 days", "2 days overdue",
// "3 months overdue") for every task row (CrmTaskList, the Dashboard's My
// day), with the full date in the row's tooltip; and the one-click
// reschedule targets (Today / Tomorrow / Next week) on an open task's due
// badge (design-system.md §5.7, "Tasks row").

export type TaskDueRelativeKey
  = | 'today' | 'tomorrow'
    | 'inDays' | 'inWeeks' | 'inMonths' | 'inYears'
    | 'daysOverdue' | 'weeksOverdue' | 'monthsOverdue' | 'yearsOverdue'

export interface TaskDueRelative {
  key: TaskDueRelativeKey
  // Always positive; the plural count for `t(key, { count }, count)`.
  count: number
}

const dayNumber = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000

// Whole LOCAL calendar days from `now` to `date`: 0 = today, -1 = yesterday.
// From the calendar dates, not milliseconds, so 23:59 yesterday is still
// "1 day overdue" at 00:01 today and a DST change can't shift it.
export const calendarDaysUntil = (date: Date, now: Date = new Date()): number => dayNumber(date) - dayNumber(now)

// Days, then weeks from two weeks, months from two months (30-day steps:
// "3 months overdue" for ~100 days), years from a year.
const span = (days: number): { unit: 'Days' | 'Weeks' | 'Months' | 'Years', count: number } => {
  if (days >= 365) return { unit: 'Years', count: Math.floor(days / 365) }
  if (days >= 60) return { unit: 'Months', count: Math.floor(days / 30) }
  if (days >= 14) return { unit: 'Weeks', count: Math.floor(days / 7) }
  return { unit: 'Days', count: days }
}

export const taskDueRelative = (due: Date, now: Date = new Date()): TaskDueRelative => {
  const days = calendarDaysUntil(due, now)
  if (days === 0) return { key: 'today', count: 0 }
  if (days === 1) return { key: 'tomorrow', count: 1 }
  const { unit, count } = span(Math.abs(days))
  return days > 0
    ? { key: `in${unit}` as TaskDueRelativeKey, count }
    : { key: `${unit.toLowerCase()}Overdue` as TaskDueRelativeKey, count }
}

type PluralTranslate = (key: string, named: Record<string, unknown>, plural: number) => string

// The badge text: relative for an open task; a done task keeps its plain
// date (how long ago it was due no longer matters).
export const taskDueText = (
  task: Pick<Task, 'status' | 'due_date'>,
  t: PluralTranslate,
  dateFormat: (date: Date) => string,
  now: Date = new Date(),
): string => {
  if (task.status === 'done') return dateFormat(task.due_date)
  const { key, count } = taskDueRelative(task.due_date, now)
  return t(`crm.components.taskList.due.${key}`, { count }, count)
}

export type TaskRescheduleOption = 'today' | 'tomorrow' | 'nextWeek'

export const TASK_RESCHEDULE_OPTIONS: TaskRescheduleOption[] = ['today', 'tomorrow', 'nextWeek']

// The new due date, counted from the viewer's LOCAL today (not from the old
// due date: rescheduling an overdue task should land on a real day ahead)
// and pinned to local noon, the "sometime that day" convention of
// dateOnlyToLocalNoon, so it can't slip into a neighbouring day. "Next week"
// is next Monday: the start of the next working week (on a Sunday that's
// tomorrow, so the menu then drops it as a duplicate of Tomorrow).
export const rescheduledDueDate = (option: TaskRescheduleOption, now: Date = new Date()): Date => {
  const todayNoon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  if (option === 'today') return todayNoon
  if (option === 'tomorrow') return addDays(todayNoon, 1)
  const daysToMonday = ((8 - todayNoon.getDay()) % 7) || 7
  return addDays(todayNoon, daysToMonday)
}

// The options worth offering for this task: none that would leave its due
// day unchanged, and no two landing on the same day (Sunday's Next week).
export const taskRescheduleOptions = (task: Pick<Task, 'due_date'>, now: Date = new Date()): TaskRescheduleOption[] => {
  const seen = new Set<number>([dayNumber(task.due_date)])
  return TASK_RESCHEDULE_OPTIONS.filter((option) => {
    const day = dayNumber(rescheduledDueDate(option, now))
    if (seen.has(day)) return false
    seen.add(day)
    return true
  })
}
