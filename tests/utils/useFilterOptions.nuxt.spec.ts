import { describe, it, expect, beforeAll, afterEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h } from 'vue'

// The catch-all rows of the team-member and business-unit filters used to be
// hard-coded English ("All Team Members") on the Thai UI.
describe('localized filter options', () => {
  let i18n: ReturnType<typeof useNuxtApp>['$i18n']
  let initialLocale: typeof i18n.locale.value
  beforeAll(() => {
    i18n = useNuxtApp().$i18n
    initialLocale = i18n.locale.value
  })
  afterEach(async () => {
    await i18n.setLocale(initialLocale)
  })

  const mountOptions = async () => {
    let team: ReturnType<typeof useTeamMemberFilterOptions> | undefined
    let units: ReturnType<typeof useBusinessUnitFilterOptions> | undefined
    await mountSuspended(defineComponent({
      setup () {
        team = useTeamMemberFilterOptions()
        units = useBusinessUnitFilterOptions()
        return () => h('div')
      },
    }))
    return { team: team!, units: units! }
  }

  it('labels the catch-alls in Thai and keeps the members', async () => {
    useTeamMembersStore().items = [{ id: 7, name: 'Somchai Dee' } as TeamMember]
    await i18n.setLocale('th')
    const { team, units } = await mountOptions()
    expect(team.value.slice(0, 3)).toEqual([
      { label: 'ทีมงานทั้งหมด', value: 'all' },
      { label: 'ยังไม่มีผู้รับผิดชอบ', value: 'unassigned' },
      { label: 'Somchai Dee', value: '7' },
    ])
    expect(units.value[0]).toEqual({ label: 'ทุกหน่วยธุรกิจ', value: 'all' })
  })

  it('follows a switch to English', async () => {
    await i18n.setLocale('en')
    const { team, units } = await mountOptions()
    expect(team.value[0]!.label).toBe('All Team Members')
    expect(units.value[0]!.label).toBe('All Business Units')
  })
})
