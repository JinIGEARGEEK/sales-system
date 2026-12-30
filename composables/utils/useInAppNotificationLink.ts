// Where an in-app notification (the top-bar bell) takes you, and its icon.
//
// Task reminders open the record's Tasks, mentions its Activity: the Deal
// page's own tab route, the Company page's `?tab=`; Contacts, Leads and
// Potential Customers show both on their single detail page. A reminder
// whose Task has no record falls back to the all-tasks list. Team Board
// notifications (a card assigned to you, an @mention on one) open the board
// with that card's dialog (`?card=<id>`, which the page removes again), and a
// content card assigned to you opens the content board the same way. An idea
// you sent in that went live opens on the content to share, a Lead handed to
// you (or still waiting for a first call, for its manager) on its page.
export const inAppNotificationPath = (notification: Pick<InAppNotification, 'kind' | 'related_type' | 'related_id'>): string => {
  const id = notification.related_id
  if (notification.kind === 'team_card_assigned' || notification.kind === 'team_card_mention') {
    return id ? `/crm/team-board?card=${id}` : '/crm/team-board'
  }
  if (notification.kind === 'content_card_assigned') {
    return id ? `/marketing/content?card=${id}` : '/marketing/content'
  }
  if (notification.kind === 'content_request_posted') {
    return id ? `/crm/shared-content?card=${id}` : '/crm/shared-content?tab=ideas'
  }
  if (notification.kind === 'lead_assigned' || notification.kind === 'lead_uncontacted') {
    return id ? `/crm/leads/${id}` : '/crm/leads'
  }
  const isTask = notification.kind !== 'mention'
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
    case 'team_card_mention':
      return 'material-symbols:alternate-email'
    case 'team_card_assigned':
    case 'content_card_assigned':
      return 'material-symbols:assignment-ind-outline'
    case 'content_request_posted':
      return 'material-symbols:lightbulb-outline'
    case 'lead_assigned':
      return 'material-symbols:person-search-outline'
    case 'lead_uncontacted':
      return 'material-symbols:hourglass-empty'
  }
}
