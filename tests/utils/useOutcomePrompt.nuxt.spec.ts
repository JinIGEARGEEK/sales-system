import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { apiResponse } from '../factories'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

let answer: unknown
mockNuxtImport('useOverlay', () => () => ({ create: () => ({ open: () => ({ result: Promise.resolve(answer) }) }) }))

const review = (primary: string): OutcomeReviewInput => ({ ...emptyOutcomeReview('2026-12-30'), primary_reason: primary, summary: 'Later' })
const DEAL = { id: 12, title: 'Warehouse system', assigned_to: 4 }

describe('useOutcomePrompt check-back reminder', () => {
  beforeEach(() => {
    useTasksStore().$reset()
    answer = undefined
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('adds one task for the owner on the date picked', async () => {
    const post = vi.spyOn(useNuxtApp().$api, 'post').mockResolvedValue(apiResponse({ id: 1 }) as never)
    answer = { review: review('budget_constraints'), checkBackDate: '2027-03-30' }
    const prompt = useOutcomePrompt()
    expect(await prompt.ask('lost', { name: DEAL.title, stage: 'Lost' })).toEqual(review('budget_constraints'))
    expect(await prompt.addCheckBackTask(DEAL)).toBe(true)
    expect(post).toHaveBeenCalledWith('/tasks', expect.objectContaining({
      related_type: 'deal', related_id: 12, assigned_to: 4, due_date: dateOnlyToLocalNoon('2027-03-30'),
    }))
    // The same answer never adds a second one.
    expect(await prompt.addCheckBackTask(DEAL)).toBe(false)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('adds none when it was unticked, not offered, or the prompt was cancelled', async () => {
    const post = vi.spyOn(useNuxtApp().$api, 'post')
    const prompt = useOutcomePrompt()
    answer = { review: review('price_too_high'), checkBackDate: null }
    await prompt.ask('lost', { name: DEAL.title, stage: 'Lost' })
    expect(await prompt.addCheckBackTask(DEAL)).toBe(false)
    answer = undefined
    expect(await prompt.ask('lost', { name: DEAL.title, stage: 'Lost' })).toBeNull()
    expect(await prompt.addCheckBackTask(DEAL)).toBe(false)
    expect(post).not.toHaveBeenCalled()
  })
})
