// Shared role groupings referenced from more than one place: centralized so
// layouts/default.vue's nav filter and any other UI-only role gate (e.g.
// GlobalSearch) stay in sync instead of redeclaring the same list.
//
// Roles that engage with the sales pipeline entities (Leads/Deals/Tasks/
// Companies/Contacts/Tags) as a primary destination: user-story.md §4 is
// explicit that the delivery team (Operation; Production until it was merged
// into Operation on 2026-12-05) "is not a full user of this CRM" (it keeps
// Projects current and works its Tasks), so Operation is excluded here. Marketing joined on 2026-09-23 (full Sales Rep
// parity on Leads/Deals, FR-CRM-123, alongside the Overview Pipeline page),
// mirroring the backend's `salesPipelineRoles` gate. This started as UI-only (nav visibility,
// search results, dashboard widget visibility): the backend still allows
// Operation's own read access to these resources; nothing here removes
// that. It also happens to be the exact role list the backend's own
// `POST /attachments` and Project-create RBAC enforce (internal/routes/
// routes.go), so every canManageAttachments/canManageProjects computed
// across Lead/Company/Contact/Prospect/Deal/Project pages reuses it too,
// rather than each re-listing the same roles.
export const SALES_PIPELINE_ROLES: Role[] = ['Admin', 'Sales Rep', 'Sales Manager', 'Marketing']

// The other recurring role pairing in this codebase: bulk actions, exports,
// Reports, and Trash are all Admin/Sales Manager only (matches the backend's
// `bulkRoles` middleware group in internal/routes/routes.go). Previously
// re-declared as the same inline `hasRole('Admin', 'Sales Manager')` literal
// in ~16 separate call sites.
export const MANAGER_ROLES: Role[] = ['Admin', 'Sales Manager']

// The Prospect funnel's own role grouping (§3.1a): Marketing owns it
// day-to-day; Admin/Sales Manager get oversight visibility, and Sales Rep
// works Prospects ahead of the Lead hand-off the same way they work
// Leads/Deals. Matches the backend's RequireRoles(Admin, Marketing,
// Sales Manager, Sales Rep) gate on /prospects* in internal/routes/
// routes.go. Set-equal to TASK_ROLES below as of the Sales Rep addition:
// kept as its own named constant anyway since the two represent different
// concerns (Prospect access vs. Task access) that happened to converge, not
// the same rule; they're free to diverge again later.
export const PROSPECT_ROLES: Role[] = ['Admin', 'Marketing', 'Sales Manager', 'Sales Rep']

// Who uses the Tasks and Campaigns pages (backend's own `/tasks*` route group
// has no role restriction at all, internal/routes/routes.go). Used to be
// SALES_PIPELINE_ROLES plus Marketing; since Marketing joined that constant
// (2026-09-23) the two are set-equal, but it stays its own name since Task
// access and pipeline access are separate rules that may diverge again.
export const TASK_ROLES: Role[] = [...SALES_PIPELINE_ROLES]

// Roles an Admin can temporarily "use as" via the header's
// AdminRoleFocusSwitcher (stores/user.ts's focusRole/effectiveRole); every
// other role, i.e. all of them minus Admin itself.
export const FOCUSABLE_ROLES: Role[] = ['Sales Rep', 'Sales Manager', 'Marketing', 'Operation']

// Every role a user can have, in the order the Users form and filter list them.
export const USER_ROLES: Role[] = ['Admin', 'Sales Rep', 'Sales Manager', 'Marketing', 'Operation']

// Who may close a job (mark a Project Completed with a note and evidence,
// POST /projects/:id/complete): the Sales roles, so a team with no
// Operation users can close its own jobs, and Operation. Mirrors the
// API's route guard.
export const PROJECT_CLOSE_ROLES: Role[] = [...SALES_PIPELINE_ROLES, 'Operation']

// Operation (added 2026-12-05): the internal team that delivers a sold job.
// It keeps a Project's status/reference current and closes jobs
// (PROJECT_CLOSE_ROLES), and works Tasks: it can be assigned one, sees the
// Tasks page and its own My Day. The old Production role (Projects only, no
// Tasks) was merged into it the same day; the API moved those users over. It never owns a
// Deal/Lead/Prospect (the API 422s on assigned_to) and has no pipeline pages.
// Mirrors the API's models.ProjectFieldLimitedRoles/TaskAssigneeRoles.

// Who adds and edits catalog Products (2026-12-05; was Admin only): not
// Sales Rep or Operation. Mirrors the API's
// models.ProductCatalogRoles.
export const PRODUCT_CATALOG_ROLES: Role[] = ['Admin', 'Sales Manager', 'Marketing']

// Who edits only a Project's status/production_reference (the API rejects
// other fields from them).
export const PROJECT_FIELD_LIMITED_ROLES: Role[] = ['Operation']

// Who may be assigned a Task, and who uses the Tasks page and My Day:
// TASK_ROLES plus Operation. Campaigns stay on TASK_ROLES.
export const TASK_ASSIGNEE_ROLES: Role[] = [...TASK_ROLES, 'Operation']

// Team Board (standalone team work cards): every role reads and writes it,
// Operation included. A card is deleted by its creator or MANAGER_ROLES.
// Mirrors the API's team-board routes, which are open to any signed-in role.
export const TEAM_BOARD_ROLES: Role[] = [...TASK_ASSIGNEE_ROLES]

// Ad campaigns and their monthly spend (2026-12-05): who adds/edits/deletes
// them, records or imports spend, sees the Ad campaigns page and the Ad
// performance report. Sales Rep only reads the list (the Ad campaign picker
// on record forms). Mirrors the API's models.AdCampaignWriteRoles.
export const AD_CAMPAIGN_ROLES: Role[] = ['Admin', 'Sales Manager', 'Marketing']

// Marketing mode (2026-12-30, /marketing/*): who sees all of it (the
// overview, results, research, ads and the whole content board). Mirrors the
// API's models.MarketingRoles.
export const MARKETING_ROLES: Role[] = ['Admin', 'Sales Manager', 'Marketing']

// Who opens the content board and calendar: MARKETING_ROLES plus Operation,
// which makes the videos and graphics. Operation reads every card and works
// on its own ones (contentCardAccess, useContentWorkflow.ts). Mirrors the
// API's models.MarketingContentRoles.
export const MARKETING_CONTENT_ROLES: Role[] = [...MARKETING_ROLES, 'Operation']
