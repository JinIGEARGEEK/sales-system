import { useI18n } from 'vue-i18n'
import OutcomeReviewModal from '~/components/Crm/OutcomeReviewModal.vue'

// What CrmOutcomeReviewModal resolves on Confirm.
export interface OutcomePromptAnswer {
  review: OutcomeReviewInput
  // 'YYYY-MM-DD' to check back with a Deal lost over timing or budget.
  checkBackDate: string | null
}

// Asks the Deal Outcome Factors review before a move to Won/Lost (Deal) or
// Qualified/Disqualified (Lead). Every one-click close path calls this: the
// Deals board, the Deal stage stepper, the Overview Pipeline panel and
// useLeadStatusMove. Resolves the review to send with the move (as the
// stage/status PATCH's `outcome_review`), or null when cancelled: then
// nothing should move. Once a Deal's move is saved, call addCheckBackTask(deal):
// it adds the reminder the last answer asked for, if any.
export const useOutcomePrompt = () => {
  const overlay = useOverlay()
  const { t } = useI18n()
  const { success, error } = useNotify()
  const { notifyApiError } = useApiErrorNotifier()
  const outcomeReviewsStore = useOutcomeReviewsStore()
  const tasksStore = useTasksStore()

  let checkBackDate: string | null = null

  const ask = async (result: OutcomeResult, target: { name: string, stage: string }): Promise<OutcomeReviewInput | null> => {
    const modal = overlay.create(OutcomeReviewModal, {
      destroyOnClose: true,
      props: { result, name: target.name, stage: target.stage },
    })
    checkBackDate = null
    const answer = await (modal.open().result as Promise<OutcomePromptAnswer | undefined>)
    checkBackDate = answer?.checkBackDate ?? null
    return answer?.review ?? null
  }

  // The reminder task on a Deal just lost over timing or budget, for its
  // owner. Does nothing when the answer had none, and only once per answer. A
  // failure doesn't undo the move; it says the task is missing.
  const addCheckBackTask = async (deal: Pick<Deal, 'id' | 'title' | 'assigned_to'>): Promise<boolean> => {
    if (!checkBackDate) return false
    const due_date = dateOnlyToLocalNoon(checkBackDate)
    checkBackDate = null
    try {
      await tasksStore.add({
        related_type: 'deal',
        related_id: deal.id,
        title: t('crm.outcome.checkBack.taskTitle', { name: deal.title }),
        description: '',
        due_date,
        priority: 'medium',
        assigned_to: deal.assigned_to,
      })
      success(t('crm.outcome.checkBack.taskAdded'))
      return true
    } catch (err) {
      error(t('crm.outcome.checkBack.taskFailed', { message: getApiErrorMessage(err, t('global.genericError')) }))
      return false
    }
  }

  // For a save that closed the record through a full form (the Deal
  // create/Overview forms, the Lead form's status): the record has already
  // moved, so ask afterwards and POST the review on its own. Cancelling
  // records nothing; the Outcome tab then shows "(!)" and offers Add review.
  // `assignedTo`: a Deal's owner, for the check-back reminder.
  const askAndRecord = async (entity: OutcomeEntity, id: number, result: OutcomeResult, target: { name: string, stage: string, assignedTo?: number | null }): Promise<boolean> => {
    const review = await ask(result, target)
    if (!review) return false
    if (entity === 'deal') await addCheckBackTask({ id, title: target.name, assigned_to: target.assignedTo ?? null })
    try {
      await outcomeReviewsStore.createReview(entity, id, result, review)
      success(t('crm.outcome.detail.created'))
      return true
    } catch (err) {
      notifyApiError(err)
      return false
    }
  }

  return { ask, askAndRecord, addCheckBackTask }
}
