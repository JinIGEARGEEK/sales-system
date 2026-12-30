import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// useLogActivity -> useI18n() needs the full i18n plugin; the stub echoes the
// key so assertions can check which message was chosen.
vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

// Spy on the real $api instead of mockNuxtImport('useNuxtApp'): useNotify's
// useToast() resolves the real nuxtApp too (see CLAUDE.md).
const mockPost = () => vi.spyOn(useNuxtApp().$api, 'post')

const activityRow = { id: 10, type: 'call', notes: '', related_type: 'deal', related_id: 7, created_by: 'Me', created_at: '2026-09-27T03:00:00Z' }
const taskRow = { id: 20, related_type: 'deal', related_id: 7, title: 'Follow up: Intro call', description: '', due_date: '2026-09-30T00:00:00Z', status: 'pending', priority: 'medium', assigned_to: 5, created_at: '2026-09-27T03:00:00Z' }

describe('useLogActivity', () => {
  beforeEach(() => {
    useActivitiesStore().$reset()
    useTasksStore().$reset()
    useUserStore().id = 5
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('logs just the activity when no follow-up was asked for', async () => {
    const post = mockPost().mockResolvedValue({ data: { data: activityRow } })
    const { logActivity } = useLogActivity()

    const saved = await logActivity('deal', 7, { type: 'call', notes: 'Intro call' }, 'Activity logged')

    expect(saved).toBe(true)
    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith('/activities', expect.objectContaining({ related_type: 'deal', related_id: 7, notes: 'Intro call', subject: '' }))
  })

  it('sends the @mentioned teammates\' ids with the activity, and none when there are none', async () => {
    const post = mockPost().mockResolvedValue({ data: { data: activityRow } })
    const { logActivity } = useLogActivity()

    await logActivity('deal', 7, { type: 'note', notes: 'ask @Ann Lee', mentioned_user_ids: [3] }, 'Activity logged')
    await logActivity('deal', 7, { type: 'note', notes: 'plain', mentioned_user_ids: [] }, 'Activity logged')

    expect(post).toHaveBeenNthCalledWith(1, '/activities', expect.objectContaining({ notes: 'ask @Ann Lee', mentioned_user_ids: [3] }))
    expect(post.mock.calls[1]![1]).not.toHaveProperty('mentioned_user_ids')
  })

  it('moves the cached Lead on when the API says the first contact did', async () => {
    useLeadsStore().items = [{ id: 7, status: 'New' } as Lead]
    mockPost().mockResolvedValue({ data: { data: { ...activityRow, related_type: 'lead', lead_status: 'Contacted' } } })
    await useLogActivity().logActivity('lead', 7, { type: 'call', notes: 'Intro call' }, 'Activity logged')
    expect(useLeadsStore().items[0]?.status).toBe('Contacted')
    useLeadsStore().$reset()
  })

  it('re-reads the record\'s open tasks, which logging may have settled', async () => {
    useTasksStore().items = [{ ...taskRow, due_date: new Date(), created_at: new Date() } as unknown as Task]
    mockPost().mockResolvedValue({ data: { data: activityRow } })
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: { data: [] } })
    await useLogActivity().logActivity('deal', 7, { type: 'call', notes: 'Intro call' }, 'Activity logged')
    expect(get).toHaveBeenCalledWith('/tasks', { params: expect.objectContaining({ related_type: 'deal', related_id: 7 }) })
  })

  it('creates the follow-up task on the same record, assigned to the current user', async () => {
    const post = mockPost()
      .mockResolvedValueOnce({ data: { data: activityRow } })
      .mockResolvedValueOnce({ data: { data: taskRow } })
    const { logActivity } = useLogActivity()
    const due = new Date('2026-09-30')

    const saved = await logActivity('deal', 7, { type: 'call', notes: '', followUp: { title: 'Follow up: Intro call', due_date: due } }, 'Activity logged')

    expect(saved).toBe(true)
    expect(post).toHaveBeenNthCalledWith(2, '/tasks', expect.objectContaining({ related_type: 'deal', related_id: 7, title: 'Follow up: Intro call', due_date: due, assigned_to: 5 }))
    expect(useTasksStore().items).toHaveLength(1)
  })

  it('resolves a submitFailure (keep the modal open, mark its fields) when the activity fails, without creating the task', async () => {
    const failure = new Error('boom')
    const post = mockPost().mockRejectedValue(failure)
    const { logActivity } = useLogActivity()

    const saved = await logActivity('deal', 7, { type: 'call', notes: '', followUp: { title: 'x', due_date: new Date() } }, 'Activity logged')

    expect(saved).toEqual(submitFailure(failure))
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('still resolves true when only the follow-up fails, so Save cannot log the activity twice', async () => {
    mockPost()
      .mockResolvedValueOnce({ data: { data: activityRow } })
      .mockRejectedValueOnce(new Error('boom'))
    const { logActivity } = useLogActivity()

    const saved = await logActivity('deal', 7, { type: 'call', notes: '', followUp: { title: 'x', due_date: new Date() } }, 'Activity logged')

    expect(saved).toBe(true)
  })
})

describe('activityHeadline', () => {
  it('uses the subject when there is one (older activities, system entries)', () => {
    expect(activityHeadline({ subject: 'Deal stage changed', notes: 'x' })).toBe('Deal stage changed')
  })

  it('falls back to the note\'s first line, cut at 80 characters', () => {
    expect(activityHeadline({ subject: '', notes: '  Called Ann\nshe will reply Friday' })).toBe('Called Ann')
    const long = 'a'.repeat(100)
    expect(activityHeadline({ subject: '', notes: long })).toBe(`${'a'.repeat(79)}…`)
    expect(activityHeadline({ subject: null, notes: null })).toBe('')
  })
})
