import { useI18n } from 'vue-i18n'

// One-click moves of a content card, shared by the board, the Ideas page and
// the card dialog: the write, its toast, and what to do when the API refuses.
// Each resolves the saved card, or null when nothing changed.
export const useContentActions = () => {
  const { t } = useI18n()
  const { success, error } = useNotify()
  const contentStore = useMarketingContentStore()

  const run = async (write: () => Promise<ContentCard>, message: string): Promise<ContentCard | null> => {
    try {
      const card = await write()
      success(message)
      return card
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
      return null
    }
  }

  // Idea → Script, with the title as a first hook and the script template
  // when nobody has written any (scriptStart).
  const approveIdea = (card: ContentCard) =>
    run(() => contentStore.patch(card.id, { stage: 'script', ...scriptStart(card, t) }), t('marketing.content.toast.ideaApproved'))
  const moveTo = (card: ContentCard, stage: ContentStage) =>
    run(() => contentStore.patch(card.id, { stage }), t(`marketing.content.toast.moved.${stage}`))
  const setIdeaStatus = (card: ContentCard, idea_status: ContentIdeaStatus) =>
    run(() => contentStore.patch(card.id, { idea_status }), t(`marketing.content.toast.ideaStatus.${idea_status}`))
  const cancelSchedule = (card: ContentCard) =>
    run(() => contentStore.cancelSchedule(card.id), t('marketing.content.toast.scheduleCancelled'))

  return { approveIdea, moveTo, setIdeaStatus, cancelSchedule }
}
