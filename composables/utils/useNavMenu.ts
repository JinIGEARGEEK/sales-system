import { useI18n } from 'vue-i18n'
import type { WorkspaceMode } from './useWorkspaceMode'
import { AD_CAMPAIGN_ROLES, MARKETING_CONTENT_ROLES, MARKETING_ROLES, PROSPECT_ROLES, SALES_PIPELINE_ROLES, TASK_ASSIGNEE_ROLES, TASK_ROLES, TEAM_BOARD_ROLES } from '~/constants/roles'

// The app's navigation: one list, role-gated, shared by the desktop sidebar
// and phone drawer (layouts/default.vue) and the phone bottom bar
// (MobileBottomNav). Pick entries from `menuList` rather than keeping a
// second role list anywhere. Since 2026-12-30 there are two menus, one per
// workspace (useWorkspaceMode): Sales and Marketing.
export type NavSection = 'overview' | 'marketing' | 'sales' | 'records' | 'delivery' | 'admin' | 'help'
  | 'marketingHome' | 'research' | 'content' | 'ads' | 'customers'

export interface NavMenuItem {
  icon: string
  label: string
  path: string
  // Which nav section the item sits in (top-level entries only); the
  // divider after an item is derived from it in `menuList`.
  section?: NavSection
  // Set by `menuList`: the section heading shown above this entry.
  heading?: string
  // Set by `menuList`: draw a divider after this entry.
  separator?: boolean
  // How many things there wait for someone (Marketing mode); hidden at 0.
  badge?: number
  // `badge` in words, for screen readers and the tooltip.
  badgeLabel?: string
  // Omitted = every role can see it. Sections the backend actually restricts
  // (internal/routes/routes.go's RequireRoles) should set this to match.
  // Exception: the sales-pipeline items below (Leads/Deals/Tasks/Companies/
  // Contacts/Tags) are readable by any role at the route level, but exclude
  // Operation anyway; user-story.md §4 is explicit that the delivery team
  // is not a full user of this CRM (it keeps Projects current and works its
  // Tasks), so this is a deliberate nav-only UX match to
  // that stated scope, not a security boundary (the backend still allows
  // Operation's own read access to those resources; nothing here removes
  // that, it just isn't surfaced as a primary nav destination).
  roles?: Role[]
}

// A collapsible group of related nav items (currently just "Settings",
// Pipeline Config/Staff/API Keys), everything a plain MenuItem has except
// `path` (a group header toggles, it doesn't navigate anywhere itself),
// plus its own children and a stable `key` the collapsed/expanded state is
// persisted under (useCollapsedNavGroups). Derived via Omit rather than
// hand-repeating icon/label/separator/roles, so a future field added to
// MenuItem doesn't need a matching manual edit here to reach MenuGroup too.
export type NavMenuGroup = Omit<NavMenuItem, 'path'> & {
  key: string
  children: NavMenuItem[]
}

export type NavMenuEntry = NavMenuItem | NavMenuGroup

export const isNavMenuGroup = (entry: NavMenuEntry): entry is NavMenuGroup => 'children' in entry

export const useNavMenu = () => {
  const { t } = useI18n()
  const route = useRoute()
  const { hasRole } = useRole()
  const { mode } = useWorkspaceMode()
  const { work } = storeToRefs(useMarketingResultsStore())

  // Sections, top to bottom: the overviews (Dashboard, Reports, Overview
  // Pipeline, Team Board), Marketing's funnel (Potential Customers, then the Campaigns
  // that feed it; Ad campaigns is only in Marketing mode), Sales' daily work (Leads, Deals, Tasks), the
  // shared records (Companies, Contacts, Activities, Tags), delivery, admin.
  // Section starts are worked out from what the viewer can see, so hiding a
  // section's last item for a role never merges
  // two sections or leaves a double line. A section named after its stage in
  // the customer's journey (Find customers, Sell, Records, Deliver, Manage)
  // starts with that heading; the others (the overviews, the Guideline) with a
  // plain divider.
  const SECTION_HEADINGS: Partial<Record<NavSection, string>> = {
    marketing: 'layout.nav.sections.marketing',
    sales: 'layout.nav.sections.sales',
    records: 'layout.nav.sections.records',
    delivery: 'layout.nav.sections.delivery',
    admin: 'layout.nav.sections.admin',
    research: 'layout.nav.sections.research',
    content: 'layout.nav.sections.content',
    ads: 'layout.nav.sections.ads',
    customers: 'layout.nav.sections.customers',
  }

  // A count of what needs someone, worded for the tooltip.
  const waiting = (count: number, key: string) =>
    (count > 0 ? { badge: count, badgeLabel: t(`layout.nav.badges.${key}`, { count }) } : {})

  // Marketing mode: what happened, what others do, the content work itself,
  // the ads, then the CRM pages Marketing shares with Sales.
  const marketingItems = (): NavMenuEntry[] => [
    { section: 'marketingHome', icon: 'material-symbols:monitoring', label: t('layout.nav.marketingOverview'), path: '/marketing', roles: MARKETING_ROLES },
    { section: 'marketingHome', icon: 'material-symbols:account-tree-outline', label: t('layout.nav.marketingHowItWorks'), path: '/marketing/how-it-works', roles: MARKETING_ROLES },
    { section: 'research', icon: 'material-symbols:query-stats', label: t('layout.nav.marketingAnalytics'), path: '/marketing/analytics', roles: MARKETING_ROLES },
    { section: 'research', icon: 'material-symbols:visibility-outline', label: t('layout.nav.marketingCompetitors'), path: '/marketing/competitors', roles: MARKETING_ROLES },
    { section: 'research', icon: 'material-symbols:trending-up', label: t('layout.nav.marketingTrends'), path: '/marketing/trends', roles: MARKETING_ROLES },
    {
      section: 'content', icon: 'material-symbols:view-kanban-outline', label: t('layout.nav.marketingContent'), path: '/marketing/content', roles: MARKETING_CONTENT_ROLES,
      ...waiting((work.value?.scripts_to_approve ?? 0) + (work.value?.failed_posts ?? 0), 'content'),
    },
    {
      section: 'content', icon: 'material-symbols:lightbulb-outline', label: t('layout.nav.marketingIdeas'), path: '/marketing/ideas', roles: MARKETING_ROLES,
      ...waiting(work.value?.new_ideas ?? 0, 'ideas'),
    },
    { section: 'content', icon: 'material-symbols:format-quote-outline', label: t('layout.nav.marketingHooks'), path: '/marketing/hooks', roles: MARKETING_ROLES },
    { section: 'content', icon: 'material-symbols:calendar-month-outline', label: t('layout.nav.marketingCalendar'), path: '/marketing/calendar', roles: MARKETING_CONTENT_ROLES },
    {
      section: 'content', icon: 'material-symbols:schedule-send-outline', label: t('layout.nav.marketingScheduler'), path: '/marketing/scheduler', roles: MARKETING_ROLES,
      ...waiting(work.value?.ready_to_schedule ?? 0, 'scheduler'),
    },
    { section: 'ads', icon: 'material-symbols:campaign', label: t('layout.nav.marketingAds'), path: '/marketing/ads', roles: MARKETING_ROLES },
    { section: 'ads', icon: 'material-symbols:ads-click', label: t('layout.nav.adCampaigns'), path: '/crm/ad-campaigns', roles: AD_CAMPAIGN_ROLES },
    { section: 'customers', icon: 'material-symbols:contact-mail-outline', label: t('layout.nav.prospects'), path: '/crm/prospects', roles: MARKETING_ROLES },
    { section: 'customers', icon: 'material-symbols:campaign-outline', label: t('layout.nav.campaigns'), path: '/crm/campaigns', roles: MARKETING_ROLES },
  ]

  const menuList = computed<NavMenuEntry[]>(() => {
    const items: NavMenuEntry[] = mode.value === 'marketing' ? marketingItems() : [
      { section: 'overview', icon: 'material-symbols:monitoring', label: t('layout.nav.salesDashboard'), path: '/' },
      { section: 'overview', icon: 'material-symbols:bar-chart-outline', label: t('layout.nav.reports'), path: '/crm/reports', roles: ['Admin', 'Sales Manager'] },
      // Overview Pipeline (FR-CRM-123); Prospect, Lead and Deal lanes on one
      // board for the weekly review, so it sits with the other overviews.
      { section: 'overview', icon: 'material-symbols:view-kanban-outline', label: t('layout.nav.overviewPipeline'), path: '/crm/overview-pipeline', roles: SALES_PIPELINE_ROLES },
      // Team Board: standalone team work cards (no Lead/Deal behind them), for
      // every role including Operation, so it sits right under the pipeline.
      { section: 'overview', icon: 'material-symbols:dashboard-outline', label: t('layout.nav.teamBoard'), path: '/crm/team-board', roles: TEAM_BOARD_ROLES },
      // Prospects (§3.1a), the pre-Lead marketing funnel. Gated on its own
      // PROSPECT_ROLES rather than SALES_PIPELINE_ROLES (set-equal today, but
      // separate rules).
      { section: 'marketing', icon: 'material-symbols:contact-mail-outline', label: t('layout.nav.prospects'), path: '/crm/prospects', roles: PROSPECT_ROLES },
      { section: 'marketing', icon: 'material-symbols:campaign-outline', label: t('layout.nav.campaigns'), path: '/crm/campaigns', roles: TASK_ROLES },
      { section: 'sales', icon: 'material-symbols:person-search-outline', label: t('layout.nav.leads'), path: '/crm/leads', roles: SALES_PIPELINE_ROLES },
      { section: 'sales', icon: 'material-symbols:handshake-outline', label: t('layout.nav.deals'), path: '/crm/deals', roles: SALES_PIPELINE_ROLES },
      { section: 'sales', icon: 'material-symbols:checklist', label: t('layout.nav.tasks'), path: '/crm/tasks', roles: TASK_ASSIGNEE_ROLES },
      { section: 'records', icon: 'material-symbols:apartment-outline', label: t('layout.nav.companies'), path: '/crm/companies', roles: SALES_PIPELINE_ROLES },
      { section: 'records', icon: 'material-symbols:contacts-outline', label: t('layout.nav.contacts'), path: '/crm/contacts', roles: SALES_PIPELINE_ROLES },
      { section: 'records', icon: 'material-symbols:history-edu', label: t('layout.nav.activities'), path: '/crm/activities', roles: SALES_PIPELINE_ROLES },
      { section: 'records', icon: 'material-symbols:sell-outline', label: t('layout.nav.tags'), path: '/crm/tags', roles: SALES_PIPELINE_ROLES },
      { section: 'delivery', icon: 'material-symbols:engineering-outline', label: t('layout.nav.projects'), path: '/crm/projects' },
      {
        section: 'admin',
        key: 'settings',
        icon: 'material-symbols:settings-outline',
        label: t('layout.nav.settingsGroup'),
        roles: ['Admin'],
        children: [
          { icon: 'material-symbols:tune', label: t('layout.nav.pipelineConfig'), path: '/admin/pipeline-config' },
          { icon: 'material-symbols:group-outline', label: t('layout.nav.customers'), path: '/admin/users' },
          { icon: 'material-symbols:key-outline', label: t('layout.nav.apiKeys'), path: '/admin/api-keys' },
        ],
      },
      { section: 'admin', icon: 'material-symbols:manage-history', label: t('layout.nav.adminActivities'), path: '/admin/activity-log', roles: ['Admin'] },
      { section: 'admin', icon: 'material-symbols:delete-outline', label: t('layout.nav.trash'), path: '/admin/trash', roles: ['Admin', 'Sales Manager'] },
      { section: 'help', icon: 'material-symbols:menu-book-outline', label: t('layout.nav.guideline'), path: '/admin/guideline' },
    ]
    const visible = items
      .filter(item => !item.roles || hasRole(...item.roles))
      .map(item => (isNavMenuGroup(item) ? { ...item, children: item.children.filter(child => !child.roles || hasRole(...child.roles)) } : item))
    // Operation sees only Tasks in the Sales section: "Sell" would mislabel it,
    // so that section shows its heading only alongside Leads or Deals.
    const salesHasPipeline = visible.some(item => item.section === 'sales' && !isNavMenuGroup(item) && item.path !== '/crm/tasks')
    const headingOf = (section?: NavSection) => {
      if (!section || (section === 'sales' && !salesHasPipeline)) return undefined
      const key = SECTION_HEADINGS[section]
      return key ? t(key) : undefined
    }
    return visible.map((item, i) => {
      const prev = visible[i - 1]
      const next = visible[i + 1]
      const heading = (!prev || prev.section !== item.section) ? headingOf(item.section) : undefined
      // A divider ends a section unless the next one opens with its heading.
      const separator = !!next && next.section !== item.section && !headingOf(next.section)
      return { ...item, heading, separator }
    })
  })

  // `/`, `/marketing` and the change history only match themselves; anything else also
  // matches its sub-pages (a Lead's detail page keeps Leads active).
  const isActive = (path: string) => {
    if (path === '/admin/activity-log' || path === '/' || path === '/marketing') return route.path === path
    return route.path.startsWith(path)
  }

  // Where a workspace starts for this viewer: Operation has no marketing
  // overview, so its Marketing opens on the content board.
  const homeOf = (workspace: WorkspaceMode) =>
    (workspace === 'sales' ? '/' : hasRole(...MARKETING_ROLES) ? '/marketing' : '/marketing/content')
  const homePath = computed(() => homeOf(mode.value))

  return { menuList, isMenuGroup: isNavMenuGroup, isActive, homeOf, homePath }
}
