// Shared glass-panel look for filter bars across list pages (Leads/Deals/Companies/
// Contacts/Tags/Users/Activity Log/Dashboard): centralized so the 8 call sites can't
// drift out of sync the way the ad-hoc per-page classes did before.
// Border tint matches the sidebar nav item's active/focus blue glow
// (layouts/default.vue's `.sidebar-nav-link.is-active`/`:focus-visible` ring,
// rgba(96,165,250,...)) so glass panels read as part of the same visual system.
export const GLASS_PANEL_UI = { root: 'bg-white/65 backdrop-blur-2xl border border-[rgba(96,165,250,0.45)] ring-0 shadow-xl' }

// List-page search/filter bars (<CrmFilterBar>): the same glass, but a
// lighter shadow and tighter padding so the bar takes less room above the
// results it filters.
export const FILTER_PANEL_UI = {
  root: 'bg-white/65 backdrop-blur-2xl border border-[rgba(96,165,250,0.45)] ring-0 shadow-sm',
  body: 'p-2 sm:p-2.5',
}

// Fixed categorical color order for chart bars / stat-card icon chips that
// need to distinguish several same-shaped items (pipeline stages, lead
// sources, industries): validated together (light mode, all 6 checks pass)
// via the dataviz skill's validate_palette.js. Never cycle past this list; a
// 5th+ item should fall back to CHART_FALLBACK_COLOR rather than reusing a hue.
export const CHART_CATEGORICAL_COLORS = [
  { bar: 'bg-(--color-accent-green)', iconClass: 'text-(--color-accent-green)', iconBgClass: 'bg-(--color-accent-green)/25' },
  { bar: 'bg-(--color-info-toast)', iconClass: 'text-(--color-info-toast)', iconBgClass: 'bg-(--color-info-toast)/25' },
  { bar: 'bg-(--color-warning-hover)', iconClass: 'text-(--color-warning-hover)', iconBgClass: 'bg-(--color-warning-hover)/25' },
  { bar: 'bg-(--color-chart-violet)', iconClass: 'text-(--color-chart-violet)', iconBgClass: 'bg-(--color-chart-violet)/25' },
]
export const CHART_FALLBACK_COLOR = { bar: 'bg-(--color-gray)/50', iconClass: 'text-(--color-gray)', iconBgClass: 'bg-(--color-gray)/15' }

// Raw CSS-var equivalents of the palette above, for contexts that need a
// literal color value (e.g. inside `color-mix()`) rather than a Tailwind
// utility class; same order, so picking "index i" gives the same hue
// either way. See PipelineBoard.vue's custom-stage coloring.
export const CHART_CATEGORICAL_COLOR_VARS = [
  'var(--color-accent-green)',
  'var(--color-info-toast)',
  'var(--color-warning-hover)',
  'var(--color-chart-violet)',
]

// Overview Pipeline (FR-CRM-123) zones, in funnel order. Colors come from the
// validated categorical palette above so the three zones stay distinguishable
// side by side (violet = Marketing's Prospects, blue = Leads, green = Deals);
// icons match the sidebar nav; `path` is each entity's own board/list page
// (a record's detail page is `${path}/${id}`).
export const OVERVIEW_ZONES: Record<PipelineOverviewZoneKey, { color: string, icon: string, path: string }> = {
  prospect: { color: 'var(--color-chart-violet)', icon: 'material-symbols:contact-mail-outline', path: '/crm/prospects' },
  lead: { color: 'var(--color-info-toast)', icon: 'material-symbols:person-search-outline', path: '/crm/leads' },
  deal: { color: 'var(--color-accent-green)', icon: 'material-symbols:handshake-outline', path: '/crm/deals' },
}

// For a UTooltip carrying a sentence or two rather than a short label. Nuxt
// UI's default tooltip is a fixed-height (h-6), single-line, `truncate`d
// chip, so longer text gets cut off; this lets it wrap within a readable
// width instead.
export const MULTILINE_TOOLTIP_UI = {
  content: 'h-auto max-w-xs py-1.5 leading-relaxed',
  text: 'whitespace-normal overflow-visible',
}

// Uploads: the file picker's filter, the API's per-file cap (20 MB,
// utils.MaxUploadSize) and files per request (5, utils.MaxFilesPerUpload),
// checked client-side to skip a 413/422 round trip.
export const ACCEPTED_ATTACHMENT_TYPES = '.pdf,.png,.jpg,.jpeg,.doc,.docx,.xlsx,.xls,.csv'
export const MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024
export const MAX_FILES_PER_UPLOAD = 5
