import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FilterToggle from '~/components/Crm/FilterToggle.vue'
import FiltersHiddenHint from '~/components/Crm/FiltersHiddenHint.vue'

const t = (key: string, params?: Record<string, unknown>, plural?: number) =>
  plural === undefined ? useNuxtApp().$i18n.t(key, params ?? {}) : useNuxtApp().$i18n.t(key, params ?? {}, plural)

describe('CrmFilterToggle', () => {
  it('while the bar is open: "Hide filters", expanded, no count badge', async () => {
    const toggle = await mountSuspended(FilterToggle, { props: { open: true, count: 3, controls: 'leads-filters' } })
    const button = toggle.find('[data-cy="filter-toggle"]')

    expect(button.text()).toBe(t('global.hideFilters'))
    expect(button.attributes('aria-expanded')).toBe('true')
    expect(button.attributes('aria-controls')).toBe('leads-filters')
    expect(toggle.find('[data-cy="filter-toggle-count"]').exists()).toBe(false)
  })

  it('while hidden: "Show filters", collapsed, and counts the filters still applied', async () => {
    const toggle = await mountSuspended(FilterToggle, { props: { open: false, count: 2 } })
    const button = toggle.find('[data-cy="filter-toggle"]')

    expect(button.attributes('aria-expanded')).toBe('false')
    expect(button.text()).toContain(t('global.showFilters'))
    expect(toggle.find('[data-cy="filter-toggle-count"]').text()).toBe('2')
  })

  it('shows no count badge when no filter applies', async () => {
    const toggle = await mountSuspended(FilterToggle, { props: { open: false } })
    expect(toggle.find('[data-cy="filter-toggle-count"]').exists()).toBe(false)
  })

  it('emits toggle on click', async () => {
    const toggle = await mountSuspended(FilterToggle, { props: { open: true } })
    await toggle.find('[data-cy="filter-toggle"]').trigger('click')
    expect(toggle.emitted('toggle')).toHaveLength(1)
  })
})

describe('CrmFiltersHiddenHint', () => {
  it('renders nothing while the bar is open, or when no filter applies', async () => {
    const open = await mountSuspended(FiltersHiddenHint, { props: { open: true, count: 2 } })
    const none = await mountSuspended(FiltersHiddenHint, { props: { open: false, count: 0 } })

    expect(open.find('[data-cy="filters-hidden-hint"]').exists()).toBe(false)
    expect(none.find('[data-cy="filters-hidden-hint"]').exists()).toBe(false)
  })

  it('says how many filters still apply, pluralised', async () => {
    const one = await mountSuspended(FiltersHiddenHint, { props: { open: false, count: 1 } })
    const two = await mountSuspended(FiltersHiddenHint, { props: { open: false, count: 2 } })

    expect(one.find('[data-cy="filters-hidden-hint"]').text()).toContain(t('global.filtersApplied', { count: 1 }, 1))
    expect(two.find('[data-cy="filters-hidden-hint"]').text()).toContain(t('global.filtersApplied', { count: 2 }, 2))
  })

  it('emits show and clear from its two links', async () => {
    const hint = await mountSuspended(FiltersHiddenHint, { props: { open: false, count: 2 } })
    const [show, clear] = hint.findAll('[data-cy="filters-hidden-hint"] button')

    expect(show!.text()).toBe(t('global.showFilters'))
    expect(clear!.text()).toBe(t('global.table.empty.clearFilters'))
    await show!.trigger('click')
    await clear!.trigger('click')
    expect(hint.emitted('show')).toHaveLength(1)
    expect(hint.emitted('clear')).toHaveLength(1)
  })
})
