# CLAUDE.md - Project Instructions for Claude Code

## Project Overview

This is the **I GEAR GEEK Sales System** — a Nuxt 4 SPA (a CRM covering leads, contacts, companies, deals, quotes, contracts, payments, projects, and tasks) built with **Nuxt UI 3**, **Tailwind CSS v4**, **Pinia**, **Vee-Validate**, and **i18n (EN/TH)**. It originated from the I GEAR GEEK frontend starter template; the structure below reflects how the project actually evolved, not the starter's original layout.

## Important: Read These First

- **Business/UX specs** — before implementing a feature or changing behavior, check `biz_spec/`: `feature-spec.md`, `user-story.md`, `api-system-spec.md`, `design-system.md`, and `ux-ui-guidelines/` (layout, filter, modal, table conventions). These are the source of truth for business rules and UX patterns, and won't be evident from the code alone.
- **Spec files** — before modifying any component or composable, check for a corresponding test in `tests/`, pattern `tests/<ComponentPath>/<ComponentName>.nuxt.spec.ts`. Coverage is currently sparse (most of the codebase has no spec yet), so absence of a test isn't a signal — but if one exists, read it first. Since `@nuxt/test-utils` 4 each spec file boots the real Nuxt app in a `beforeAll`, *after* the file's `vi.mock`/`mockNuxtImport` calls are registered — so a mock applies to Nuxt's own plugins and internals too, and the app doesn't exist yet while a `describe` body is collected (read `useNuxtApp()` inside a hook or test, not at `describe` level; see `tests/plugins/axios.nuxt.spec.ts`). Three consequences: (1) a `vi.mock('vue-i18n', ...)` must spread the real module — `vi.mock('vue-i18n', async importOriginal => ({ ...await importOriginal<typeof import('vue-i18n')>(), useI18n: () => ({ t: (key: string) => key }) }))` — or the `@nuxtjs/i18n` plugin loses `createI18n`, the app boots without `$i18n`/`$api`, and every `useNuxtApp().$api` is `undefined`; (2) to stub `$api`, prefer `vi.spyOn(useNuxtApp().$api, 'get'/'post'/...)` on the real, already-provided instance (see `tests/utils/useContractGate.nuxt.spec.ts`); (3) never replace `useNuxtApp` wholesale with `mockNuxtImport('useNuxtApp', () => () => ({ $api }))` — that breaks the app boot (`useRouter()` is `useNuxtApp().$router`) and `useToast()`. A store spec that wants a module-level `mockApi` object wraps the original instead: `mockNuxtImport('useNuxtApp', original => (...args: unknown[]) => new Proxy(original(...args), { get: (nuxtApp, key) => (key === '$api' ? mockApi : Reflect.get(nuxtApp, key)) }))` (see `tests/stores/deals.nuxt.spec.ts`). `mountSuspended` renders `vee-validate`-`<Field>`-wrapped inputs (`InputText`/`InputTextarea`/`InputSelect`/etc.) fine since `@nuxt/test-utils` 4 (it used to crash on Field's first, undefined-scope slot render), so don't `it.skip` such a test. End-to-end smoke tests live in `e2e/*.e2e.ts` (not `*.spec.ts`, so Vitest ignores them) and run against the production build with every `/api/v1/*` call answered by fixtures via `mockApi()` in `e2e/support.ts` — no backend or database needed; locate elements by their `data-cy` (Playwright's `getByTestId` is configured to use it). A failed e2e test is retried once (reported as flaky, not passed); `E2E_WORKERS=2` caps parallel browsers on a busy machine. Set `PLAYWRIGHT_CHROMIUM_PATH` to use an already-installed Chromium instead of `pnpm exec playwright install chromium`. Reusable test-data builders (`makeDeal`, `makeContract`, `makeQuote`, the paginated-envelope `apiResponse` helper) live in `tests/factories.ts` — import from there instead of re-declaring a local copy once a shape is used by a second spec file; a builder used by only one spec stays local to it.

## Tech Stack

- **Framework**: Nuxt 4 (`ssr: false`, SPA mode; no `app/` srcDir remap — top-level `components/`, `pages/`, `stores/`, etc. are the Nuxt convention here)
- **UI Library**: Nuxt UI 3 (built on Reka UI + Tailwind CSS v4)
- **State Management**: Pinia (stores in `stores/`)
- **Form Validation**: Vee-Validate with `<Field v-slot>` pattern
- **HTTP Client**: Axios (`plugins/axios.ts`, via `composables/utils/useAPI.ts`)
- **Error Tracking**: Sentry (`plugins/sentry.ts`, configured via `SENTRY_DSN`/`APP_ENV` runtime config)
- **Auth**: `middleware/auth.global.ts` route guard + `plugins/hydrate-auth.client.ts`
- **i18n**: `@nuxtjs/i18n` with Thai (default) and English locales
- **Icons**: Google Material Symbols via Iconify (`material-symbols:icon-name`)
- **Package Manager**: pnpm

## Project Structure

```
components/
├── Admin/                  # Admin/user-management components
├── Auth/                   # Login, change-password, auth-related components
├── Button/                 # ButtonPrimary, ButtonOutline
├── Container/              # ContainerTemplate
├── Crm/                    # Deal, lead, contact, company, quote, task components
├── Input/                  # Text, Password, Select, DatePicker, etc.
├── Table/                  # TableData, TablePagination, Card types
└── SwitchLang.vue
composables/
└── utils/                  # useAPI, useAuth, useNotify, useFormatter, useRole,
                             # useSubmitGuard, useDealMetrics, useCsvExport,
                             # usePdfExport, useServerListPage, useAwaitableEmit
                             # (+ useAwaitableSubmit), useDateOnly, useMoney,
                             # useDealReceivable, useDealWonHandoff, useLogActivity,
                             # and other domain/utility composables (flat, no subfolders)
stores/                     # Pinia stores — CRM domain: deals, quotes, contracts,
                             # payments, leads, contacts, companies, tasks, projects,
                             # activities, tags, auditLog, teamMembers, user, etc.
pages/
├── admin/                  # Users CRUD, pipeline-config, activity-log, trash, guideline
├── crm/                    # leads, deals, contacts, companies, tags, tasks,
                             # projects, reports
├── account/
├── login.vue
└── change-password.vue
layouts/                    # default, blank
middleware/                 # auth.global.ts
plugins/                    # axios, sentry, vee-validate, hydrate-auth.client
constants/                  # Mock data, table card types, ui constants
interfaces/                 # admin.d.ts, auth.d.ts, api.d.ts, crm.d.ts,
                             # reports.d.ts, tableData.d.ts, component.d.ts
locales/                    # i18n translations (en.ts, th.ts, admin/, crm/, global/, layout/)
biz_spec/                   # Business & UX source of truth — feature-spec, user-story,
                             # api-system-spec, design-system, ux-ui-guidelines/
assets/styles/               # global.css (design tokens), typography.css
app.vue                      # Root component (UApp wrapper)
app.config.ts                 # Nuxt UI theme config
nuxt.config.ts                 # Nuxt configuration
tests/                       # Test files (*.nuxt.spec.ts), mirroring source paths
                             # (tests/stores/, tests/utils/, tests/Crm/, tests/Input/),
                             # plus factories.ts (shared test-data builders) — currently
                             # sparse coverage
contracts/api-rules.json     # The API's generated rules contract (pnpm rules:sync;
                             # checked by tests/contracts/apiRules.nuxt.spec.ts)
e2e/                         # Playwright smoke tests (*.e2e.ts), API mocked via
                             # e2e/support.ts; run after `pnpm build`
```

## Key Conventions

### Components
- All form inputs wrap Nuxt UI components with Vee-Validate `<Field>` integration
- Props follow existing patterns: `v-model`, `label`, `placeholder`, `name`, `rules`
- Use `data-cy` attributes for test selectors
- Components are auto-imported by Nuxt from `components/`
- Dialogs (`UModal`/`USlideover`) take their heading via the `title`/`description` props, never a custom `#header` slot (that leaves the dialog without an accessible name). Deletes, unsaved-changes guards, empty states, mobile filter collapse, status colours and dates follow `biz_spec/design-system.md` §5.7 — read it before adding any of those to a page
- A modal that saves waits for its parent: `const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false))`, then `await submitAndClose(payload)` — Save spins until the parent's handler resolves, and the dialog stays open with the form intact if the handler returns `false`. Parent handlers toast their own error and `return false` — or `return submitFailure(err)` so the modal can mark the API's 422 `error.fields` on its own inputs (`useModalForm.showApiFieldErrors`); don't rethrow (`useSubmitGuard` would toast a second time). Pages map 422s onto their `<Form>` with `useApiFieldErrors` (the only field-error helper): it marks every API field the form renders (optional `fieldMap`/`messages`) and returns true only when all of them were shown, so a field with no input still gets a toast. The usual page catch is its wrapper `useApiFormErrors()` — `catch (err) { showFormErrors(err, setErrors, values) }` marks the fields and toasts the API message unless all were shown. See `biz_spec/design-system.md` §5.7 (API errors: field errors, the 403/404 redirect rule, duplicate 409, merge, user reassign)
- A list page's search/filter bar is `<CrmFilterBar>` (compact glass card; every `Input*` inside defaults to the 32px `sm` size through `useInputSize`, so search, selects and `CrmStatusPill` line up). A raw Nuxt UI control in the bar takes `size="sm"` itself. See `biz_spec/design-system.md` §5.4. A list page is built on `<CrmListPage page-key :title :description :actions :filter-count :can-access @clear-filters>` (slots `#header-leading`, `#tabs`, `#filters`, default content, `#bulk-bar`, `#modals`): it renders the header (`CrmHeaderActions`), and from a `#filters` slot the hideable bar (`useFilterBarVisibility(pageKey)`, `CrmFilterToggle`, `CrmFiltersHiddenHint`), so the page keeps only its data, columns, filters and handlers (§5.4 "List page scaffold"). In its table the record name column sets `to: row => ...` (a real `<NuxtLink>` on desktop, the tappable title on phones) and an owner column `emptyText` with `teamMembersStore.nameOrBlank()` in the row mapping
- Deal, Lead, Company, Contact and Potential Customer detail use `<CrmRecordDetailLayout>` (`#header`, `#summary` strip of `CrmSummaryItem`s, `#tabs`, main, `#rail` with `CrmNextStepCard` + `CrmRecentActivityCard` fed by `useRecordFollowUp`); empty optional groups fold into `<CrmMoreDetails :filled :fields>` (v-show, opens on a value or an error on one of `fields`). The Deal stepper's Won/Lost are its only close buttons, and Expected Close Date is required past the first two open stages (`useDealCloseDateRules`). See `biz_spec/design-system.md` §5.6.1
- Phone shell (below `md`, `biz_spec/design-system.md` §5.1 "Phone shell"): the topbar search becomes an icon + full-screen search (`CrmGlobalSearchMobile`; search logic lives in `useGlobalSearch`), `MobileBottomNav` picks its links from `useNavMenu()` (the sidebar's role-gated list, never a second role list) and its "+" from `useQuickAddMenu()`; a list page's header buttons go through `<CrmHeaderActions :actions :filters>` (inline from `md`, primary + ⋮ on phones); `TableData` phone rows are compact, placed by a column's `mobile` (`title`/`subtitle`/`chip`/`meta`/`hide`) and `to`, else by `mobileRowLayout()`
- A record detail form (Potential Customer, Lead, Deal, Company, Contact) ends in `<FormSaveBar :dirty>` inside its `<Form>`: Save sticks to the screen's bottom while the form is in view, and once `useUnsavedChangesGuard`'s reactive `dirty` is true it says so and offers Discard (re-hydrate from the saved record). Phone/email/LINE inputs get `<CrmContactAction kind :value>` in their `#label-suffix` (tel:/mailto:/LINE chat via `contactHref`). `line_id` exists on Prospect, Lead and Contact (optional on their update payloads — omitted = kept); conversions carry it over server-side
- Auto-imports: exported functions *and* constants from `composables/**` are auto-imported, with two `unimport` blind spots that fail only at runtime (`ReferenceError`, not a lint/type error): a name used as a computed key inside a destructuring pattern (`const { [SOME_CONST]: x, ...rest } = obj`) is treated as a local for the whole file, and a name followed by `/` (division) isn't detected. Restructure the code (see `pages/crm/deals/[id].vue`'s `won_handoff` strip) or import explicitly with a comment

### Icons
- Use **Material Symbols** format: `material-symbols:icon-name`
- Examples: `material-symbols:add`, `material-symbols:delete-outline`, `material-symbols:search`
- Reference: https://fonts.google.com/icons
- Nuxt UI's own built-in icons are remapped to Material Symbols in `app.config.ts` (`ui.icons`) and served locally (`nuxt.config.ts` `icon.provider: 'server'`) — if a Nuxt UI upgrade adds an icon key, map it there too

### Styling
- Design tokens are CSS custom properties in `assets/styles/global.css`
- Use the tokens through Tailwind v4's var shorthand: `text-(--color-gray)`, `bg-(--color-primary)`, `ring-(--color-card-border)` — not the older `bg-[var(--color-x)]` bracket spelling (`global.css`'s forced-contrast safety net matches the shorthand; see `biz_spec/design-system.md` §2.4)
- Typography: pages use plain Tailwind utilities (`text-xl font-medium` page titles; `font-medium` is the heaviest weight and draws Prompt Regular (400, `--font-weight-medium` in `global.css`'s `@theme` — Prompt has no weight between 400 and 500) — no `font-semibold`/`font-bold`/`font-black`, and `<b>`/`<strong>`/`<th>` are capped at it, `text-sm`, `text-xs text-(--color-gray)`) per the heading scale in `biz_spec/design-system.md` §3. `assets/styles/typography.css` also defines `.title-1`…`.title-6` and `.static-*` (`.static-body`, `.static-body-sm`, `.static-body-xs`, …) token classes, but they're used only inside a few low-level components (e.g. `Table/Card/*`) — don't reach for them on a page
- Light mode only: `nuxt.config.ts` sets `ui.colorMode: false`, so no `dark:` variants or theme toggle
- Tailwind CSS v4 (CSS-based config, no `tailwind.config.js`); custom utilities go in `assets/styles/global.css` via `@utility`, e.g. `scrollbar-hide` (hides a scrollable element's native scrollbar cross-browser while keeping it scrollable — use on chrome-like scroll containers like a nav panel or a horizontally-scrolling tab strip (a page's UTabs row is `<TabStrip>`, which adds its own edge arrows, wheel scrolling and keeps the active tab in view — don't hand-roll another `overflow-x-auto` wrapper), not on scrollable data like tables/lists where the scrollbar itself signals more content); for those use `scrollbar-thin` instead — a slim gray thumb on a transparent track, e.g. every Kanban board (Overview Pipeline, Deals/Potential Customers `PipelineBoard`) and its lanes. A Kanban board's sideways scroller also gets `scroll-edge-rounded` (rounds the edges that clip lanes mid-scroll; `--scroll-edge-radius` matches the lanes/zones) and `<CrmKanbanScrollCues>` (edge fade + arrow buttons), both driven by `useScrollCues(scroller)` — use those rather than another copy on a new board. `PipelineBoard` also auto-scrolls while a card is dragged near its left/right edge (`useDragEdgeScroll`), and a focused card answers the keyboard: arrows go to the next card/stage, Shift + arrows move it (the same `move` emit as a drop)

### State Management
- Pinia stores in `stores/` are auto-imported
- Use `storeToRefs()` for reactive destructuring
- Pattern: `const userStore = useUserStore()`

### API Calls
- Use `useMutateApi<T, D>(path)` for create/update/delete
- Use `useFetchApi<T, D>(url, config)` for read operations
- Axios instance available via `useNuxtApp().$api`
- Errors: read the `{ error: { code, message, fields, duplicate_of } }` envelope (`ApiErrorBody`) only through `useAPI.ts`'s `getApiErrorStatus`/`getApiErrorCode`/`getApiErrorFields`/`getApiErrorMessage`/`apiErrorHasFieldCode` — no `isAxiosError(err) ? err.response?.data?.error…` in callers; field-error codes become words via `apiFieldErrorMessage`. A GET's 403/404 redirects (home / `error.vue`), a mutation's never does (`shouldRedirectOnApiError`); a detail page's `fetchOne` sets `skipErrorRedirect: true`, renders `NotFoundState` and catches with `notifyLoadError`. Fire-and-forget calls use `.catch(notifyApiError)`. Uploaded files (`/uploads/<key>`: attachments, quote PDFs, signed contracts) need the Bearer token, so open them with `useOpenUpload()` — `{ openUpload, opening }`: fetches through `$api`, previews PDFs/images in-app (`CrmFilePreviewModal`, with Download/Open in new tab), downloads the rest; `opening` drives a spinner and ignores a second click, and a 404 resolves `'missing'` (the file is gone from storage — `CrmAttachmentList` flags it and offers Upload again). Image thumbnails use `useUploadBlob` (`CrmAttachmentThumb`) — never a plain `href`/`:to`/`<img src>`
- A store's `fetchOne`/`merge` come from `stores/helpers.ts` (`createFetchOneAction`, `createMergeAction`) like trash/bulk actions — spread them into `actions` rather than writing another copy
- Kanban lane heights (Deals/Potential Customers `PipelineBoard`, Overview Pipeline) come from `useLaneHeight(target)`: as tall as fits on screen, clamped to 360–575px, exposed as a `--lane-h` CSS variable (`md:h-(--lane-h)`). Pass a reactive target (template ref or getter over one), not a `querySelector`, so it re-measures when the board renders
- API rule mirrors ("change both together"): `tests/contracts/apiRules.nuxt.spec.ts` checks them against `contracts/api-rules.json`, the API's generated rules contract (`pnpm rules:sync` copies it from `../sales-system-api`; README §7): `VAT_PERCENT`, `MAX_ATTACHMENT_SIZE`/`MAX_FILES_PER_UPLOAD`, `CAMPAIGN_TYPES` (+ retired types' labels), `CAMPAIGN_MAX_TARGETS`/`CAMPAIGN_MAX_TARGETS_RANGE`, `QUOTE_STATUS_TRANSITIONS`/`isQuoteLocked`, `LEAD_DISQUALIFY_REASONS`, the `constants/roles.ts` lists, and `useLeadScoring.ts`'s parts/bands/defaults/field and event metadata. A failing assertion after a sync means a mirror is stale: fix the mirror, never the JSON
- Lead score (0–100 = Fit/Behavior/Intent/Recency part scores, each 0–100, weighted; bands Cold…Hot or A–D) is computed only server-side (`sales-system-api` `internal/scoring`); `composables/utils/useLeadScoring.ts` mirrors its field/event/band metadata and math for the guide page (`pages/crm/lead-scoring.vue`) — change both together. The model is `GET /leads/scoring-model` / `PUT /admin/lead-scoring-model` via `leadScoringCriteriaStore`; signals are `useLeadEventsStore`. A Lead's score shows as `<CrmLeadScoreChip :lead>` (band icon + name in its colour, the number after it; `hide-score`, `sales-ready-star`), built on `useLeadScoreBadge()`, which the Leads table's Score cell uses directly (`TableCardStatus` `badgeIcon`/`detail`/`hint`) — don't hand-build another score badge; the manual Sales Ready mark is `sales_ready`, not `classification`
- Lead statuses are Admin-configurable (`/admin/lead-stages`, Pipeline Config → Leads tab) like Deal/Prospect stages: read them from `useLeadStagesStore` (`activeOptions`, `optionsWith(current)` for a Lead's own select (keeps a since-deactivated status listed), `defaultStatus`, `qualifiedStageName`/`disqualifiedStageName`, `isQualifiedStage`/`isDisqualifiedStage`/`isParkedStage`, `meaningOf(name)`), never a literal `'Qualified'`/`'Disqualified'`; a status's flags become one meaning only through `leadStageMeaning()` (same file); pages call `ensureLoaded()` (the getters fall back to the seeded five until then). `LeadStatus` is a plain string. A one-click status change (Lead detail's `CrmLeadStatusStepper`, `CrmLeadStatusSelect`, the Deals board's Lead lanes, the Overview panel) goes through `useLeadStatusMove` (Disqualified asks a `disqualified_reason`, a parked status offers a revisit task); see `biz_spec/design-system.md` §5.6.1 "Lead detail"
- Custom fields (FR-CRM-081): Admin-defined per Deal/Company/Contact at `/admin/custom-fields` (`useCustomFieldsStore`, Pipeline Config's Custom Fields tab). A record form keeps `form.custom_fields` (`CustomFieldFormValues`, hydrated with `customFieldFormValues(record.custom_fields)`), renders `<CrmCustomFieldInputs :entity v-model :stored>` inside its grid (inputs named `custom_fields.<key>`), and sends `customFieldCreateValues()`/`customFieldChanges()` with the active definitions from `useCustomFields(entity)`. Explicit field-name lists passed to `useApiFieldErrors` add `useCustomFields(entity).fieldNames`
- Official company registry (DBD, Phase 1): a Company form's **Fetch from DBD** is `<CrmCompanyRegistryLookup :tax-id :form @apply @found>` in `CrmCompanyTaxFields`' `#tax-id-action` slot, right of the Tax ID (preview + per-field ticks for name/legal_name/business_category/address; never overwrites a typed value unticked; no postcode from DBD). `business_category` (หมวดธุรกิจ) is optional on `CompanyUpdatePayload` like `branch_code` — omitted = kept, and the detail page's `<CrmCompanyRegistryCard>` shows `Company.registry`. That snapshot is server-written only — never send it on a create/PUT; it's stored by `companiesStore.refreshRegistry` (patches `registry` in place so an open form keeps its edits), after a save via `useRegistrySnapshotOnSave()`. Failures are worded by `useCompanyRegistryError()` (`REGISTRY_NOT_FOUND`/`REGISTRY_UNAVAILABLE`). The API calls DBD server-side only (cached) — never call `openapi.dbd.go.th` from the browser
- Campaigns: types come from `CAMPAIGN_TYPES` (`composables/utils/useCampaignTargeting.ts`, mirrors `sales-system-api`'s `models.ValidCampaignTypes`; change both together, keys fit the API's `varchar(16)`), the per-target suggestion from `CAMPAIGN_DEFAULT_TYPE`, and a campaign run's size limit from `useCampaignMaxTargets()` (Admin-set `AppSettings.campaign_max_targets`, 1 to 5000, default `CAMPAIGN_MAX_TARGETS` 200; the wizard loads matches with `fetchUpTo`, 200 per request, up to it; the API 422s a bigger run). Retired types (`new_channel`) stay in `CampaignType` and the locale labels for older campaigns, but aren't offered. The wizard's audience (auto match minus left-out names, or manual picks) is `useCampaignAudience`, rendered as a paged checkbox list (`CrmCampaignAudienceList`, 30 per page) with manual picks as `CrmCampaignTargetChip`s. Don't render hundreds of chips/badges at once (it made that page janky): page the list, or show the first few with `useShowMore(items, limit)`
- Ad attribution (2026-12-05): Prospect/Lead/Deal carry `ad_campaign_id` + `utm_source`/`utm_medium`/`utm_campaign`/`utm_content`/`utm_term`/`click_id` (`AdAttributionFields`), optional on their `*UpdatePayload` like `custom_fields` (omitted = kept; the API auto-links a matching `utm_campaign` on every save), so `full*UpdatePayload()` leaves them out and only a form rendering `<CrmAdAttributionFields v-model>` sends `adAttributionPayload()` (hydrate with `adAttributionOf()`, `useAdAttribution.ts`). Ad campaigns + monthly spend + CSV spend import + the report are `useAdCampaignsStore` (`ensureLoaded()` for pickers, `skipErrorRedirect`) and `useAdSpendImport.ts`; the page, nav entry, writes and `/crm/reports/ad-performance` are `AD_CAMPAIGN_ROLES` (Admin, Sales Manager, Marketing), Sales Rep only reads for the pickers
- Assignee pickers offer `teamMembersStore.assigneeOptions` / `bulkReassignOptions` (Sales roles only, the API 422s on `assigned_to`); for a list/report filter (everyone) use `useTeamMemberFilterOptions()` / `useBusinessUnitFilterOptions()` (`useFilterOptions.ts`), which put the "All…"/"Unassigned" rows in the UI language, not the store's English `filterOptions` or `BUSINESS_UNIT_FILTER_OPTIONS` directly
- Dashboard (`pages/index.vue`): a figure appears once, an empty section is one line, and a figure that ignores some filters carries a `DashboardScopeTag` (via `DashboardSectionHeader`'s `scope`). "vs previous period" comes from `useDashboardDelta.ts`. Layout and rules: `biz_spec/design-system.md` §7 ("Dashboard layout")
- **Two writes per core record: `store.patch(id, changes)` for one- and few-field edits, `store.update(id, changes)` (full-record `PUT`) for full forms.** Since 2026-12-12 the API has partial `PATCH /leads|prospects|deals|companies|contacts/:id` (only the keys sent change; an explicit `null` clears a nullable field, a 422 on a required one; `custom_fields` merges by key; same 403/404/409/422, audits and side effects as `PUT`), and `PATCH /tasks/:id` became truly partial. **That API change must be deployed before this frontend** (the old API has no `PATCH` route for those five, so every `patch()` would 404/405). `patch()` takes an `XPatchPayload` (`interfaces/crm.d.ts`, `Partial<XUpdatePayload>`, so `null` only where the record's field is nullable) and merges the response into `items` like `update()`. Send only the changed keys: the Kanban follow-up close date (`{ expected_close_date }`), task reschedule (`{ due_date }`), Company quick edit (the fields that differ from the record), the FlowAccount import backfill, and the Deal detail form (the fields it renders; Company/Contact/Channel are left out, and it goes through `useWonDealGuard().patch` for the Won 409s). `update()` is still a full-record `PUT` that overwrites every mapped field, so a field `changes` omits gets zeroed out server-side (the 2026-09-15 Kanban-drag bug; full writeup in `biz_spec/design-system.md` §8): its `XUpdatePayload` makes the overwritten fields required (optional = kept when omitted), so a missing field is a compile error: Lead, Prospect, Deal, Company, Contact, Task, Tag, AppSettings, PipelineStage, ProspectStage, LeadStage, LeadScoringCriterion, and `OptionUpdatePayload` for the seven name + `is_active` option lists. The Lead/Prospect/Company/Contact detail forms render every field and stay on `update()`; Lead's Sales Ready toggle is `leadsStore.patch(id, { sales_ready })` (the Lead form follows the record only while it has no unsaved edits, so the toggle leaves them alone). Never widen an `XUpdatePayload` back to `Partial<...>` to silence an error: use `patch()`. The `full*UpdatePayload()` builders are gone (2026-12-12): don't rebuild a full payload to change one field. `custom_fields` on Deal/Company/Contact (`CustomFieldsUpdate`) and ad attribution stay optional on both writes (omitted = kept, sent = merge by key, `null` clears); only a form rendering `<CrmCustomFieldInputs>` sends `customFieldChanges()` (`useCustomFields.ts`; design-system §8). Real partial merges on other entities keep `Partial` and say so in a comment: `stores/contracts.ts`, `stores/payments.ts`, `stores/projects.ts`. Narrow endpoints stay for what they do: `stores/deals.ts`'s `updateStage()` (position/lost reason) and `reassign()`, `stores/leads.ts`/`stores/prospects.ts`'s `updateStatus()` (the Kanban drag-moves, and the Leads list's inline `CrmLeadStatusSelect`)

### Dates and money
- Local dates for inputs: `toDateInputValue()` (`useFormatter`) builds `YYYY-MM-DD` from local parts — never `toISOString().slice(0, 10)`, which is the UTC day (yesterday before 07:00 in Thailand)
- Date-only API fields (`Contract.end_date`, `CustomerProduct.renewal_date`) stay `'YYYY-MM-DD'` strings end to end (`useDateOnly.ts`: `toDateOnly`, `daysUntilDateOnly`, `countdownBadge`); never pass them through `new Date()` + a local-time formatter. `addDays`/`dateOnlyToLocalNoon` live there too
- Money: `currency()` from `useFormatter` ("฿1,234.00"), `roundSatang()`/`VAT_PERCENT` from `useMoney.ts`. Revenue (Deal value, forecast) is pre-VAT; what a customer owes is `dealReceivable()` — the latest Accepted Quote's taxable amount + VAT when it has priced items, else the Deal value — minus cash + WHT. Keep it identical to `sales-system-api`'s Outstanding Balance rule. Quote totals come only from `useQuoteTotals`/`quoteTotalsOf` (mirrors the API's `ComputeQuoteTotals` step for step, satang-rounded): an `incl_tax` quote with VAT on backs VAT out of its prices, never adds it again. Line amounts use `quoteLineTotal`; "the" Accepted quote is `latestAcceptedQuote` (by id, never list order). An Accepted or Rejected quote is read-only apart from its status (API 409); status selects offer only `allowedQuoteStatuses` (`useQuoteLifecycle`), and accepting while another quote is Accepted goes through `useSupersedeAcceptedQuotes().acceptAfterResolving` (reject the others first). Payment schedules split through `usePaymentSplit` (whole satang, the last row takes the remainder)
- Moving a Deal into Won from anywhere runs `useDealWonHandoff` (follow-up task + Create Project)
- Deals Kanban cues (`useDealPipelineInsights.ts`): lane value + weighted value go in `PipelineBoard`'s generic `#column-summary` slot (loaded cards only, "Totals of the N loaded" while a lane has more; `GET /deals` has no per-stage sums), cards use `CrmStageAgeChip` (the Overview Pipeline's days-in-stage/stale chip, also on Potential Customers' open cards), and moving an open Deal forward with no close date or no open task opens `CrmDealFollowUpModal` first (`dealFollowUpNeeds`; Save = `updateStage`, then `dealsStore.patch()` with just `expected_close_date`, then the task; Cancel moves nothing). See `biz_spec/design-system.md` §7's PipelineBoard row
- Deleting a Deal or moving it out of Won goes through `useWonDealGuard`'s `updateStage`/`update`/`remove` (the guarded `dealsStore` writes): a 409 `WON_DEAL_PROTECTED` is explained, a `REASON_REQUIRED` asks a manager for a reason and retries with `?reason=`. A `null` result means nothing happened — revert anything optimistic and skip the success toast. Moving a Won/Lost Deal to an open stage asks first (`CrmDealReopenConfirmModal`). Stage kinds come from `pipelineStagesStore.isWonStage`/`isLostStage`/`statusForStage` (by the row's flags), never a per-page helper or a literal stage name
- Quote lifecycle lives in `useQuoteLifecycle.ts`: status selects offer `quoteStatusOptionsFor(status)` (the API's allowed moves), `isQuoteLocked` disables an Accepted/Rejected quote's fields, and a failed quote save/delete goes to `useQuoteErrorNotifier()` (a 409 in words, with Reload when the saved copy differs) — don't check quote 409s by hand. Only Drafts can be deleted
- A Deal's value follows its Accepted quote server-side: while `value_quote_id` is set the value input is read-only (`CrmDealValueQuoteHint`), and after a quote enters or leaves Accepted call `useQuoteDealValueRefresh().afterQuoteStatusChange` — never PUT a new value from the client. Only single-deal responses carry `value_quote_number` (`lacksValueQuoteNumber`, `stores/deals.ts`)
- A Project becomes Completed only through Close job (`useProjectClosure` + `CrmCompleteProjectModal`: a required note and an optional evidence file → `POST /projects/:id/complete`; `PROJECT_CLOSE_ROLES`: Sales roles, Operation). Status selects never offer Completed (a plain PATCH to it is a 422)
- Roles: Operation (delivery team; the old Production role was merged into it on 2026-12-05 and the API moved those users) edits only a Project's status/reference (`PROJECT_FIELD_LIMITED_ROLES`) and is the only non-sales role a Task can go to (`TASK_ASSIGNEE_ROLES`: Tasks page, My day, `CrmTeamMemberSelect for-task`, `teamMembersStore.taskAssigneeOptions`). Deal/Lead/Prospect pickers keep `assigneeOptions` (Sales roles only, the API 422s otherwise). Anyone who can edit a record may hand it to anyone in the picker (no self-only narrowing); the API audits every owner change as `reassigned`. Catalog Products are managed by `PRODUCT_CATALOG_ROLES` (Admin, Sales Manager, Marketing). Role lists live in `constants/roles.ts`, mirroring the API's `models` role lists
- A Contract becomes Signed only by uploading the signed document (status selects use `contractEditableStatusOptions`); a Signed contract is locked (409 on any change)
- Payment saves report errors through `usePaymentSaveErrors` (422 `exceeds_receivable` turns Save into "Record anyway" → `allow_overpayment`); CSV downloads use `useDownloadCsvBlob` (its `onError` sees the parsed JSON error body), payments via `usePaymentsExport`

### Notifications
- Use `useNotify()` composable: `.success()`, `.error()`, `.info()`, `.warning()`
- Built on Nuxt UI's `useToast()`
- Wording: English is the record + past tense with no "successfully" and no trailing period ("Task added", "Deal deleted"); Thai ends in "สำเร็จ". Show a success toast only after the API call resolves
- The company doesn't use SMTP: anything alert-like must reach people in-app (the API's notification rules create Tasks and show in Recent Alerts; per-user alerts — task due/overdue, @mentions — go to the top-bar `NotificationBell` via `stores/notifications.ts` / `GET /notifications`). Treat email as an optional extra, never the only channel
- @mentions in notes: `CrmMentionTextarea` to write (plain `@First Last` text + `mentioned_user_ids` from `useMentions.mentionedIdsIn`), `CrmMentionText` to display

## Commands

```bash
pnpm install          # Install dependencies
pnpm dev              # Development server (http://localhost:3000)
pnpm build            # Production build
pnpm preview          # Preview production build
pnpm test             # Run unit tests (Vitest)
pnpm test:e2e         # E2E smoke tests (Playwright) — run `pnpm build` first
pnpm lint             # Lint code
pnpm typecheck        # Type-check (nuxi typecheck / vue-tsc) — also runs in CI
```

## Rules

- Always use `pnpm` as the package manager
- Do not add `tw-` prefix to Tailwind classes
- Do not use Quasar components — use Nuxt UI 3 equivalents
- Keep form validation using Vee-Validate `<Field>` pattern
- Use Material Symbols icons, not Lucide or other icon sets
- All new components should follow existing patterns in `components/`
- Read `biz_spec/` docs before implementing features or changing business behavior
- Read matching test files before modifying components/composables they cover
