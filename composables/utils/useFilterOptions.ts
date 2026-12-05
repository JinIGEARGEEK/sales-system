import { useI18n } from 'vue-i18n'
import { BUSINESS_UNIT_OPTIONS } from '~/constants/mockData'

// List/dashboard filter options with their catch-all rows in the UI
// language. The store getter (teamMembersStore.filterOptions) and the
// BUSINESS_UNIT_FILTER_OPTIONS constant can't call t(), so on the Thai UI
// they showed "All Team Members" / "All Business Units" in English.

export const useTeamMemberFilterOptions = () => {
  const { t } = useI18n()
  const teamMembersStore = useTeamMembersStore()
  return computed<Select[]>(() => teamMembersStore.filterOptions.map((option) => {
    if (option.value === 'all') return { ...option, label: t('global.allTeamMembers') }
    if (option.value === 'unassigned') return { ...option, label: t('global.unassigned') }
    return option
  }))
}

export const useBusinessUnitFilterOptions = () => {
  const { t } = useI18n()
  return computed<Select[]>(() => [
    { label: t('global.allBusinessUnits'), value: 'all' },
    ...BUSINESS_UNIT_OPTIONS,
  ])
}
