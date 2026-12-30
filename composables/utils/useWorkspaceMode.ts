import { MARKETING_CONTENT_ROLES } from '~/constants/roles'

// The app's two workspaces (2026-12-30): Sales (the CRM) and Marketing
// (/marketing/*, content, social results, research and ads). One app, one
// look; the mode only decides which nav useNavMenu shows. It follows the page
// being viewed, so a link or a notification always lands in the right menu; a
// page both menus list (Potential Customers, Campaigns) keeps the mode the
// viewer was in, which is remembered per browser.
export type WorkspaceMode = 'sales' | 'marketing'

const STORAGE_KEY = 'workspace-mode'

// Listed in both menus, or in neither (account pages): they don't switch.
const SHARED_PATHS = ['/crm/prospects', '/crm/campaigns', '/crm/reports/ad-performance', '/admin/guideline', '/account']

const isUnder = (path: string, base: string) => path === base || path.startsWith(`${base}/`)

// Only in the Marketing menu, though their paths predate it: everyone who can
// open them (AD_CAMPAIGN_ROLES) has Marketing mode.
const MARKETING_PATHS = ['/marketing', '/crm/ad-campaigns']

export const modeForPath = (path: string): WorkspaceMode | null => {
  if (MARKETING_PATHS.some(base => isUnder(path, base))) return 'marketing'
  return SHARED_PATHS.some(base => isUnder(path, base)) ? null : 'sales'
}

const storedMode = (): WorkspaceMode | null => {
  if (!import.meta.client) return null
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'marketing' || value === 'sales' ? value : null
  } catch {
    return null
  }
}
const readStoredMode = (): WorkspaceMode => storedMode() ?? 'sales'

// Where a role starts after signing in: Marketing on its own overview,
// everyone else on the Sales dashboard.
export const startPathFor = (role: Role) => (role === 'Marketing' ? '/marketing' : '/')
// The same when the app is opened at its bare address with a session still
// on, unless this browser was last used in Sales (a refresh there stays).
export const openingPathFor = (role: Role) => (storedMode() === 'sales' ? '/' : startPathFor(role))

export const useWorkspaceMode = () => {
  const { hasRole } = useRole()
  const stored = useState<WorkspaceMode>('workspace-mode', readStoredMode)

  // Sales Rep has no marketing pages, so no switch and never the other menu.
  const canSwitch = computed(() => hasRole(...MARKETING_CONTENT_ROLES))
  const mode = computed<WorkspaceMode>(() => (canSwitch.value ? stored.value : 'sales'))

  const setMode = (value: WorkspaceMode) => {
    if (stored.value === value) return
    stored.value = value
    try {
      localStorage.setItem(STORAGE_KEY, value)
    } catch {
      // Storage off or full: the mode still holds for this visit.
    }
  }
  const followPath = (path: string) => {
    const next = modeForPath(path)
    if (next) setMode(next)
  }

  return { mode, canSwitch, setMode, followPath }
}
