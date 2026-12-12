import { describe, expect, it } from 'vitest'
import {
  calendarDaysUntil,
  rescheduledDueDate,
  taskDueRelative,
  taskDueText,
  taskRescheduleOptions,
} from '~/composables/utils/useTaskDue'

// Saturday 12 Dec 2026, early morning local time.
const NOW = new Date(2026, 11, 12, 0, 5)
const at = (month: number, day: number, hour = 12, year = 2026) => new Date(year, month, day, hour)

describe('calendarDaysUntil', () => {
  it('counts local calendar days, not 24h blocks', () => {
    expect(calendarDaysUntil(at(11, 11, 23), NOW)).toBe(-1)
    expect(calendarDaysUntil(at(11, 12, 23), NOW)).toBe(0)
    expect(calendarDaysUntil(at(0, 1, 0, 2027), NOW)).toBe(20)
  })
})

describe('taskDueRelative', () => {
  it.each([
    [at(11, 12), { key: 'today', count: 0 }],
    [at(11, 13), { key: 'tomorrow', count: 1 }],
    [at(11, 15), { key: 'inDays', count: 3 }],
    [at(11, 25), { key: 'inDays', count: 13 }],
    [at(11, 26), { key: 'inWeeks', count: 2 }],
    [at(1, 12, 12, 2027), { key: 'inMonths', count: 2 }],
    [at(11, 13, 12, 2027), { key: 'inYears', count: 1 }],
    [at(11, 11), { key: 'daysOverdue', count: 1 }],
    [at(11, 10), { key: 'daysOverdue', count: 2 }],
    [at(10, 20), { key: 'weeksOverdue', count: 3 }],
    // The screenshot's case: due 3 Sep, seen 12 Dec (100 days).
    [at(8, 3), { key: 'monthsOverdue', count: 3 }],
    [at(10, 1, 12, 2025), { key: 'yearsOverdue', count: 1 }],
  ] as const)('%s', (due, expected) => {
    expect(taskDueRelative(due, NOW)).toEqual(expected)
  })
})

describe('taskDueText', () => {
  const t = (key: string, named: Record<string, unknown>, plural: number) => `${key}:${named.count}:${plural}`
  const dateFormat = (date: Date) => `D${date.getDate()}`

  it('words an open task relatively, with the count for plurals', () => {
    expect(taskDueText({ status: 'pending', due_date: at(11, 10) }, t, dateFormat, NOW)).toBe('crm.components.taskList.due.daysOverdue:2:2')
  })

  it('keeps the plain date for a done task', () => {
    expect(taskDueText({ status: 'done', due_date: at(11, 10) }, t, dateFormat, NOW)).toBe('D10')
  })
})

describe('rescheduledDueDate', () => {
  it('counts from the local today, pinned to local noon', () => {
    expect(rescheduledDueDate('today', NOW)).toEqual(at(11, 12))
    expect(rescheduledDueDate('tomorrow', NOW)).toEqual(at(11, 13))
  })

  it('takes Next week to next Monday', () => {
    // Saturday -> Monday 14 Dec; Monday -> the Monday after; month end.
    expect(rescheduledDueDate('nextWeek', NOW)).toEqual(at(11, 14))
    expect(rescheduledDueDate('nextWeek', at(11, 14, 9))).toEqual(at(11, 21))
    expect(rescheduledDueDate('nextWeek', at(11, 30, 9))).toEqual(at(0, 4, 12, 2027))
  })
})

describe('taskRescheduleOptions', () => {
  it('drops the target the task is already due on', () => {
    expect(taskRescheduleOptions({ due_date: at(11, 12, 9) }, NOW)).toEqual(['tomorrow', 'nextWeek'])
    expect(taskRescheduleOptions({ due_date: at(8, 3) }, NOW)).toEqual(['today', 'tomorrow', 'nextWeek'])
  })

  it('drops Next week on a Sunday, when it is also tomorrow', () => {
    const sunday = at(11, 13, 9)
    expect(taskRescheduleOptions({ due_date: at(8, 3) }, sunday)).toEqual(['today', 'tomorrow'])
  })
})
