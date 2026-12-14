import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import HeaderActions from '~/components/Crm/HeaderActions.vue'

const ACTIONS: CrmHeaderAction[] = [
  { key: 'convert', label: 'Convert to Deal', primary: true, dataCy: 'convert' },
  { key: 'campaign', label: 'Add to campaign', overflow: true, dataCy: 'campaign' },
  { key: 'delete', label: 'Delete lead', overflow: true, color: 'error', dataCy: 'delete' },
]

// `overflow` actions (a record page's secondary ones) stay in ⋮ on desktop
// too; the rest render inline from md as before.
describe('CrmHeaderActions', () => {
  it('keeps overflow actions out of the inline row and puts a desktop ⋮ there', async () => {
    const header = await mountSuspended(HeaderActions, { props: { actions: ACTIONS } })
    const inline = header.find('.md\\:flex')
    expect(inline.find('[data-cy="convert"]').exists()).toBe(true)
    expect(inline.find('[data-cy="campaign"]').exists()).toBe(false)
    expect(inline.find('[data-cy="delete"]').exists()).toBe(false)
    expect(header.find('[data-cy="header-actions-more-desktop"]').exists()).toBe(true)
  })

  it('no desktop ⋮ when nothing overflows', async () => {
    const header = await mountSuspended(HeaderActions, { props: { actions: [ACTIONS[0]!, { key: 'x', label: 'Export' }] } })
    expect(header.find('[data-cy="header-actions-more-desktop"]').exists()).toBe(false)
  })
})
