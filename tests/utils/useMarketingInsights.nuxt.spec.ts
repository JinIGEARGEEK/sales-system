import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h } from 'vue'

const post = (id: number, channel: SocialChannel, views: number) => ({
  id, channel, title: `Post ${id}`, format: 'reel', posted_on: '2026-12-20', url: '', views, reach: 0, likes: 0, comments: 0, saves: 0, shares: 0, times_normal: 1,
})

describe('useMarketingInsights', () => {
  it('lists only the picked channel\'s posts, most views first', async () => {
    const answer = { channels: [], posts: [post(1, 'instagram', 10), post(2, 'facebook', 99), post(3, 'instagram', 50)], action: { code: 'post_regularly', posts_this_week: 1 } }
    vi.spyOn(useMarketingResultsStore(), 'fetchInsights').mockResolvedValue(answer as unknown as MarketingInsights)
    let page!: ReturnType<typeof useMarketingInsights>
    await mountSuspended(defineComponent({ setup: () => { page = useMarketingInsights(); return () => h('div') } }))
    await page.load()
    expect(page.posts.value.map(row => row.id)).toEqual([3, 1])
    page.channel.value = 'facebook'
    await vi.waitFor(() => expect(page.posts.value.map(row => row.id)).toEqual([2]))

    // A result saved from any dialog reloads the open page.
    const fetches = vi.mocked(useMarketingResultsStore().fetchInsights).mock.calls.length
    useMarketingResultsStore().changes++
    await vi.waitFor(() => expect(useMarketingResultsStore().fetchInsights).toHaveBeenCalledTimes(fetches + 1))
  })
})
