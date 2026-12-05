<template>
  <div class="flex h-screen bg-linear-to-br from-(--color-app-shell-gradient-from) via-(--color-app-shell-gradient-via) to-(--color-app-shell-gradient-to)">
    <!-- The logo goes in the #title slot (not a custom #header) so it renders
    inside Reka's DialogTitle and the drawer has an accessible name
    ("CRM System, Navigation menu") instead of an unnamed dialog. -->
    <USlideover v-model:open="drawer" side="left" class="md:hidden" :ui="{ title: 'font-normal' }">
      <template #title>
        <NuxtLink to="/" class="flex items-center gap-2" @click="drawer = false">
          <UIcon name="material-symbols:hub-outline" class="size-5 text-yellow-400" />
          <span class="text-lg font-medium">CRM System</span>
        </NuxtLink>
        <span class="sr-only">, {{ t('layout.navigationMenu') }}</span>
      </template>
      <template #body>
        <nav class="flex flex-col gap-1 p-2">
          <template v-for="(menuItem, index) in menuList" :key="index">
            <p v-if="menuItem.heading" class="px-3 pb-0.5 text-[11px] tracking-wide text-(--color-gray) uppercase" :class="index > 0 ? 'pt-3' : 'pt-1'">
              {{ menuItem.heading }}
            </p>
            <template v-if="isMenuGroup(menuItem)">
              <button
                type="button"
                class="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-xs transition-colors hover:bg-(--color-light-gray-1)"
                :class="{ 'bg-(--color-primary-bg) text-(--color-primary)': isGroupChildActive(menuItem) }"
                :aria-expanded="isGroupExpanded(menuItem)"
                :aria-controls="`nav-group-${menuItem.key}`"
                @click="toggleGroup(menuItem.key)"
              >
                <UIcon :name="menuItem.icon" class="size-5" />
                <span class="min-w-0 flex-1 text-left">{{ menuItem.label }}</span>
                <UIcon
                  name="material-symbols:chevron-right"
                  class="size-4 shrink-0 transition-transform"
                  :class="{ 'rotate-90': isGroupExpanded(menuItem) }"
                />
              </button>
              <div v-if="isGroupExpanded(menuItem)" :id="`nav-group-${menuItem.key}`" class="flex flex-col gap-1 py-0.5 pl-4">
                <NuxtLink
                  v-for="child in menuItem.children"
                  :key="child.path"
                  :to="child.path"
                  class="flex items-center gap-3 rounded-lg px-3 py-2 text-xs transition-colors hover:bg-(--color-light-gray-1)"
                  :class="{ 'bg-(--color-primary-bg) text-(--color-primary)': isActive(child.path) }"
                  @click="drawer = false"
                >
                  <UIcon :name="child.icon" class="size-5 shrink-0" />
                  <span>{{ child.label }}</span>
                </NuxtLink>
              </div>
            </template>
            <NuxtLink
              v-else
              :to="menuItem.path"
              class="flex items-center gap-3 rounded-lg px-3 py-2 text-xs transition-colors hover:bg-(--color-light-gray-1)"
              :class="{ 'bg-(--color-primary-bg) text-(--color-primary)': isActive(menuItem.path) }"
              @click="drawer = false"
            >
              <UIcon :name="menuItem.icon" class="size-5" />
              <span>{{ menuItem.label }}</span>
            </NuxtLink>
            <USeparator v-if="menuItem.separator" class="my-1" />
          </template>
        </nav>
      </template>
      <template #footer>
        <div class="flex items-center justify-between px-2">
          <SwitchLang />
          <div class="flex items-center gap-1">
            <UButton
              v-for="action in footerActions"
              :key="action.icon"
              :icon="action.icon"
              variant="ghost"
              :color="action.danger ? 'error' : 'neutral'"
              size="xs"
              :aria-label="action.ariaLabel"
              @click="drawer = false; action.onClick()"
            />
          </div>
        </div>
      </template>
    </USlideover>

    <aside class="dark-surface relative hidden overflow-hidden border-r border-white/15 bg-(--color-sidebar-bg)/90 text-white backdrop-blur-2xl md:flex md:w-44 md:flex-col">
      <div class="pointer-events-none absolute inset-0 bg-linear-to-br from-white/10 via-transparent to-transparent" />

      <NuxtLink to="/" class="relative flex h-(--layout-header-height) items-center gap-2 px-4 border-b border-white/15">
        <UIcon name="material-symbols:hub-outline" class="size-6 text-yellow-400" />
        <span class="text-lg font-medium">CRM System</span>
      </NuxtLink>

      <div class="relative z-10 flex-1 overflow-y-auto p-1.5 scrollbar-hide">
        <nav class="flex flex-col gap-0.5">
          <template v-for="(menuItem, index) in menuList" :key="index">
            <p v-if="menuItem.heading" class="px-3 pb-0.5 text-[10px] tracking-wide text-white/50 uppercase" :class="index > 0 ? 'pt-2' : 'pt-1'">
              {{ menuItem.heading }}
            </p>
            <template v-if="isMenuGroup(menuItem)">
              <button
                type="button"
                class="nav-glow flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-xs text-white"
                :class="{ 'is-active font-medium': isGroupChildActive(menuItem) }"
                :aria-expanded="isGroupExpanded(menuItem)"
                :aria-controls="`nav-group-desktop-${menuItem.key}`"
                @click="toggleGroup(menuItem.key)"
              >
                <UIcon :name="menuItem.icon" class="size-5 shrink-0" />
                <span class="min-w-0 flex-1 truncate text-left">{{ menuItem.label }}</span>
                <UIcon
                  name="material-symbols:chevron-right"
                  class="size-4 shrink-0 transition-transform"
                  :class="{ 'rotate-90': isGroupExpanded(menuItem) }"
                />
              </button>
              <div v-if="isGroupExpanded(menuItem)" :id="`nav-group-desktop-${menuItem.key}`" class="flex flex-col gap-0.5 py-0.5 pl-4">
                <NuxtLink
                  v-for="child in menuItem.children"
                  :key="child.path"
                  :to="child.path"
                  class="nav-glow flex items-center gap-3 rounded-lg px-3 py-1.5 text-xs text-white"
                  :class="{ 'is-active font-medium': isActive(child.path) }"
                >
                  <UIcon :name="child.icon" class="size-5 shrink-0" />
                  <span class="truncate">{{ child.label }}</span>
                </NuxtLink>
              </div>
            </template>
            <NuxtLink
              v-else
              :to="menuItem.path"
              class="nav-glow flex items-center gap-3 rounded-lg px-3 py-1.5 text-xs text-white"
              :class="{ 'is-active font-medium': isActive(menuItem.path) }"
            >
              <UIcon :name="menuItem.icon" class="size-5 shrink-0" />
              <!-- Wraps to a second line rather than cutting off a longer
              label ("Potential Customers"). -->
              <span class="line-clamp-2 leading-tight">{{ menuItem.label }}</span>
            </NuxtLink>
            <USeparator v-if="menuItem.separator" class="my-0.5 opacity-10" />
          </template>
        </nav>
      </div>

      <div class="relative z-10 border-t border-white/10 p-2">
        <div class="flex items-center gap-2" :title="email">
          <UAvatar :text="userInitials" size="xs" />
          <div class="min-w-0 flex-1 truncate text-xs font-medium text-white">{{ userDisplayName }}</div>
        </div>
        <div class="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-white">
          <SwitchLang glass />
          <div class="flex items-center gap-1">
            <UButton
              v-for="action in footerActions"
              :key="action.icon"
              :icon="action.icon"
              variant="ghost"
              color="neutral"
              size="xs"
              :class="action.danger
                ? 'text-red-300/80 hover:bg-red-500/15 hover:text-red-300 hover:shadow-[0_0_10px_rgba(248,113,113,0.35)] focus-visible:bg-red-500/15 focus-visible:text-red-300'
                : 'text-white/70 hover:bg-white/10 hover:text-white'"
              :aria-label="action.ariaLabel"
              @click="action.onClick"
            />
          </div>
        </div>
      </div>
    </aside>

    <main ref="mainRef" class="flex-1 overflow-y-auto bg-(--color-content-bg)/60" :style="{ '--layout-banner-height': `${bannerHeight}px` }">
      <div ref="headerRef" class="dark-surface sticky top-0 z-10 flex h-(--layout-header-height) items-center justify-between gap-3 overflow-hidden border-b border-white/15 bg-(--color-sidebar-bg)/90 px-3 backdrop-blur-2xl md:gap-4 md:px-5">
        <div class="pointer-events-none absolute inset-0 bg-linear-to-br from-white/10 via-transparent to-transparent" />
        <!-- Mobile menu trigger: lives in-flow in this always-visible bar
             (rather than a fixed/floating button over the page content, which
             used to overlap whatever heading a page put at its own top-left,
             e.g. the Dashboard's title) so every page gets real top clearance
             on mobile instead of a button sitting on top of its content. -->
        <UButton
          icon="material-symbols:menu"
          variant="ghost"
          color="neutral"
          size="sm"
          class="relative shrink-0 text-white hover:bg-white/10 md:hidden"
          :aria-label="t('layout.openMenu')"
          @click="() => { drawer = true }"
        />
        <!-- Wider from lg/xl so the search reads as the bar's main control;
        it still shrinks first when the bar is crowded (min-w-0). -->
        <div class="relative w-full min-w-0 max-w-md lg:max-w-xl xl:max-w-2xl">
          <CrmGlobalSearch />
        </div>
        <div class="relative shrink-0">
          <CrmQuickAdd />
        </div>
        <div class="relative ml-auto flex shrink-0 items-center gap-3">
          <Transition
            enter-active-class="transition duration-200 ease-out"
            enter-from-class="opacity-0 translate-x-2"
            leave-active-class="transition duration-150 ease-in"
            leave-to-class="opacity-0 translate-x-2"
          >
            <!-- Hidden on mobile: the page's own on-page heading right below
                 already shows this same title, and there's no room to also
                 duplicate it in this narrower bar alongside the menu trigger
                 and search box. -->
            <p v-if="showTitleInHeader" class="hidden truncate text-sm font-medium text-white md:block">
              {{ currentPageTitle }}
            </p>
          </Transition>
          <NotificationBell />
          <AdminRoleFocusSwitcher v-if="isAdmin" />
        </div>
      </div>
      <div
        v-if="focusRole"
        ref="bannerRef"
        class="sticky top-(--layout-header-height) z-10 flex items-center justify-center gap-2 bg-amber-400/90 px-3 py-1 text-xs font-medium text-amber-950 backdrop-blur-sm"
        data-cy="role-focus-banner"
      >
        <UIcon name="material-symbols:switch-account-outline" class="size-3.5" />
        <span>{{ t('layout.roleFocus.banner', { role: roleLabel(focusRole) }) }}</span>
        <UButton
          size="xs"
          variant="link"
          color="neutral"
          class="p-0 font-medium text-amber-950 underline"
          @click="userStore.setFocusRole(null)"
        >
          {{ t('layout.roleFocus.exit') }}
        </UButton>
      </div>
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { AD_CAMPAIGN_ROLES, PROSPECT_ROLES, SALES_PIPELINE_ROLES, TASK_ASSIGNEE_ROLES, TASK_ROLES } from '~/constants/roles'

const { t } = useI18n()
const route = useRoute()
const drawer = ref(false)
const { logout } = useAuth()
const { hasRole, roleLabel } = useRole()
const userStore = useUserStore()
const { first_name, last_name, email, role, focusRole } = storeToRefs(userStore)
const isAdmin = computed(() => role.value === 'Admin')

const userDisplayName = computed(() => `${first_name.value} ${last_name.value}`.trim() || t('layout.user.defaultName'))
const userInitials = computed(() => `${first_name.value[0] || ''}${last_name.value[0] || ''}`.toUpperCase() || 'AD')

type NavSection = 'overview' | 'marketing' | 'sales' | 'records' | 'delivery' | 'admin' | 'help'

interface MenuItem {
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
type MenuGroup = Omit<MenuItem, 'path'> & {
  key: string
  children: MenuItem[]
}

type MenuEntry = MenuItem | MenuGroup

const isMenuGroup = (entry: MenuEntry): entry is MenuGroup => 'children' in entry

// Sections, top to bottom: the overviews (Dashboard, Reports, Overview
// Pipeline), Marketing's funnel (Potential Customers, then the Campaigns and
// Ad campaigns that feed it), Sales' daily work (Leads, Deals, Tasks), the
// shared records (Companies, Contacts, Activities, Tags), delivery, admin.
// Section starts are worked out from what the viewer can see, so hiding a
// section's last item for a role (Ad campaigns for a Sales Rep) never merges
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
}
const menuList = computed<MenuEntry[]>(() => {
  const items: MenuEntry[] = [
    { section: 'overview', icon: 'material-symbols:monitoring', label: t('layout.nav.salesDashboard'), path: '/' },
    { section: 'overview', icon: 'material-symbols:bar-chart-outline', label: t('layout.nav.reports'), path: '/crm/reports', roles: ['Admin', 'Sales Manager'] },
    // Overview Pipeline (FR-CRM-123); Prospect, Lead and Deal lanes on one
    // board for the weekly review, so it sits with the other overviews.
    { section: 'overview', icon: 'material-symbols:view-kanban-outline', label: t('layout.nav.overviewPipeline'), path: '/crm/overview-pipeline', roles: SALES_PIPELINE_ROLES },
    // Prospects (§3.1a), the pre-Lead marketing funnel. Gated on its own
    // PROSPECT_ROLES rather than SALES_PIPELINE_ROLES (set-equal today, but
    // separate rules).
    { section: 'marketing', icon: 'material-symbols:contact-mail-outline', label: t('layout.nav.prospects'), path: '/crm/prospects', roles: PROSPECT_ROLES },
    { section: 'marketing', icon: 'material-symbols:campaign-outline', label: t('layout.nav.campaigns'), path: '/crm/campaigns', roles: TASK_ROLES },
    { section: 'marketing', icon: 'material-symbols:ads-click', label: t('layout.nav.adCampaigns'), path: '/crm/ad-campaigns', roles: AD_CAMPAIGN_ROLES },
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
    .map(item => (isMenuGroup(item) ? { ...item, children: item.children.filter(child => !child.roles || hasRole(...child.roles)) } : item))
  // Operation sees only Tasks in the Sales section: "Sell" would mislabel it,
  // so that section shows its heading only alongside Leads or Deals.
  const salesHasPipeline = visible.some(item => item.section === 'sales' && !isMenuGroup(item) && item.path !== '/crm/tasks')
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

const { isCollapsed: isGroupCollapsed, toggle: toggleGroup } = useCollapsedNavGroups()
// A group whose currently-active route lives inside it always renders
// expanded, regardless of the persisted collapse flag; otherwise landing
// directly on e.g. /admin/api-keys (a fresh load, a bookmark) would show no
// nav item highlighted at all, with no visible indication of where you are.
const isGroupChildActive = (group: MenuGroup) => group.children.some(child => isActive(child.path))
const isGroupExpanded = (group: MenuGroup) => !isGroupCollapsed(group.key) || isGroupChildActive(group)

// No change-password button while the API only accepts Google sign-in.
const { load: loadSignInConfig, passwordLoginEnabled } = useSignInConfig()
onMounted(loadSignInConfig)
const footerActions = computed(() => [
  ...(passwordLoginEnabled.value
    ? [{ icon: 'material-symbols:lock-reset', ariaLabel: t('layout.changePassword'), onClick: () => { navigateTo('/account/change-password') }, danger: false }]
    : []),
  { icon: 'material-symbols:logout', ariaLabel: t('layout.logout'), onClick: logout, danger: true },
])

// Shows the current page's <h2> title in the header once it scrolls up
// behind the sticky search bar, so the page context isn't lost while scrolling.
const mainRef = ref<HTMLElement | null>(null)
const headerRef = ref<HTMLElement | null>(null)
const currentPageTitle = ref('')
const showTitleInHeader = ref(false)
let titleObserver: IntersectionObserver | null = null

// Measures the role-focus banner's real rendered height (it wraps to 2
// lines on narrow viewports) and exposes it as --layout-banner-height on
// <main>, so any page's own sticky elements (e.g. Dashboard/FilterBar) can
// add it to their sticky offset instead of assuming just the fixed header
// height; otherwise they'd float underneath/behind this banner instead of
// below it whenever an Admin has a role focus active.
const bannerRef = ref<HTMLElement | null>(null)
const bannerHeight = ref(0)
let bannerObserver: ResizeObserver | null = null

watch(bannerRef, (el) => {
  bannerObserver?.disconnect()
  bannerObserver = null
  if (!el) {
    bannerHeight.value = 0
    return
  }
  bannerObserver = new ResizeObserver(([entry]) => {
    bannerHeight.value = entry?.contentRect.height ?? el.offsetHeight
  })
  bannerObserver.observe(el)
}, { immediate: true })
onUnmounted(() => bannerObserver?.disconnect())

const observePageTitle = () => {
  titleObserver?.disconnect()
  showTitleInHeader.value = false

  nextTick(() => {
    const mainEl = mainRef.value
    const headerEl = headerRef.value
    const titleEl = mainEl?.querySelector('h2')
    if (!mainEl || !headerEl || !titleEl) {
      currentPageTitle.value = ''
      return
    }

    currentPageTitle.value = titleEl.textContent?.trim() ?? ''

    titleObserver = new IntersectionObserver(
      ([entry]) => { showTitleInHeader.value = !entry?.isIntersecting },
      { root: mainEl, rootMargin: `-${headerEl.offsetHeight}px 0px 0px 0px`, threshold: 0 },
    )
    titleObserver.observe(titleEl)
  })
}

onMounted(observePageTitle)
watch(() => route.fullPath, observePageTitle)
onUnmounted(() => titleObserver?.disconnect())

const isActive = (path: string) => {
  if (path === '/admin/activity-log' || path === '/') return route.path === path
  return route.path.startsWith(path)
}
</script>
