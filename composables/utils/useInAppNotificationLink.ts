// Where an in-app notification (the top-bar bell) takes you, and its icon.
//
// Task reminders open the record's Tasks, mentions its Activity — the Deal
// page's own tab route, the Company page's `?tab=`; Contacts, Leads and
// Potential Customers show both on their single detail page. A reminder
// whose Task has no record falls back to the all-tasks list.
export const inAppNotificationPath = (notification: Pick<InAppNotification, 'kind' | 'related_type' | 'related_id'>): string => {
  const isTask = notification.kind !== 'mention'
  const id = notification.related_id
  switch (id ? notification.related_type : '') {
    case 'deal':
      return `/crm/deals/${id}/${isTask ? 'tasks' : 'activity'}`
    case 'company':
      return `/crm/companies/${id}?tab=${isTask ? 'tasks' : 'activity'}`
    case 'contact':
      return `/crm/contacts/${id}`
    case 'lead':
      return `/crm/leads/${id}`
    case 'prospect':
      return `/crm/prospects/${id}`
    default:
      return isTask ? '/crm/tasks' : '/crm/activities'
  }
}

export const inAppNotificationIcon = (kind: InAppNotificationKind): string => {
  switch (kind) {
    case 'task_due':
      return 'material-symbols:alarm-outline'
    case 'task_overdue':
      return 'material-symbols:assignment-late-outline'
    case 'mention':
      return 'material-symbols:alternate-email'
  }
}
