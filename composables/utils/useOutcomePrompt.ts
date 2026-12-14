import { useI18n } from 'vue-i18n'
import OutcomeReviewModal from '~/components/Crm/OutcomeReviewModal.vue'

// Asks the Deal Outcome Factors review before a move to Won/Lost (Deal) or
// Qualified/Disqualified (Lead). Every one-click close path calls this: the
// Deals board, the Deal stage stepper, the Overview Pipeline panel and
// useLeadStatusMove. Resolves the review to send with the move (as the
// stage/status PATCH's `outcome_review`), or null when cancelled: then
// nothing should move.
export const useOutcomePrompt = () => {
  const overlay = useOverlay()
  const { t } = useI18n()
  const { success } = useNotify()
  const { notifyApiError } = useApiErrorNotifier()
  const outcomeReviewsStore = useOutcomeReviewsStore()

  const ask = async (result: OutcomeResult, target: { name: string, stage: string }): Promise<OutcomeReviewInput | null> => {
    const modal = overlay.create(OutcomeReviewModal, {
      destroyOnClose: true,
      props: { result, name: target.name, stage: target.stage },
    })
    const review = await (modal.open().result as Promise<OutcomeReviewInput | undefined>)
    return review ?? null
  }

  // For a save that closed the record through a full form (the Deal
  // create/Overview forms, the Lead form's status): the record has already
  // moved, so ask afterwards and POST the review on its own. Cancelling
  // records nothing; the Outcome tab then shows "(!)" and offers Add review.
  const askAndRecord = async (entity: OutcomeEntity, id: number, result: OutcomeResult, target: { name: string, stage: string }): Promise<boolean> => {
    const review = await ask(result, target)
    if (!review) return false
    try {
      await outcomeReviewsStore.createReview(entity, id, result, review)
      success(t('crm.outcome.detail.created'))
      return true
    } catch (err) {
      notifyApiError(err)
      return false
    }
  }

  return { ask, askAndRecord }
}
