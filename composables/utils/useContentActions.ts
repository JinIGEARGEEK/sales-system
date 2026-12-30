import { useI18n } from 'vue-i18n'

// One-click moves of content cards, shared by the board, the Ideas page, To
// post and the card dialog: the write, its toast, and what to do when the API
// refuses. A single move resolves the saved card, or null when nothing
// changed; one over several cards resolves whether all of them went through.
export const useContentActions = () => {
  const { t } = useI18n()
  const { success, error } = useNotify()
  const { notifyApiError } = useApiErrorNotifier()
  const contentStore = useMarketingContentStore()
  const resultsStore = useMarketingResultsStore()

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

  // Several cards with one click. Stops at the first the API refuses; what
  // was done until then stays done, and the toast says how many.
  const runEach = async (cards: readonly ContentCard[], write: (card: ContentCard) => Promise<unknown>, message: (count: number) => string): Promise<boolean> => {
    const { done, error: err } = await resultsStore.saveEach(cards, write)
    if (done) success(message(done))
    if (err) notifyApiError(err)
    return !err
  }
  const approveIdeas = (cards: readonly ContentCard[]) => (cards.length === 1
    ? approveIdea(cards[0]!).then(card => !!card)
    : runEach(cards, card => contentStore.patch(card.id, { stage: 'script', ...scriptStart(card, t) }), count => t('marketing.ideas.approvedCount', { count }, count)))
  // With the reason, when there is one: Sales sees it on an idea of theirs.
  const dropCards = (cards: readonly ContentCard[], reason = '') =>
    runEach(
      cards,
      card => contentStore.patch(card.id, { stage: 'dropped', ...(reason.trim() ? { drop_reason: reason.trim() } : {}) }),
      count => (count === 1 ? t('marketing.content.toast.moved.dropped') : t('marketing.ideas.droppedCount', { count }, count)),
    )

  // A post was marked as out. When that finished a repeating card, the API
  // has added the next one at Script: say so, and load it for the open page.
  const announcePosted = (before: Pick<ContentCard, 'repeat' | 'title'>, saved: ContentCard, count = 1) => {
    const message = count === 1 ? t('marketing.posts.saved.posted') : t('marketing.posts.saved.postedCount', { count }, count)
    if (before.repeat === 'none' || saved.repeat !== 'none') return success(message)
    success(message, undefined, { description: t('marketing.repeat.nextAdded', { title: before.title }), duration: 8000 })
    contentStore.fetchAll({ stage: 'script' }).then(cards => cards.forEach(card => contentStore.replace(card))).catch(() => {})
  }

  return { approveIdea, approveIdeas, dropCards, moveTo, setIdeaStatus, cancelSchedule, announcePosted }
}
