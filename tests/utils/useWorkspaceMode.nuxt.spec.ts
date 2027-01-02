import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NavMenuItem } from '~/composables/utils/useNavMenu'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

describe('workspace mode', () => {
  beforeEach(() => {
    localStorage.clear()
    useState('workspace-mode').value = 'sales'
    useUserStore().$patch({ role: 'Marketing' })
  })

  it.each([
    ['/marketing', 'marketing'], ['/marketing/content', 'marketing'], ['/', 'sales'], ['/crm/leads/4', 'sales'],
    ['/crm/prospects', null], ['/crm/campaigns', null], ['/crm/ad-campaigns', 'marketing'], ['/crm/reports/ad-performance', null], ['/crm/reports', 'sales'], ['/marketing-old', 'sales'],
  ] as const)('%s is %s', (path, mode) => {
    expect(modeForPath(path)).toBe(mode)
  })

  it('follows the page, stays on shared ones, and is remembered', () => {
    const { mode, followPath } = useWorkspaceMode()
    followPath('/marketing/ideas')
    expect(mode.value).toBe('marketing')
    followPath('/crm/prospects')
    expect(mode.value).toBe('marketing')
    expect(localStorage.getItem('workspace-mode')).toBe('marketing')
    followPath('/crm/leads')
    expect(mode.value).toBe('sales')
  })

  it('keeps a Sales Rep in Sales whatever was stored', () => {
    const { mode, canSwitch, setMode } = useWorkspaceMode()
    setMode('marketing')
    useUserStore().$patch({ role: 'Sales Rep' })
    expect(canSwitch.value).toBe(false)
    expect(mode.value).toBe('sales')
  })

  it('starts Marketing on its overview, and leaves a browser last used in Sales there', () => {
    expect([startPathFor('Marketing'), startPathFor('Admin'), startPathFor('Sales Rep')]).toEqual(['/marketing', '/', '/'])
    expect(openingPathFor('Marketing')).toBe('/marketing')
    localStorage.setItem('workspace-mode', 'sales')
    expect(openingPathFor('Marketing')).toBe('/')
    localStorage.setItem('workspace-mode', 'marketing')
    expect(openingPathFor('Admin')).toBe('/')
  })

  it('lists Ad campaigns only in Marketing', () => {
    useUserStore().$patch({ role: 'Admin' })
    const paths = useNavMenu().menuList.value.flatMap(item => ('path' in item ? [item.path] : []))
    expect(paths).toContain('/crm/campaigns')
    expect(paths).not.toContain('/crm/ad-campaigns')
  })

  it('gives each role its own marketing menu and start page', () => {
    useWorkspaceMode().setMode('marketing')
    const paths = () => useNavMenu().menuList.value.flatMap(item => ('path' in item ? [item.path] : []))
    expect(paths()).toEqual(['/marketing', '/marketing/analytics', '/marketing/competitors', '/marketing/content', '/marketing/calendar', '/marketing/ads', '/crm/prospects', '/crm/campaigns'])
    expect(useNavMenu().homePath.value).toBe('/marketing')
    useUserStore().$patch({ role: 'Operation' })
    expect(paths().filter(path => String(path).startsWith('/marketing'))).toEqual(['/marketing/content', '/marketing/calendar'])
    expect(useNavMenu().homePath.value).toBe('/marketing/content')
  })

  it('adds up the badges of the pages behind one entry, in words', () => {
    useWorkspaceMode().setMode('marketing')
    useMarketingResultsStore().work = { scripts_to_approve: 2, failed_posts: 1, new_ideas: 3, ready_to_schedule: 4, posts_due: 2 } as MarketingWork
    const entry = (path: string) => useNavMenu().menuList.value.find(item => 'path' in item && item.path === path) as NavMenuItem
    const board = () => entry('/marketing/content')
    expect(board().badge).toBe(5)
    expect(board().tabs!.map(tab => [tab.path, tab.badge])).toEqual([['/marketing/content', 2], ['/marketing/ideas', 3], ['/marketing/case-studies', undefined]])
    // A failed post waits on To post, with the ones to go out now.
    expect(entry('/marketing/calendar').tabs!.map(tab => [tab.path, tab.badge])).toEqual([['/marketing/calendar', undefined], ['/marketing/to-post', 3], ['/marketing/scheduler', 4]])
    // Operation has no Ideas page, so its ideas don't count there either.
    useUserStore().$patch({ role: 'Operation' })
    expect(board().badge).toBe(2)
    expect(board().tabs).toHaveLength(1)
    useMarketingResultsStore().work = null
  })

  it('the "+" adds content in Marketing, and sends an idea to it from Sales', () => {
    const labels = () => useQuickAddMenu().items.value.map(item => item.label)
    expect(labels()).toEqual(['layout.quickAdd.logActivity', 'layout.quickAdd.addTask', 'layout.quickAdd.sendIdea'])
    useWorkspaceMode().setMode('marketing')
    expect(labels()).toEqual(['layout.quickAdd.addIdea', 'layout.quickAdd.addResults', 'layout.quickAdd.logActivity', 'layout.quickAdd.addTask'])
    useUserStore().$patch({ role: 'Operation' })
    expect(labels()).toEqual([])
  })
})
