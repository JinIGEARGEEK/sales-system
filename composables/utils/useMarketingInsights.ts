import { useI18n } from 'vue-i18n'

// GET /marketing/insights for a page: the picked channel (in the URL), the
// figures, and the API's "do this next" in words. Shared by the Overview and
// Analytics, so the same number is never worked out twice.
export const useMarketingInsights = () => {
  const { t } = useI18n()
  const { notifyApiError } = useApiErrorNotifier()
  const { channelLabel, channelOptions, count, timesNormalText } = useMarketingLabels()
  const resultsStore = useMarketingResultsStore()

  const channel = useQuerySyncedRef<SocialChannel>('channel', 'instagram', 0, SOCIAL_CHANNELS)
  const { insights } = storeToRefs(resultsStore)
  const loading = ref(true)

  // Only the latest answer counts (a quick channel change overtakes itself).
  let seq = 0
  const load = async () => {
    const current = ++seq
    loading.value = true
    try {
      const answer = await resultsStore.fetchInsights(channel.value)
      if (current === seq) insights.value = answer
    } catch (err) {
      if (current === seq) notifyApiError(err, load)
    } finally {
      if (current === seq) loading.value = false
    }
  }
  // Also after any result is saved, whichever dialog did it.
  watch([channel, () => resultsStore.changes], load)

  const selected = computed(() => insights.value?.channels.find(row => row.channel === channel.value) ?? null)
  // The API sends every channel's posts; a page shows the picked channel's,
  // most views first, so they fit the normal shown beside them.
  const posts = computed(() => (insights.value?.posts ?? []).filter(post => post.channel === channel.value).sort((a, b) => b.views - a.views))
  // Nothing recorded for any channel: the page explains how to start.
  const isEmpty = computed(() => insights.value?.action.code === 'add_numbers')

  const delta = (current: number | null | undefined, previous: number | null | undefined) =>
    (current === null || current === undefined || previous === null || previous === undefined ? null : periodDelta(current, previous, 'percent'))

  const action = computed(() => {
    const data = insights.value?.action
    if (!data) return null
    const text = (params: Record<string, unknown> = {}) => ({
      code: data.code,
      title: t(`marketing.action.${data.code}.title`, params),
      body: t(`marketing.action.${data.code}.body`, params),
      actionLabel: t(`marketing.action.${data.code}.button`),
    })
    switch (data.code) {
      case 'channel_silent':
        return { ...text({ channel: channelLabel(data.channel), days: data.days }), to: '/marketing/content' }
      case 'repeat_winner':
        return {
          ...text({ title: data.post?.title ?? '', times: (Math.round((data.post?.times_normal ?? 0) * 10) / 10), views: count(data.post?.views), channel: channelLabel(data.post?.channel ?? '') }),
          // The page's button opens a new idea with that first line.
          to: undefined,
        }
      case 'post_regularly':
        return { ...text({ count: data.posts_this_week, goal: MARKETING_RESULT_RULES.weekly_post_goal }), to: '/marketing/calendar' }
      default:
        // No page to go to: the page's button opens the import.
        return { ...text(), to: undefined }
    }
  })

  // The best post as the start of a new idea.
  const winnerDraft = computed<Partial<ContentCardCreate> | null>(() => {
    const post = insights.value?.action.code === 'repeat_winner' ? insights.value.action.post : null
    if (!post) return null
    return {
      title: post.title.slice(0, CONTENT_LIMITS.max_title_length),
      format: post.format || 'reel',
      source: 'own_results',
      hot_reason: `${channelLabel(post.channel)}: ${timesNormalText(post.times_normal)}`,
      hook_options: [post.title.slice(0, CONTENT_LIMITS.max_hook_length)],
    }
  })

  return { channel, channelOptions, insights, loading, load, selected, posts, isEmpty, delta, action, winnerDraft }
}
