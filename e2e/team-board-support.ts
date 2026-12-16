// Fixtures shared by the Team Board e2e specs.
const now = new Date().toISOString()

export const teamCard = (overrides: Record<string, unknown> = {}) => ({
  id: 1, title: 'Order name cards', description: '', status: 'todo', priority: 'medium', assigned_to: null,
  due_date: null, position: 1, labels: [], checklist: [], recurrence: 'none', comment_count: 0, attachment_count: 0,
  created_by: 1, created_at: now, updated_at: now, completed_at: null,
  ...overrides,
})

export const teamLane = (id: number, key: string, name: string, overrides: Record<string, unknown> = {}) => ({
  id, key, name, description: '', color: '#5B5FE9', sort_order: id, is_done: false, is_active: true, created_at: now, updated_at: now,
  ...overrides,
})

export const SEEDED_LANES = [
  teamLane(1, 'todo', 'To do'),
  teamLane(2, 'in_progress', 'In progress', { color: '#4A9FE8' }),
  teamLane(3, 'review', 'In review', { color: '#F5A623' }),
  teamLane(4, 'done', 'Done', { color: '#00C875', is_done: true }),
]

// Local 'YYYY-MM-DD' for today plus `days`.
export const dateOnlyIn = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
