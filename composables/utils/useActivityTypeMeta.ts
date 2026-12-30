import { useI18n } from 'vue-i18n'

export const ACTIVITY_TYPE_ICONS: Record<ActivityType, string> = {
  call: 'material-symbols:call-outline',
  line: 'material-symbols:chat-outline',
  email: 'material-symbols:mail-outline',
  meeting: 'material-symbols:groups-outline',
  note: 'material-symbols:sticky-note-2-outline',
}

// Single source of truth for how an ActivityType renders (label, select
// options, and badge color) shared by AddActivityModal's "Type" picker and
// the /crm/activities list page's own type filter + table badge. Was two
// independent switch(ActivityType) statements (one per file) before this
// extraction, matching the narrower useDealStageColor/useQuoteStatusColor
// composables' role but also owning the label, since (unlike Deal stage or
// Quote status) ActivityType has no other localized-label source anywhere
// in the app.
export const useActivityTypeMeta = () => {
  const { t } = useI18n()

  const activityTypeLabel = (type: ActivityType) => {
    switch (type) {
      case 'call':
        return t('crm.components.addActivityModal.typeCall')
      case 'email':
        return t('crm.components.addActivityModal.typeEmail')
      case 'meeting':
        return t('crm.components.addActivityModal.typeMeeting')
      case 'line':
        return t('crm.components.addActivityModal.typeLine')
      case 'note':
        return t('crm.components.addActivityModal.typeNote')
    }
  }

  const activityTypeBadgeColor = (type: ActivityType): 'info' | 'warning' | 'success' | 'primary' | 'neutral' => {
    switch (type) {
      case 'call':
        return 'info'
      case 'email':
        return 'warning'
      case 'meeting':
        return 'success'
      case 'line':
        return 'primary'
      case 'note':
        return 'neutral'
    }
  }

  const activityTypeOptions = computed<Select[]>(() => [
    { label: activityTypeLabel('call'), value: 'call' },
    { label: activityTypeLabel('line'), value: 'line' },
    { label: activityTypeLabel('email'), value: 'email' },
    { label: activityTypeLabel('meeting'), value: 'meeting' },
    { label: activityTypeLabel('note'), value: 'note' },
  ])

  return { activityTypeLabel, activityTypeBadgeColor, activityTypeOptions }
}
