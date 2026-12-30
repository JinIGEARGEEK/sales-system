import { beforeEach, describe, expect, it, vi } from 'vitest'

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
    expect(paths()).toContain('/marketing/ads')
    expect(paths()).toContain('/crm/ad-campaigns')
    expect(useNavMenu().homePath.value).toBe('/marketing')
    useUserStore().$patch({ role: 'Operation' })
    expect(paths().filter(path => String(path).startsWith('/marketing'))).toEqual(['/marketing/content', '/marketing/calendar'])
    expect(useNavMenu().homePath.value).toBe('/marketing/content')
  })
})
