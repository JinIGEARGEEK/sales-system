import { describe, it, expect, vi, afterEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import NotificationBell from '~/components/NotificationBell.vue'

// The i18n stub echoes the key (mountSuspended doesn't install the plugin's
// translations for a component's own useI18n).
vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key) }),
}))

const row = (id: number, overrides: Record<string, unknown> = {}) => ({
  id, kind: 'mention', task_id: null, activity_id: 5, actor_id: 2, title: 'Pricing call', body: 'ask @Me',
  read_at: null, created_at: '2026-12-02T03:00:00Z', related_type: 'deal', related_id: 7, related_name: 'Big deal',
  actor_name: 'Ann Lee', ...overrides,
})

describe('NotificationBell', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    useNotificationsStore().$reset()
  })

  it('polls the unread count on mount and names it on the bell', async () => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: { data: { count: 3 } } })
    const wrapper = await mountSuspended(NotificationBell)
    await flushPromises()

    expect(get).toHaveBeenCalledWith('/notifications/unread-count')
    expect(wrapper.find('[data-cy="notification-bell"]').attributes('aria-label')).toBe('layout.notifications.triggerUnread {"count":3}')
    wrapper.unmount()
  })

  it('opens the panel, lists notifications linking to the record, and marks one read on click', async () => {
    vi.spyOn(useNuxtApp().$api, 'get').mockImplementation(async (url: string) => (url === '/notifications/unread-count'
      ? { data: { data: { count: 1 } } }
      : { data: { data: [row(1)], page: 1, per_page: 20, total: 1, total_page: 1 } }))
    const patch = vi.spyOn(useNuxtApp().$api, 'patch').mockResolvedValue({ data: { data: row(1, { read_at: '2026-12-02T04:00:00Z' }) } })
    const wrapper = await mountSuspended(NotificationBell, { attachTo: document.body })
    await flushPromises()

    await wrapper.find('[data-cy="notification-bell"]').trigger('click')
    await flushPromises()

    const item = document.querySelector<HTMLAnchorElement>('[data-cy="notification-item"]')
    expect(item).not.toBeNull()
    expect(item!.getAttribute('href')).toBe('/crm/deals/7/activity')
    expect(item!.textContent).toContain('layout.notifications.mention')
    expect(item!.textContent).toContain('Big deal')

    item!.click()
    await flushPromises()
    expect(patch).toHaveBeenCalledWith('/notifications/1/read')
    expect(useNotificationsStore().unreadCount).toBe(0)
    wrapper.unmount()
  })

  it('says just "mentioned you" when the activity has no subject', async () => {
    vi.spyOn(useNuxtApp().$api, 'get').mockImplementation(async (url: string) => (url === '/notifications/unread-count'
      ? { data: { data: { count: 1 } } }
      : { data: { data: [row(2, { title: '' })], page: 1, per_page: 20, total: 1, total_page: 1 } }))
    const wrapper = await mountSuspended(NotificationBell, { attachTo: document.body })
    await flushPromises()

    await wrapper.find('[data-cy="notification-bell"]').trigger('click')
    await flushPromises()

    const item = document.querySelector('[data-cy="notification-item"]')
    expect(item!.textContent).toContain('layout.notifications.mentionNoTitle {"actor":"Ann Lee"}')
    expect(item!.textContent).not.toContain('"title":""')
    wrapper.unmount()
  })

  it('shows the weekly summary with its figures, leaving out what is zero', async () => {
    const digest = {
      week_from: '2026-11-23', week_to: '2026-11-29', new_leads: 4, new_deals: 2, won: 1, won_value: 500000,
      lost: 0, stale_deals: 3, stale_value: 900000, open_pipeline_value: 4000000, test: false,
    }
    vi.spyOn(useNuxtApp().$api, 'get').mockImplementation(async (url: string) => (url === '/notifications/unread-count'
      ? { data: { data: { count: 1 } } }
      : { data: { data: [row(3, { kind: 'weekly_digest', activity_id: null, actor_id: null, actor_name: '', related_type: '', related_id: 0, related_name: '', title: 'Weekly pipeline review', body: '', data: digest })], page: 1, per_page: 20, total: 1, total_page: 1 } }))
    const wrapper = await mountSuspended(NotificationBell, { attachTo: document.body })
    await flushPromises()

    await wrapper.find('[data-cy="notification-bell"]').trigger('click')
    await flushPromises()

    const item = document.querySelector<HTMLAnchorElement>('[data-cy="notification-item"]')
    expect(item!.getAttribute('href')).toBe('/crm/overview-pipeline')
    expect(item!.textContent).toContain('layout.notifications.weeklyDigest ')
    const figures = item!.querySelector('[data-cy="notification-digest"]')!.textContent
    expect(figures).toContain('digest.won {"count":1')
    expect(figures).toContain('digest.stale')
    expect(figures).not.toContain('digest.lost')
    wrapper.unmount()
  })
})
