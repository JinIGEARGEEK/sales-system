import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CampaignTargetChip from '~/components/Crm/CampaignTargetChip.vue'
import CampaignAudienceList from '~/components/Crm/CampaignAudienceList.vue'

const company = (id: number): CampaignTarget => ({ type: 'company', id, name: `Company ${id}` })

describe('CrmCampaignTargetChip', () => {
  it('names the person it removes and emits remove on click', async () => {
    const wrapper = await mountSuspended(CampaignTargetChip, { props: { target: company(1) } })
    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('Remove Company 1')
    await button.trigger('click')
    expect(wrapper.emitted('remove')).toHaveLength(1)
  })
})

describe('CrmCampaignAudienceList', () => {
  const targets = Array.from({ length: 65 }, (_, i) => company(i + 1))

  it('renders one page of 30 checkboxes and pages through the rest', async () => {
    const wrapper = await mountSuspended(CampaignAudienceList, { props: { targets, mode: 'auto', isChosen: () => true } })
    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(30)
    expect(wrapper.get('[data-cy="campaign-audience-pager"]').text()).toContain('1-30 of 65')

    await wrapper.get('[data-cy="campaign-audience-next"]').trigger('click')
    await wrapper.get('[data-cy="campaign-audience-next"]').trigger('click')
    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(5)
    expect(wrapper.text()).toContain('Company 61')
  })

  it('goes back to page 1 when the matches change', async () => {
    const wrapper = await mountSuspended(CampaignAudienceList, { props: { targets, mode: 'auto', isChosen: () => true } })
    await wrapper.get('[data-cy="campaign-audience-next"]').trigger('click')
    await wrapper.setProps({ targets: targets.slice(10) })
    expect(wrapper.text()).toContain('Company 11')
  })

  it('emits toggle with the target, and blocks unpicked names at the manual pick limit', async () => {
    const wrapper = await mountSuspended(CampaignAudienceList, {
      props: { targets: [company(1), company(2)], mode: 'manual', isChosen: (t: CampaignTarget) => t.id === 1, limitReached: true },
    })
    const [picked, unpicked] = wrapper.findAll('input[type="checkbox"]')
    expect((picked!.element as HTMLInputElement).checked).toBe(true)
    expect(unpicked!.attributes('disabled')).toBeDefined()
    await picked!.trigger('change')
    expect(wrapper.emitted('toggle')?.[0]).toEqual([company(1)])
    expect(wrapper.find('[data-cy="campaign-audience-pager"]').exists()).toBe(false)
  })
})
