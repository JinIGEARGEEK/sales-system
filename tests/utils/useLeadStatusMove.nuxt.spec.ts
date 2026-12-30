import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { setActivePinia, createPinia } from 'pinia'
import OutcomeReviewModal from '~/components/Crm/OutcomeReviewModal.vue'
import LeadNurtureModal from '~/components/Crm/LeadNurtureModal.vue'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const toastAdd = vi.fn()
let overlayAnswer: unknown
const overlayCreate = vi.fn((..._args: unknown[]) => ({ open: () => ({ result: Promise.resolve(overlayAnswer) }) }))
mockNuxtImport('useToast', () => () => ({ add: toastAdd }))
mockNuxtImport('useOverlay', () => () => ({ create: overlayCreate }))

const LEAD = { id: 7, name: 'Pim', assigned_to: 9 }
const REVIEW = (primary: string): OutcomeReviewInput => ({
  ...emptyOutcomeReview('2026-12-14'),
  primary_reason: primary,
  summary: 'Talked to the owner',
})
const STAGES = [
  { id: 1, name: 'New', sort_order: 1, is_active: true, is_qualified_stage: false, is_disqualified_stage: false, is_parked_stage: false },
  { id: 2, name: 'Qualified', sort_order: 2, is_active: true, is_qualified_stage: true, is_disqualified_stage: false, is_parked_stage: false },
  { id: 3, name: 'Nurturing', sort_order: 3, is_active: true, is_qualified_stage: false, is_disqualified_stage: false, is_parked_stage: true },
  { id: 4, name: 'Dropped', sort_order: 4, is_active: true, is_qualified_stage: false, is_disqualified_stage: true, is_parked_stage: false },
]

// One flow for every one-click Lead status change: Qualified/Disqualified
// ask the outcome review, a parked status offers a revisit task, anything
// else just moves.
describe('useLeadStatusMove', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useLeadStagesStore().items = STAGES as unknown as LeadStage[]
    overlayAnswer = undefined
  })
  afterEach(() => {
    vi.restoreAllMocks()
    toastAdd.mockClear()
    overlayCreate.mockClear()
  })

  it('moves an ordinary status straight away, asking nothing', async () => {
    const patch = vi.spyOn(useNuxtApp().$api, 'patch').mockResolvedValue({ data: { data: { ...LEAD, status: 'New', created_at: '2026-12-01' } } })
    const moved = await useLeadStatusMove().move(LEAD, 'New')
    expect(overlayCreate).not.toHaveBeenCalled()
    expect(patch).toHaveBeenCalledWith('/leads/7/status', { status: 'New', position: undefined })
    expect(moved?.status).toBe('New')
  })

  it('asks the outcome review before Qualified and sends it with the move', async () => {
    overlayAnswer = { review: REVIEW('budget_confirmed'), checkBackDate: null }
    const patch = vi.spyOn(useNuxtApp().$api, 'patch').mockResolvedValue({ data: { data: { ...LEAD, status: 'Qualified', created_at: '2026-12-01' } } })
    await useLeadStatusMove().move(LEAD, 'Qualified')
    expect(overlayCreate).toHaveBeenCalledWith(OutcomeReviewModal, expect.objectContaining({ props: { result: 'qualified', name: 'Pim', stage: 'Qualified' } }))
    expect(patch).toHaveBeenCalledWith('/leads/7/status', { status: 'Qualified', position: undefined, outcome_review: REVIEW('budget_confirmed') })
  })

  it('asks the review before Disqualified (by flag, not name); its main reason is the disqualified_reason', async () => {
    overlayAnswer = { review: REVIEW('no_budget'), checkBackDate: null }
    const patch = vi.spyOn(useNuxtApp().$api, 'patch').mockResolvedValue({ data: { data: { ...LEAD, status: 'Dropped', created_at: '2026-12-01' } } })
    await useLeadStatusMove().move(LEAD, 'Dropped')
    expect(overlayCreate).toHaveBeenCalledWith(OutcomeReviewModal, expect.objectContaining({ props: { result: 'disqualified', name: 'Pim', stage: 'Dropped' } }))
    expect(patch).toHaveBeenCalledWith('/leads/7/status', { status: 'Dropped', position: undefined, disqualified_reason: 'no_budget', outcome_review: REVIEW('no_budget') })
  })

  it('moves nothing when the review is cancelled', async () => {
    const patch = vi.spyOn(useNuxtApp().$api, 'patch')
    expect(await useLeadStatusMove().move(LEAD, 'Dropped')).toBeNull()
    expect(patch).not.toHaveBeenCalled()
  })

  it('offers a revisit task for a parked status and gives it to the Lead\'s owner', async () => {
    const due = new Date(2027, 2, 12, 12)
    overlayAnswer = { revisit: { title: 'Revisit Pim', due_date: due } }
    vi.spyOn(useNuxtApp().$api, 'patch').mockResolvedValue({ data: { data: { ...LEAD, status: 'Nurturing', created_at: '2026-12-01' } } })
    const post = vi.spyOn(useNuxtApp().$api, 'post').mockResolvedValue({ data: { data: { id: 1, related_type: 'lead', related_id: 7, title: 'Revisit Pim', due_date: due, created_at: due } } })
    await useLeadStatusMove().move(LEAD, 'Nurturing')
    expect(overlayCreate).toHaveBeenCalledWith(LeadNurtureModal, expect.anything())
    expect(post).toHaveBeenCalledWith('/tasks', expect.objectContaining({ related_type: 'lead', related_id: 7, title: 'Revisit Pim', due_date: due, assigned_to: 9 }))
  })

  it('a parked move without a reminder adds no task', async () => {
    overlayAnswer = { revisit: null }
    vi.spyOn(useNuxtApp().$api, 'patch').mockResolvedValue({ data: { data: { ...LEAD, status: 'Nurturing', created_at: '2026-12-01' } } })
    const post = vi.spyOn(useNuxtApp().$api, 'post')
    await useLeadStatusMove().move(LEAD, 'Nurturing')
    expect(post).not.toHaveBeenCalled()
  })

  it('a failed move toasts and returns null', async () => {
    vi.spyOn(useNuxtApp().$api, 'patch').mockRejectedValue(new Error('boom'))
    expect(await useLeadStatusMove().move(LEAD, 'New')).toBeNull()
    expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ color: 'error' }))
  })
})
