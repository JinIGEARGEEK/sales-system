import { describe, it, expect, beforeEach } from 'vitest'
import { h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ListPage from '~/components/Crm/ListPage.vue'

const t = (key: string) => useNuxtApp().$i18n.t(key)

const mountPage = (props: Record<string, unknown> = {}, slots: Record<string, () => unknown> = {}) =>
  mountSuspended(ListPage, {
    props: { pageKey: 'widgets', title: 'Widgets', ...props },
    slots: {
      default: () => h('div', { 'data-cy': 'content' }, 'table'),
      ...slots,
    },
  })

describe('CrmListPage', () => {
  beforeEach(() => localStorage.removeItem('filter-bars-hidden'))

  it('renders the title, description and header actions', async () => {
    const page = await mountPage(
      { description: 'What widgets are', actions: [{ key: 'add', label: 'Add widget', primary: true, dataCy: 'widgets-add' }] },
    )
    expect(page.find('h2').text()).toBe('Widgets')
    expect(page.find('[data-cy="widgets-description"]').text()).toBe('What widgets are')
    expect(page.find('[data-cy="widgets-add"]').exists()).toBe(true)
    expect(page.find('[data-cy="content"]').exists()).toBe(true)
  })

  it('has no filter toggle or bar without a #filters slot', async () => {
    const page = await mountPage()
    expect(page.find('[data-cy="filter-toggle"]').exists()).toBe(false)
    expect(page.find('#widgets-filter-bar').exists()).toBe(false)
  })

  it('renders tabs, filters, bulk bar and modals in order', async () => {
    const page = await mountPage({}, {
      'tabs': () => h('div', { 'data-cy': 'tabs' }),
      'filters': () => h('input', { 'data-cy': 'search' }),
      'bulk-bar': () => h('div', { 'data-cy': 'bulk' }),
      'modals': () => h('div', { 'data-cy': 'modal' }),
      'header-leading': () => h('div', { 'data-cy': 'view-switch' }),
    })
    const html = page.html()
    const order = ['view-switch', 'tabs', 'search', 'content', 'bulk', 'modal'].map(cy => html.indexOf(`data-cy="${cy}"`))
    expect(order.every(i => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(page.find('#widgets-filter-bar [data-cy="search"]').exists()).toBe(true)
  })

  it('hides the filter bar from the toggle, remembers it, and the hint clears filters', async () => {
    const page = await mountPage({ filterCount: 2 }, { filters: () => h('input', { 'data-cy': 'search' }) })
    const toggle = page.find('[data-cy="filter-toggle"]')
    expect(toggle.attributes('aria-controls')).toBe('widgets-filter-bar')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(page.find('[data-cy="filters-hidden-hint"]').exists()).toBe(false)

    await toggle.trigger('click')
    expect((page.find('#widgets-filter-bar').element as HTMLElement).style.display).toBe('none')
    expect(JSON.parse(localStorage.getItem('filter-bars-hidden') ?? '[]')).toContain('widgets')

    const hint = page.find('[data-cy="filters-hidden-hint"]')
    expect(hint.exists()).toBe(true)
    const clear = hint.findAll('button').find(b => b.text() === t('global.table.empty.clearFilters'))
    await clear!.trigger('click')
    expect(page.emitted('clearFilters')).toHaveLength(1)

    // A new visit starts hidden.
    const again = await mountPage({ filterCount: 0 }, { filters: () => h('input') })
    expect((again.find('#widgets-filter-bar').element as HTMLElement).style.display).toBe('none')
  })

  it('shows the access notice instead of the page when access is denied', async () => {
    const page = await mountPage({ canAccess: false })
    expect(page.find('h2').exists()).toBe(false)
    expect(page.find('[data-cy="content"]').exists()).toBe(false)
  })
})
