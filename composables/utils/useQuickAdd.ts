import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES, SALES_PIPELINE_ROLES, TASK_ROLES } from '~/constants/roles'

// The topbar Quick Add's modals (Log activity, Add task, Send idea to
// Marketing, and in Marketing mode Add content idea / Add post results;
// components/Crm/QuickAdd.vue, rendered once in the default layout), opened from anywhere: a list row's
// menu, the Deal header's buttons, or the topbar "+" itself. A `target`
// prefills the modal's Relates-to picker (still changeable); without one,
// QuickAdd prefills from the detail page the user is on (relatedTargetFromPath).
// The lists showing the record's activities/tasks read from the activities/
// tasks stores, which `add()` already updates, so nothing needs a refetch.
export type QuickAddKind = 'activity' | 'task' | 'idea' | 'content' | 'results'

export interface QuickAddTarget {
  type: ActivityRelatedType
  id: number
}

interface QuickAddRequest {
  kind: QuickAddKind
  target: QuickAddTarget | null
  // Log activity only: the type it starts on (a note otherwise).
  activityType: ActivityType | null
  // Distinguishes two identical requests in a row, so the watcher still fires.
  seq: number
}

// `/crm/deals/12`, `/crm/deals/12/tasks`, `/crm/companies/3` … → the record
// that page is about; anything else (lists, create pages) → null.
const DETAIL_PATH = /^\/crm\/(deals|companies|contacts|leads|prospects)\/(\d+)(?:\/|$)/
const SEGMENT_TYPE: Record<string, ActivityRelatedType> = {
  deals: 'deal',
  companies: 'company',
  contacts: 'contact',
  leads: 'lead',
  prospects: 'prospect',
}

export const relatedTargetFromPath = (path: string): QuickAddTarget | null => {
  const match = DETAIL_PATH.exec(path)
  if (!match) return null
  return { type: SEGMENT_TYPE[match[1]!]!, id: Number(match[2]) }
}

export const useQuickAdd = () => {
  const request = useState<QuickAddRequest | null>('quickAddRequest', () => null)

  const open = (kind: QuickAddKind, target?: QuickAddTarget | null, activityType?: ActivityType) => {
    request.value = { kind, target: target ?? null, activityType: activityType ?? null, seq: (request.value?.seq ?? 0) + 1 }
  }

  // Counts the ideas sent, so an open list of them refetches.
  const sentIdeas = useState('quickAddSentIdeas', () => 0)

  return {
    request,
    sentIdeas,
    openActivity: (target?: QuickAddTarget | null, type?: ActivityType) => open('activity', target, type),
    openTask: (target?: QuickAddTarget | null) => open('task', target),
    openIdea: (target?: QuickAddTarget | null) => open('idea', target),
    openContent: () => open('content'),
    openResults: () => open('results'),
  }
}

// The Quick Add menu's entries, gated like the pages they add to (Activities:
// SALES_PIPELINE_ROLES, Tasks: TASK_ROLES). Marketing mode puts its own work
// first (a content idea, a post's results); everywhere else an idea is sent
// to Marketing. Shared by the topbar "+" (CrmQuickAdd, which also binds the
// Shift+A / Shift+T / Shift+I shortcuts from `kbds`)
// and the phone bottom bar's centre "+" (MobileBottomNav); both just send a
// request that CrmQuickAdd answers by opening the modal.
export const useQuickAddMenu = () => {
  const { t } = useI18n()
  const { hasRole } = useRole()
  const { mode } = useWorkspaceMode()
  const { openActivity, openTask, openIdea, openContent, openResults } = useQuickAdd()

  const canLogActivity = computed(() => hasRole(...SALES_PIPELINE_ROLES))
  const canAddTask = computed(() => hasRole(...TASK_ROLES))
  // The API takes ideas from the same roles as activities.
  const canSendIdea = canLogActivity
  const canAddContent = computed(() => hasRole(...MARKETING_ROLES))
  const inMarketing = computed(() => mode.value === 'marketing' && canAddContent.value)

  const items = computed<DropdownMenuItem[]>(() => [
    ...(inMarketing.value
      ? [
          { label: t('layout.quickAdd.addIdea'), icon: 'material-symbols:lightbulb-outline', kbds: ['shift', 'i'], onSelect: () => openContent() },
          { label: t('layout.quickAdd.addResults'), icon: 'material-symbols:query-stats', onSelect: () => openResults() },
        ]
      : []),
    ...(canLogActivity.value
      ? [{ label: t('layout.quickAdd.logActivity'), icon: 'material-symbols:edit-note-outline', kbds: ['shift', 'a'], onSelect: () => openActivity() }]
      : []),
    ...(canAddTask.value
      ? [{ label: t('layout.quickAdd.addTask'), icon: 'material-symbols:task-alt', kbds: ['shift', 't'], onSelect: () => openTask() }]
      : []),
    ...(canSendIdea.value && !inMarketing.value
      ? [{ label: t('layout.quickAdd.sendIdea'), icon: 'material-symbols:lightbulb-outline', kbds: ['shift', 'i'], onSelect: () => openIdea() }]
      : []),
  ])

  return { items, canLogActivity, canAddTask, canSendIdea, canAddContent }
}
