# API System Specification: I GEAR GEEK Sales CRM

**Companion document to:** `feature-spec.md` (business requirements), `user-story.md` (role acceptance criteria), `design-system.md` (frontend conventions)
**Purpose:** The contract for the backend API this frontend is built against. This frontend (`sales-system`) is now wired up to a real Go/Postgres backend (the sibling `sales-system-api` repo) for the resources marked 🟢 below; those Pinia stores make real `$api` calls (via `plugins/axios.ts` / `composables/utils/useAPI.ts`) instead of reading from `constants/mockData/`. A handful of narrower items are still mock-only or unbuilt; check each endpoint's status marker rather than assuming everything below is live. This document remains the contract the backend repo is kept in sync against as remaining resources get wired up.
**Audience:** Backend engineering team / AI coding agent implementing the API in another repository.
**Version:** 1.4 (adds `Deal.forecast_category`/`forecast_by_category`/`GET /dashboard/forecast-accuracy`, `Contact.is_primary`, Quote Templates §7.4a, and widens `GET /admin/settings` to salesPipelineRoles, backfills 2026-09-10/11 work not previously documented here)
**Date:** 2026-08-17 (see inline "Added"/"Updated" notes for anything past this date)

> **Status legend** (mirrors `feature-spec.md`'s legend, applied per endpoint):
> 🟢 **Built**: a real backend endpoint exists and the matching frontend Pinia store calls it (no more mock data for this resource).
> 🔜 **Planned**: supports a `feature-spec.md` requirement that isn't built in the frontend yet either. Check each endpoint's own marker below rather than assuming a whole resource is done or not: most of §§1–9 has moved to 🟢 since this legend was first written; only individually-marked 🔜 items (see `feature-spec.md`'s §9 gap summary for the current list) remain outstanding.

---

## บทบาทผู้ใช้และกรณีการใช้งาน (สรุปภาษาไทย)

> สรุปสั้น ๆ สำหรับทีม Backend ก่อนเข้าสู่รายละเอียดสัญญา API ด้านล่าง: ดูรายละเอียดเต็มที่ `feature-spec.md` และ `user-story.md`

### บทบาทผู้ใช้ (ใช้กำหนดสิทธิ์ระดับ API: ดูรายละเอียดที่ §1.7)

| บทบาท | สิทธิ์การเข้าถึง API โดยสรุป |
|---|---|
| **แอดมิน (Admin)** | เข้าถึงได้ทุก Resource รวมถึง Users, Tags และ (เมื่อสร้างแล้ว) Product Catalog / การตั้งค่า Pipeline |
| **เซลล์ / ผู้ดูแลลูกค้า (Sales Rep / Account Manager)** | CRUD เต็มรูปแบบบน Leads/Companies/Contacts/Deals/Activities/Tasks/Quotes/Payments ที่ตนรับผิดชอบหรือยังไม่มีผู้รับผิดชอบ อ่านข้อมูลของเพื่อนร่วมทีมได้ |
| **หัวหน้าทีมขาย (Sales Manager)** | เหมือนเซลล์ แต่เพิ่มสิทธิ์อ่านข้อมูลของทุกคนในทีมและทุก endpoint ใน `/reports/*` รวมถึงการโยกย้าย Deal |
| **ทีม Production (สิทธิ์จำกัด)** | เขียนได้เฉพาะ `status` และ `production_reference` ของ `Project` เท่านั้น (§8.3): ไม่มีสิทธิ์เข้าถึง Resource อื่นใดเลย |
| **ทีม Operation (สิทธิ์จำกัด)** | ทีมที่ส่งมอบงานที่ขายแล้ว แก้ไข `Project` ได้เฉพาะ `status`/`production_reference` เหมือน Production ปิดงานได้ (`POST /projects/:id/complete`) แนบไฟล์ได้เฉพาะ Project และรับมอบหมาย Task ได้ แต่เป็นผู้รับผิดชอบ Deal/Lead/Prospect ไม่ได้ |

### กรณีการใช้งานที่ผูกกับ Endpoint จริง (ตัวอย่าง)

- **เซลล์ปิด Deal สำเร็จ** → เรียก `PATCH /deals/:id/stage` ด้วย `{ stage: 'Won' }` → ฝั่ง frontend สร้างงานติดตาม (Task) อัตโนมัติผ่าน `POST /tasks` ทันที (ดู §7.6) โดยยังไม่ผูกกับ CustomerProduct เนื่องจาก Product Catalog ยังไม่ถูกสร้าง (§8.2)
- **เซลล์ดูงานติดตามทั้งหมดของตน** → เรียก `GET /tasks?status=pending` (ไม่ระบุ `related_type`/`related_id`) เพื่อรวมงานจากทุก Deal/Contact/Company ในหน้าเดียว (§7.6): endpoint เดียวกันนี้ยังขับเคลื่อนวิดเจ็ต "Upcoming Follow-ups" บน Dashboard (§9)
- **หัวหน้าทีมดูภาพรวมทีม** → เรียก `GET /dashboard/summary` พร้อม query filter ตามช่วงเวลา/Business Unit/Channel (§9) แทนที่จะดึงข้อมูลดิบทั้งหมดมาคำนวณฝั่ง frontend

---

## 1. Conventions

These apply to every endpoint below unless a section says otherwise.

### 1.1 Base URL & versioning

- Base URL comes from a single env var the frontend already reads: `API_URL` (see `nuxtApp.$config.public.API_URL` in `plugins/axios.ts`). No hardcoded host anywhere in the frontend.
- Prefix all routes with `/api/v1` (not yet reflected in the frontend's config value, but assumed by this spec so the backend can version breaking changes later without touching every consumer).
- JSON only. `Content-Type: application/json` for all requests except file uploads (§6), which use `multipart/form-data`.

### 1.2 Authentication

- Bearer JWT in the `Authorization` header: `Authorization: Bearer <access_token>`. The frontend already attaches this on every request via an axios interceptor (`plugins/axios.ts`) reading the token from `localStorage` (`useAuth` composable, `composables/utils/useAuth.ts`).
- The frontend's response interceptor already special-cases three status codes: the backend must return exactly these for the redirect logic in `plugins/axios.ts` to work:

| Status | Frontend behavior | When to return it |
|---|---|---|
| `401` | Redirects to `/login` | Missing/expired/invalid token |
| `403` | Redirects to `/` | Authenticated but not authorized for this resource/action |
| `404` | Redirects to `/error404` | Resource not found |

> **Forced password change is a special `403`.** Every route except `/auth/me`, `/auth/logout`, and `/auth/change-password` returns `403` with `error.code: "PASSWORD_CHANGE_REQUIRED"` for an account whose `must_change_password` is still `true` (§2.1): set whenever an Admin creates the account or resets its password (§2.2), cleared only by a successful `POST /auth/change-password`. The frontend's blanket "`403` → redirect to `/`" rule (row above) needs a carve-out for this code: otherwise the account bounces to `/`, which immediately 403s again on its own API calls. Check `error.code` in the axios response interceptor and route to a dedicated "set your password" page instead when it's `PASSWORD_CHANGE_REQUIRED`.

- No refresh-token flow exists in the frontend today. Recommend a long-lived access token (or add refresh in the API without requiring a frontend change for v1: `useAuth` would need a follow-up change to consume it).

#### Endpoints

| Method | Path | Auth | Status | Description |
|---|---|---|---|---|
| `POST` | `/auth/login` | none | 🟢 | Body: `{ email: string, password: string }` (frontend field names, see `pages/login.vue`). Returns `{ access_token: string, user: User }`. `403 PASSWORD_LOGIN_DISABLED` while password sign-in is off (the login page then drops the form and offers only Google). |
| `GET` | `/auth/google/config` | none | 🟢 | Returns `{ enabled: boolean, client_id: string, hosted_domain: string, password_login_enabled: boolean }`: `password_login_enabled` is false when the API only accepts Google (`PASSWORD_LOGIN_ENABLED`, off outside development): the login page shows no password form, the sidebar no change-password button, and the Users form no password field (`useSignInConfig`). Also whether "Sign in with Google" is on (`GOOGLE_CLIENT_ID` set), the OAuth client ID for Google Identity Services, and the allowed Workspace domain (`GOOGLE_HOSTED_DOMAIN`, default `igeargeek.com`). Added 2026-12-04. |
| `POST` | `/auth/google` | none | 🟢 | Body: `{ credential: string }` (the Google ID token). Verified server-side (signature against Google's keys, issuer, audience, expiry, verified email, `hd` domain). Signs in the existing, active user whose email matches (case-insensitive); never creates one. Returns `{ access_token, user }` like `/auth/login`, same rate limit. Errors: `403 GOOGLE_ACCOUNT_NOT_REGISTERED` (no such user, an Admin adds them in Users), `403 GOOGLE_DOMAIN_NOT_ALLOWED`, `403 GOOGLE_EMAIL_NOT_VERIFIED`, `401` (invalid token, inactive account), `503 GOOGLE_SIGNIN_DISABLED`. A user with `must_change_password` still gets the forced password change. Added 2026-12-04. |
| `POST` | `/auth/logout` | Bearer | 🟢 | Invalidates the token server-side if using a blocklist; frontend clears `localStorage` regardless (`useAuth().removeAccessToken()`). |
| `GET` | `/auth/me` | Bearer | 🟢 | Returns the current `User` (§2.1). Used to hydrate `stores/user.ts` on load instead of trusting client state alone. |
| `POST` | `/auth/change-password` | Bearer | 🟢 | Body: `{ current_password: string, new_password: string, confirm_password: string }`. Verifies `current_password`, requires `new_password === confirm_password` and at least 8 characters and different from the current password, then clears `must_change_password`. Returns the updated `User` plus `access_token`: a password change revokes every earlier token, including the one used for this call, so the frontend stores the new one (`useChangePasswordForm`, via `useAuth().setAccessToken`). This is the only way to satisfy a `PASSWORD_CHANGE_REQUIRED` block (see the note above the status table), so it stays reachable even while that block is active. |

### 1.3 Response envelope

Two shapes, matching the frontend's existing `ApiResponse<T>` type (`interfaces/api.d.ts`) and the plain single-record pattern it implies:

**List responses** (paginated):

```json
{
  "data": [ /* T[] */ ],
  "page": 1,
  "per_page": 20,
  "total": 134,
  "total_page": 7,
  "next": 2,
  "prev": null
}
```

`next`/`prev` are `null` when there is no next/previous page (not omitted: the frontend's `TableData`/`TablePagination` components check for presence, not truthiness-only nullability edge cases).

**Single-record responses** (get one / create / update):

```json
{ "data": { /* T */ } }
```

**Delete**: `204 No Content`, empty body.

### 1.4 Pagination & filtering query params

All list endpoints accept:

| Param | Type | Default | Notes |
|---|---|---|---|
| `page` | number | `1` | 1-indexed, matches `TableData`'s `v-model:page` |
| `per_page` | number | `20` | Matches `useTablePagination` composable's default page size |
| `search` | string | - | Free-text match; each resource section below lists which fields it searches |
| `sort` | string | resource-specific | e.g. `sort=-created_at` (leading `-` = descending) |

Resource-specific filter params (status, stage, date range, etc.) are listed per section.

### 1.5 Error response shape

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable summary",
    "fields": { "email": ["Email already in use"] }
  }
}
```

`fields` is present only for `422` validation errors and keys by the same field names used in request bodies (snake_case, matching the TS interfaces below) so the frontend's Vee-Validate error display (`components/Input/FormField.vue`) can map them directly onto the right input.

### 1.6 Field & entity conventions

Every resource shares these unless noted:

- **`id`**: number, server-generated, auto-increment or equivalent. The frontend never generates IDs client-side for real records (mock stores use a local `nextId()` helper purely as a stand-in; see `stores/helpers.ts`: real IDs always come from the API).
- **Timestamps**: ISO 8601 strings in transit (`2026-08-14T09:30:00Z`); the frontend parses them to `Date` at the store boundary. Every entity has `created_at`; most have `updated_at`.
- **Soft delete + audit trail**: the base `User` shape (`interfaces/auth.d.ts`) already models `created_at/updated_at/deleted_at` + `created_by/updated_by/deleted_by` (user IDs). Apply the same pattern to every resource below: "delete" on Lead/Deal/Company/Contact sets `deleted_at`/`deleted_by` (recoverable via `/trash` + `/:id/restore`); Tag/Product instead flip their own `status` field inactive/archived, either way, never a hard row delete, so history and audit-log (§9) stay intact.
- **Enums**: transmitted as their literal string values (e.g. `"Qualified"`, not an integer code); see each resource's TypeScript type for the exact allowed values, taken verbatim from `interfaces/crm.d.ts`.

### 1.7 Roles & authorization

> **2026-12-05: Production merged into Operation.** The Production role is retired: Operation does everything it did (a Project's `status`/`production_reference`, closing jobs) plus Tasks and Project attachments. Existing Production users were moved to Operation on startup; the role can no longer be given (`422`). Older text below that says "Production" now means Operation.

Per `feature-spec.md` §2.2 / `user-story.md`. `FR-CRM-080` (RBAC enforcement) is 🟢 **Built**: enforced server-side via `RequireRoles` route middleware; the frontend mirrors it via `useRole()`/`hasRole()` only to hide actions the backend would reject (e.g. `canExport`/`canViewOwnerHistory` checks scattered across `pages/crm/**`), never as the actual security boundary: UI-only hiding alone would still be insufficient (`NFR-001`).

| Role | Summary |
|---|---|
| **Admin** | Full access to every resource, including Users, Tags, and (once built) Product Catalog / pipeline config |
| **Sales Rep / Account Manager** | Full CRUD on Leads/Companies/Contacts/Deals/Activities/Tasks/Quotes/Payments they're assigned to or that are unassigned; read access to teammates' records. **Updated 2026-09-08**: also has non-bulk CRUD on `/prospects*` (create/read/update/delete/convert, same as Marketing) and `/reports/prospect-source-conversion`; works Prospects ahead of the Lead hand-off, the same way they work Leads; bulk/trash/restore on Prospects stay Admin/Sales-Manager-only. |
| **Sales Manager** | Same as Sales Rep, plus read access to all reps' data and all `/reports/*` endpoints, plus deal/lead reassignment, bulk actions (reassign/tag/archive) on Deals and Leads, and trash/restore on Deals, Leads, Companies, and Contacts. Also has access to `/prospects*` for oversight, alongside Marketing and (as of 2026-09-08) Sales Rep. |
| **Marketing** | Added 2026-09-01 for the Prospect funnel (§3a): full CRUD on `/prospects*` (bulk/trash/restore stay Admin/Sales-Manager-only, same restriction as Leads), plus whatever Company/Contact access those records need (reuses the existing `/companies`/`/contacts` endpoints, no Marketing-specific restriction there). No access to Leads/Deals/Quotes/Contracts/Payments: a Prospect converting to a Lead is where Marketing's involvement ends. Not part of the original spec's role table; see `feature-spec.md`'s Prospect Management section **Updated 2026-09-23 (FR-CRM-123): Marketing now has full Sales Rep parity on Leads/Deals** (and everything nested under a Deal, Quotes, Payments, Contracts, attachments, project create, the Sales-Rep slice of `/audit-log`), via the shared `salesPipelineRoles` gate. The earlier "no access to Leads/Deals" rule no longer applies. Bulk/trash/restore/export and the `/reports` group stay Admin/Sales Manager only, the same line Sales Rep sits behind. Production is now the only role those gates keep out. |
| **Production (limited)** | Write access to *only* `status` and `production_reference` on `Project` records (§8.3): no access to any other resource |
| **Ownership hand-off (2026-12-05)** | Whoever may write a Deal/Lead/Prospect/Task (`CanWrite` on its current owner) may set `assigned_to` to any valid owner or clear it, on create or update, and campaign tasks may go to any active sales user; before, only Admin/Sales Manager could assign to someone else (`403`). Every owner change writes a `reassigned` audit row (`before`/`after.assigned_to`), including a record created for someone other than its creator; a campaign run's audit row carries `assigned_to`. Bulk reassign routes keep their gates. |
| **Operation (limited)** | **Added 2026-12-05.** The internal team that delivers a sold job. Same Project rights as Production (`status`/`production_reference` only, `models.ProjectFieldLimitedRoles`), may close a job (`POST /projects/:id/complete`) and attach files to a Project only (`POST /attachments` with any other `related_type` is `403`). Unlike Production it may be a Task's `assigned_to` (`models.TaskAssigneeRoles`) and uses the Tasks routes. No `salesPipelineRoles` route, and never an `assigned_to` on a Deal/Lead/Prospect (`422`). |

Suggested enforcement: role on the JWT claims, checked server-side per route, not by trusting a client-sent role header.

---

## 2. Auth & Users

### 2.1 `User` (base) / `AdminUser` (staff account)

Mirrors `interfaces/auth.d.ts` + `interfaces/admin.d.ts`:

```ts
interface User {
  id: number
  first_name: string
  last_name: string
  tel: string
  email: string   // login identifier; must be unique and on the @igeargeek.com domain
  accepted_consent_id: number | null
  is_active: boolean
  must_change_password: boolean   // true until the holder sets their own password via POST /auth/change-password
  latest_login: string | null   // ISO 8601
  created_at: string | null
  updated_at: string | null
  deleted_at: string | null
  created_by: number
  updated_by: number
  deleted_by: number
}

interface AdminUser extends User {
  role: 'Admin' | 'Editor' | 'Viewer'
}
```

> Note: `feature-spec.md` §2.2 names three business roles (Admin, Sales Rep, Sales Manager) but the built `AdminUser.role` enum today is `Admin | Editor | Viewer` (from `pages/admin/users/`'s `ROLE_OPTIONS`). Reconcile this naming mismatch with the product owner before the backend hard-codes an enum; this spec keeps the enum as currently implemented, but flags it as unresolved.

### 2.2 Endpoints

| Method | Path | Auth | Status | Description |
|---|---|---|---|---|
| `GET` | `/users` | Admin | 🟢 | List staff accounts. Filters: `role`, `status` (`active`/`inactive` derived from `is_active`), `search` (name/email). Backs `pages/admin/users/index.vue`. |
| `POST` | `/users` | Admin | 🟢 | Create a staff account. Body per `AdminUserForm` fields: `first_name, last_name, email, tel, role, status, notes` (and optionally `password`, a random one is generated if omitted). `email` doubles as the login identifier and must be a valid address on the company domain (`@igeargeek.com`): enforced server-side, not just a frontend hint. `must_change_password` is always set `true` on the created row (not a client-settable field) so every new account is forced through `POST /auth/change-password` on first use. |
| `GET` | `/users/:id` | Admin | 🟢 | Single staff record: `pages/admin/users/[id].vue`. |
| `PUT` | `/users/:id` | Admin | 🟢 | Full update. `email` is required and re-validated against the same `@igeargeek.com` rule as create. Supplying a non-empty `password` resets it and re-sets `must_change_password: true`, same as a fresh create. |
| `DELETE` | `/users/:id` | Admin | 🟢 | Soft-delete (deactivate), not a hard delete; see §1.6. |
| `PATCH` | `/users/bulk-activate` | Admin | 🟢 **added 2026-09-17** | Body: `{ids: number[]}`. Sets `is_active: true` for every listed staff account in one transaction, writing a `bulk_activated` audit-log entry per row. Backs the Staff list's multi-select bulk toolbar (`components/Admin/UserBulkActionBar.vue`). |
| `PATCH` | `/users/bulk-deactivate` | Admin | 🟢 **added 2026-09-17** | Body: `{ids: number[]}`. Sets `is_active: false` for every listed staff account in one transaction (same field flip as `DELETE /users/:id`, without the soft-delete) writing a `bulk_deactivated` audit-log entry per row. Unlike Deal/Lead/Prospect's `bulk-*` endpoints, this isn't gated by the separate Admin-or-Sales-Manager `bulkRoles` group; it's just another route in the already Admin-only `/users` group, so `UserHandler.bulkSetActive` skips the per-row `CanWrite` check those other handlers keep as defense-in-depth. |
| `GET` | `/team-members` | any authenticated | 🟢 | Lightweight `{ id, name, email }[]` list (`TeamMember` in `interfaces/crm.d.ts`) for assignee dropdowns (`CrmTeamMemberSelect`); do not require Admin role for this one, every Sales role needs it to assign Leads/Deals/Tasks. |

---

## 3. Leads

`interfaces/crm.d.ts` → `Lead`:

```ts
type LeadStatus = string // the name of an active LeadStage (Admin-configurable, §8.8 `/admin/lead-stages`, added 2026-12-04). Seeded: 'New' | 'Contacted' | 'Qualified' | 'Nurturing' | 'Disqualified'. Behaviour follows the stage's flags (is_qualified_stage / is_disqualified_stage / is_parked_stage), never the literal name
type LeadSource = 'Referral' | 'Website' | 'Event' | 'Ads' | 'Other'

interface Lead {
  id: number
  name: string
  // Replaced free-text company_name 2026-08-24: a real Company FK, same as
  // Deal.company_id/Contact.company_id, instead of a bare string. Nullable
  // (unlike Deal/Contact): a Lead can still exist with no company picked,
  // matching company_name's old optional-ness. Existing rows were
  // backfilled from their old company_name text at migration time: exact
  // case-insensitive match against Companies where one existed, otherwise a
  // new Company created from that text (backend's `backfillLeadCompanyIDs`).
  company_id: number | null
  email: string
  phone: string
  source: LeadSource
  status: LeadStatus
  notes: string
  assigned_to: number | null   // User.id
  tags: string[] | null        // free-text array, same convention as Company/Contact.tags
  converted_deal_id: number | null   // Deal.id once converted, else null; see /leads/:id/convert
  score: number                       // FR-CRM-006; 0–100 weighted score (§3.1); never client-settable
  score_fit: number; score_behavior: number; score_intent: number; score_recency: number   // each part 0–100
  score_band: string                  // cold|warm|mql|sql|hot, or a|b|c|d
  marketing_score: number; sales_score: number
  last_engaged_at: string | null      // what Recency counts from
  sales_ready: boolean                // a rep's manual Sales Ready mark
  job_title: string; is_decision_maker: boolean; location: string; budget_identified: boolean   // Fit inputs; optional on PUT
  classification: 'none' | 'mql' | 'sql'   // FR-CRM-007: server-computed mql/none from `score` vs the Admin-configurable threshold (§8.7a), unless the request body explicitly sets `classification: 'sql'` (see POST/PUT rows below)
  // Mirrors Deal.business_unit/business_unit_item (§7.1): added 2026-09-03,
  // same nullable/free-text-item shape and IsValidBusinessUnit enum guard.
  // Carried forward to the Deal on conversion (POST /leads/:id/convert's
  // `deal.business_unit`/`deal.business_unit_item`, pre-filled client-side
  // from this Lead by pages/crm/deals/create.vue, same as channel/company_id/
  // assigned_to already are, not auto-defaulted server-side, unlike
  // Prospect→Lead below, since this Convert already takes a full Deal-style
  // payload from the frontend form).
  business_unit: 'Project' | 'Product' | null
  business_unit_item: string | null
  // Added 2026-09-22 (FR-CRM-122): orders this Lead's Kanban card within its
  // own status lane only, never compared across lanes. Server-computed: see
  // Deal.position's doc comment (§7.1) for the full scheme; set here via
  // PATCH /leads/:id/status below.
  position: number
  // Added 2026-09-23 (FR-CRM-123), when this Lead entered its current
  // status lane. Server-set on create and on every real status change
  // (PUT/PATCH status/convert); a same-lane reorder leaves it alone.
  stage_entered_at: string | null
  // Added 2026-09-24: the lane this record left on its last stage/status
  // change (set with stage_entered_at); null if it has never moved.
  previous_stage: string | null
  deleted_at?: string | null   // present only on GET /leads/trash rows
  created_at: string
}
```

`Lead` (and `Deal`, §7.1) soft-delete: `DELETE` sets `deleted_at`/`deleted_by` instead of removing the row, recoverable via `/trash` + `/:id/restore` below.

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/leads` | 🟢 | Filters: `status`, `source`, `assigned_to`, `company_id` (exact match, added 2026-08-24), `search` (name/email/**company name**, via a join now that `company_name` is a real FK, preserves what `search` could already match before the 2026-08-24 migration off free-text `company_name`, unlike Deal/Contact's own `search`, which was never company-name-aware to begin with), `exclude_converted=true` (returns only Leads with `converted_deal_id IS NULL`, used by the Deals Pipeline board, see §7.1, so already-converted Leads don't show up as cards alongside their own resulting Deal), `only_converted=true` (added 2026-09-15, the mirror image: returns only Leads with `converted_deal_id IS NOT NULL`, backs the Leads list's "Converted" scope tab in `pages/crm/leads/index.vue`, see the Status Badge Guideline's Deal-outcome-caption note in `ux-ui-guidelines/table.md` §9). `sort=company_name`/`-company_name` also joins to `companies`, same pattern as Deal/Contact's existing company-name sort special-case (§7.1/§3 elsewhere): the two joins are shared/deduplicated, not applied twice. A Lead with no `company_id` at all still matches on `name`/`email` and still appears in an otherwise-unfiltered list (`LEFT JOIN`, not `JOIN`). **Updated 2026-09-01**: this nullable-company-id join+search logic is now a shared pair of helpers, `utils.ApplyNullableCompanySearch`/`ApplyNullableCompanySort`, used by both this endpoint and `GET /prospects` below (previously duplicated inline in `LeadHandler.List` only, back when Lead was the only resource with a nullable `company_id` needing it). Otherwise `sort` accepts `created_at` (default, descending) / `name` / **`score`** (added 2026-12-01) / **`position`** (added 2026-09-22, FR-CRM-122: used by the Kanban board so a within-lane reorder's order survives a refetch). Backs `pages/crm/leads/index.vue`. |
| `GET` | `/leads/status-counts` | 🟢 | `salesPipelineRoles` (Production `403`). Lead counts per status under the same filters as `GET /leads` (`source`, `assigned_to`, `company_id`, `search`, `exclude_converted`, `only_converted`); `status` itself is ignored, since the counts are for every status at once. Response: `{ data: { "New": 12, "Contacted": 4, ... } }`; a status with no Leads is omitted. One grouped query. Backs the status-pill counts on `pages/crm/leads/index.vue`. |
| `POST` | `/leads` | 🟢 | Create. `company_id`, if supplied, is optional (unlike Deal/Contact, which require it, though notably, Deal/Contact's own `company_id` is only presence-checked, never existence-checked against the DB either). **Updated 2026-09-16**: Lead's optional `company_id` now *is* existence-checked (`404` if the row doesn't exist); `validateLeadCompanyID` in `internal/handlers/leads.go`, mirroring `projects.go`'s own Company lookup (the one pre-existing real "does this FK exist" check in this codebase). If the request body omits `assigned_to` (or sends `null`), the backend auto-assigns the new Lead via `pickAutoAssignee()` (`internal/handlers/leads.go`): a least-open-load strategy that picks whichever active Sales Rep currently has the fewest open Leads/Deals, not a literal round-robin index. This only fires on creation with no explicit assignee; bulk-reassign and Kanban-drag reassignment flows are untouched. `score`/`classification` are computed server-side after create (`computeAndClassify()`): an optional `classification: 'sql'` in the body is honored as a manual override, any other value is ignored in favor of the auto mql/none result. **`referred_by_type`/`referred_by_id` (added 2026-09-15)**: optional, both-or-neither (`422` if only one is set); captures which existing Company or Contact referred this Lead in, typically alongside `source: "Referral"` but not enforced to only that source. `referred_by_type` must be `"company"` or `"contact"` (reuses `ActivityRelatedType`'s values, restricted to just those two: Deal/Prospect aren't valid referrers). **Updated 2026-09-16**: `referred_by_id` is now existence-checked too (`404` if the Company/Contact it points at doesn't exist), same `validateReferredBy` function extended with a `db` param. Same both-or-neither/type/existence validation applies to `PUT /leads/:id` below. Now surfaced in a report: `GET /reports/top-referrers` (§8.4, FR-CRM-121) groups Leads by referrer and joins through to their resulting Deals' Won status/revenue. |
| `GET` | `/leads/:id` | 🟢 | Single lead. |
| `PUT` | `/leads/:id` | 🟢 | Update (including status transitions). **Not a true partial update**; every `leadForm` field (`name`, `company_id`, `email`, `phone`, `source`, `status`, `notes`, `assigned_to`) is overwritten from whatever the request body contains, so a caller must resend the full current record, not just the changed field(s): note this means omitting `company_id` clears the link entirely, unlike Contact's Update, which only touches `company_id` if non-zero/present. `score` is always recomputed. `classification` is the one exception with real partial-update semantics: omitting it (or sending anything other than `'sql'`) leaves an existing `'sql'` override in place and otherwise falls through to the auto mql/none result, only an explicit `classification: 'sql'` in the body sets/keeps it. Frontend: `pages/crm/leads/[id].vue`'s "Mark Sales Ready" button. **2026-09-10** (FR-CRM-113): when the resolved `status` differs from the pre-request value, also logs a company-scoped Activity in the same transaction (`utils.LogStatusChangeActivity`, shared with Prospect's own `Update`), using whichever of the post- or pre-mutation `company_id` is set; covers the case where a Company was just linked on this same save. **Superseded 2026-09-22 for the Kanban drag-move specifically**; see `PATCH /leads/:id/status` below; this full-record `PUT` used to be (riskily) reused for that too. An unchanged `source` isn't re-checked against the active `LeadSourceOption`s, so a Lead converted from a Prospect (which may carry a Prospect-only source such as `Marketing Campaign`) or one whose source was deactivated stays editable; changing it to an inactive/unknown source is still `422` (`fields.source: ["invalid"]`). |
| `PATCH` | `/leads/:id/status` | 🟢 | **Added 2026-09-22** (FR-CRM-122). Body: `{ status: LeadStatus, position?: number }`. Dedicated narrow-PATCH endpoint for the Kanban drag-and-drop quick-move, mirroring `PATCH /deals/:id/stage` (§7.1): unlike the full-record `PUT` above, this only ever touches `status`/`position`, so a drag-move never risks blanking the rest of the record. `position` semantics are identical to `PATCH /deals/:id/stage`'s: applied as-is when present (the frontend's own computed drop-index within the destination lane); when omitted and `status` actually changed, appends to the end of the destination lane instead (`MAX(position)+1`). Also logs the same company-scoped Activity as `PUT /leads/:id` on an actual status change (`utils.LogStatusChangeActivity`). |
| `DELETE` | `/leads/:id` | 🟢 | Soft-delete (sets `deleted_at`/`deleted_by`): recoverable, see below. |
| `GET` | `/leads/trash` | 🟢 | Admin/Sales Manager only. Paginated list of soft-deleted Leads (same envelope as `GET /leads`). Backs `pages/admin/trash.vue`. **Added 2026-09-10**: `?search=` (case-insensitive, matches `name`); see the `GET /companies/trash` row below for the shared implementation. |
| `POST` | `/leads/:id/restore` | 🟢 | Admin/Sales Manager only. Clears `deleted_at`/`deleted_by`. |
| `GET` | `/leads/:id/score-breakdown` | 🟢 | **Added 2026-09-11**, `FR-CRM-007`. Same gating as `GET /leads/:id` (no extra role restriction beyond `authed`). Recomputes `computeLeadScoreDetailed()` (a small refactor of `computeLeadScore` that also returns which `LeadScoringCriterion` rows matched, not just the sum) live from the Lead's current fields, always consistent with `Lead.score` even if criteria changed since the Lead was last saved. Response: see §3.1 (**reworked 2026-12-01** for the weighted model). Exists because `GET /admin/lead-scoring-criteria` (§8.7) is Admin-only, so a Sales Rep viewing their own Lead had no way to see *why* it scored what it did, only the final number/badge. Frontend: a "How is this calculated?" info-icon popover next to the score badge on `pages/crm/leads/[id].vue`, fetched lazily on first open. |
| `PATCH` | `/leads/bulk-reassign` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[], assigned_to: number \| null}`. `FR-CRM-025`-adjacent bulk operation for the Leads table's multi-select. |
| `PATCH` | `/leads/bulk-tag` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[], tags: string[], mode: 'add' \| 'set'}` (`mode` defaults to `add`, which merges without duplicating). |
| `PATCH` | `/leads/bulk-archive` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[]}`. Soft-deletes every id in one transaction. |
| `POST` | `/leads/:id/convert` | 🟢 | Converts a Qualified Lead into a Deal (and Company/Contact if new): `FR-CRM-004`. Body: `{ company_id?: number, contact_id?: number, deal: { title, value, stage, ... } }`. **Updated 2026-08-24**: company resolution now checks three things in order; (1) an explicit `company_id` on this request, if supplied, always wins; (2) otherwise, the Lead's own `company_id` (set at create/edit time via the frontend's company combobox, `InputCompanySelect`) is reused directly; (3) only if the Lead has neither does it fall back to creating a brand-new, unnamed Company, exactly as it always did for a Lead with no company. Step (2) is new: previously this endpoint *always* created a fresh Company here (seeded from the now-removed `company_name` text), so converting two Leads that both named the same company created two duplicate Company rows; a Lead already linked to a real Company no longer does that. If step (2)'s Company has since been soft-deleted, it falls through to step (3)'s fresh-Company behavior rather than erroring the whole conversion; that id was never caller-supplied on this request, unlike an explicit `company_id` in step (1), which still fails loudly if invalid. `contact_id`, if omitted, is still created from the Lead's `email`/`phone` same as before. Sets the new Deal's `lead_id` and the Lead's `converted_deal_id` in the same transaction. Response: `{ data: { deal: Deal, company: Company, contact: Contact } }`. Returns `409 CONFLICT` if the Lead has already been converted (`converted_deal_id` already set): guards against a double-fire from the Kanban drag-to-convert flow (§7.1). This is now the **only** path that creates a Deal from a Lead: `pages/crm/deals/create.vue`'s manual "Convert to Deal" form (reached from the Leads list/detail page, letting a rep pick an existing Company/Contact instead of auto-creating new ones) also calls this endpoint rather than plain `POST /deals`; a bug fixed on 2026-08-16 where the manual form created a Deal referencing the Lead without ever marking the Lead converted, leaving it stuck showing "Convert" forever and duplicated on the pipeline board. **2026-09-10** (FR-CRM-113): also logs a company-scoped Activity ("Lead converted to Deal") against the resolved Company in the same transaction, since a New→Qualified conversion is itself real contact. |

### 3.1 Lead scoring (`FR-CRM-006`/`007`)

```
Score (0–100) = Fit × w_fit + Behavior × w_behavior + Intent × w_intent + Recency × w_recency      (weights %, sum 100; default 40/35/15/10)
Fit/Behavior/Intent part (0–100) = clamp( round( Σ matched criteria points ÷ full points × 100 ), 0, 100 )   (full points default 75/100/60)
per-occurrence engagement points = weight × (1 − decay%) ^ floor(age days ÷ decay period)                    (default −10% / 30 days)
Recency (0–100) = score of the first tier whose within_days covers the time since the last engagement, else 0 (default 1d 100, 7d 75, 30d 50, 60d 25)
last engagement = newest call/email/meeting Activity or non-negative LeadEvent on the Lead, else Lead.created_at
score_band = stages cold <warm(30)≤ warm <mql(50)≤ mql <sql(70)≤ sql <hot(85)≤ hot  , or grades d <c(40)≤ c <b(60)≤ b <a(80)≤ a
classification (kept for older consumers) = 'sql' if sales_ready or band ∈ {sql, hot, a, b} · 'mql' if band ∈ {mql, c} · else 'none'
marketing_score / sales_score = clamp( round( Σ points of matched criteria with that track ), 0, 100 )
```

**Lead fields:** `score`, `score_fit`/`score_behavior`/`score_intent`/`score_recency` (0–100 each), `score_band`, `marketing_score`, `sales_score`, `last_engaged_at`, `classification` (server-computed, never client-settable); `sales_ready` (a rep's manual Sales Ready mark, on `PUT /leads/:id`, `sales_ready: false` clears it, `classification: "sql"` still sets it, omitted keeps it); Fit inputs `job_title`, `is_decision_maker`, `location`, `budget_identified` (optional on `PUT`: omitted keeps the stored value). A one-time boot migration sets `sales_ready` on every Lead whose `classification` was `sql` before the column existed.

**When a score is recomputed:** Lead create/update, `PATCH /leads/:id/status`, `PATCH /leads/bulk-tag`, `POST /prospects/:id/convert`, an Activity or LeadEvent created/deleted on a Lead, a Company update (its open Leads), a Lead joining/leaving a Company (that Company's other open Leads, `company_lead_count`), any criteria or model change (every open Lead), and a daily background pass (`notifier.StartLeadScoreRefresh`, also at boot) for Recency and decay. A converted Lead's score is frozen at conversion. Rescores write only the score columns (`updated_at` doesn't move).

```ts
interface LeadScoringCriterion {
  id: number; name: string /* unique */
  field: LeadScoringField   // closed set below; anything else 422 fields.field ["invalid"]
  category: 'fit' | 'behavior' | 'intent'   // fixed by field, except event (behavior|intent) and has_tag (intent|fit|behavior); 422 if not allowed
  match_value: string       // required (422) for fields marked *; cleared for the rest; event: a LeadEventType (422 if unknown)
  weight: number            // points; negative = penalty
  threshold: number         // occurrences fields: 0 = every occurrence (decayed), N ≥ 1 = once at N+; no_activity_days: days (≥1); company_lead_count: people (≥2)
  track: '' | 'marketing' | 'sales'   // omitted = default by field / event type
  is_active: boolean; created_at: string
}
// Fit:      source*, has_company_name, has_phone, has_email, personal_email (free-mail domain), company_industry* (case-insensitive),
//           company_size*, company_revenue*, business_unit*, job_title* (contains, case-insensitive), decision_maker, location* (case-insensitive), budget_identified
// Behavior: activity_call, activity_email, activity_meeting, activity_line (occurrences), event* (occurrences), no_activity_days (days)
// Intent:   status*, has_interest_item, company_lead_count (people), event*, has_tag*
type LeadEventType = 'email_open' | 'email_click' | 'website_visit' | 'case_study_download' | 'whitepaper_download' | 'webinar_attended'   // marketing
  | 'pricing_page_visit' | 'demo_request' | 'contact_sales' | 'trial_signup' | 'enterprise_plan_view' | 'competitor_comparison_view'
  | 'integration_docs_view' | 'product_category_search'                                                                                    // sales
  | 'unsubscribe' | 'email_bounced'                                                                                                       // marketing, negative (not engagement)
interface LeadEvent { id: number; lead_id: number; type: LeadEventType; note: string; occurred_at: string; source: 'manual' | 'api'; created_by_id: number | null; created_at: string }
```

| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` / `POST` | `/admin/lead-scoring-criteria` | Admin | List (active + inactive) / create. A write rescores every open Lead. Seeded on first run with 30 defaults (the B2B benchmark: ICP industry, ideal size, decision maker, target market, budget, competitor customer, personal email −20; email open/click, website, pricing, case study, whitepaper, webinar, demo, contact sales, trial, call, LINE chat, meeting, 30 days quiet −20, unsubscribe −50, fake email −100; pricing 2+, competitor comparison, category search, integration docs, 2+ people at the company, enterprise plan). An existing install gets a category's defaults only if that category has no rows at all. |
| `PATCH` / `DELETE` | `/admin/lead-scoring-criteria/:id` | Admin | Update / deactivate (soft `is_active: false`). Both rescore every open Lead. |
| `GET` | `/leads/scoring-model` | `salesPipelineRoles` | `{ weights: {fit, behavior, intent, recency}, full_points: {fit, behavior, intent}, recency_tiers: {within_days, score}[], decay_percent, decay_period_days, band_style: 'stages' \| 'grades', stage_thresholds: {warm, mql, sql, hot}, grade_thresholds: {c, b, a}, criteria: LeadScoringCriterion[] /* active */, event_types: {type, track, negative}[] }`. |
| `PUT` | `/admin/lead-scoring-model` | Admin | Full replace of everything above except `criteria`/`event_types`. Weights 0–100 summing to 100 (`fields["weights.*"]: ["sum_not_100"]`); full points 1–10000; 1–8 recency tiers with distinct `within_days` 1–3650 and `score` 0–100 (sorted server-side); `decay_percent` 0–100; `decay_period_days` 1–365; `0 < warm < mql < sql < hot ≤ 100`; `0 < c < b < a ≤ 100` (`422` otherwise). Audited as `settings`/`updated`; a change rescores every open Lead and clears the dashboard cache. Stored on `AppSettings` (`lead_score_*` columns; `lead_scoring_mql_threshold` is the MQL bound). |
| `GET` | `/leads/:id/score-breakdown` | every authenticated role | Recomputed live: `{ score, score_exact, band, band_style, classification, sales_ready, parts: { category, points /* raw, after decay */, full_points, score /* 0–100 */, weight, weighted, items: { id, name, field, match_value, weight, track, count, points }[] }[] /* fit, behavior, intent, recency */, marketing_score, sales_score, last_engaged_at, days_since_engaged }`. |
| `GET` | `/leads/:id/events` | `salesPipelineRoles` | The Lead's events, newest first (max 500). |
| `POST` | `/leads/:id/events` | `salesPipelineRoles` | `{ type, occurred_at?, note? }` → `201` LeadEvent (`source: "manual"`); `422` for an unknown type or `occurred_at` in the future. Rescores the Lead. |
| `DELETE` | `/leads/:id/events/:eventId` | `salesPipelineRoles` (recorder or manager-level) | Hard delete; rescores the Lead. |
| `POST` | `/open/leads/:id/events` | Open API (`X-API-Key`) | Same as the staff `POST` (`source: "api"`, idempotency key honoured): how a website/email/marketing tool sends signals. |

`GET /leads` also accepts `sort=-score` (the priority order: score, then `last_engaged_at` most recent first, then newest id) and `sort=score`.

---

## 3a. Prospects (`FR-CRM-105`/`FR-CRM-106`)

The pre-Lead marketing funnel entity: Marketing works a Prospect (with an optional linked Company/Contact, same nullable-FK shape as `Lead.company_id`) before it's ready to hand off to Sales via Convert. Endpoint/handler/model shape deliberately mirrors Leads one funnel stage earlier; see §3 for the pattern this is modeled on.

`interfaces/crm.d.ts` → `Prospect`:

```ts
// Updated 2026-09-09: Prospect's working stages are now Admin-configurable
// via ProspectStage (`/admin/prospect-stages`, §8.7), mirroring the
// PipelineStage pattern already used for Deal stages: no longer a fixed
// enum. `status` is a plain `string`, seeded with the original four
// (New/Engaging/Nurturing/Disqualified) so existing Prospects keep
// resolving the same way. `'Converted'` stays a hardcoded, reserved
// literal; it's never a row in the ProspectStage table (Create/Update on
// that endpoint reject the name `'Converted'` with `422`), since it's a
// system-set terminal status set only by `POST /prospects/:id/convert`,
// never chosen directly by a user.

interface Prospect {
  id: number
  name: string
  company_id: number | null   // nullable FK, same optional-ness as Lead.company_id
  email: string
  phone: string
  // Plain string. Validated against the same admin-configurable list as
  // Lead.source/Deal.channel (LeadSourceOption, /admin/lead-sources) since
  // 2026-12-08; from 2026-09-01 until then Prospects had their own
  // ProspectSourceOption list (Social Media, LINE OA, ...). A Prospect saved
  // in that window keeps its value until someone changes it.
  source: string
  status: string   // validated against active ProspectStage rows, or the reserved literal 'Converted' (see above)
  notes: string
  assigned_to: number | null  // User.id
  tags: string[] | null
  converted_lead_id: number | null   // Lead.id once converted, else null; see /prospects/:id/convert
  // Mirrors Deal.business_unit/business_unit_item (§7.1): added 2026-09-03.
  // Carried over to the new Lead automatically, server-side, on Convert
  // (unlike Lead→Deal, which takes its own Deal-style payload from the
  // frontend form and pre-fills client-side instead; see Lead's own doc
  // above): the same pass-through treatment already given to `source`.
  business_unit: 'Project' | 'Product' | null
  business_unit_item: string | null
  // Added 2026-09-22 (FR-CRM-122): orders this Prospect's Kanban card within
  // its own status lane only, never compared across lanes. Server-computed:
  // see Deal.position's doc comment (§7.1) for the full scheme; set here via
  // PATCH /prospects/:id/status below.
  position: number
  // Added 2026-09-23 (FR-CRM-123), when this Prospect entered its current
  // status lane, same rules as Lead.stage_entered_at.
  stage_entered_at: string | null
  // Added 2026-09-24: the lane this record left on its last stage/status
  // change (set with stage_entered_at); null if it has never moved.
  previous_stage: string | null
  deleted_at?: string | null  // present only on GET /prospects/trash rows
  created_at: string
}
```

`Prospect` soft-deletes the same as `Lead`/`Deal`: `DELETE` sets `deleted_at`/`deleted_by`, recoverable via `/trash` + `/:id/restore`.

Every `/prospects*` route requires the **Admin**, **Marketing**, **Sales Manager**, or (as of 2026-09-08) **Sales Rep** role (§1.7): a Sales Rep works the pre-Lead funnel the same way they work Leads/Deals. Bulk/trash/restore stay Admin/Sales-Manager-only regardless of role, same as Leads.

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/prospects` | 🟢 | Filters: `status`, `source`, `assigned_to` (`unassigned` matches `IS NULL`), `company_id` (exact match), `search` (name/email/company name, via the same `LEFT JOIN companies` pattern as `GET /leads`), `exclude_converted=true` (`converted_lead_id IS NULL`). `sort=company_name`/`-company_name` also joins to `companies`; otherwise accepts `created_at` (default, descending) / `name` / **`position`** (added 2026-09-22, FR-CRM-122: used by the Kanban board so a within-lane reorder's order survives a refetch). Backs `pages/crm/prospects/index.vue`. |
| `POST` | `/prospects` | 🟢 | Create. `source` is validated against the active `LeadSourceOption` list (`/admin/lead-sources`), shared with Lead/Deal since 2026-12-08. `status` defaults to `New` when omitted, and (updated 2026-09-09) is validated against active `ProspectStage` rows (`/admin/prospect-stages`, §8.7) the same way `source` is: the literal `'Converted'` is always accepted through that check too, since it's a reserved status outside the stage table (see §3a's `Prospect.status` comment). `status: 'Converted'` is separately rejected with `422` here regardless (see the Convert row's status guard below): a client can't fake that state without a Lead behind it. No Lead-style scoring/classification; that's Lead-specific. `tags` is settable directly here, unlike Lead's own `leadForm` (which only exposes tags via `PATCH /leads/bulk-tag`): mirrors Contact's simpler pattern instead, added 2026-09-02 once single-record tag editing on `pages/crm/prospects/[id].vue` turned out to be a real Marketing workflow, not just a bulk-select action. |
| `GET` | `/prospects/:id` | 🟢 | Single prospect. |
| `PUT` | `/prospects/:id` | 🟢 | Update (including status transitions). Not a true partial update; every field is overwritten from the request body, same as `PUT /leads/:id`. Same `status: 'Converted'` guard as Create: rejected with `422` unless the Prospect is already `Converted` (a client harmlessly resubmitting an unchanged record's status is allowed through, only an attempted *transition* into `Converted` from anything else is blocked). **2026-09-10** (FR-CRM-113): when the resolved `status` differs from the pre-request value, also logs a company-scoped Activity in the same transaction (`utils.LogStatusChangeActivity`, shared with Lead's own `Update`); a status move into `Disqualified` counts as contact too, same as any other transition. **Superseded 2026-09-22 for the Kanban drag-move specifically**; see `PATCH /prospects/:id/status` below; this full-record `PUT` used to be (riskily) reused for that too. |
| `PATCH` | `/prospects/:id/status` | 🟢 | **Added 2026-09-22** (FR-CRM-122). Body: `{ status: string, position?: number }`. Dedicated narrow-PATCH endpoint for the Kanban drag-and-drop quick-move, mirroring `PATCH /leads/:id/status` above: unlike the full-record `PUT` above, this only ever touches `status`/`position`, so a drag-move never risks blanking the rest of the record. Same `status: 'Converted'`/active-stage guards as `PUT`/Create, and the same `position` append-on-omit fallback as `PATCH /deals/:id/stage` (§7.1). Also logs the same company-scoped Activity as `PUT /prospects/:id` on an actual status change. |
| `DELETE` | `/prospects/:id` | 🟢 | Soft-delete. |
| `GET` | `/prospects/trash` | 🟢 | Admin/Sales Manager only. Paginated list of soft-deleted Prospects. |
| `POST` | `/prospects/:id/restore` | 🟢 | Admin/Sales Manager only. |
| `PATCH` | `/prospects/bulk-reassign` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[], assigned_to: number \| null}`. |
| `PATCH` | `/prospects/bulk-tag` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[], tags: string[], mode: 'add' \| 'set'}`. |
| `PATCH` | `/prospects/bulk-archive` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[]}`. |
| `POST` | `/prospects/:id/convert` | 🟢 | Converts a Prospect into a Lead (and Company/Contact if new): `FR-CRM-106`, mirroring `POST /leads/:id/convert`'s Company-resolution precedence exactly, one funnel stage earlier: (1) an explicit `company_id` on this request always wins; (2) otherwise the Prospect's own `company_id` is reused directly (falling back to a fresh Company if that one's since been soft-deleted); (3) with neither, a fresh, unnamed Company is created. `contact_id`, if omitted, is created from the Prospect's `name`/`email`/`phone`. Body: `{ company_id?: number, contact_id?: number, lead?: { assigned_to?: number } }`; the new Lead's `assigned_to` defaults to the Prospect's own `assigned_to` if not overridden in the request. The new Lead is created with `status: 'New'` and `prospect_id` set to this Prospect's id (mirrors `Deal.lead_id`). Any Prospect attachments (`related_type: 'prospect'`) are re-pointed to the new Lead in the same transaction, same as Lead→Deal's attachment carry-over (§8.6). Sets the Prospect's `status: 'Converted'` and `converted_lead_id` in the same transaction. Response: `{ data: { lead: Lead, company: Company, contact: Contact } }`. Returns `409 CONFLICT` if the Prospect has already been converted. **2026-09-10** (FR-CRM-113): also logs a company-scoped Activity ("Prospect converted to Lead") against the resolved Company in the same transaction. |

> **Source carry-over on Convert (added 2026-09-01; since 2026-12-08 Prospect and Lead share one source list, so only Prospects saved before then can carry an off-list value):** the new Lead's `source` is set directly from the Prospect's `source` string, even though Prospect and Lead now validate against separate option lists (`ProspectSourceOption` vs. `LeadSourceOption`; see above). The resulting Lead can end up with a `source` value that isn't one of Lead's own configured options (e.g. `"LINE OA"`): intentional, to preserve real origination info rather than lossily mapping it to `"Other"`. The frontend's Lead detail page (`pages/crm/leads/[id].vue`) keeps that value selectable in its Source picker even though it won't appear for new Leads going forward, same pattern as `pages/crm/contacts/[id].vue`'s `role_title` handling a deactivated option.

> **Known gap, both Convert endpoints (flagged 2026-09-01, not fixed as part of adding Prospect; it's Lead's existing, unchanged behavior and changing it here was out of scope):** `CanWrite` is only checked against the *source* record's `assigned_to` (the Lead/Prospect being converted); the request body's `deal.assigned_to` / `lead.assigned_to` for the *newly created* target record is never itself ownership-checked. In practice this means a Sales Rep converting a Lead/Prospect they own could assign the resulting Deal/Lead to a teammate without Sales-Manager privileges, the one write `CanWrite` would otherwise block via a direct `PUT`. Worth a real look if/when Lead's Convert behavior is revisited, but not addressed here to avoid changing established Lead semantics as a side effect of adding Prospect.

---

## 4. Companies

`interfaces/crm.d.ts` → `Company`:

```ts
type ActiveArchivedStatus = 'active' | 'archived'

interface Company {
  id: number
  name: string
  industry: string
  size: string
  website: string
  tags: string[]        // Tag.name values
  notes: string
  status: ActiveArchivedStatus
  // Registered-party details, used on Contract PDF exports (§8.1): optional,
  // most Companies predate these fields.
  legal_name?: string | null
  address?: string | null
  tax_id?: string | null
  // Added 2026-09-27 (accounting sync): each exactly 5 digits when set
  // (branch_code "00000" = head office). A PUT that omits either key keeps
  // the saved value; explicit null/"" clears it.
  branch_code?: string | null
  postal_code?: string | null
  // Added 2026-12-03: หมวดธุรกิจ, ≤ 255 chars, trimmed (blank = null). A PUT
  // that omits it keeps the saved value; null/"" clears. The Company form
  // fills it from the DBD lookup's objective_th. CSV export column
  // "Business Category"; merge fills an empty one.
  business_category?: string | null
  // Added 2026-12-03: the last official-registry (DBD) snapshot, null until
  // refreshed. Server-written only (POST/PUT ignore it, a PUT keeps it),
  // see "Official company registry" below.
  registry?: CompanyRegistry | null
  created_at: string
  updated_at: string
  // Server-computed (FR-CRM-108, added 2026-09-04): MAX(activities.created_at)
  // WHERE related_type='company', not a stored column: null if the Company
  // has no company-scoped Activity at all. Since 2026-09-10 (FR-CRM-113/114)
  // this also advances from a Prospect/Lead/Deal stage change and from a
  // manually backdated Activity, not only a same-day manual log; see §7.2.
  last_activity_at: string | null
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/companies` | 🟢 | Filters: `status`, `tag`, `industry`, `search` (name, website or tax ID), `tax_id` / `branch_code` (exact match, added 2026-09-27; `tax_id` ignores spaces/dashes), `updated_since` (RFC 3339 or `YYYY-MM-DD`, `422` if unparseable). `sort` also accepts `updated_at`. Backs `pages/crm/companies/index.vue`. **Changed 2026-09-28:** a bare `YYYY-MM-DD` `updated_since` means Asia/Bangkok midnight (was UTC midnight = 07:00 local). |
| `POST` | `/companies` | 🟢 | Create. `tax_id` is stored without spaces/dashes. `409` if another Company has the same `tax_id` + `branch_code` (a blank branch only clashes with another blank one), or the same website domain. |
| `GET` | `/companies/:id` | 🟢 | Single company: `pages/crm/companies/[id].vue`'s Overview tab. |
| `PUT` | `/companies/:id` | 🟢 | Update (full replace, so resend every field). Exception, added 2026-09-27: `branch_code`/`postal_code` keep their saved value when the key is absent; `null`/`""` clears. The Company forms send both anyway. The tax ID + branch `409` only applies when the pair changes. |
| `DELETE` | `/companies/:id` | 🟢 | Soft-delete (sets `deleted_at`/`deleted_by`, same pattern as Leads/Deals, §1.6); never a hard delete, since Deals/Contacts/Payments reference `company_id`. Note this is distinct from the `status: 'active' \| 'archived'` field above, which is untouched by Delete and still exists as its own toggle: recoverable via `/trash` + `/:id/restore` below. |
| `GET` | `/companies/trash` | 🟢 | Admin/Sales Manager only. Paginated list of soft-deleted Companies (same envelope as `GET /companies`). Backs `pages/admin/trash.vue`. **Added 2026-09-10**: `?search=` (case-insensitive ILIKE, matches `name`); `utils.GenericTrash` (`internal/utils/trash.go`), shared by every `/*/trash` endpoint, now takes optional `searchColumns` naming which column(s) the param matches against; Deal passes `"title"`, Lead/Company/Contact pass `"name"`. Omitted entirely on Prospect/User's own `Trash` callers (no search box for those on the frontend yet), leaving `search` a no-op there exactly as before this param existed. Frontend: one shared search box across all four tabs on `pages/admin/trash.vue`, via each store's `fetchTrash(page, perPage, search?)` (`stores/helpers.ts`'s `createTrashActions`). |
| `POST` | `/companies/:id/restore` | 🟢 | Admin/Sales Manager only. Clears `deleted_at`/`deleted_by`. |
| `POST` | `/companies/import` | 🟢 | Bulk import; see §6.2. `FR-CRM-014`. |
| `POST` | `/companies/:id/merge` | 🟢 | Admin/Sales Manager only (added 2026-10-01). Body `{source_ids: number[]}` (1–20, not the target). The sources' contacts, deals, leads, prospects, projects, customer products, activities, attachments, tasks, lead referrals and notification logs move to the target; the target's empty fields are filled from them; the sources are soft-deleted. The company keeps one primary contact (its own, else the first source's). Response `{target, moved: {<each key, 0 when none>, total}, filled: string[], conflicts: [{field, source_id, value}]}`: `conflicts` (website/tax_id/branch_code) are fields where the target kept its own value. `422` `fields.source_ids`, `404` listing the missing ids, `400` unparseable body. Frontend: `CrmMergeDuplicatesModal` (detail page "Merge duplicates…", list bulk "Merge"). |
| `GET` | `/companies/registry-lookup` | 🟢 | Look a juristic person up in the official registry by `?tax_id=` (13 digits; spaces/dashes dropped; `422` `tax_id: invalid` unless the check digit is right). Nothing is saved. `404 REGISTRY_NOT_FOUND`, `503 REGISTRY_UNAVAILABLE`. Added 2026-12-03; see "Official company registry" below. Frontend: `CrmCompanyRegistryLookup` (`companiesStore.registryLookup`, `skipErrorRedirect`). |
| `POST` | `/companies/:id/registry/refresh` | 🟢 | Look the Company's saved `tax_id` up and store the result as `registry`. Added 2026-12-03; see below. Frontend: `CrmCompanyRegistryCard`, and after a save with a looked-up tax ID. |


### Official company registry (DBD): added 2026-12-03

The API looks a tax ID up in the Department of Business Development's open data registry (`GET https://openapi.dbd.go.th/api/v1/juristic_person/{id}`: public, no key, licence "Open Data Common") server-side only, cached (24 h found, 1 h not found, unavailable never cached) and spaced to one upstream call per 250 ms. `DBD_REGISTRY_URL` empty switches it off (every lookup `503`).

- `GET /companies/registry-lookup?tax_id=` → `{ data: CompanyRegistry }`; `404 REGISTRY_NOT_FOUND`; `503 REGISTRY_UNAVAILABLE`.
- `POST /companies/:id/registry/refresh` → the Company with `registry` updated (only `registry`/`updated_by`/`updated_at` change; emits `company.updated`). `422` `tax_id: invalid` when the saved tax ID is missing/invalid; `404 REGISTRY_NOT_FOUND` keeps the old snapshot.
- Merge copies a source's snapshot into a target without one when its `juristic_id` equals the target's `tax_id`.

```ts
interface CompanyRegistry {
  source: string               // "dbd"
  juristic_id: string          // 13 digits = the tax ID
  name_th: string              // e.g. "บริษัท ปตท. จำกัด (มหาชน)"
  name_en: string
  juristic_type: string
  status: string               // the registry's wording
  operating: boolean           // true only for "ยังดำเนินกิจการอยู่"
  registered_on: string | null // YYYY-MM-DD
  registered_capital: number | null
  paid_up_capital: number | null
  branch_name: string
  head_office: boolean
  objective_code: string
  objective_th: string
  objective_en: string
  address: string              // head office, one Thai line; no postcode
  sub_district: string
  district: string
  province: string
  checked_at: string           // when the registry was asked (a cached answer keeps it)
}
```

---

## 5. Contacts

`interfaces/crm.d.ts` → `Contact`:

```ts
interface Contact {
  id: number
  company_id: number
  name: string
  email: string
  phone: string
  role_title: string
  tags: string[]
  status: ActiveArchivedStatus
  // FR-CRM-012: the one Contact per Company a Sales rep should reach first.
  // Enforced as at-most-one-per-company at the handler layer (not a DB
  // constraint): Create/Update wrap the save in a transaction that first
  // clears is_primary on every other Contact in the same company_id.
  is_primary: boolean
  created_at: string
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/contacts` | 🟢 | Filters: `company_id`, `status`, `tag`, `search` (name/email). Backs `pages/crm/contacts/index.vue` and the Company detail page's contact list. Also the source of truth for `pages/crm/deals/create.vue`'s "Primary Contact" field, which must only offer contacts belonging to the Deal's selected Company: done client-side today via `contactsStore.byCompany(company_id)` (a thin wrapper over this same `company_id` relationship) since the store already holds every contact from one unfiltered fetch; a backend serving this at scale should either keep that filter server-side per request or ensure the frontend switches to `?company_id=` here instead of fetching everything. |
| `POST` | `/contacts` | 🟢 | Create. |
| `GET` | `/contacts/:id` | 🟢 | Single contact: `pages/crm/contacts/[id].vue`. |
| `PUT` | `/contacts/:id` | 🟢 | Update. |
| `DELETE` | `/contacts/:id` | 🟢 | Soft-delete (sets `deleted_at`/`deleted_by`, same pattern as Companies above): distinct from the separate `status: 'active' \| 'archived'` field, which Delete no longer touches. Recoverable via `/trash` + `/:id/restore` below. |
| `GET` | `/contacts/trash` | 🟢 | Admin/Sales Manager only. Paginated list of soft-deleted Contacts (same envelope as `GET /contacts`). Backs `pages/admin/trash.vue`. **Added 2026-09-10**: `?search=` (case-insensitive, matches `name`); see the `GET /companies/trash` row above for the shared implementation. |
| `POST` | `/contacts/:id/restore` | 🟢 | Admin/Sales Manager only. Clears `deleted_at`/`deleted_by`. |
| `POST` | `/contacts/:id/merge` | 🟢 | Admin/Sales Manager only (added 2026-10-01). Same shape as `POST /companies/:id/merge`; `moved` keys: deals, activities, tasks, lead_referrals. `filled` may include `tags`/`is_primary`; `conflicts` cover email/phone. Also offered from the create page's duplicate-409 alert ("Review & merge" opens the first match with `?merge=<other ids>`). |
| `POST` | `/contacts/import` | 🟢 | Bulk import; see §6.2, same FlowAccount-export path as Companies. |

> `FR-CRM-012` ("one Contact marked Primary per Company"): ✅ **Built 2026-09-10**, backfilled into this doc 2026-09-11. `is_primary` (above) is set via `POST`/`PUT /contacts` (`contactForm.is_primary`); `ContactHandler.Create`/`Update` wrap the save in a transaction that clears `is_primary` on every other Contact with the same `company_id` when it's set `true`, so "one Primary per Company" is a handler-level invariant, not a DB uniqueness constraint. Frontend: a checkbox on the Contact create/edit forms and a compact star-icon indicator (not a text badge) on the global Contacts table, Contact detail header, and a Company's Contacts tab.

---

## 6. File uploads & bulk import

### 6.1 Conventions

- `multipart/form-data`, single field named `file`.
- Response for a single-file upload (Quote PDF, Contract signed doc): `{ data: { file_name: string, file_url: string, file_size: number, uploaded_at: string } }`; matches the optional fields already on `Quote` (`interfaces/crm.d.ts`).
- Max file size: 20 MB per file (10 MB until 2026-12-05), up to 5 files per request on attachments and job evidence; return `413` with the standard error envelope (§1.5) if exceeded.
- Store files in object storage (S3-compatible) and return a durable `file_url`, not a local path.

### 6.2 Bulk import (Companies/Contacts)

Backs `components/Crm/ImportContactsModal.vue`: currently a **client-side-only** CSV/XLS/XLSX parser with no backend call; this endpoint replaces that parsing with a real server-side import so duplicate detection can be authoritative instead of best-effort in the browser.

| Method | Path | Status | Description |
|---|---|---|---|
| `POST` | `/companies/import` | 🟢 | Body: `file` (CSV/XLS/XLSX, FlowAccount export layout; see `ImportContactsModal.vue` for the exact column mapping it currently expects client-side). Response: `{ data: { created: number, updated: number, skipped: number, errors: { row: number, message: string }[] } }`. |
| `POST` | `/contacts/import` | 🟢 | Same shape, for the Contacts half of the same import file. |
| `POST` | `/companies/import/rows` | 🟢 | **Added 2026-12-02**: backs `CrmImportMappedModal` (the generic, column-mapped import). JSON body `{ rows: { row, company: { name, website, industry, address }, contact?: { name, email, phone, role_title } }[] }` (1–5000 rows; `row` is the file's own row number). Validates each row (codes `company_name_required`, `contact_name_required`, `invalid_website`, `invalid_email`, `invalid_phone`, `invalid_role_title`: job title must be an active one, matched case-insensitively, `nul_character`), then writes with the same row writers and dedup as the two CSV imports. Response: `{ data: { companies: { created, updated }, contacts: { created, updated }, skipped, failed, errors: { row, code, message }[] } }` (`code` also `company_save_failed` / `contact_save_failed`). `400` over 5000 rows, `422` with no rows. See the backend repo's spec §6.2 for the full contract. |

> `FR-CRM-014` specifies dedup by email/domain; the current frontend parser dedupes by company **name** instead. The backend (`internal/handlers/import.go`) now implements this per-spec for Companies: `findExistingCompany` dedupes primarily by normalized Website domain (`extractDomain`), falling back to a case-insensitive/whitespace-trimmed name match when either side has no website; Company has no dedicated email field, so this is domain-based rather than literally email. Contact import dedupes by email only. This remains a deliberate improvement over, not a mirror of, the frontend-only parser's name-only behavior.

---

## 7. Deals, Activities, Tags, Quotes, Payments, Tasks

### 7.1 Deals

```ts
type DealStage = 'Lead' | 'Qualified' | 'Proposal Sent' | 'Negotiation' | 'Won' | 'Lost'
type DealStatus = 'open' | 'won' | 'lost'
type BusinessUnit = 'Project' | 'Product'

type LostReason = 'price' | 'timing' | 'competitor' | 'no_budget' | 'other'
type ForecastCategory = 'Commit' | 'Best Case' | 'Pipeline'

interface Deal {
  id: number
  company_id: number
  contact_id: number
  title: string
  value: number
  stage: DealStage
  status: DealStatus
  probability: number | null   // 0-100; defaulted per-stage (StageDefaultProbability) at write time, always manually overridable: feeds /dashboard/summary's forecasted_revenue (§9)
  // Added 2026-09-10: buckets an open Deal's forecast confidence for
  // /dashboard/summary's forecast_by_category (§9), breaking the single
  // blended forecasted_revenue figure into three auditable numbers.
  // Defaulted per-stage (StageDefaultForecastCategory: Negotiation->Commit,
  // Proposal Sent->Best Case, else Pipeline) at write time on Create/Update
  // and re-derived unconditionally on PATCH /deals/:id/stage (mirrors
  // probability's own default/re-derive behavior exactly), always manually
  // overridable afterwards.
  forecast_category: ForecastCategory | null
  lost_reason: LostReason | null   // required once stage/status resolves to Lost; cleared automatically if the Deal moves off Lost
  expected_close_date: string | null
  assigned_to: number | null
  channel: LeadSource
  business_unit: BusinessUnit | null
  business_unit_item: string | null   // free-text label, e.g. specific product/project name
  // Read-only (added 2026-10-01): when the Deal became Won, null while it
  // isn't: set by the server on every move into won, kept on re-saves,
  // cleared on a reopen. "Won this period" on the dashboard counts by it.
  won_at?: string | null
  tags: string[] | null        // free-text array, same convention as Company/Contact.tags
  lead_id: number | null   // set when auto-created via /leads/:id/convert, else null
  // Added 2026-09-22 (FR-CRM-122): orders this Deal's Kanban card within its
  // own stage lane only, never compared across stages. Server-computed:
  // MAX(position)+1 in its lane on create, recomputed as the midpoint of its
  // new neighbors' position on every drag-move (see PATCH /deals/:id/stage
  // below). Never set directly by a create/update form.
  position: number
  // Added 2026-09-23 (FR-CRM-123), when this Deal entered its current
  // stage, same rules as Lead.stage_entered_at (PUT/PATCH stage).
  stage_entered_at: string | null
  // Added 2026-09-24: the lane this record left on its last stage/status
  // change (set with stage_entered_at); null if it has never moved.
  previous_stage: string | null
  deleted_at?: string | null   // present only on GET /deals/trash rows
  created_at: string
}
```

> Won/Lost resolution (for `status`, and for whether `lost_reason` is required) is **not** a hardcoded `stage === 'Won' | 'Lost'` string match; it reads the configured `PipelineStage` row's `is_won_stage`/`is_lost_stage` flags (§8.7) via `IsWonStage`/`IsLostStage`, so an Admin-renamed or custom-added stage still resolves correctly. `PATCH /deals/:id/stage`, `POST /deals`, and `PUT /deals/:id` all share this same resolution logic.

> **Unified pipeline board:** `pages/crm/deals/index.vue`'s Kanban also renders unconverted Leads (`GET /leads?exclude_converted=true`, §3) as cards in the `Lead`/`Qualified` columns, plus Disqualified Leads in `Lost`. Dragging a Lead card within `Lead`/`Qualified`/`Lost` just updates its `status` (`PATCH /leads/:id/status`, §3: **changed 2026-09-22**, previously the full-record `PUT /leads/:id`); dragging it into `Proposal Sent`, `Negotiation`, or `Won` instead fires `POST /leads/:id/convert` (§3) with `stage` set to the dropped column, turning the card into a real Deal in place. Every drag on this board (Deal or Lead, same lane or a different one) also carries a `position` (§7.1's `PATCH /deals/:id/stage` row, §3's `PATCH /leads/:id/status` row) so within-lane order persists too, not just which lane a card is in.

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/deals` | 🟢 | Filters: `stage`, `status`, `company_id`, `assigned_to`, `business_unit`, `channel`, `search` (title). Backs `pages/crm/deals/index.vue`'s Kanban board **and** its List-view toggle (`components/Crm/DealsTable.vue`), plus the dashboard's `filteredDeals`. |
| `POST` | `/deals` | 🟢 | Create. |
| `GET` | `/deals/:id` | 🟢 | Single deal: Overview tab, `pages/crm/deals/[id]/index.vue` (the Deal detail page was split from one file into `pages/crm/deals/[id].vue` as a thin `<NuxtPage/>` parent holding the header/tab bar, plus one nested route file per tab). |
| `PUT` | `/deals/:id` | 🟢 | Full update. **2026-09-10** (FR-CRM-113): when the submitted `stage` differs from the Deal's current one, also logs a company-scoped Activity (`type: 'note'`, subject "Deal stage changed: X → Y") inside the same transaction as the existing `stage_changed` audit-log write, same `oldStage != deal.Stage` gate, so an unrelated field edit doesn't fire it again. An unchanged `channel` isn't re-checked against the active `LeadSourceOption`s (same rule as `PUT /leads/:id`'s `source`), since a converted Lead's source becomes the Deal's channel; a changed one must still be active (`422`). |
| `PATCH` | `/deals/:id/stage` | 🟢 | Body: `{ stage: DealStage, position?: number }`. Dedicated endpoint for the Kanban drag-and-drop (`CrmPipelineBoard`'s `@move`) so the backend can also update `status` (open/won/lost) in one transaction. **Added 2026-09-22** (FR-CRM-122): `position` is the frontend's own computed drop-index within the destination stage lane (fractional, the midpoint of its new neighbors' `position`), applied as-is when present; when omitted (the mobile dropdown-move, which has no drag geometry to compute one from) and the stage actually changed, the backend appends to the end of the destination lane instead (`MAX(position)+1`). **Does not** fire an auto Customer-Product creation on `Won`: `FR-CRM-064` was confirmed 2026-08-22 as intentionally not built (see §8.2 below); CustomerProduct creation stays a manual, client-triggered action (FR-CRM-065) regardless of stage transitions. **FR-CRM-045** (added 2026-08-22): when `AppSettings.require_signed_contract_before_won` (§8.7a) is enabled, moving *into* Won 422s (`"a signed contract is required before marking this deal Won"`) unless the Deal already has ≥1 Contract with `status: 'signed'`; checked before `status`/`stage` are saved, so a blocked transition mutates nothing. The check only fires on the actual transition (the Deal's stored `status` wasn't already Won): re-saving a Deal that's already Won (e.g. editing an unrelated field) does not re-check, so enabling the toggle later never retroactively locks editing of pre-existing Won deals that predate it. `POST /deals` enforces the same check unconditionally when the submitted `stage`/`status` resolves to Won (a brand-new Deal has no prior state to compare against). `PUT /deals/:id` enforces it with the same transition-only guard as `PATCH /deals/:id/stage`. **2026-09-10** (FR-CRM-113): same company-scoped Activity side-effect as `PUT /deals/:id` above, on the same `oldStage != deal.Stage` gate; moving into Lost counts as contact too, no different treatment than any other stage. **Updated 2026-09-24:** also accepts an optional `lost_reason` (`price`/`timing`/`competitor`/`no_budget`/`other`, else 422). When sent with a move into a Lost stage it's saved on the Deal (the Overview Pipeline's side panel asks for it); ignored for any other stage; still optional, so the Kanban drag is unchanged. The Deals Kanban now also sends `lost_reason` on a drag into Lost, after asking for it. |
| `DELETE` | `/deals/:id` | 🟢 | Soft-delete (sets `deleted_at`/`deleted_by`): recoverable, see below. |
| `PATCH` | `/deals/:id/reassign` | 🟢 | Admin/Sales Manager only. Body: `{ assigned_to: number \| null }`. Separate from the general `PUT` so a reassignment always writes its own `reassigned` audit-log entry (§8.5), regardless of what else changed. |
| `GET` | `/deals/trash` | 🟢 | Admin/Sales Manager only. Paginated list of soft-deleted Deals (same envelope as `GET /deals`). Backs `pages/admin/trash.vue`. **Added 2026-09-10**: `?search=` (case-insensitive, matches `title`); see the `GET /companies/trash` row above for the shared implementation. |
| `POST` | `/deals/:id/restore` | 🟢 | Admin/Sales Manager only. Clears `deleted_at`/`deleted_by`. |
| `PATCH` | `/deals/bulk-reassign` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[], assigned_to: number \| null}`. Backs the Deals List view's multi-select bulk toolbar. |
| `PATCH` | `/deals/bulk-tag` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[], tags: string[], mode: 'add' \| 'set'}` (`mode` defaults to `add`). |
| `PATCH` | `/deals/bulk-archive` | 🟢 | Admin/Sales Manager only. Body: `{ids: number[]}`. Soft-deletes every id in one transaction. |

> **Deal value follows its Accepted quote (2026-10-01).** Accepting a quote copies its pre-VAT taxable amount (`quoteRevenueAmount`) into the Deal server-side; the Deal then carries `value_quote_id` (all responses) and `value_quote_number` (single-deal responses only: GET/PUT `/deals/:id`, PATCH stage/reassign, POST restore). While set, a PUT with a different `value` (more than 0.005 off) is `422` `fields.value ["synced_from_quote"]`; rejecting that quote clears `value_quote_id` and leaves the value. Frontend: the value input is read-only with a "From accepted quote Q-…" link (`CrmDealValueQuoteHint`), and after a quote enters or leaves Accepted the Deal is re-read (`useQuoteDealValueRefresh`); the old client-side "Update deal value?" prompt is gone.

> **Review round 2: protected Won deals (frontend).** Every deal delete/un-win path goes through `useWonDealGuard().run(action, fn)`: `DealsTable` delete, the Kanban drag/move menu, the detail stepper and Mark Lost, the Overview save, and the Overview Pipeline side panel. `409 WON_DEAL_PROTECTED` toasts a translated "only an Admin or Sales Manager can …"; `409 REASON_REQUIRED` opens `CrmWonDealReasonModal` (required, ≤ 500 characters) and retries with `?reason=` (`dealsStore.update/updateStage/remove`'s optional `reason`). Nothing on the board is moved optimistically, so a refused or dismissed move leaves the card in place. Dragging (or stepping) a Won/Lost deal onto an open stage asks "Reopen this deal?" first. Deal create shows the Lost-reason select for a Lost stage, and create/edit put a `422`'s `fields` (`assigned_to`, `lost_reason`, …) on their inputs; a Lead convert `409` (already converted) shows a banner/toast linking the Deal it became.

### 7.2 Activities

```ts
type ActivityType = 'call' | 'email' | 'meeting' | 'line' | 'note'   // 'note' added 2026-09-10 (FR-CRM-113/114): covers both a manually-logged freeform note and a system-generated entry (a Prospect/Lead/Deal stage/status change, or a Company backdated "mark as contacted")
type ActivityRelatedType = 'contact' | 'company' | 'deal' | 'prospect' | 'lead'   // 'prospect' added 2026-09-01 for Marketing's Prospect Tasks tab (§3a); 'lead' added 2026-09-04 for FR-CRM-112's Lead-targeted Campaigns: Activity/Task share this union

interface Activity {
  id: number
  type: ActivityType
  subject: string
  notes: string
  related_type: ActivityRelatedType
  related_id: number
  created_by: string
  created_at: string
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/activities` | 🟢 | Filters: `related_type`, `related_id` (required together, not required at all), `type`. Backs the timeline on Deal/Company/Contact detail pages when filtered; omitting both filters returns every Activity system-wide (paginated, `-created_at` sort) and backs the cross-entity `/crm/activities` list page (**added 2026-09-08**, `FR-CRM-030`). **2026-09-25 (server-side paging for `/crm/activities`):** `related_type` may now be sent alone (every activity on that kind of record; `related_id` without `related_type` is still a 400); new `search` (ILIKE on subject/notes **or** the linked record's display name; `%`/`_`/`\` match literally). New `include_stage_changes=true` interleaves Deal stage-change history (the `deal`/`stage_changed` audit rows `GET /audit-log` already exposes to every pipeline role) into the same list via a SQL `UNION ALL`, so it is filtered, counted, sorted (`created_at`, newest first by default) and paged server-side. Those rows come back as `{ kind: "stage_change", type: "stage_change", related_type: "deal", related_id: <deal id>, from_stage, to_stage, created_by, created_at }`; real activities get `kind: "activity"` (ids are unique per kind only: key rows by kind+id). `type=stage_change` narrows to stage rows, any other `type` or a `related_type` other than `deal` drops them, and `search` matches a stage row's from/to stage or its Deal's title. Ignored (plain list returned) for a role outside the audit-log gate (e.g. Production). Without the flag the response is exactly the plain Activity list, so detail-page timelines are unaffected. |
| `POST` | `/activities` | 🟢 | Create: `FR-CRM-031`'s manual entry form. Body gained an optional `created_at` (**2026-09-10**, FR-CRM-114) letting a caller backdate the entry (rejected with a validation error if in the future); omitted, the server stamps the current time as before. Used by the Company detail page's "Add Activity" modal's Date field (defaults to today) to let a user mark a Company as contacted "now" or on a chosen past date without a separate override mechanism. **Changed 2026-12-30 (`FR-CRM-146`):** the first `call`, `email`, `meeting` or `line` (LINE chat, added 2026-12-31) on a Lead still in the default status moves it to the next active one (New to Contacted), and the response then also carries `lead_status`, the new status. A `note` doesn't move it, and neither does a caller who couldn't change the Lead's status, or a next status flagged qualified, disqualified or parked. The activity also closes the alert Tasks it answers (§8.7c). |
| `PUT` | `/activities/:id` | 🟢 | Edit (**2026-12-04**): **author only** (`created_by_id` = caller; anyone else, managers and Admin included, `403`). Body `ActivityUpdatePayload` `{ type?, subject, notes, mentioned_user_ids? }`: `type` omitted keeps it; `subject`/`notes` are replaced and can't both be blank (`422` on `notes`). The record it's on and `created_at` can't change. Mentions re-resolve against the new notes; only a teammate not already mentioned is notified. Stamps `edited_at`. Activities now also return `created_by_id` and `edited_at` (`null` until edited). Frontend: the pencil on your own entries in `CrmActivityTimeline` opens `CrmActivityEditor` in place (`activitiesStore.update`). |
| `DELETE` | `/activities/:id` | 🟢 | Delete. |

Also **2026-09-10** (FR-CRM-113): saving a stage/status change on a Prospect, Lead, or Deal now creates a company-scoped Activity (`type: 'note'`) as a side effect, in the same transaction as the save; see the `PUT /prospects/:id`, `POST /prospects/:id/convert`, `PUT /leads/:id`, `POST /leads/:id/convert`, `PUT /deals/:id`, and `PATCH /deals/:id/stage` rows below. This is what makes Company `last_activity_at` (§4, FR-CRM-108) advance from pipeline activity, not only from a manually-logged Activity. Skipped when the record has no linked `company_id`.

### 7.3 Tags

```ts
type TagCategory = 'Tier' | 'Industry' | 'Priority'
type TagStatus = 'active' | 'inactive'

interface Tag {
  id: number
  name: string
  category: TagCategory
  description: string
  status: TagStatus
  created_at: string
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/tags` | 🟢 | Filters: `category`, `status`, `search` (name). Backs `pages/crm/tags/index.vue`. |
| `POST` | `/tags` | 🟢 | Create. |
| `PUT` | `/tags/:id` | 🟢 | Update. |
| `DELETE` | `/tags/:id` | 🟢 | Soft-delete (`status: 'inactive'`). |

### 7.4 Quotes

```ts
type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired'
type QuotePriceType = 'excl_tax' | 'incl_tax'   // see "Quote totals" below: incl_tax backs VAT out of the prices

interface QuoteItem {
  description: string
  qty: number
  price: number
  product_id?: number | null   // optional: set by the item's Product picker (CrmQuoteItemsEditor); the
                          // handler snapshots that Product's current name/price into description/price
                          // at save time (not a live reference), then the item behaves like any other
                          // row. Left unset, the item is pure free-text, unchanged from before this
                          // field existed. FR-CRM-062.
  discount_percent?: number   // 0-100, reduces this item's own line total; independent of the
                          // whole-quote discount_total below. Added 2026-08-23 (quotation-builder
                          // rebuild), closing the discount gap noted on FR-CRM-040.
}

interface Quote {
  id: number
  deal_id: number
  items: QuoteItem[]
  number?: string   // generated document number (e.g. "QT2026080004"), assigned once at create time,
                          // never user-edited. Quotes created before this field existed have none.
                          // Added 2026-08-23.
  scope_of_work: string   // added 2026-08-22; whole-quote narrative (deliverables/phases/terms),
                            // distinct from each QuoteItem's own short description
  validity_date: string | null
  status: QuoteStatus
  file_name?: string
  file_url?: string
  file_size?: number
  uploaded_at?: string
  // All added 2026-08-23 (quotation-builder rebuild); see composables/utils/useQuoteTotals.ts for how
  // they combine into the totals block, mirroring the backend's utils.ComputeQuoteTotals so the two
  // never disagree (subtotal -> discount_total -> vat -> wht -> grand total).
  reference_number?: string | null
  issue_date: string | null
  credit_days: number
  price_type: QuotePriceType
  vat_enabled: boolean
  wht_enabled: boolean
  wht_rate: number
  discount_total: number
  notes: string | null
  internal_notes: string | null
  // Set only on Quotes created via Upload below: the outcome of best-effort
  // field extraction from a FlowAccount PDF export (internal/utils/flowaccount_extract.go).
  // Added 2026-08-23.
  extraction_status?: 'ok' | 'partial' | 'failed'
  extraction_warnings?: string[]
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/deals/:dealId/quotes` | 🟢 | List quotes for a Deal: `FR-CRM-040`/`041`. Real per-Deal CRUD (`internal/handlers/quotes.go`, `stores/quotes.ts`), no longer a mock array embedded in the Deal detail page. |
| `POST` | `/deals/:dealId/quotes` | 🟢 | Create a line-item quote: accepts `items`/`scope_of_work`/`validity_date`/`status` only; the rest of `Quote`'s fields are edited afterward on `pages/crm/quotes/[id].vue` via `PUT`, not set at create time. |
| `POST` | `/deals/:dealId/quotes/upload` | 🟢 | Upload a PDF quote in place of line items (§6.1): sets `file_name/file_url/file_size/uploaded_at`. **Widened 2026-08-23**: if the PDF looks like a FlowAccount quotation export, `utils.ExtractFlowAccountQuote` (`internal/utils/flowaccount_extract.go`) also best-effort pre-fills `items` (incl. per-item `discount_percent`), `scope_of_work`, `reference_number`, `issue_date`, `vat_enabled`, `wht_enabled`/`wht_rate`, and `notes` from it, recording the outcome on `extraction_status`/`extraction_warnings`. Purely additive and never fatal: a PDF that isn't a FlowAccount export, or one extraction can't make sense of, still uploads exactly as before (`items` empty, `extraction_status: 'failed'`, no error surfaced); a `'partial'` result still pre-fills what it found; the rep reviews/corrects everything on `pages/crm/quotes/[id].vue` before Sending regardless, same trust model as the Deal pre-fill (`FR-CRM-046`). See the doc comment on `flowAccountGlyphFix` for the one FlowAccount-template-specific text-extraction bug it corrects (a broken glyph mapping in the embedded font, not a general Thai-PDF limitation). |
| `GET` | `/quotes?search=&page=&per_page=` | 🟢 | **Added 2026-10-01**: list/search quotes across all Deals for the global search bar (`components/Crm/GlobalSearch.vue`'s Quotes group → `quotesStore.search()`). `search` is a case-insensitive substring match on `number`, `reference_number` or the parent Deal's `title`; newest first. Same paginated envelope as `GET /deals` (`data, page, per_page, total, total_page, next, prev`). Each row is the Quote (effective `status`) plus `deal_title`. Quotes on soft-deleted Deals are excluded. Admin/Sales Rep/Sales Manager/Marketing (Production `403`); no per-rep row scoping, same as `GET /deals`. |
| `GET` | `/quotes/:id` | 🟢 | Fetch a single Quote (effective `status`) plus `deal_title`, read-only (no `CanWrite` check), for the full-page Quote editor (`pages/crm/quotes/[id].vue`), reached by direct link/URL or a global-search result. Production `403`; `404` if missing or its Deal is soft-deleted. Originally **added 2026-08-23** for the quotation-builder rebuild. |
| `PUT` | `/quotes/:id` | 🟢 | **Widened 2026-08-23**: updates every field above except `id`/`deal_id`/`number`/`file_*`/`uploaded_at`: `items` (incl. per-item `discount_percent`), `scope_of_work`, `validity_date`, `status`, `reference_number`, `issue_date`, `credit_days`, `price_type`, `vat_enabled`, `wht_enabled`, `wht_rate`, `discount_total`, `notes`, `internal_notes` (`stores/quotes.ts`'s `QuoteUpdatePayload`). Existed on the backend before this rebuild but had no UI caller until the new editor page. **Status transitions and the Accepted/Rejected lock are enforced server-side (2026-10-01, `sales-system-api` review round 2):** draft→sent/accepted/rejected, sent→draft/accepted/rejected, accepted→rejected only, rejected→none; anything else, or accepting an expired quote, → `409`. `expired` is never accepted as a value (read-derived: the editor sends a stored-Sent quote's `sent`). An Accepted or Rejected quote is read-only: a body that changes any field other than `status` → `409` ("duplicate it to revise"); resending the stored values unchanged is fine (the frontend always sends the full payload, e.g. `updateStatus()`). Accepting while the Deal already has an Accepted quote → `409`, so the editor marks the others Rejected first. The editor disables every field but Status on an Accepted or Rejected quote and offers **Duplicate to revise**; see the lifecycle note below the table. |
| `DELETE` | `/quotes/:id` | 🟢 | Delete: Draft quotes only (`409` otherwise, Review round 2); the Deal's Quotes tab shows the delete action for Drafts only. |
| `POST` | `/quotes/:id/duplicate` | 🟢 **added 2026-09-27** | No body. Same permission as creating a Quote (Admin/Sales Rep/Sales Manager/Marketing; Sales Rep and Marketing must own the Deal or it must be unassigned, else `403`; Production `403`). `201 { data: Quote }`: a new Quote on the **same Deal**. Copied: `items` (as saved, Product prices are not re-read), `scope_of_work`, `reference_number`, `credit_days`, `price_type`, `vat_enabled`, `wht_enabled`, `wht_rate`, `discount_total`, `notes`, `internal_notes`. Set fresh: a new `QT…` `number`, `status: 'draft'`, `issue_date` = today (`YYYY-MM-DD`), `validity_date` = today + the original's `issue_date`-to-`validity_date` gap if both parse, else today + `credit_days` if > 0, else `null`. Not copied: `file_*`, `uploaded_at`, `extraction_status`/`extraction_warnings`. `404` quote/deal. Frontend: a **Duplicate** button on `pages/crm/quotes/[id].vue` and a copy icon per line-item Quote on the Deal's Quotes tab (`composables/utils/useDuplicateQuote.ts` → `quotesStore.duplicate()`), which toasts the new number once it lands and opens the new draft. |
| `GET` | `/quotes/:id/export-pdf` | 🟢 | `FR-CRM-042`: returns a generated PDF (`github.com/go-pdf/fpdf`): line items table, Deal/Company/Contact header, validity date, status. Read-only, same access level as List (no `CanWrite` ownership check). **Updated 2026-08-22**: renders `scope_of_work` (if set) as a wrapped paragraph above the line-items table; `utils.RenderLineItemsTable` (shared with Contract's export, §8.1) now wraps a multi-line `QuoteItem.description` onto a properly height-sized row (via `SplitLines`+`MultiCell`) instead of clipping it to a fixed single-line cell. |

> **Review round 2: quote lifecycle (frontend).** `useQuoteLifecycle.ts` mirrors `models.CanTransitionQuoteStatus`: status selects (the editor and the Deal's Quotes tab) offer only the allowed moves from the saved status (draft → sent/accepted/rejected, sent → draft/accepted/rejected, accepted → rejected, rejected → none; never accept an `expired` one). An Accepted or Rejected quote is fully read-only in `pages/crm/quotes/[id].vue`; every field but Status sits in a disabled `<fieldset>` and Save sends `{ status }` alone (`quotesStore.updateStatus`, which does that for any locked quote so a re-serialised date can't read as a change). The supersede prompt now offers Reject-others or Cancel only (one Accepted quote per Deal). Delete shows for Draft quotes only. `revision_no`/`revision_of_id` render as a "Rev N" badge (list and editor) and a "Revision of QT…" link. A `422`'s `fields` go onto the editor's inputs (`items[i].qty|price|discount_percent` → that row's inputs, plus `discount_total`, `wht_rate`, `issue_date`, `validity_date`); `409`s (`CONFLICT` for every rule, told apart by message) toast translated copy with a Reload action where the saved copy differs.

> **2026-10-01: `GET /quotes/:id` actually registered.** The row above used to say "Added 2026-08-23", but the API never routed it, so every request was a `404` (a Quote opened by URL showed "not found" unless the Deal's Quotes tab had already loaded it) until `sales-system-api` `feat/quote-search`. The response now also carries `deal_title`.

> **2026-12-02: company quotation template (FR-CRM-042).** `GET /quotes/:id/export-pdf` now renders a bilingual Thai/English company quotation: letterhead from the `/admin/settings` company fields (below), customer and sales-contact panels, a paginated line-item table, totals exactly as `ComputeQuoteTotals`, the grand total in Thai words, notes, the standard `quote_terms` and signature blocks. Stacked Thai marks (ที่, น้ำ) render correctly. Same path, content type and file name.

> **2026-09-27: Thai PDFs and a VAT fix.** `GET /quotes/:id/export-pdf` and `GET /contracts/:id/export-pdf` (§8.1) now embed a Thai font (Sarabun), so Thai text (names, addresses, scope, line items) renders instead of garbling. The branch line prints `Tax ID: 0105555555555 (สำนักงานใหญ่)` / `(สาขาที่ 00001)`, or `Branch: สาขาที่ 00002` when there's no tax ID; other labels stay English. No response-shape change. Separately, `vat_enabled: false` on `POST /deals/:dealId/quotes` (and on a FlowAccount upload with no VAT) used to be stored as `true`; it's now kept. Quotes saved under the bug are not rewritten.

> **Quote totals (2026-10-01: double-VAT fix, satang rounding).** `utils.ComputeQuoteTotals` (API) and `useQuoteTotals` (frontend) compute, operation for operation and rounding every step to satang (half up, `roundSatang`): line = qty × price × (1 − discount_percent/100); subtotal = Σ lines; net = subtotal − `discount_total`. **`excl_tax`** (default): taxable = net, VAT = taxable × 7%. **`incl_tax`**: the prices already contain VAT, so it's backed out; taxable = net × 100/107, VAT = net − taxable (taxable + VAT is exactly what was quoted). With `vat_enabled: false` both are taxable = net, VAT 0. WHT = taxable × `wht_rate`% (always on the pre-VAT amount); grand total = taxable + VAT − WHT. Until this date `incl_tax` was a label only and VAT was added on top again, overstating every tax-inclusive quote with VAT on by 7%, in its PDF total, the Outstanding Balance receivable, the Deal's Payments tab and the Quotes-expiring report. Revenue (`quoteRevenueAmount`, and the Deal value the API copies from an Accepted quote; see `value_quote_id`) is the taxable amount; the receivable (`dealReceivable()` / `utils.DealReceivable`) is taxable + VAT. Rows are now rounded per line, so a receivable can differ from before by a satang. The PDF shows "Amount before VAT" and "VAT (7%, included)" for a tax-inclusive quote.

> **One Accepted quote per Deal (frontend, 2026-10-01).** Accepting a Quote (editor Save, or the Deal's Quotes tab) while another quote on the same Deal is already Accepted asks whether to mark those Rejected (`useSupersedeAcceptedQuotes`, `CrmSupersedeAcceptedQuotesModal`): **Mark as Rejected** rejects them first and then accepts this one; **Cancel** (or closing the dialog) accepts nothing. There's no "keep them Accepted": the API allows one Accepted quote per Deal (`409` "quote … is already accepted" otherwise, shown as `crm.quotes.conflict.otherAccepted`). If a rejection fails, its error is shown and this quote isn't accepted.

> **Updated 2026-12-30 (FR-CRM-145):** sending goes through `CrmSendQuoteModal`, still frontend-only: `PUT /quotes/:id` with `status: 'sent'` and a `validity_date`, then `GET /quotes/:id/export-pdf` (after the save, since the PDF is stamped DRAFT until then), `POST /activities`, `POST /tasks`, `PATCH /deals/:id` (only a missing close date) and `PATCH /deals/:id/stage`. A failure after the save is reported on its own and the rest still run.
>
> **"Send to Customer" (added 2026-09-10) is frontend-only, same `PUT /quotes/:id` underneath.** `pages/crm/quotes/[id].vue` now has a dedicated, confirmed "Send to Customer" action (shown only while `status === 'draft'`) instead of `status → sent` being just another field on the generic Save button; it still calls the same `PUT` with `status: 'sent'` plus whatever else the form currently holds, and shows a confirmation dialog first since sending is presumed one-way (the app never emails the Quote itself; the confirmation copy says so). This is a UI-only gate, not a new backend rule; see the "No transition validation" note on the `PUT /quotes/:id` row above.

> **Uploaded (PDF) Quotes can now also change status**, via a small inline status `<select>` on `pages/crm/deals/[id]/quotes.vue` (the Deal's Quotes tab): previously only a manually-built Quote's own editor page (`pages/crm/quotes/[id].vue`, items-only) exposed the `status` field at all, so an uploaded Quote could never leave `draft` from the UI. `quotesStore.updateStatus(id, status)` (`stores/quotes.ts`) rebuilds the full `QuoteUpdatePayload` from the already-loaded Quote (items/scope_of_work/etc. unchanged) since `PUT /quotes/:id` has no lighter partial-update mode, then calls `update()` as normal.

> **`expired` is read-derived, never stored.** `Quote.Status` in the database is only ever `draft`/`sent`/`accepted`/`rejected`: `expired` is computed at read time by `Quote.EffectiveStatus()` (`internal/models/quote.go`): a `sent` Quote whose `validity_date` has passed reports as `expired` without mutating the stored `status` column. `internal/handlers/quotes.go` applies this via `withEffectiveStatus`/`withEffectiveStatuses` so **every** endpoint above that serializes a Quote (List, Get, Create, Update, and Export-PDF) returns/renders the effective status, not the raw stored one.

> **`FR-CRM-046` data hand-off is frontend-only, no API change.** `POST /deals/:dealId/quotes`'s request body is unchanged: `pages/crm/quotes/create.vue` (the modal's 2026-08-23 full-page replacement, `CrmAddQuoteModal` before it) pre-fills `scope_of_work` with `deal.title` and one `items[]` row with `qty: 1, price: deal.value` (description left blank, all fields editable) client-side before the same request fires, so the request the backend receives looks identical to a manually-typed one. `QuoteItem.description` has never had a backend-side non-empty check; it's only ever been a frontend `rules="required"` on the form field, and that rule was removed 2026-08-23 alongside this change.

### 7.4a Quote Templates (`FR-CRM-116`, added 2026-09-11)

A named, deal-independent snapshot of a Quote's items/scope/pricing: a reusable starting point for a *future* Quote, not attached to any Deal itself. Any Sales role (Admin/Sales Rep/Sales Manager: `salesPipelineRoles`, same group as `/deals`) can save, list, use, and delete one; there is deliberately no Update endpoint (delete-and-resave covers the rare case a saved template needs changing) and no soft-delete/trash (plain hard delete, mirroring `Quote`'s own "hard-deleted server-side" convention).

```ts
interface QuoteTemplate {
  id: number
  name: string
  items: QuoteItem[]        // same shape as Quote.items (§7.4); re-snapshotted from the current Product catalog on save, same as Quote's own snapshotQuoteItems
  scope_of_work: string
  price_type: QuotePriceType
  vat_enabled: boolean
  wht_enabled: boolean
  wht_rate: number
  discount_total: number
  notes: string
  created_at: string
}
```

Deliberately excludes every deal-specific `Quote` field (`validity_date`, `reference_number`, `status`, `issue_date`, `credit_days`, `internal_notes`): a template is meant to be applied to a brand-new Quote, not carry forward state that only makes sense for the Quote it was saved from.

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/quote-templates` | 🟢 | List every saved template, newest first. Not paginated: expected to stay small. |
| `POST` | `/quote-templates` | 🟢 | Save one: `name` required, everything else optional (defaults `price_type` to `excl_tax`). Frontend: a "Save as Template" button on `pages/crm/quotes/[id].vue`'s full editor, capturing its current `items`/`scope_of_work`/pricing-and-tax form state. |
| `DELETE` | `/quote-templates/:id` | 🟢 | Hard delete, no confirmation gate server-side (frontend shows `CrmConfirmDeleteModal` before calling this). |

> **Applying a template on `pages/crm/quotes/create.vue`** is frontend-only, no dedicated "create from template" endpoint. Picking one from a "Start from Template" dropdown pre-fills `items`/`scope_of_work` (this step-1 form's only fields) directly; the template's `price_type`/`vat_enabled`/`wht_enabled`/`wht_rate`/`discount_total`/`notes` (fields this step doesn't expose) are stashed and applied via a follow-up `PUT /quotes/:id` immediately after the normal `POST /deals/:dealId/quotes` create call succeeds: two requests, not one, since the create endpoint's DTO doesn't accept those fields. If that second call fails, the Quote still exists (created with the template's items/scope but default pricing): the rep is warned to double-check pricing/tax on the next screen rather than shown a blocking error that would invite a duplicate-creating retry.

### 7.5 Payments

```ts
type PaymentMethod = 'cash' | 'transfer' | 'card' | 'other'

interface Payment {
  id: number
  deal_id: number
  amount: number              // cash actually received; NET of withholding tax (2026-09-27)
  paid_at: string
  method: PaymentMethod
  note: string
  // Added 2026-09-27:
  wht_amount: number          // never null, default 0; WHT the customer deducted; counts as settled
  wht_certificate_received: boolean   // default false; the 50 ทวิ certificate has arrived
  document_number: string | null      // FlowAccount receipt / tax-invoice number; trimmed, blank → null, max 64
  installment_id: number | null       // a PaymentInstallment (§7.5a) on the SAME Deal
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/deals/:dealId/payments` | 🟢 | `{ payments: Payment[], total_paid, total_wht, total_settled }`. **Changed 2026-09-27**: `total_paid` = Σ `amount` (meaning unchanged), `total_wht` = Σ `wht_amount`, `total_settled` = `total_paid + total_wht`. Backs the Deal's Payments tab (`stores/payments.ts`: `totalForDeal`/`whtForDeal`/`settledForDeal`), which shows Total Paid / Withholding Tax / Total Settled / Remaining (receivable − settled, where receivable follows the Outstanding Balance report: the latest Accepted Quote's taxable amount + VAT, else the deal value, shown under the figure). |
| `POST` | `/deals/:dealId/payments` | 🟢 | Create: backs `components/Crm/AddPaymentModal.vue`. Body: `{ amount (>0, required), method?, paid_at? (RFC 3339, default now), note?, wht_amount? (>=0), wht_certificate_received?, document_number?, installment_id? }` → `201`. `422` keys: `amount` (missing/≤0), `method`, `wht_amount` (negative), `document_number` (>64 chars), `installment_id` (`invalid`, not a positive integer or another Deal's, or `not_found`). The modal defaults Paid On to today and offers a "Fill WHT" helper (WHT = amount received × WHT / (100 + VAT − WHT), `composables/utils/usePaymentTax.ts`). **Updated 2026-10-01:** the rates come from the Deal's latest Accepted Quote (`paymentTaxRates()`): its `wht_rate` when `wht_enabled`, else 3%; VAT 7%, or 0 when it has `vat_enabled: false`. No Accepted Quote: 3% at 7% (× 3 / 104). |
| `PUT` | `/payments/:id` | 🟢 **added 2026-09-27** | **Real partial merge**: only keys present change; same fields/validation as POST. `"installment_id": null` unlinks (omitting it keeps the link); `"document_number": null`/`""` clears it; `deal_id` can't change. `200 { data: Payment }`; `404` payment/deal, `403`, `422`. Frontend: the same modal in edit mode (pencil icon per row), typically to tick "50 ทวิ received" later or add the FlowAccount number once issued. The table flags a payment with WHT but no certificate yet ("50 ทวิ pending"). |
| `DELETE` | `/payments/:id` | 🟢 | Delete. |

> **Review round 2: payment guards (frontend).** `CrmAddPaymentModal` emits `submit(payload, report)`; the Payments tab calls `report(err)` (`usePaymentSaveErrors`) before its own toast. `422 amount ["exceeds_receivable"]` shows on Amount plus a warning banner and turns Save into **Record anyway**, which resends the same body with `allow_overpayment: true` (editing the amount/WHT or reopening clears it). `422 paid_at` (after today) shows on the date, `422 deal_id` (Lost deal) toasts, and the `409` (document number already on another payment) shows on Document No. Payment `DELETE` is a soft delete server-side; the UI copy is unchanged. A schedule/installment `422 exceeds_receivable` (e.g. the Accepted quote changed since the page loaded) toasts a translated message and re-reads quotes/installments.

### 7.5a Payment Installments (added 2026-09-15)

A planned payment schedule, defined before money actually arrives: distinct from Payment above. No status field: every read derives paid/partial/overdue/upcoming via a **cumulative waterfall** allocation against the Deal's actual Payment total (`utils.ComputeInstallmentStatuses`, sorted by `due_date`, money applied to the earliest-due installment first; no explicit link between a specific Payment and a specific installment). **Changed 2026-09-28:** `overdue` starts on the calendar day *after* `due_date` (server TZ, Asia/Bangkok); an unpaid installment due today is `upcoming`/`partial`; `paid` tolerates a 0.005-baht shortfall (`utils.MoneyEpsilon`), since cash + WHT sums often land a hair short. A Payment's `installment_id` settles that installment first; the rest is applied earliest-due-first.

```ts
interface PaymentInstallment {
  id: number
  deal_id: number
  amount: number
  due_date: string
  note: string
}

type PaymentInstallmentStatusValue = 'paid' | 'partial' | 'overdue' | 'upcoming'

interface PaymentInstallmentStatus {
  installment: PaymentInstallment
  covered: number // how much of `installment.amount` has been paid, cumulatively
  status: PaymentInstallmentStatusValue
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/deals/:dealId/payment-installments` | 🟢 | List a Deal's installments, each wrapped in its derived `PaymentInstallmentStatus`. Backs the "Payment Schedule" section on `pages/crm/deals/[id]/payments.vue`. |
| `POST` | `/deals/:dealId/payment-installments` | 🟢 | Create. `amount` must be > 0, `due_date` is required. No validation against the Deal's value or existing installments: permissive, matching `Payment`'s own lack of a "can't exceed deal value" check. Returns a plain `PaymentInstallment` (not wrapped in a status: the frontend refetches the list after add/remove rather than optimistically patching, since one installment's status can shift every sibling installment's derived status too). |
| `PUT` | `/payment-installments/:id` | 🟢 | Edit. Same validation as Create. No edit UI on the frontend yet (only Add/Delete, mirroring Payment's own UI): exists for API completeness and reachable directly. |
| `DELETE` | `/payment-installments/:id` | 🟢 | Delete. |
| `POST` | `/deals/:dealId/payment-installments/bulk` | 🟢 **added 2026-09-16** | Body: `{ installments: [{amount, due_date, note}] }`; creates every row in one batch insert + one summary audit-log entry (`bulk_created_payment_installments`), mirroring `CampaignHandler.BulkCreateTasks`'s shape, instead of the frontend looping N calls to the single-row `POST` above (which would also write N separate audit-log rows for one user action). The frontend computes the actual split (equal amounts, spaced due dates); this endpoint only validates each row with the same per-row rules as Create and inserts; non-empty array required, the whole batch fails together if any row is invalid (no partial insert). Backs the "Generate Schedule" modal on the Payment Schedule section. **Updated 2026-10-01:** the batch is rejected (`422`, `fields.installments: ["exceeds_receivable"]`, nothing inserted) when the Deal's existing installments (paid ones included) plus the batch would total more than its receivable; the Outstanding Balance rule (latest Accepted Quote's taxable + VAT when priced, else the Deal value), to the satang; no check when that receivable is 0. The single-row `POST` stays unchecked. The modal defaults its total to receivable − existing installments (rounded to satang, not receivable − payments as before) and blocks Save with a message above that amount. Monthly due dates are clamped to month end, stepping from the first due date (Jan 31 → Feb 28 → Mar 31; `addMonths` in `useDateOnly.ts`), instead of overflowing (Jan 31 → Mar 3). |

> **Allocation changed 2026-09-27** (response shape unchanged). Each payment settles `amount + wht_amount`. A payment with `installment_id` pays its own installment first; anything above that installment's amount joins the pool. All other money still goes to the earliest-due installments first, with no linked payments, results are identical to before. `DELETE /payment-installments/:id` sets `installment_id = null` on payments linked to it (they're kept; their money goes back into the pool): the Payments tab refetches payments after deleting an installment, and installments after every payment change.

Feeds two other surfaces: the Outstanding Balance report's `aging` field (§8.4 below) and a `payment_installment` `NotificationRule` entity type (§8.7c) that reminds the Deal's assigned rep when an installment is due soon or overdue; `NotificationRule.entity_type`'s column was widened from `varchar(16)` to `varchar(32)` since `"payment_installment"` (20 chars) didn't fit the old width.

### 7.6 Tasks

```ts
type TaskStatus = 'pending' | 'done'
type TaskRelatedType = ActivityRelatedType   // 'contact' | 'company' | 'deal' | 'prospect' | 'lead'
// Plain triage label, no workflow behavior attached (unlike TaskStatus): added 2026-08-22.
type TaskPriority = 'low' | 'medium' | 'high'

interface Task {
  id: number
  related_type: TaskRelatedType
  related_id: number
  title: string
  description: string   // added 2026-08-22; free-text elaboration on title, optional
  due_date: string
  status: TaskStatus
  priority: TaskPriority   // added 2026-08-22; defaults 'medium'
  assigned_to: number | null
  campaign_id: number | null   // added 2026-09-04: optional link to a Campaign (§7.7); null for ordinary, ungrouped Tasks
  notified_at: string | null   // set once the due-date reminder email has been sent for this Task, so the 15-min ticker doesn't re-send it
  auto_closed_at: string | null   // added 2026-12-30: when the server closed an alert Task whose reason was gone; null when a person completed it
  created_at: string
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/tasks` | 🟢 | Filters: `related_type`+`related_id`, `status`, `assigned_to`, `campaign_id` (added 2026-09-04, §7.7). `status=pending` powers the dashboard's team task list (My day's "Whole team" view for managers since 2026-12-05; was the "Upcoming Follow-ups" widget) across all related records: support that query without requiring `related_type`/`related_id`. **2026-09-04**: filtering logic extracted into `applyTaskFilters` (`internal/handlers/filters.go`), matching the existing `applyCompanyFilters`/`applyDealFilters` pattern; behavior unchanged for the filters that already existed. **2026-09-25 (server-side paging for `/crm/tasks`):** also accepts `related_type` alone (every task on that kind of record); `assigned_to=unassigned`; `search` (ILIKE on title/description **or** the linked record's display name, Deal title, Contact/Company/Prospect/Lead name; `%`, `_` and `\` match literally, as in every search filter since 2026-09-25); `business_unit` (tasks whose linked Deal/Prospect/Lead has that business unit, Contact/Company-linked tasks never match); `due_from` (inclusive) / `due_before` (exclusive) bounds on `due_date`, each an RFC 3339 timestamp (the Tasks page sends the viewer's local midnight as a UTC instant, so "today" is the viewer's today) or a bare `YYYY-MM-DD` (UTC midnight); an unparseable value is a 422. `sort` allows `created_at` (default `-created_at`), `due_date`, `title`. The Tasks page issues one query per due-date group (Overdue: `status=pending&due_before=<today>`; Today: `due_from=<today>&due_before=<tomorrow>`; Upcoming: `due_from=<tomorrow>`; Done: `status=done`), each paged independently. **Changed 2026-09-28:** a bare `YYYY-MM-DD` `due_from`/`due_before` means Asia/Bangkok midnight (the Tasks page sends RFC 3339, unaffected). |
| `POST` | `/tasks` | 🟢 | Create. Body now also accepts `description`/`priority` (both optional, `priority` defaults `medium` server-side if omitted/blank). |
| `PATCH` | `/tasks/:id` | 🟢 **added 2026-08-22** | Update `title`/`description`/`due_date`/`priority`/`assigned_to`: `related_type`/`related_id` stay immutable after creation (same immutability rule as Contract's `quote_id` and CustomerProduct's `product_id`), and `status` changes still go through the dedicated toggle endpoint below, not this one. Ownership-gated via `CanWrite` against both the task's current assignee and the incoming `assigned_to`, mirroring `BulkReassign`. |
| `PATCH` | `/tasks/:id/toggle` | 🟢 | Flips `pending`⇄`done`: mirrors `stores/tasks.ts`'s `toggleDone`. Optional body `{ outcome }` (**added 2026-12-04**): `interested` / `not_now` / `not_interested` / `no_answer` / `wrong_contact`, stored on `tasks.outcome` when the call marks the task done (unknown value: 422); reopening clears it, and `auto_closed_at` too (2026-12-30: an alert Task reopened after its reason was gone stays open as an ordinary Task). Optional `status` (**added 2026-12-30**, `pending` / `done`, else 422) is the status to go to: a Task already there is returned unchanged. The frontend always sends it, so Done on a Task the server has just closed can't reopen it. No body = a flip, done without an outcome, as before. The frontend asks for it only on campaign tasks (the Done menu's "How did it go?"). |
| `DELETE` | `/tasks/:id` | 🟢 | Delete. |
| - | *(reminder notifications)* | 🟢 | `FR-CRM-032`'s "notification on due" is now built as email: a new `internal/notifier` package runs a 15-minute ticker, sends via `internal/utils/mailer.go`, and sets `Task.notified_at` so a Task is only ever notified once. It degrades safely (silently no-ops) if no `SMTP_*` env vars (`SMTP_HOST`/`SMTP_PORT`/`SMTP_USERNAME`/`SMTP_PASSWORD`/`SMTP_FROM`, see `.env.example`) are configured: an operator must supply real SMTP credentials for reminders to actually send. Push notification is not built. **Updated 2026-12-02, in-app.** The same pass now writes a per-user `task_due` notification (same transaction as the `notified_at` claim, so still at most once), and a task still pending 24 h after its due date gets one `task_overdue` notification (`overdue_notified_at`); a workflow rule's alert Task notifies its owner on creation; a changed `due_date` re-arms both. Read via `GET /notifications` (the top-bar bell): rows below. |
| `GET` | `/notifications` | 🟢 | **Added 2026-12-02 (`FR-CRM-032`/`034`).** The caller's own in-app notifications, newest first, paginated; `unread=true` narrows. Row: `{ id, kind: 'task_due'\|'task_overdue'\|'mention', task_id, activity_id, actor_id, title, body, read_at, created_at, related_type, related_id, related_name, actor_name, task_status?, due_date? }`; the related record is resolved from the Task/Activity at list time; a deleted source hides the row. Any authenticated role. Backend contract: `sales-system-api` `biz_spec/api-system-spec.md` §7.8. |
| `GET` | `/notifications/unread-count` | 🟢 | `{ data: { count } }`: the bell's badge. |
| `PATCH` | `/notifications/:id/read` / `/notifications/read-all` | 🟢 | Mark one (returns the row; another user's id is a 404) / all (`{ data: { updated } }`) read. |
| `POST` | `/activities` → `mentioned_user_ids` | 🟢 | **Added 2026-12-02 (`FR-CRM-034`).** Optional ids sent with the note; each active, non-author user still written as `@First Last` in `notes` gets a `mention` notification. `Activity.mentioned_user_ids` records them (null on older activities). |

### 7.7 Campaigns (`FR-CRM-110`/`111`/`112`, added 2026-09-04)

Groups Tasks into a named, dated outreach push (e.g. "Q3 2026 win-back") so progress can be tracked as a batch rather than via an ad-hoc Task-title convention. Company targeting builds on the FR-CRM-108 Companies `stale_days`/`has_won_deal` filters. **FR-CRM-112** extended this from Company-only to also target Leads and Contacts, and added `upsell`/`new_channel` campaign types alongside `win_back`: one Marketing team follows up on existing Companies (upsell), another runs outreach across Leads/Contacts/Companies together (new_channel).

```ts
type CampaignType =
  | 'win_back'        // Win-Back (ดึงลูกค้าเก่ากลับมา)
  | 'upsell'          // Upsell (ขายเพิ่ม)
  | 'cross_sell'      // Cross-Sell (ขายสินค้าที่เกี่ยวข้อง)
  | 'renewal'         // Renewal (ต่ออายุ)
  | 're_engagement'   // Re-Engagement (กระตุ้นลูกค้าที่เงียบหาย)
  | 'lead_nurturing'  // Lead Nurturing (ติดตามลีด)
  | 'promotion'       // Promotion (โปรโมชัน)
  | 'event_follow_up' // Event/Webinar Follow-up (ติดตามหลังงาน)
  | 'new_channel'     // retired 2026-12-05: accepted and kept on older campaigns, not offered
// Any type can target any Companies, Leads or Contacts. Wizard defaults:
// Company win_back, Lead lead_nurturing, Contact re_engagement.

// Every ActivityRelatedType/TaskRelatedType value except deal/prospect is a
// valid Campaign target; see IsValidCampaignTargetType, internal/models/activity.go.
type CampaignTargetType = 'company' | 'lead' | 'contact'

interface Campaign {
  id: number
  name: string
  type: CampaignType
  created_by: number | null
  created_at: string
}

interface CampaignProgress {
  total: number       // Tasks under this Campaign
  done: number
  pending: number
  converted: number    // distinct targets with a Won Deal created on/after the Campaign's created_at
  outcomes: Record<'interested' | 'not_now' | 'not_interested' | 'no_answer' | 'wrong_contact', number>  // added 2026-12-04
  open_deals: number      // added 2026-12-04: Deals the targets opened since created_at, still open
  pipeline_value: number  // their summed pre-VAT value
  won_deals: number       // and the Won ones
  won_value: number
}
```

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/campaigns` | 🟢 | List, newest first. No filters: small enough dataset, and campaigns are shared across teams so there's no "mine only" view to filter to. |
| `POST` | `/campaigns` | 🟢 | Create. Body: `{name, type}`. `created_by` set from the authenticated user. |
| `POST` | `/campaigns/:id/tasks` | 🟢 | Bulk-create outreach Tasks. Body: `{targets: [{related_type, related_id}], title, description, due_date, priority, assigned_to}`; **changed 2026-09-04 (FR-CRM-112)** from the old `company_ids: number[]` shape to a polymorphic `targets` array, each `related_type` validated against `IsValidCampaignTargetType` (company/lead/contact only). Validates the Campaign exists, dedupes `targets` on the `(related_type, related_id)` pair, runs an ownership (`CanWrite`) check on `assigned_to` once up front, then creates one `Task` per target (`related_type`/`related_id` taken from that target, `campaign_id` set) inside a single batch DB insert, followed by one summary audit-log entry (`bulk_created_campaign_tasks`, `{campaign_id, task_count}`): deliberately not routed through the existing `BulkUpdate` helper, which is shaped for mutating existing rows rather than creating new ones. This same endpoint is also how "add to an existing campaign" works (FR-CRM-112); it just operates on `:id` regardless of whether the Campaign was just created or already has Tasks on it, so no separate endpoint exists for that case. Also (**added 2026-12-04**) skips Lead/Contact targets whose `marketing_consent` is `false` (opted out of marketing, PDPA); if that leaves none, `422` with `fields.targets: ["opted_out"]`. The CRM flags such targets (`CampaignTarget.opted_out`), names them in the Add to Campaign pop-up and never sends them (`campaignSendableTargets`, `stores/campaigns.ts`). |
| `GET` | `/campaigns/:id/progress` | 🟢 | Returns `CampaignProgress`. `total`/`done`/`pending` count that Campaign's Tasks by status; `converted` branches per `related_type`: Company Tasks match `deals.company_id` directly (reusing the `has_won_deal` EXISTS-subquery style from `applyCompanyFilters`, § FR-CRM-108), Lead/Contact Tasks join through their own `company_id` to find a Won Deal; all scoped to `deals.created_at >= campaign.created_at`. Distinctness is computed on a concatenated `related_type:related_id` key since Postgres' `COUNT(DISTINCT a, b)` isn't valid multi-column syntax. Also returns (**added 2026-12-04**) `outcomes`, done Tasks per `outcome` with every key present (done Tasks without one aren't counted; the frontend's response rate is `interested + not_now + not_interested` over that sum), and `open_deals`/`pipeline_value`/`won_deals`/`won_value`: count and summed pre-VAT `value` of non-trashed Deals created on/after the Campaign's `created_at` whose `company_id` is a target's Company (Company targets directly, Lead/Contact targets via their `company_id`) or whose `lead_id` is a targeted Lead, each Deal counted once. Lost Deals are left out. |

Frontend: `pages/crm/campaigns/index.vue` (`TASK_ROLES`-gated, nav entry alongside Tasks) lists Campaigns with progress rendered as a `UProgress` bar + stat badges, linking through to `pages/crm/tasks/index.vue?campaign_id=<id>`. `CampaignTarget{type, id, name}` (`interfaces/crm.d.ts`) is the frontend's own name for one `{related_type, related_id}` pair plus a display name, used throughout instead of the old Company-only `companyIds`/`companyNames` prop pair. Entry points, all routing through `components/Crm/CreateCampaignModal.vue` → `components/Crm/CampaignTaskSetupForm.vue` (the shared core, which also gained a New-vs-Existing-campaign mode toggle):
- **Bulk-select**: `pages/crm/companies/index.vue`, `pages/crm/leads/index.vue`, `pages/crm/contacts/index.vue` (all three via `useBulkSelection` + `components/Crm/CampaignBulkActionBar.vue`, or folded into `components/Crm/BulkActionBar.vue`'s optional "Create Campaign" button on Leads, which already has manager-only reassign/tag/archive actions in the same bar).
- **Single-record**: a row-menu "Add to Campaign" action on all three list pages, and a header button on all three detail pages (`pages/crm/companies/[id].vue`, `pages/crm/leads/[id].vue`, `pages/crm/contacts/[id].vue`).
- **Guided wizard**: `pages/crm/campaigns/new.vue`, which gained an entity-type selector (Company keeps its stale-days/won-deal filter; Lead/Contact are a plain debounced name search).
- **Made more flexible for Marketing (2026-12-04):** every campaign type is offered for any target (the entity only picks the default, `CAMPAIGN_DEFAULT_TYPE`: Company `win_back`, Lead `lead_nurturing`, Contact `re_engagement` since 2026-12-05; the API never tied the two); the wizard's name search works for Companies too and "Haven't heard from in" has an **Any time** option; each match is a chip that can be left out (and added back) before saving; the Campaigns list has a name search, a type filter and an **Add people** action per campaign, which opens the wizard at `?campaign_id=<id>` in "Add to existing campaign" mode. `stores/campaigns.ts` `fetchAll` sends `per_page: 200`, because the API's default of 20 had hidden older campaigns from the list and the existing-campaign picker.
- **Manual audience and eight types (2026-12-05):** the wizard's "Who gets a task" switch offers *Everyone who matches* (the filters' matches minus names clicked out) or *Pick manually* (starts empty, never a copy of the auto match; only names clicked in count, and the filters/search just help find people). Picks are kept across searches and mode switches and capped at `CAMPAIGN_MAX_TARGETS` (200, the list APIs' `per_page` ceiling); *Pick all shown* and *Clear picks* act on them. The logic is `useCampaignAudience(matched)`. The matches are a paged checkbox list (`CrmCampaignAudienceList`, 30 per page, up to 3 columns) and the picked box / review list show the first 20 names with *Show N more* (`useShowMore`): the earlier wall of up to 200 chips (each with its own icon), repeated as 200 badges in the review step, made the page janky to scroll and click. Campaign types are now `win_back`, `upsell`, `cross_sell`, `renewal`, `re_engagement`, `lead_nurturing`, `promotion`, `event_follow_up` (`CAMPAIGN_TYPES` in `useCampaignTargeting.ts`, mirrors the API's `ValidCampaignTypes`). `new_channel` is retired: the API still accepts it and older campaigns keep it, but it isn't offered; the list's type filter (`campaignFilterTypes`) shows it only while a campaign has it, and is a dropdown since nine types don't fit a pill row.
- **Results and audiences (2026-12-04):** a campaign Task's Done button is a menu ("How did it go?" with the five outcomes, or "Just mark done", in `CrmTaskList`); `components/Crm/CampaignResults.vue` shows follow-ups done, response rate, Interested, Pipeline ฿ and Won ฿ on each campaign card; the wizard narrows Companies by industry/tag, Leads by score band/status/tag and Contacts by tag.

`stores/campaigns.ts`'s `submitCampaignTasks(targets, payload)` is the one call every entry point routes through (create-then-bulk-create for a new campaign, or bulk-create straight onto an existing campaign id); `composables/utils/useCampaignTargeting.ts` wraps that plus the open-modal/success-toast/error-toast boilerplate shared by all six list/detail entry points.


**Marketing consent from the CRM (added 2026-12-04).** Staff routes `PUT /leads/:id/consent`, `PUT /prospects/:id/consent` and `PUT /contacts/:id/consent` use the same handler as the Open API's `/open/.../consent` (body `{ marketing_consent: boolean, source? }`; sets `consent_updated_at`, `consent_source`, and `unsubscribed_at` on an opt-out). Gated like each resource's other writes, with no ownership rule, so whoever hears "stop messaging me" can record it. Every change, staff or Open API, now writes a `consent_updated` audit-log entry (before/after `marketing_consent`) for a PDPA trail. Frontend: `CrmMarketingConsent`, a header badge and menu on the Lead, Contact and Potential Customer detail pages (`createConsentAction` in `stores/helpers.ts`); the campaign wizard leaves out opted-out Leads/Contacts by default (`marketing_consent=not_declined`) or narrows to only those who agreed.
### 7.8 Ad campaigns, ad spend and ad attribution (added 2026-12-05)

Marketing records which ad each Potential Customer / Lead / Deal came from and what each ad cost per month; a report sets spend against leads, won deals and revenue. The CRM never runs ads and never calls Facebook/Google: spend is typed in or imported from the platform's CSV export.

**Attribution on Prospect, Lead, Deal** (same keys in requests and responses): `ad_campaign_id` (number | null, FK to AdCampaign, soft-deleted campaigns stay referenced), `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `click_id` (strings, trimmed, max 255 → 422 `too_long`). Optional on create (`POST /prospects`, `/leads`, `/deals` and the `/open` equivalents) and **optional on the full-record PUT: an omitted key keeps the stored value**, `""`/`null` clears. A non-null `ad_campaign_id` must name a live campaign (422 `invalid`). Auto-link on every create/update: when the result has no `ad_campaign_id` and `utm_campaign` matches exactly one live campaign's `utm_campaign` (case-insensitive, trimmed), it's linked. `content_card_id` (number | null, added 2026-12-30: the marketing post it came from, §7.10) follows the same rules and is linked by a `utm_campaign` of `post-<card id>`. Conversions copy all 8 (Prospect → Lead, Lead → Deal) unless the convert body's `lead`/`deal` object sets a key. List filter `ad_campaign_id=<id>` on `GET /prospects`, `/leads`, `/deals`.

```ts
interface AdCampaign {
  id: number; name: string                    // required, max 255
  platform: 'facebook' | 'google' | 'tiktok' | 'line' | 'linkedin' | 'other'
  utm_campaign: string                        // "" = none; unique (case-insensitive) when set → 409 CONFLICT fields.utm_campaign ["duplicate"]
  start_date: string | null; end_date: string | null   // 'YYYY-MM-DD'; end >= start (422 fields.end_date)
  budget: number | null; status: 'active' | 'ended'; notes: string
  total_spend: number                         // read-only, sum of its AdSpend rows
  created_at: string
  spend?: AdSpend[]                           // only on GET :id, POST/PUT and PUT :id/spend; newest month first
}
interface AdSpend { id: number; ad_campaign_id: number; month: string /* 'YYYY-MM' */; amount: number
  impressions: number | null; reach: number | null; clicks: number | null }   // added 2026-12-30; null = not recorded
```

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/ad-campaigns` | Admin, Sales Rep, Sales Manager, Marketing | All (no pagination). Filters `platform`, `status`, `search` (name/utm_campaign). Active first, then newest. |
| POST | `/ad-campaigns` | Admin, Sales Manager, Marketing | 201 + the campaign. Audit `ad_campaign`/`created`. |
| GET | `/ad-campaigns/:id` | read roles | The campaign + `spend`. |
| PUT | `/ad-campaigns/:id` | write roles | Full update (an empty `status` keeps the stored one). Audit `updated`. |
| DELETE | `/ad-campaigns/:id` | write roles | Soft delete, 204; records keep their `ad_campaign_id`. Audit `deleted`. |
| PUT | `/ad-campaigns/:id/spend` | write roles | `{ month: 'YYYY-MM', amount, impressions?, reach?, clicks? }` (>= 0, amount satang-rounded): sets that month. An omitted count keeps the stored one, `null` clears it. Returns the campaign + `spend`. |
| DELETE | `/ad-campaigns/:id/spend/:month` | write roles | 204. |
| POST | `/ad-campaigns/spend/import` | write roles | `{ rows: [{ campaign, date, amount, impressions?, reach?, clicks? }] }` (1 to 5000 rows, else 422 `rows`). Counts are summed per month like the amount; a month with none keeps the stored ones (skip reason `invalid_number`). `campaign` matches by utm_campaign, then name (case-insensitive; a name shared by two campaigns is skipped); `date` 'YYYY-MM', 'YYYY-MM-DD' or ISO → its month. Rows are summed per (campaign, month) and each sum **replaces** that month (re-import is idempotent). One transaction. → `{ months_updated, rows_used, skipped: [{ row /* 1-based */, reason: 'unknown_campaign' \| 'invalid_date' \| 'invalid_amount' }] }`. |
| GET | `/reports/ad-performance` | Admin, Sales Manager, Marketing (own route, not the managers-only `/reports` group) | `date_from`, `date_to` (YYYY-MM-DD; malformed/reversed → 422), `platform`. → `{ rows: AdPerformanceRow[], totals }`: per campaign (zeros included, spend desc then name) `spend` (whole months from date_from's month to date_to's month; all months without a range), `leads` (Prospects + Leads not from a Prospect, created in range), `qualified_leads`, `deals`, `won_deals`, `won_value` (pre-VAT), `cost_per_lead`, `cost_per_won_deal`, `roas` (null when the divisor is 0; 2 decimals). **Since 2026-12-30** also `impressions`, `reach`, `clicks`, `ctr`, `cpc`, `cpm`, `frequency` (null when not recorded). |
| GET | `/reports/ad-performance/monthly` | same | `months`, `platform`. `{ month, spend, leads, won_deals, won_value }` per month, oldest first, this month included (the Ads results chart). |
| GET | `/reports/ad-performance/export` | same | CSV: Campaign, Platform, Status, Spend, Leads, Qualified Leads, Deals, Won Deals, Won Value, Cost per Lead, Cost per Won Deal, ROAS, plus a Total line. |

Production and Operation: 403 on all of the above. Frontend: `stores/adCampaigns.ts`, `pages/crm/ad-campaigns/index.vue` (`CrmAdCampaignModal`, `CrmAdSpendModal`, `CrmAdSpendImportModal` + `useAdSpendImport.ts`), `pages/crm/reports/ad-performance.vue`, and `CrmAdAttributionFields` on the Potential Customer / Lead / Deal create and detail forms (`useAdAttribution.ts`); `AD_CAMPAIGN_ROLES` in `constants/roles.ts`.

### 7.10 Marketing mode (`FR-CRM-127` to `142`, added 2026-12-30)

The content board, post schedule, social results and research behind `/marketing/*`. Same text as `sales-system-api`'s §7.10, which is the source: change both together. **The CRM never calls a social platform and never publishes:** results are typed in or imported, and a person posts by hand and marks each post. Frontend: `interfaces/marketing.d.ts`, `stores/marketing{Content,Settings,Results,Research,Sales}.ts`, `composables/utils/use{ContentWorkflow,ContentActions,MarketingResults,MarketingInsights,SocialImport,TrackedLink}.ts`.

Roles: `models.MarketingRoles` (Admin, Sales Manager, Marketing) for everything. `models.MarketingContentRoles` adds **Operation** on the content board: it reads every card, and may `PATCH` only cards assigned to it, only `note`, `file_url`, `file_public`, `length`, and only the move production → ready. Sales Rep: `403`.

```ts
type SocialChannel = 'instagram' | 'tiktok' | 'youtube' | 'facebook'
interface ContentCard {
  id: number; title: string                // ≤ 200
  format: 'reel' | 'video' | 'carousel' | 'photo'
  source: 'manual' | 'own_results' | 'competitor' | 'trend' | 'market_gap' | 'customer_question' | 'hook'
  stage: 'idea' | 'script' | 'production' | 'ready' | 'scheduled' | 'posted' | 'dropped'
  idea_status: 'new' | 'considering'       // only meaningful in stage idea
  hot_reason: string; note: string         // plain text
  hook_options: string[]                   // ≤ 3 opening lines
  selected_hook: number                    // index into hook_options
  script: string
  file_url: string; file_public: boolean   // the tick is cleared with the link
  length: string
  captions: Partial<Record<SocialChannel, string>>
  due_date: string | null; stage_entered_at: string; approved_at: string | null
  assignee_ids: number[]                   // ≤ 10, never null, order added
  posts: ContentPost[]                     // one per channel, never null
  requested_by: number | null              // who sent the idea in from Sales
  related_type: '' | 'deal' | 'lead' | 'prospect' | 'company' | 'contact'
  related_id: number | null; related_name: string  // the record it came up on; read-only
  repeat: 'none' | 'weekly' | 'biweekly' | 'monthly'
  drop_reason: string                      // ≤ 300, '' unless dropped with one
}
interface ContentPost {
  id: number; card_id: number; channel: SocialChannel
  post_date: string; post_time: string     // 'YYYY-MM-DD', 'HH:MM', server-local
  status: 'scheduled' | 'posted' | 'failed' | 'cancelled'
  failure_reason: string; post_url: string; posted_at: string | null
  results: { social_post_id, views, reach, likes, comments, saves, shares, updated_at } | null
  results_due: boolean                     // out 7 to 60 days with no results yet
}
```

**Stages.** `PATCH` with `stage` moves a card: idea → script; script → production (needs `script`); production → ready (needs `file_url` and `file_public`); one step back; any stage before scheduled → dropped (`drop_reason` may come with it; without that move it is `422 invalid`); dropped → idea, which clears the reason. A missing need is `422` on that field; any other move is `409` (someone moved it meanwhile). Scheduled and posted are never set by hand, they follow the posts: scheduled while one is still to go out (or all failed), posted once the rest is settled and at least one is out, ready when all are cancelled.

**Due dates.** Every stage change sets `due_date` to today plus the stage's days (`stage_days`, production by format), or the first scheduled post date; `null` once posted or dropped. A `due_date` in the same request wins.

**Hand-off.** A card entering production with nobody but its creator on it goes to `video_maker_id` (reel, video) or `graphics_maker_id` (carousel, photo), if set and still active, unless the request sends `assignee_ids`. New assignees (never the actor) get `content_card_assigned`.

**Repeat.** When a card with a `repeat` becomes posted, the next one is added at script with the same title, format, note, hooks and script (no file, captions or posts), assigned to its marketers (`contentalert.Owners`). Its script is due one period after this one went out, less the days production and scheduling take, and never sooner than a script normally gets (`marketing.RepeatDue`). The repeat moves to the new card, so undoing a post and marking it again never adds two.

| Method | Path | Notes |
|---|---|---|
| `GET` | `/marketing/contents` | Paginated (`per_page` ≤ 500), due first. `stage` (comma-separated), `assigned_to`, `q`, `posted_within_days`, `post_from`/`post_to` (cards with a non-cancelled post in the range), `results_due=true` (cards with a post whose results are due), `open_posts=true` (cards with a post still to go out or failed, however old). |
| `POST` | `/marketing/contents` | `title` required; `stage` idea (default) or script. `assignee_ids` defaults to the caller. `trend_id` marks that trend as used and links it. |
| `GET` / `PATCH` / `DELETE` | `/marketing/contents/:id` | `PATCH`: only the keys sent. `DELETE`: soft, the creator or a manager. |
| `GET` | `/marketing/contents/:id/history` | Newest first: `created`, `updated {fields}`, `moved {from, to}`, `reassigned {added, removed}`, `scheduled {posts}`, `schedule_cancelled`, `post_posted`/`post_failed`/`post_rescheduled {channel, ...}`, `results_saved {channel, views}`. |
| `PUT` | `/marketing/contents/:id/schedule` | `{posts: [{channel, post_date, post_time}], captions?}`: the whole plan. From ready, scheduled or posted (`409` otherwise). A channel left out is cancelled unless posted. `422`: `posts` required/duplicate, `posts.<channel>` invalid/in_past/already_posted. |
| `DELETE` | `/marketing/contents/:id/schedule` | Cancels what is still to go out. |
| `PATCH` | `/marketing/posts/:id` | `{status?: posted\|failed\|scheduled, post_url?, failure_reason?, post_date?, post_time?}`; returns the card. Retrying a failed post needs a time that hasn't passed; `posted` → `scheduled` undoes a wrong click. |
| `PUT` | `/marketing/posts/:id/results` | A posted post's numbers: `{views, reach, likes, comments, saves, shares, post_url?}` (one left out is kept; `views` is required the first time); returns the card. `409` when it isn't posted, or its address is already recorded for another card. |
| `GET` / `PUT` | `/marketing/settings` | `{video_maker_id, graphics_maker_id, stage_days: {idea, script, reel, video, carousel, photo, ready} (1 to 60), channels: [{channel, enabled, days_ahead (0 to 60), time, caption_ending (≤ 1000)}], website_url}`. The defaults until someone saves. `caption_ending` closes every caption the frontend starts for that channel, `{link}` in it standing for the post's tracked link; omitted = kept, `422` on `caption_ending.<channel>`. `website_url`: the page tracked links open; omitted = kept. |

**Results.** `SocialPost {id, channel, title (first line), format | '', posted_on, url, views, reach, likes, comments, saves, shares}` and `SocialDailyStat {id, channel, day, views, reach, engagements, shares, new_followers, followers | null}` (one per channel and day). A `SocialPost` with a `content_post_id` holds that board post's results: there is one row per post, whether the numbers were typed on the card or imported. An import, or a result typed in on its own, finds the card by the post's address (`www`, a trailing slash and sharing tags don't matter).

| Method | Path | Notes |
|---|---|---|
| `GET` / `POST` / `PATCH` / `DELETE` | `/marketing/social-posts[/:id]` | The same post twice (same URL, or same day and title without one) is `409`. |
| `POST` | `/marketing/social-posts/import` | `{channel, rows: [{title, date, format, url, views, ...}]}`, ≤ 5000. Known posts are updated, an empty cell keeps the stored number. `{created, updated, skipped: [{row, reason: missing_title\|invalid_date\|invalid_number}]}`. |
| `GET` / `PUT` / `DELETE` | `/marketing/social-stats[/:id]` | `PUT` sets one channel's day; numbers not sent are kept; a future day is `422 in_future`. |
| `POST` | `/marketing/social-stats/import` | The same import for daily rows. |
| `GET` | `/marketing/insights?channel=` | Everything the Marketing overview and Analytics show. |

Insights rules: the period is the 7 full days before today, against the 7 before. **Normal** is the median views of a channel's own posts of the last 30 days; `times_normal` = views / normal. A winner is at least 2 times normal. `work.results_due` and `work.posts_due` (scheduled, and their time has come) count posts, not cards. Best weekday = highest average daily reach over 4 weeks. A total with no recorded day is `null`, never 0. **Action**, first match wins: `add_numbers` (no results at all), `channel_silent` (a channel in use with no post for more than 30 days; the longest one), `repeat_winner` (the best recent post is a winner), `post_regularly`.

**Research.**

| Method | Path | Notes |
|---|---|---|
| `GET` / `POST` / `PATCH` / `DELETE` | `/marketing/competitors[/:id]` | Every follower count is kept per day; `followers_change` compares with the newest count at least 7 days older than `checked_on` (`null` without one). |
| `GET` / `POST` / `PATCH` / `DELETE` | `/marketing/trends[/:id]` | `decision`: undecided, use, skip. |
| `GET` / `POST` / `DELETE` | `/marketing/hooks[/:id]` | `GET`: `own` (first lines of the team's posts of the last 365 days by views, against their channel's median in that window) and `saved` lines. Saving the same line twice is `409`. |

**With Sales** (`stores/marketingSales.ts`; API `internal/handlers/marketing_sales.go`). The first three are open to `SalesPipelineRoles` (Admin, Sales Manager, Sales Rep, Marketing); they never return a script or a marketing note. The rest are `MarketingRoles`.

| Method | Path | Notes |
|---|---|---|
| `POST` / `GET` | `/marketing/idea-requests` | `POST {title (≤ 200), note?, related_type? + related_id?}` puts an idea on the board (`source: customer_question`, `requested_by` the caller, nobody assigned). `GET`: the caller's own, paginated. Both as `{id, title, stage, created_at, drop_reason, links: [{channel, url}]}`. |
| `GET` | `/marketing/shared-content?q=&card_id=` | Everything live with an address, newest first, paginated: posted cards, and recorded social posts made outside the board. `{key, card_id \| null, title, text (a caption), format, posted_on, links}`. |
| `GET` | `/marketing/post-options?q=&include=` | `{id, title}` of up to 50 cards that are scheduled or posted, for `content_card_id`. `include` always returns that card, even a deleted one. |
| `GET` | `/marketing/handover?days=90` | Leads converted from a Potential Customer in the last `days`: `{days, handed_over, open, won, turned_down, won_value, unassigned, reasons: [{source: lead \| deal, reason, count}], recent (20)}`. Won or turned down by its Deal's status; without a Deal, a disqualified Lead is turned down. `reason: ""` = none given. |
| `GET` | `/marketing/content-leads?days=90` | `{card_id, title, format, leads, deals, won_deals, won_value}` per post, most won value first. Leads are counted as in `/reports/ad-performance` (Potential Customers plus Leads that didn't come from one). |

**Alerts** (`internal/contentalert`, `internal/notifier/content_reminders.go`). In-app only, never to whoever caused it. *Team*: every active Marketing user, or the Admins and Sales Managers when there is none. *Owners*: the card's active assignees who can act on it, else the marketer who added it, else the team.

| Kind | When | To |
|---|---|---|
| `content_idea_received` | An idea is sent in from Sales; `body` is the start of its note | Team |
| `content_request_posted` | The first post of that idea goes live, once | Its sender |
| `content_request_dropped` | That idea is dropped; `body` is the reason | Its sender |
| `content_card_assigned` | Someone puts you on a card, or hands it over | The people added |
| `content_card_ready` | An Operation user moves their card to ready | Owners who are marketers |
| `content_post_due` | A scheduled post's time has come (checked every minute, up to 48 hours back); one per card, `body` lists `Channel HH:MM`. Once per slot, again after a new time | Owners who are marketers |
| `content_card_overdue` | From 09:00 the day after the due date, up to 7 days back, stages idea to ready; an idea kept for later isn't chased. Once per due date | Owners, Operation included |
| `content_results_due` | From Monday 09:00, once a week: posts out for a week with no results. One per person, about the oldest card, `body` lists up to 3 titles | Owners who are marketers |

Each reminder is claimed in the same transaction that writes it, so two instances never send one twice.

**Tracked links.** The frontend builds them: the page's address plus `utm_source=<channel>&utm_medium=social&utm_campaign=post-<card id>` (`marketing.links` in the rules contract). A website form that sends the tags on with the Potential Customer or Lead gets the record linked to the post; for a chat or a phone call someone picks the post.

Bell kinds (`GET /notifications`): `weekly_digest` (added 2026-12-31, to Admins and Sales Managers every Monday) has no record; its figures are in `data` (`week_from`, `week_to`, `new_leads`, `new_deals`, `won`, `won_value`, `lost`, `stale_deals`, `stale_value`, `open_pipeline_value`, `test`), absent on other kinds. every `content_*` kind carries `related_type: "content_card"`, `lead_assigned` and `lead_uncontacted` (added 2026-12-30, to Sales Managers; `body` is the owner's name, `""` when nobody owns it) carry `"lead"` (`useInAppNotificationLink.ts` maps each to its page).

### 7.11 Brief, estimate, change requests and case studies (`FR-CRM-152` to `155`): added 2027-01-02

Lists and limits are the `scoping` section of the rules contract. All of it is for the sales pipeline roles; a Sales Rep writes only on a Lead or Deal they own or that nobody owns.

| Method | Path | Who | Notes |
|---|---|---|---|
| `GET`, `PUT` | `/leads/:id/brief`, `/deals/:id/brief` | Sales pipeline roles | `null` when there is none. `PUT` changes only the keys sent. **One row is shared by a Lead and the Deal it becomes**, so neither side has a copy to keep in step. |
| `GET` | `/estimate-roles` | Sales pipeline roles | The rate card. `day_cost` is `null` for anyone but Admin and Sales Manager. |
| `POST`, `PATCH` | `/estimate-roles`, `/estimate-roles/:id` | Admin | `409` on a name in use. No delete: `is_active: false` keeps saved estimates readable. |
| `GET`, `PUT` | `/deals/:id/estimate` | Sales pipeline roles | `{ modules: [{ name, notes, efforts: [{ role_id, days }] }], buffer_percent, refresh_rates }`; `PUT` replaces the whole estimate. It keeps the rates it was first priced with (`rates`, `day_cost` hidden as above) unless `refresh_rates` is true. `422` `fields.modules`: `unknown_role`, `invalid_days`, `name_required`, `too_long`, `too_many`. |
| `GET`, `POST` | `/deals/:dealId/change-requests` | Sales pipeline roles | `POST` needs a Won Deal (`422` `deal_id: not_won`). `amount` is before VAT, `total_amount` is what the customer pays. `number` counts up per Deal. |
| `PATCH`, `DELETE` | `/change-requests/:id` | Sales pipeline roles | While draft, sent or rejected; `409` once approved or cancelled. |
| `POST` | `/change-requests/:id/approve` | Sales pipeline roles | `{ approved_by_name, approved_on, due_date }`, `due_date` required when it has a price. Adds the installment "CR-n: title" in the same transaction. |
| `POST` | `/change-requests/:id/cancel` | Admin, Sales Manager | `{ reason }`. Removes its installment; `409` when that is paid. |
| `GET` | `/case-studies` | Sales pipeline roles | Every case study, for the Marketing page and "See all". |
| `POST`, `PATCH`, `DELETE` | `/case-studies`, `/case-studies/:id` | Marketing roles | |
| `GET` | `/deals/:id/case-studies` | Sales pipeline roles | Up to 5 active ones sharing the company's industry (`matches_industry`) or a type of work in the brief (`matched_work_types`), best match first. |

**What the customer owes** (Outstanding Balance, schedule limits, overpayment checks) is the quote or Deal value as before, plus the `total_amount` of approved change requests. The Deal's `value` and won revenue don't change.

---

## 8. Planned entities

This section was originally written with nothing built on either side. That's no longer true for any subsection: §8.1 (Contracts), §8.2 (Products/Customer-Products), §8.3 (Projects), §8.4 (Reports), and §8.5 (Audit log) all now have real backend handlers **and** frontend pages/stores/interfaces consuming them; treat all of §8 as 🟢 **Built**, kept under "Planned entities" only to avoid re-plumbing every cross-reference into an earlier section. See `feature-spec.md` §3.5/§3.6/§3.7/§3.8 for the corresponding requirement-level status.

### 8.1 Contracts (`FR-CRM-043`–`045`)

```ts
type ContractStatus = 'draft' | 'sent' | 'signed' | 'expired'

interface Contract {
  id: number
  deal_id: number
  // Optional: links the Contract to the Quote its PDF export prices from.
  quote_id: number | null
  status: ContractStatus
  // Read-only, derived (added 2026-10-01): 'expired' once a 'signed'
  // contract's end_date has passed (server-local day), else `status`. Never
  // stored or accepted: `status` stays 'signed' (the FR-CRM-045 Won gate,
  // useContractGate, keeps counting it). Display this; send back `status`.
  effective_status: ContractStatus
  signed_file_url: string | null
  signed_date: string | null
  end_date: string | null   // added 2026-09-27: date-only (see note below)
}
```

| Method | Path | Description |
|---|---|---|
| `GET` | `/deals/:dealId/contracts` | List. |
| `POST` | `/deals/:dealId/contracts` | Create. Body: `{status?, quote_id?, end_date?}`. |
| `PUT` | `/contracts/:id` | Update. Body: `{status?, quote_id?, end_date?}`; partial merge; for `end_date`, omitting the key keeps it and `null`/`""` clears it. Unparseable `end_date` → `422` on `end_date`. |
| `POST` | `/contracts/:id/upload` | Upload the signed document (§6.1) → sets `signed_file_url`/`signed_date`, flips status to `signed`. |
| `GET` | `/contracts/:id/export-pdf` | 🟢: returns a generated PDF (`github.com/go-pdf/fpdf`, same renderer as the Quote export): party details (Company `legal_name`/`address`/`tax_id`, Contact name/role), Deal info, the linked Quote's `scope_of_work` and line items/total (if `quote_id` is set), status, signed date, and a signature-line placeholder. Read-only, same access level as List (no `CanWrite` check). Shares the 2026-08-22 `RenderLineItemsTable` multi-line-description fix noted in §7.4, and (2026-08-22) now also renders the linked Quote's `scope_of_work` as a wrapped paragraph above the pricing table: Contract is meant to be "a single source of truth for what was agreed" (S-17), so its export shouldn't capture price without the scope it was priced against. **Changed 2026-09-27/28:** Thai text renders (embedded Sarabun, SIL OFL); party lines include the postal code and branch ("สำนักงานใหญ่" / "สาขาที่ 00001") and wrap onto extra lines instead of being clipped (`utils.RenderPartyBlock`, shared with the Quote export). |

> **Review round 2: signed contracts are locked (frontend).** A contract becomes `signed` only through `POST /contracts/:id/upload` (`status: "signed"` on create/`PUT` is `422`), so `contracts.vue` and `CrmAddContractModal` no longer offer Signed in the status select (`contractEditableStatusOptions`); Expired is the confirmed move. A contract whose stored status is `signed` is locked (`status`/`quote_id`/`end_date` changes and a second upload are `409`): its card shows a lock badge (`effective_status`, so a lapsed one reads Expired) instead of the select, no edit or upload button, and a note to add further files as Attachments. Uploading the signed document while `end_date` is empty first asks "Set the end date first?" (Set end date opens the edit modal; Upload without it continues). A `409` from either call toasts a translated "signed and locked" message and re-reads the list.

> **Date-only fields (added 2026-09-27: `Contract.end_date`, `CustomerProduct.renewal_date` §8.2)** are Postgres `date` columns. Send `"YYYY-MM-DD"` (preferred) or an RFC 3339 timestamp, which is read in its own offset (`"2027-01-15T00:00:00+07:00"` → 2027-01-15). Responses come back as `"2027-01-15T00:00:00Z"`: use only the date part (`value.slice(0, 10)`), never `new Date()` + a local-time formatter (shifts the day west of UTC). The frontend keeps these as `'YYYY-MM-DD'` strings end to end (`composables/utils/useDateOnly.ts`; the stores' `parseDates` call `toDateOnly`). `end_date` prints as "End Date" on the Contract PDF when set, and a **signed** contract's `end_date` feeds the `contract_expiry` notification rule (§8.7c). Frontend: an optional End Date on `CrmAddContractModal`, which also gained an edit mode (linked quote + end date; status still moves via the card's confirmed select), and "Ends DD/MM/BBBB" plus an "Ends in N days" / "Ended N days ago" badge (signed contracts only) on the Contracts tab; the Company page's contracts list shows the end date too.

Frontend: a "Contracts" tab on the Deal detail page (`pages/crm/deals/[id]/contracts.vue`, nested under the `pages/crm/deals/[id].vue` tab-bar parent), backed by `stores/contracts.ts` and `components/Crm/AddContractModal.vue` (which lets the user optionally link one of the Deal's existing Quotes, defaulting to the most recently Accepted one, `FR-CRM-047`, frontend-only, no API change).

> **`FR-CRM-048` (auto-create-Project-on-Signed) is also frontend-only.** Whenever `POST /deals/:dealId/contracts` or `POST /contracts/:id/upload` resolves to `status: 'signed'`, `contracts.vue` opens the same `CrmAddProjectModal` the Deal-Won flow uses (via the shared `useDealWonHandoff` composable, rendered by `CrmWonHandoffModals`, which since 2026-12-30 also offers the payment schedule: `POST /deals/:dealId/payment-installments/bulk`, FR-CRM-149), which then calls `POST /companies/:companyId/projects` (§8.3) same as any other Project creation: no new backend endpoint. The composable also guards against opening the prompt when `projectsStore` already has a Project for this Deal (`forDeal` getter, one-Project-per-Deal assumption), since the Won and Signed triggers can both fire for the same Deal.

> **Contract status is now editable after creation (added 2026-09-10)**, not just set once via `CrmAddContractModal` at create time: `contracts.vue` now has an inline status `<select>` per Contract row calling `contractsStore.update(id, { status })` (`PUT /contracts/:id`, already existed on the backend but had no post-creation UI caller until now), and still triggers the same `FR-CRM-048` create-Project prompt above when the new status is `signed`. **Updated 2026-09-16**: `status` is now validated server-side on both `Create` and `Update`; `models.IsValidContractStatus` (mirroring `Payment`'s own `IsValidPaymentMethod`), `422` on anything outside `draft`/`sent`/`signed`/`expired`. `quote_id`, if set, is likewise now checked to exist and to belong to the same Deal as the Contract (previously accepted any id, even one from a different Deal entirely, or one that didn't exist at all): `404`/`422` respectively via the new shared `validateContractForm` (`internal/handlers/contracts.go`), called from both `Create` and `Update`.

### 8.2 Product Catalog & Customer-Product tracking (`FR-CRM-060`–`066`)

```ts
interface Product {
  id: number
  name: string
  category: string
  description: string
  is_active: boolean
}

type CustomerProductStatus = 'Interested' | 'Trial' | 'Active' | 'Churned'

interface CustomerProduct {
  id: number
  company_id: number
  product_id: number
  status: CustomerProductStatus
  start_date: string
  end_date: string | null
  source_deal_id: number | null
  // Added 2026-09-27: informational only; no invoice is generated (invoicing
  // stays in FlowAccount, charged via a Contract).
  renewal_date: string | null     // date-only (§8.1's note)
  billing_cycle: 'monthly' | 'yearly' | 'one_time' | null
  price: number | null            // >= 0
}
```

| Method | Path | Description |
|---|---|---|
| `GET` / `POST` | `/products` | Product Catalog list (any authenticated role) / create (**Admin, Sales Manager, Marketing** since 2026-12-05, `models.ProductCatalogRoles`; Sales Rep, Operation, Production `403`). `PATCH /products/:id` and `/deactivate` take the same roles. |
| `PATCH` | `/products/:id` | Full edit of the catalog entry's own fields (name/category/description/is_active): distinct from Deactivate below, which is left as the dedicated "remove from catalog" action. |
| `PATCH` | `/products/:id/deactivate` | Sets `is_active: false` rather than deleting. |
| `GET` | `/companies/:companyId/products` | List a Company's Customer-Product records: powers the Company profile's "Products in use" section (`FR-CRM-066`). |
| `POST` | `/companies/:companyId/products` | Manually add/change status independent of a Deal (`FR-CRM-065`). Body also accepts `start_date` (optional, defaults to now server-side) and `source_deal_id` (optional: lets a rep manually link the new record back to a Deal, e.g. via `AddCustomerProductModal.vue`'s Deal picker, independent of the still-unimplemented Won-triggered auto-create in the row below). **Fixed 2026-08-22**: `start_date` was previously parsed from the request but never applied to the record (`internal/handlers/products.go`'s `AddForCompany`), so every manually-created row silently got Go's zero-value date regardless of what was sent; now applied (or defaulted to now). |
| `POST` / `PATCH` (renewal fields) | `/companies/:companyId/products`, `/customer-products/:id` | **Added 2026-09-27.** `renewal_date`, `billing_cycle`, `price` are optional on `POST`; on `PATCH` a present key changes the field, `null`/`""` clears it, an omitted key keeps it. `422` keys: `renewal_date` (unparseable), `billing_cycle` (not in the enum), `price` (negative). An **Active** record with a `renewal_date` feeds the `customer_product_renewal` notification rule (§8.7c). Frontend: `AddCustomerProductModal.vue` has a Renewal group (date, billing cycle, price) on both create and edit; the Company Products tab shows "Renews DD/MM/BBBB", price / cycle, and a "Renews in N days" / "Renewal overdue N days" badge for Active products. |
| `PATCH` | `/customer-products/:id` | Update a Customer-Product's own `status`/`end_date` after creation (e.g. Interested → Trial → Active → Churned): `company_id`/`product_id` are immutable. Writes a `customer_product`/`status_changed` audit entry (§8.5) when `status` actually changes. `end_date` remains settable only here, never at creation. **Changed 2026-09-28:** an unparseable `end_date` returns 422 (`fields.end_date`) instead of being dropped; `POST /companies/:companyId/products` now saves `end_date` too (it was ignored). ISO timestamps are stored as sent; a bare `YYYY-MM-DD` means Bangkok midnight. |
| ~~Side effect, not a separate endpoint~~ | - | **Rejected 2026-08-22, not deferred.** This row previously specified auto-creating/updating a `CustomerProduct` (`status: 'Active'`) for each Quote Product when a Deal is marked `Won` (`FR-CRM-064`). Confirmed with the business owner that this is the wrong behavior, not an unbuilt one: `Product`/`CustomerProduct` model the company's own packaged products/subscriptions (sold via Contract, charged once/annually) which is a largely separate population of deals from the custom-software-project deals that make up most Won Deals (those become a `Project` instead, via the Quote/Contract flow and `scope_of_work`, §7.4). Do not implement this side effect; `POST /companies/:companyId/products` (manual, FR-CRM-065) is the intended and only path. |

### 8.3 Projects (`FR-CRM-067`–`071`)

```ts
type ProjectStatus = 'Not Started' | 'In Progress' | 'On Hold' | 'Completed' | 'Cancelled'

interface Project {
  id: number
  company_id: number
  deal_id: number | null
  name: string
  status: ProjectStatus
  start_date: string
  target_end_date: string | null
  // Added 2026-09-03: planning estimates set by Sales before work is
  // confirmed, distinct from start_date (record-creation time, not a
  // schedule) and target_end_date (the deadline FR-CRM-098's projects-at-risk
  // report checks). Both nullable; no report/automation reads them yet.
  expected_proposal_date: string | null
  expected_start_date: string | null
  production_reference: string | null   // free-text ID and/or URL into Production's own system
  notes: string
  company_name?: string   // only present on GET /projects rows (see below); the per-company list doesn't merge this in
}
```

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/companies/:companyId/projects` | any | List: Company profile's "Projects" section (`FR-CRM-070`). |
| `POST` | `/companies/:companyId/projects` | Sales/Admin | Create manually, or prompted when a Deal is marked Won (`FR-CRM-068`). |
| `GET` | `/projects` | any | Cross-company list: a global Projects view, since `/companies/:companyId/projects` can only show one company at a time. Supports `status`, `company_id` filters; each row's `company_name` is merged in the same way `/companies/:companyId/products` merges Product into CustomerProduct. |
| `PATCH` | `/projects/:id` | Sales/Admin **or** Production (§1.7) | Production's role is scoped to `status` and `production_reference` only: enforce field-level, not just endpoint-level, authorization here: reject the request if the body contains any other key, don't just silently drop them. Writes a `project`/`status_changed` audit entry (§8.5) when `status` actually changes, same as `PATCH /customer-products/:id`. `components/Crm/AddProjectModal.vue` mirrors this client-side: a Production caller only ever sees/submits `status`/`production_reference`, since submitting the full field set would 403 against this same restriction. |
| `POST` | `/projects/:id/complete` | Sales roles, Production **or** Operation | **Added 2026-12-05 (closing a job).** Multipart `note` (required, non-blank) + `file` (optional since 2026-12-05; without one, evidence from an earlier closure of the job is kept: the evidence, e.g. a signed delivery/acceptance document or handover photos; same types/20 MB-per-file limit as attachments, up to 5 files). Sets `status` Completed, `completion_note`, `completion_file_url`/`completion_file_name`, `completed_at`, `completed_by`, and writes the `project`/`status_changed` audit entry. The **only** way to Completed: a create or `PATCH` with `status: Completed` is `422` (`fields.status: ["requires_completion_evidence"]`). `409` if already Completed, or Cancelled (reopen first). Moving a Completed project to another status (reopen) clears `completed_at`/`completed_by`; the last note and file stay. Sales roles may close a job so a team with no Production users isn't stuck. |

Do **not** add sub-resources for tasks/sprints/milestones under `/projects/:id`: `FR-CRM-071` explicitly rules this out; a Project here is a summary record, never a delivery-management tool.

### 8.4 Reports (`FR-CRM-054`, `056`, `093`–`098`)

All nine report endpoints are Admin/Sales-Manager only (`RequireRoles`) and have real frontend pages under `pages/crm/reports/` (a small landing page linking to each, gated the same way):

| Method | Path | Description |
|---|---|---|
| `GET` | `/reports/lead-source-conversion?assigned_to=&date_from=&date_to=` | Conversion rate by `Lead.source` (`FR-CRM-054`). `assigned_to`/date-range filters are `FR-CRM-055`. No `company_tag` filter: `Lead` has no Company foreign key (only a free-text `company_name`), so tag-filtering by company doesn't apply here. |
| `GET` | `/reports/top-referrers?assigned_to=&date_from=&date_to=` | **Added 2026-09-16.** `FR-CRM-121`. Per referring Company/Contact (`Lead.referred_by_type`/`referred_by_id`, `FR-CRM-119`), how many Leads they referred, how many became Deals (`deals.lead_id`), how many of those Deals were Won, and total Won revenue: `{ referrer_type, referrer_id, referrer_name, leads_referred, deals_created, deals_won, won_revenue }[]`. Resolves the referrer's display name via a double-`LEFT JOIN` against `companies`/`contacts` keyed by `referred_by_type`, since the referrer is polymorphic and no single FK column points at "whichever table type says." `assigned_to`/date-range filter on the *referred Lead's* own fields, same convention as `lead-source-conversion` above. `GET .../export` streams the same rows as CSV. |
| `GET` | `/reports/prospect-source-conversion?assigned_to=&date_from=&date_to=` | **Added 2026-09-03.** `FR-CRM-107`. Conversion rate by `Prospect.source`: exact structural mirror of the row above, one funnel stage earlier: "converted" = `status = 'Converted'` (the same terminal state `Prospect.converted_lead_id` being non-null implies). **Admin/Marketing/Sales Manager**: its own `RequireRoles` group, separate from the Admin/Sales-Manager-only `reports` group every other row on this page lives under, since Marketing has no access to any Deal/Lead-derived report but does own this one. `GET .../export` streams the same rows as CSV, matching every other report's export pattern. **Refactored 2026-09-03 (later)**: shares a `fetchSourceConversion` query helper + `conversionRate` calc with `lead-source-conversion` above (backend `reports.go`), since the two queries were identical apart from model/success-status. No behavior change. |
| `GET` | `/reports/customers-by-product-status?product_id=&status=&company_tag=` | "Which customers use Product X" / "have a Project in status Y" (`FR-CRM-056`); do not confuse with the `business_unit`/`channel` filters in §9, which are lightweight Deal tags, not this real relationship query. `company_tag` (`FR-CRM-055`) filters to Companies whose `tags` array contains the given value. |
| `GET` | `/reports/win-loss-reasons?date_from=&date_to=&assigned_to=` | `FR-CRM-093`. Every closed Deal (won or lost), grouped by `"won"` or its `lost_reason` code. **Updated 2026-10-01:** the date range matches when the Deal closed (`won_at` for won, entry into the Lost lane for lost), not `created_at`. |
| `GET` | `/reports/outcomes?date_from=&date_to=&assigned_to=&company_tag=` | `FR-CRM-125` (Deal Outcome Factors). Win/Loss Analysis over closed Deals in the window (same closed-in-window rule as win-loss-reasons): `won`, `lost`, `win_rate`, `lost_rate`, `reviewed_won`/`reviewed_lost`, values and averages, `won_reasons`/`lost_reasons` (primary reasons of each Deal's newest matching review; `unreviewed`, or `legacy_<lost_reason>` for an older Lost Deal), `pricing`, `factors`. Admin/Sales Manager. Full contract: sales-system-api `biz_spec/api-system-spec.md` §7.1a. |
| `GET` | `/reports/outcome-competitors?…same filters` | `FR-CRM-125`. `[{competitor, wins, losses, lost_value, top_loss_reasons}]` from reviews' `competitor_name` (case-insensitive). Admin/Sales Manager. |
| `GET` | `/reports/stalled-deals?min_days=&assigned_to=` | `FR-CRM-094`. Open Deals with no logged Activity for at least `min_days` (default 14): `last_activity_at` is `COALESCE(MAX(activities.created_at), deals.created_at)`. |
| `GET` | `/reports/source-performance?date_from=&date_to=&assigned_to=` | **Added 2026-09-27: `FR-CRM-005`.** Lead source through to Won revenue. `from`/`to` are aliases; both bounds inclusive (`date_to` covers the whole day), both optional; malformed date or `date_to` < `date_from` → `422`. Rows `{ source, leads, qualified, deals_won, won_value, win_rate, direct_deals_won, direct_won_value }[]`, sorted by `leads` desc, then total won value, then source. `leads` = Leads created in the window with this source; `qualified` = of those, status Qualified or converted; `deals_won`/`won_value` = Won Deals that came from those Leads (as of now); `win_rate` = `deals_won / leads × 100` (0 when no leads); `direct_*` = Won Deals with **no originating Lead**, created in the window, grouped by `deals.channel` (the row's `source`, may be `""`). A Deal is linked to a source through its Lead (`leads.converted_deal_id` or `deals.lead_id`), not `deals.channel`, which a rep can edit later. `assigned_to` filters on the Lead's assignee (the Deal's for `direct_*`). `GET .../export` → CSV `Source,Leads,Qualified,Deals Won,Won Value,Win Rate (%),Direct Deals Won,Direct Won Value`. Frontend: `pages/crm/reports/source-performance.vue` (Reports → Analytics), URL-synced `date_from`/`date_to`/`assigned_to`, summary tiles (leads, deals won split lead/direct, won value, lead win rate), Export CSV. |
| `GET` | `/reports/outstanding-balance?company_tag=&assigned_to=` | `FR-CRM-095`. Won Deals still owing money (see the receivable rule below). **Changed 2026-09-28:** an Accepted Quote with no priced items (subtotal 0, e.g. an uploaded PDF whose extraction failed) no longer counts; the row falls back to `deal_value`. A row is listed while outstanding > 0.005 (`utils.MoneyEpsilon`). **Changed 2026-09-27: receivable incl. VAT, WHT and aging buckets.** Rows gain `receivable_amount` (the Deal's most recent: newest `created_at`, Accepted Quote's `taxable_amount + vat`, after discounts, before WHT; `deal_value` if there's no Accepted Quote), `receivable_source: 'quote' \| 'deal_value'`, `wht_amount` (Σ payment `wht_amount`), `oldest_overdue_due_date` (earliest past-due, not-fully-covered installment, or `null`), `days_overdue` (calendar days, server TZ; 0 when null or due today) and `aging_bucket: 'current' \| '1_30' \| '31_60' \| '61_90' \| '90_plus'` (`current` = no schedule, nothing overdue, or due today). `paid_amount` stays Σ cash; `outstanding_amount` is now `receivable_amount − paid_amount − wht_amount`, and a row appears only when that's > 0.005. The CSV keeps its first 6 columns and appends `Receivable, Receivable Source, WHT, Oldest Overdue Due Date, Days Overdue, Aging Bucket`. Frontend: an aging summary (count + amount per bucket, click to filter the table, URL-synced `?bucket=`) above the table, plus Receivable (with its source), WHT, Oldest Overdue, Days Overdue and Aging Bucket columns (`composables/utils/useAgingSummary.ts`). Earlier history: **Updated 2026-09-15**: each row now also carries `aging: 'overdue' \| 'upcoming' \| 'none'`, derived from the Deal's `PaymentInstallment` schedule (§7.5a) if one exists; `'none'` (this report's original flat behavior) if it doesn't. Computed by fetching every relevant Deal's installments in one query and running `utils.ComputeInstallmentStatuses` per Deal in Go, not per-row N+1 queries. Also included in the CSV export (`/reports/outstanding-balance/export`). **Changed 2027-01-02:** `receivable_amount` includes approved change requests (§7.11), also on their own as `change_request_amount`. |
| `GET` | `/reports/quotes-expiring-soon?within_days=` | `FR-CRM-096`. Sent quotes whose `validity_date` falls within the next `within_days` (default 7): the forward-looking mirror of `Quote.EffectiveStatus`'s already-expired check, same dual-format (RFC3339 / bare date) parsing. |
| `GET` | `/reports/contracts-stuck?min_days=` | `FR-CRM-097`. Draft/Sent contracts unsigned for at least `min_days` (default 14): `Contract` has no start/end date, only `signed_date`, so this tracks staleness before signature, not true expiration. (A contract's own `end_date`, added 2026-09-27, feeds the separate `contract_expiry` rule instead: §8.7c.) |
| `GET` | `/reports/projects-at-risk` | `FR-CRM-098`. Projects past `target_end_date` that aren't `Completed` or `Cancelled`. |
| `GET` | `/reports/sales-cycle?assigned_to=&date_from=&date_to=` | `FR-CRM-099`, extending `FR-CRM-057`'s single average. Response shape (not a bare row array like the others; see below): `{ by_stage: SalesCycleBucketRow[], by_rep: SalesCycleBucketRow[], by_source: SalesCycleBucketRow[], avg_sales_cycle_days: number, closed_deal_count: number }` where `SalesCycleBucketRow = { key: string, avg_days: number, count: number }` (`key` is a stage name, a Sales Rep user id as a string, or a Lead source name depending on which array it's in). Derived entirely from `"deal"` `stage_changed` `audit_log_entries` rows (§8.5): walks each Deal's transitions in creation order, measuring the gap between consecutive ones (and from `Deal.created_at` to the first one); only completed segments count toward `by_stage`/`by_rep`/`by_source`, not a Deal's current still-open stage. `avg_sales_cycle_days`/`closed_deal_count` cover Won/Lost Deals only, measured from `created_at` to the audit entry where `after.status` first matches the Deal's final resolved status. `fetchSalesCycle` itself takes plain `assignedTo`/`dateFrom`/`dateTo` params (refactored from `*fiber.Ctx` on 2026-08-21) specifically so `GET /dashboard/summary`'s own `avg_sales_cycle_days` (§9) (previously a hardcoded `0` stub) could call the exact same computation rather than duplicating it; see §9's note. |

All seven new endpoints (`sales-cycle` included) return `[]`/an explicit shape (never `null`) for an empty result: a real bug hit while building them: a `var rows []T` Go destination that `Scan` never touches (zero matching rows) stays a nil slice, and `encoding/json` marshals a nil slice as `null`, which crashes the frontend calling `.map()`/`.length` on the response body. Every new handler in `internal/handlers/reports.go` initializes its result slice as `rows := []T{}` specifically to avoid this: keep that pattern for any report added after these.

### 8.5 Audit log (`FR-CRM-082`)

```ts
interface AuditLogEntry {
  id: number
  entity_type: string       // 'deal' | 'project' | 'customer_product' | ...
  entity_id: number
  action: string             // e.g. 'stage_changed', 'status_changed'
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  actor_id: number
  created_at: string
}
```

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/audit-log` | Admin/Sales Rep/Sales Manager | Filters: `entity_type`, `entity_id`, `actor_id`, date range; Admin only; a non-Admin caller's `entity_type`/`actor_id` are ignored (see below), `entity_id`/date range still apply. Must be **append-only** at the storage layer (`NFR-007`): no `PUT`/`DELETE` route should exist for this resource at all. **2026-09-25:** `action` (e.g. `stage_changed`) is now honored for every role; it narrows within the role's visible slice and can never widen it. It was previously ignored, so the Activities pages' `action=stage_changed` call also got back every other Deal audit row for an Admin (and `reassigned` rows for a Sales Manager), none carrying `after.stage`, which rendered as a bare "Stage set:" with nothing after the colon. |

At minimum, write an entry whenever: a Deal's `stage` changes, a Deal's `status` becomes `won`/`lost`, or a `CustomerProduct`/`Project` `status` changes (per `FR-CRM-082`'s explicit minimum scope); all four are now implemented (`deals.go` for the Deal events, `projects.go`/`products.go` for the other two). The frontend's `/admin/activity-log` page is already repointed at this real endpoint (Admin only: the non-Admin restriction below has no dedicated UI of its own beyond the two Deal-detail consumers noted next).

**Route-gated to Admin/Sales Rep/Sales Manager, but `List()` hard-restricts what a non-Admin caller actually gets back** (`internal/handlers/auditlog.go`), regardless of what `entity_type`/`actor_id` they pass: always `entity_type=deal`, and a further split by role; Sales Rep gets `action=stage_changed` only, Sales Manager also gets `reassigned`/`bulk_reassigned`. This backs two Deal-detail consumers: (1) Deal stage-change history surfaced as read-only context, and (2) `entity_type`+`entity_id` filtering (already supported above) backing the Deal detail page's "Owner History" card (`pages/crm/deals/[id]/index.vue`, Admin/Sales Manager only), which calls `GET /audit-log?entity_type=deal&entity_id=:id&per_page=200` and filters client-side to `reassigned`/`bulk_reassigned` actions to show that one Deal's prior owners. **Updated 2026-09-09**: Owner History was Admin-only until a Sales Manager (the one who actually performs reassignments, per `FR-CRM-025`/M-8) was given the same `reassigned`/`bulk_reassigned` access as Admin. The explicit `per_page=200` override (the store's own default is 20, sized for the paginated Activity Log list view) exists because there's no server-side `action` filter to narrow the query to just reassignments, without it, a Deal with more than 20 total audit-log rows of any action type could silently drop older reassignments off this card. Same class of "unbounded-but-capped" limitation as NFR-003 below, just smaller-radius.

**Found and resolved 2026-09-09, swept across seven config-list endpoints the same day:** `GET /admin/pipeline-stages`, `GET /admin/lead-sources`, `GET /admin/product-categories`, `GET /admin/prospect-sources`, `GET /admin/industries`, `GET /admin/company-sizes`, `GET /admin/revenue-sizes`, and `GET /admin/job-titles` were each bundled into the same Admin-only route group as their own Create/Update/Delete (`adminOnly` middleware), even though every one of them backs a plain dropdown/filter needed by pages no role restriction gates: Deal/Lead/Contact/Company/Project create-and-edit forms, the shared Dashboard, the Deals Kanban board, and (the worst instance) Marketing's own primary `pages/crm/prospects/*` pages (source dropdown/filter). Any non-Admin role loading one of these got a silent 403, which the frontend's axios interceptor (`plugins/axios.ts`) turns into a hard `router.push('/')`: yanking the user back to the Dashboard away from the very page they were trying to use, Marketing's own Prospects page included. List is now registered directly on `authed` (open to every authenticated role) for all seven; Create/Update/Delete stay behind the `adminOnly` group, unchanged. Regression-guarded by `TestRBAC_PipelineStagesLeadSourcesListOpenWritesAdminOnly` and `TestProspectSources_ListOpenWritesAdminOnly` (`tests/rbac_test.go`, `tests/prospect_source_test.go`). Also fixed the same day: `PUT /leads/:id` and `POST /leads/:id/convert` had no role check at all (any authenticated role, including Marketing/Production, could mutate or convert a Lead they have no business touching); now `Admin`/`Sales Rep`/`Sales Manager` only, matching the frontend's own Mark SQL/Convert to Deal buttons, which were previously hidden only by convention (`TestRBAC_LeadUpdateConvertSalesPipelineOnly`).

### 8.6 Attachments (`FR-CRM-085`–`090`)

Generic file/link attachments for Leads, Deals, Companies, and Projects (quotations, proposals, estimations, plans, and other supporting material) as distinct from the two narrower, purpose-specific file fields that already exist: `Quote`'s exported PDF (§7.4) and `Contract.signed_file_url` (§8.1). Those keep their own dedicated upload endpoints; this is the general-purpose one for everything else.

```ts
type AttachmentCategory = 'Quotation' | 'Proposal' | 'Estimation' | 'Plan' | 'Support' | 'Other'
type AttachmentRelatedType = 'lead' | 'deal' | 'company' | 'project' | 'prospect'

interface Attachment {
  id: number
  related_type: AttachmentRelatedType
  related_id: number
  category: AttachmentCategory
  file_name: string
  file_url: string | null       // set when uploaded as a binary file (§6.1 convention)
  external_url: string | null   // set when linking an external doc instead (e.g. Google Sheets/Docs/Drive): link, not upload, since Google Workspace files aren't downloaded/re-hosted
  file_size: number | null      // bytes; null when external_url is set
  mime_type: string | null      // null when external_url is set
  uploaded_by: number
  created_at: string
}
```

Exactly one of `file_url`/`external_url` must be present on every row: reject a create request that sets both or neither, same as `productionAllowedKeys`-style field-level validation elsewhere in this spec (§8.3).

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/attachments` | any | Filters: `related_type`, `related_id` (required together), `category`. Backs a shared "Attachments" panel usable on Lead/Deal/Company/Project detail pages, the same way `/activities` (§7.2) backs the shared timeline: note `Activity` itself doesn't cover Lead, so this is one step broader than that existing pattern. |
| `POST` | `/attachments` | Sales/Admin (same RBAC as Project create, §8.3) | Two request shapes depending on which field is set: `multipart/form-data` with a `file` part (§6.1 convention: up to 5 `file` parts, max 20 MB each, allow-listed MIME types, PDF, PNG/JPG, XLSX/XLS/CSV) when uploading, or a plain JSON body `{ related_type, related_id, category, external_url }` when linking. Always also takes `related_type`/`related_id`/`category` either as form fields or JSON. |
| `DELETE` | `/attachments/:id` | Sales/Admin, or the original uploader | Deletes the metadata row only: the file itself is left in object storage (no orphan-cleanup job in v1, matching §6.1's general storage approach). |

> **Lead → Deal conversion (`POST /leads/:id/convert`, §3):** re-point any `Attachment` rows with `related_type: 'lead'` and `related_id: <the converted lead>` to `related_type: 'deal'`/the newly created Deal's id, in the same transaction as the conversion; don't leave them stranded on a Lead record that no longer appears in any list view once converted.
>
> **Prospect → Lead conversion (`POST /prospects/:id/convert`, §3a):** same re-pointing, one funnel stage earlier; `related_type: 'prospect'` rows move to `related_type: 'lead'`/the newly created Lead's id, in the same transaction as the conversion.

### 8.7 Admin pipeline configuration (`FR-CRM-021`, `FR-CRM-081`)

```ts
interface PipelineStage {
  id: number
  name: string          // the DealStage string value used elsewhere (e.g. "Proposal Sent")
  display_label: string | null   // optional Admin-set label shown in the UI instead of name (e.g. "Proposition")
  sort_order: number
  is_won_stage: boolean    // Deal.status resolves to "won" when its stage matches a row with this flag
  is_lost_stage: boolean   // Deal.status resolves to "lost" when its stage matches a row with this flag, and lost_reason becomes required
  is_active: boolean
}

interface LeadSourceOption {
  id: number
  name: string   // the LeadSource string value used elsewhere
  is_active: boolean
}

// Added 2026-09-01: Prospect's own source list, separate from
// LeadSourceOption above (see §3a's Prospect.source comment for why).
interface ProspectSourceOption {
  id: number
  name: string
  is_active: boolean
}

// Added 2026-09-09: Prospect's own working-stage list, replacing the
// previously hardcoded ProspectStatus enum (§3a), mirroring PipelineStage
// above minus is_won_stage/is_lost_stage (Prospect stages are a straight
// funnel sequence, no win/loss outcome). 'Converted' is deliberately never a
// row here; see §3a's Prospect.status comment.
interface ProspectStage {
  id: number
  name: string
  sort_order: number
  is_active: boolean
  // Mirrors is_won_stage/is_lost_stage's role: lets frontend code (the
  // "Convert to Lead" action's visibility, the status badge color) resolve
  // the disqualified-equivalent stage without hardcoding the literal name
  // "Disqualified", since an Admin can rename it like any other stage.
  is_disqualified_stage: boolean
}
```

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` / `POST` | `/admin/pipeline-stages` | Admin | List/create pipeline stage rows. Seeded from the previously hardcoded `DEAL_STAGE_OPTIONS` list on first run so existing Deals keep resolving the same way. **Updated 2026-09-24:** optional `stale_days` (1–365, or `null` for the default 14); how long a record may sit in this stage before the Overview Pipeline flags it stale; not used on won/lost/disqualified stages. Unlike the stage's other fields, an update that omits `stale_days` leaves the saved value alone (older clients can't wipe it); only an explicit `null` resets it. **Updated 2026-09-24:** renaming a stage repoints every record that stores it by name; Deals' `stage` (for pipeline stages) or Prospects' `status` (for Prospect stages), plus `previous_stage`, in the same transaction, including soft-deleted rows, without touching their `updated_at`. A Deal created without a stage now starts in the first active non-won/lost stage by `sort_order` (seeded `Lead`), not the literal name, and Lead→Deal conversion falls back to that stage if `Qualified` no longer exists, so renaming the first stage (e.g. `Lead` → `Discovery`) is safe. |
| - | `PipelineStage.default_probability` | - | **Added 2026-10-01.** Read-only, on every list/create/update response: the probability a Deal entering the stage gets when none is sent (100 Won, 0 Lost, else spread 10→90 over the active open stages by `sort_order`). The single source for the Deal forms' probability prefill (`usePipelineStagesStore().defaultProbability`): the old hardcoded `stageDefaultProbability` table (10/30/50/75) is gone, it disagreed with the server. The store refetches the list after a stage write, since one stage's change shifts the others'. |
| `PUT` / `DELETE` | `/admin/pipeline-stages/:id` | Admin | Update/deactivate a stage. `is_won_stage`/`is_lost_stage` are read by `internal/handlers/deals.go`'s `IsWonStage`/`IsLostStage` helpers, so renaming or adding a custom stage with these flags set is honored by Won/Lost resolution across Create/Update/`PATCH /deals/:id/stage`. |
| `GET` / `POST` | `/admin/lead-sources` | Admin | List/create Lead source rows. Seeded from the previously hardcoded `CHANNEL_OPTIONS`/`LEAD_SOURCE_OPTIONS` lists on first run. |
| `PUT` / `DELETE` | `/admin/lead-sources/:id` | Admin | Update/deactivate a Lead source. |
| ~~`/admin/prospect-sources`~~ | | **Removed 2026-12-08.** `Prospect.source` validates against `LeadSourceOption` (`/admin/lead-sources`), the same list as Lead `source`/Deal `channel`. |
| `GET` / `POST` | `/admin/lead-stages` | Admin (`GET` open to every authenticated role) | List (any role) / create (Admin) a `LeadStage` for `Lead.status`: replaces the hardcoded `New/Contacted/Qualified/Nurturing/Disqualified` enum (seeded as those five, so existing Leads stay valid). Body `{ name, sort_order, is_active?, is_qualified_stage, is_disqualified_stage, is_parked_stage, stale_days?, description? }`. Name ≤ 25 characters (`leads.status` is varchar(16)), unique; `"Converted"` is reserved (the Overview Pipeline's derived lane) → `422`. A status has at most one meaning (`422` otherwise): **qualified**, where `POST /leads/:id/convert` moves the Lead and what the dashboard/Source Performance count as qualified (one stage; setting it clears it elsewhere); **disqualified**; closed (dashboard count, open-record counts, Overview lost lane; one stage); **parked**, not active work, e.g. Nurturing, excluded from a rep's load for auto-assign (any number). `stale_days`/`description` behave as on Prospect stages. Lead create/update/status validate against the **active** names; a new Lead with no status gets the first active status with no meaning, else the first active status (the frontend's `useLeadStagesStore().defaultStatus` follows the same rule). `GET /leads?sort=status` follows `sort_order`. Added 2026-12-04. |
| `PATCH` / `DELETE` | `/admin/lead-stages/:id` | Admin | Update / soft-delete (`is_active: false`; existing Leads keep the name, new saves can't pick it). A rename repoints Leads' `status`/`previous_stage` and lead-scoring criteria with `field: "status"` matching the old name, in one transaction. Added 2026-12-04. |
| `GET` / `POST` | `/admin/prospect-stages` | Admin (`GET` open to every authenticated role, from day one, same 2026-09-09 rationale as §8.5's sweep, since Marketing's own Prospect create/edit/Kanban pages need this dropdown/board too) | List/create Prospect stage rows (`FR-CRM-105`, updated 2026-09-09). Seeded with 4 defaults on first run: New, Engaging, Nurturing, Disqualified (`Disqualified` seeded with `is_disqualified_stage: true`). `'Converted'` is rejected as a stage name with `422`; it's a reserved, system-set literal outside this table (see §3a). **Updated 2026-09-24:** optional `stale_days` (1–365, or `null` for the default 14); how long a record may sit in this stage before the Overview Pipeline flags it stale; not used on won/lost/disqualified stages. Unlike the stage's other fields, an update that omits `stale_days` leaves the saved value alone (older clients can't wipe it); only an explicit `null` resets it. **Updated 2026-09-24:** a rename repoints Prospects' `status`/`previous_stage` in the same transaction (see pipeline stages). |
| `PATCH` / `DELETE` | `/admin/prospect-stages/:id` | Admin | Update/deactivate a Prospect stage (soft `is_active: false` flip, not a hard delete). `is_disqualified_stage` is read by the frontend's `useProspectStageColor`/Convert-action visibility instead of a hardcoded `status === 'Disqualified'` check, so renaming the stage is honored consistently. |

Frontend: `pages/admin/pipeline-config.vue`, backed by `stores/pipelineStages.ts`/`stores/leadSources.ts`/`stores/prospectStages.ts`. The old frontend-only `DEAL_STAGE_OPTIONS`/`CHANNEL_OPTIONS`/`LEAD_SOURCE_OPTIONS`/`PROSPECT_STATUS_OPTIONS`/`PROSPECT_STATUS_COLORS` constants (`constants/mockData/deals.ts`, `leads.ts`, `prospects.ts`) were removed; these stores are now the source of truth. Tags and Product Catalog remain outside this config screen (`FR-CRM-081` is still partial on those two).

### 8.7a Admin app settings (`FR-CRM-058`, `FR-CRM-091`, `FR-CRM-045`)

```ts
interface AppSettings {
  id: number                    // always 1; singleton row
  quarterly_sales_target: number
  annual_revenue_goal: number
  lead_scoring_mql_threshold: number   // FR-CRM-007; a Lead's `score` (§3.1) at or above this value classifies it 'mql'
  lead_score_*: …                      // the rest of the lead score model (§3.1); read/written as one via /leads/scoring-model and PUT /admin/lead-scoring-model
  require_signed_contract_before_won: boolean   // FR-CRM-045; default false ("configurable, not hard-enforced by
                                                  // default"); see §7.1's DealHandler note for the enforcement side
  updated_at: string            // surfaced in the Admin UI as a "last updated" hint,
                                 // neither figure resets itself on a new quarter/year
}
```

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/admin/settings` | Admin/Sales Rep/Sales Manager | Loads the singleton `AppSettings` row (`id: 1`), falling back to the seeded default rather than erroring if it's somehow missing. **Widened from Admin-only 2026-09-11** so a Deal's Overview/Contracts tabs can read `require_signed_contract_before_won` and warn a rep *before* they hit the FR-CRM-045 422 below, not just after, same "reads open, writes gated" split Tags/PipelineStage already use. |
| `PATCH` | `/admin/settings` → `campaign_max_targets` | Admin | **Added 2026-12-05.** The campaign run size limit (1 to 5000, default 200; `422` outside the range). `POST /campaigns/:id/tasks` is `422` (`fields.targets: ["too_many"]`) above it; the New Campaign wizard reads it from `GET /admin/settings`. |
| `PATCH` | `/admin/settings` | Admin | Updates it: `quarterly_sales_target` and `annual_revenue_goal` are required on every PATCH (this predates `lead_scoring_mql_threshold`/`require_signed_contract_before_won` and existing callers/tests only ever sent these two), each must be `>= 0`. `lead_scoring_mql_threshold` and `require_signed_contract_before_won` are both **optional** on PATCH: added later, so omitting either just leaves its current value in place rather than 422ing a PATCH that predates it; `lead_scoring_mql_threshold` must also be `>= 0` when present. Writes an `audit_log_entries` row (`entity_type: "settings"`, `action: "updated"`, before/after values, actor) whenever any of the four values actually changes: a no-op PATCH (identical values) does not write one. A real change also clears `GET /dashboard/summary`'s response cache (§9) immediately, rather than leaving the Admin who just changed a figure looking at their own stale pre-PATCH value for up to that cache's TTL. **Updated 2026-09-24 (FR-CRM-124):** also optional `weekly_digest_enabled: boolean` (default `true`; omitting it leaves it unchanged). The row also carries server-set `last_weekly_digest_at` (read-only). **Updated 2026-12-02 (FR-CRM-042):** also optional Quote PDF letterhead fields `company_name`, `company_name_en`, `company_address`, `company_tax_id` (stored normalized), `company_branch_code` (5 digits), `company_phone`, `company_email`, `company_website`, `quote_terms`; each kept when omitted, trimmed, cleared by `""`; returned on the row (all `""` by default). Set from CRM Settings → Quote Document. |
| `GET` | `/admin/weekly-digest/preview` | Admin | **Added 2026-09-24 (FR-CRM-124).** Renders the weekly Overview Pipeline summary's email as it would go out now, without sending (`recipients`: the active Admins/Sales Managers with an email address): `{ subject, body, recipients: string[], week_from, week_to, enabled, smtp_configured, last_sent_at }`. |
| `POST` | `/admin/weekly-digest/test` | Admin | **Added 2026-09-24 (FR-CRM-124).** Puts the current digest in the calling Admin's own bell (`weekly_digest`, `data.test: true`) and, when SMTP is configured and they have an address, emails it to them too: `{ sent_to }` is that address, `""` when only the bell got it (**2026-12-31**; it was a `422` without SMTP). Doesn't affect the Monday schedule. |

> **FR-CRM-045 enforcement lives in `DealHandler`, not here.** `PATCH /admin/settings` only stores the toggle: the actual block happens in `internal/handlers/deals.go`'s `Create`/`Update`/`UpdateStage` (§7.1), via a shared `validateContractSignedBeforeWon(dealID)` helper: when the toggle is true and the submitted form would move the Deal into Won (by stage or by `status`), it counts that Deal's Contracts with `status: 'signed'` and 422s (`{"error":{"message":"a signed contract is required before marking this deal Won","fields":{"stage":["requires_signed_contract"]}}}`) if that count is 0. `dealID` is `0` for a brand-new Deal created directly as Won, which naturally also blocks (a Deal can't have a Contract before it exists) with no special-casing needed.
>
> **Discoverability, added 2026-09-11**: this gate previously surfaced only as that 422's generic message, after the fact. The frontend now reads the `fields.stage: ["requires_signed_contract"]` code (`composables/utils/useAPI.ts`'s `apiErrorHasFieldCode`) to show a specific "add a signed contract before marking this deal Won" toast instead of a generic error, at every call site that can hit this gate (`pages/crm/deals/create.vue`, `pages/crm/deals/[id]/index.vue`, the Kanban board's drag-move in `pages/crm/deals/index.vue`). It also shows the same warning *proactively* (before a rep even tries) as a banner on the Deal Overview and Contracts tabs whenever the toggle is on and the Deal has no signed Contract yet (shared logic: `composables/utils/useContractGate.ts`).

Backend: `internal/models/settings.go` (`AppSettings`, seeded via `DefaultAppSettings` the same way `PipelineStage`/`LeadSourceOption` seed), `internal/handlers/settings.go` (its `Update` handler uses `utils.SaveWithAudit`, the same helper `deals.go`'s stage-change/reassign endpoints use, rather than a plain `db.Save`; this was a gap until FR-CRM-091 added it, since app settings changes previously left no audit trail unlike every other Admin-configurable resource; on a real change it also calls `dashboard.go`'s `InvalidateDashboardCache()`). `internal/handlers/dashboard.go`'s `appSettings()` reads this row instead of the old hardcoded `QUARTERLY_SALES_TARGET`-style constant (§9 below), feeding both `quarterlySalesTarget` (FR-CRM-058) and `annualRevenueGoal` (FR-CRM-091). Frontend: a "Sales Quota & Revenue Goals" card on `pages/admin/pipeline-config.vue`, backed by `stores/appSettings.ts`, showing a "last updated" hint sourced from `updated_at`.

### 8.7b Per-quarter/per-year sales targets (`FR-CRM-092`)

`quarterly_sales_target` above (`FR-CRM-058`) is one flat figure, always treated as "whatever the current quarter is": an Admin who wants Q4's target to differ from Q3's had to remember to edit the singleton the moment Q4 started, and there was no way to pre-set a future year's targets in advance. This section adds a separate, additive CRUD resource on top of it rather than changing §8.7a's fixed two-required-field PATCH contract.

```ts
interface SalesTarget {
  id: number
  year: number
  quarter: number         // valid range 1-4, enforced server-side (§8.7b's
                          // validation below): modeled as a plain number in
                          // interfaces/crm.d.ts, not a 1|2|3|4 literal union,
                          // since TS can't narrow a plain form-payload number
                          // down to a literal union without an assertion
  target_value: number   // the true quarterly figure directly, NOT divided
                          // by 4 the way quarterly_sales_target is derived
  created_at: string
  updated_at: string
}
```

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/admin/sales-targets` | Admin | List every `SalesTarget` row, oldest-to-newest by `(year, quarter)`. Optional `?year=2026` filters to one year. |
| `POST` | `/admin/sales-targets` | Admin | Create a row for one `(year, quarter)`: any year 2000–2100, quarter 1–4, past/current/future. Rejected (`422`) if a row for that exact period already exists (`PATCH` it instead) or `target_value < 0`. |
| `PATCH` | `/admin/sales-targets/:id` | Admin | Update an existing row's `year`/`quarter`/`target_value`. Same period-collision check as `POST` if `year`/`quarter` change. |
| `DELETE` | `/admin/sales-targets/:id` | Admin | Hard-deletes the row (unlike `PipelineStage`'s soft `is_active` flip; nothing else references a `SalesTarget` row by ID). That period reverts to the flat `quarterly_sales_target / 4` fallback; re-adding a row for the same period restores the override. |

Every write (`POST`/`PATCH`/`DELETE`) writes an `audit_log_entries` row (`entity_type: "sales_target"`, action `created`/`updated`/`deleted`) via the same `utils.SaveWithAudit` helper §8.7a uses, and calls `dashboard.go`'s `InvalidateDashboardCache()` on success: identical plumbing to the `AppSettings` PATCH, since a `SalesTarget` change also silently changes `GET /dashboard/summary`'s `pipeline_coverage_ratio` without touching the `deals` table.

Backend: `internal/models/sales_target.go` (`SalesTarget`, unique index on `(year, quarter)`), `internal/handlers/sales_targets.go`. `internal/handlers/dashboard.go`'s new `currentQuarterTarget()` resolves the actual figure `pipeline_coverage_ratio` divides `open_pipeline_value` by: a `SalesTarget` row for *today's* calendar `(year, quarter)` if one exists, else `quarterly_sales_target / 4` (§9 below, unchanged). Frontend: a "Quarterly Sales Targets" card on `pages/admin/pipeline-config.vue` below the existing quota card, backed by `stores/salesTargets.ts` and `components/Crm/SalesTargetModal.vue`; a Year/Quarter/Target table with add/edit/delete, each row badged Current/Upcoming/Past relative to today's date so an Admin can see at a glance which period is live.

### 8.7c Workflow notification rules (`FR-CRM-100`–`102`)

> **2026-09-27, in-app first, email optional.** No SMTP is used in production: every firing writes the notification-log row (dashboard **Recent Alerts**) and, with `create_task` on (the default), a normal Task for the owner. Email goes out in addition only when `SMTP_HOST` is set; with it unset nothing errors, and the server logs once at startup that email is disabled. `GET /admin/weekly-digest`'s `smtp_configured` is unchanged and `POST /admin/weekly-digest/test` still `422`s `{ fields: { smtp: ["not_configured"] } }` on purpose. The Admin Notifications tab's banner is now neutral info when SMTP is off ("Email is off: alerts appear as tasks and in Recent Alerts on the dashboard") and says emails are sent too when it's on.

Admin-configurable rules a new background ticker (`internal/notifier/workflow_rules.go`, same 15-minute cadence as the Task due-date reminder ticker, §7.6, but its own separate goroutine) evaluates and emails on. One fixed condition per `entity_type` (not a free-form condition-expression engine) so adding a rule of an existing entity type is pure config, but a genuinely new condition shape would still need a backend code change (`FR-CRM-102`'s "generic within three supported shapes," not a full rule DSL).

```ts
type NotificationEntityType = 'deal' | 'quote' | 'contract' | 'prospect' | 'company' | 'payment_installment'
  | 'customer_product_renewal' | 'contract_expiry'   // added 2026-09-27
  | 'lead' | 'deal_close_date'                       // added 2026-12-30
type NotificationRecipientRole = 'owner' | 'owner_and_managers'

interface NotificationRule {
  id: number
  name: string
  entity_type: NotificationEntityType
  threshold_days: number
  recipient_role: NotificationRecipientRole
  is_active: boolean
  create_task: boolean   // added 2026-09-27, default true (existing rules migrated to true)
  created_at: string
}
```

Per-`entity_type` condition (fixed, not configurable beyond `threshold_days`):

| `entity_type` | Fires when | Reuses the definition from |
|---|---|---|
| `deal` | An open Deal (`status: 'open'`) has held its current stage for at least `threshold_days`, measured from its most recent `"deal"`/`"stage_changed"` audit log entry (or `Deal.created_at` if it never changed stage): `FR-CRM-100`. **Changed 2026-12-30 (`FR-CRM-147`):** an Activity logged on the Deal counts too, so the days run from the latest of the two. It fires again in the same stage only when the Deal goes quiet after another Activity (`context` is then `<stage>\|<activity time>`). | New: no prior report matched this exactly. |
| `quote` | A `sent` Quote's `validity_date` falls within `threshold_days` from now: `FR-CRM-101`. | `GET /reports/quotes-expiring-soon` (`FR-CRM-096`). |
| `contract` | A `draft`/`sent` Contract has been unsigned for at least `threshold_days` since `created_at`: `FR-CRM-101`. | `GET /reports/contracts-stuck` (`FR-CRM-097`). |
| `prospect` | **Added 2026-09-03.** A Prospect not yet `Converted`/`Disqualified` (still actively worked) has gone at least `threshold_days` since `updated_at` with no change: `FR-CRM-107`. Uses `updated_at` rather than an audit-log stage-history lookup like `deal`: Prospect status changes aren't separately audited the way Deal stage is, so `updated_at` is the closest available "last touched" signal. **Updated 2026-09-09**: now that Prospect stages are Admin-configurable (§8.7), the "disqualified" exclusion resolves the `ProspectStage` row flagged `is_disqualified_stage` instead of the hardcoded name `"Disqualified"`, so renaming that stage doesn't leave genuinely-disqualified Prospects eligible for this rule. | New: Marketing's own funnel had no staleness signal at all before this. |
| `payment_installment` | **Added 2026-09-15.** A `PaymentInstallment` (§7.5a) not yet fully paid per `utils.ComputeInstallmentStatuses`'s waterfall allocation, whose `due_date` falls within `threshold_days` from now: covers both "coming due soon" and "already overdue" in one condition, same single-direction shape every rule above uses. Recipient resolves via the installment's own Deal, same as `quote`/`contract`. Fires once ever per installment (empty `context`, same as `quote`/`contract`). | New: no report tracked this before the payment schedule feature existed. **Changed 2026-09-28:** fires at most twice per installment; once while due soon (Medium Task) and once when overdue (High Task); `NotificationLog.context` is `due_soon`/`overdue` (was `""`, migrated by `BackfillInstallmentAlertContexts` so already-alerted installments don't re-alert on deploy). |

| `customer_product_renewal` | **Added 2026-09-27.** An **Active** CustomerProduct (§8.2) whose `renewal_date` is between 30 days ago and `threshold_days` from today. Once per customer product + `renewal_date` (the date is the `context`), so moving the date (e.g. to next year's renewal) arms it again; re-saving the same date doesn't. Task `related_type: company`. | New. |
| `contract_expiry` | **Added 2026-09-27.** A **signed** Contract (§8.1) whose `end_date` is between 30 days ago and `threshold_days` from today. Once per contract + `end_date`, same re-arming rule. Task `related_type: deal`. | New. |
| `lead` | **Added 2026-12-30 (`FR-CRM-146`).** A Lead in active work (not converted, not in a qualified, disqualified or parked status) with no Activity of any type logged on it `threshold_days` after it was created. `context` `first`: a High Task for its owner. `context` `late`, only with `owner_and_managers`: a `lead_uncontacted` bell notification for every active Sales Manager 2 days after `first`, or straight away when the Lead has no active owner. Never for a Lead more than 14 days past the threshold, so old Leads don't all alert at once. Task `related_type: lead`. | New. |
| `deal_close_date` | **Added 2026-12-30 (`FR-CRM-147`).** An open Deal whose `expected_close_date` passed between `threshold_days` and `threshold_days` + 30 days ago. Once per Deal + date, so a new date that passes in turn alerts again. Task `related_type: deal`. | New. |

**Seeded rules (2026-12-30).** Added once, both active: "New lead not contacted" (`lead`, 1 day, `owner_and_managers`) and "Close date passed" (`deal_close_date`, 1 day, `owner`), next to the renewal pair.

**Alert Tasks close themselves (added 2026-12-30, `FR-CRM-147`).** Once the reason for an alert is gone, the server marks its Task done, sets `auto_closed_at`, and marks its bell notifications read. This runs right after the write that settled it and again on every rules pass (`internal/alerts`), also for a rule that has since been deactivated. Reasons that count as gone: the Deal closed, changed stage or got an Activity (`deal`); the close date changed or the Deal closed (`deal_close_date`); the quote is no longer Sent or its Deal closed (`quote`); the contract was signed (`contract`); the installment was paid, moved out past the window, or its "overdue" Task took over from the "due soon" one (`payment_installment`); an Activity was logged on the Lead or it left active work (`lead`); the Potential Customer was edited or got an Activity (`prospect`); the Company got an Activity or is no longer active (`company`); the date moved (`customer_product_renewal`, `contract_expiry`). Tasks created before this shipped have no link to their rule and stay open until someone completes them.

**Seeded 2026-09-27**: at boot, if no rule of the type exists yet (a deactivated one counts), the server creates "Product renewal coming up" (`customer_product_renewal`, 30 days, owner, active, `create_task: true`) and "Contract ending soon" (`contract_expiry`, 30 days, owner, active, `create_task: true`).

**`create_task` (added 2026-09-27).** On `POST`, `create_task` and `is_active` are optional and default to `true`; an explicit `false` is kept (before, `is_active: false` on create was silently saved as `true`). `PATCH /:id` still requires `name`, `entity_type`, `threshold_days`, `recipient_role`; `create_task`/`is_active` are optional there and omitting them leaves them unchanged. When true, each firing creates a Task (`GET /tasks`): assigned to the **owner only** even for `owner_and_managers` (the Deal's assignee for deal/quote/contract/installment/contract_expiry; the Prospect's for prospect; the Company's most recent Deal's for company; the `source_deal_id` Deal's, else the Company's most recent Deal's, for renewals, no owner, no Task), `due_date` today 23:59:59 Asia/Bangkok, `status: pending`, `priority: high` for an overdue installment else `medium`, `notified_at` set at creation (so the due-date email never also fires), `description` = the alert body, and titles like `Deal idle 20 days: <deal>`, `Quote QT2026090004 expires 2026-10-01: <deal>`, `Contract unsigned 16 days: <deal>`, `Prospect stale 9 days: <name>`, `Company quiet 90+ days: <name>`, `Overdue payment: <deal>; installment 2`, `Payment due 2026-10-03: <deal>; installment 3`, `Renewal due 2027-01-15: <product>; <company>`, `Contract ends 2027-03-31: <deal>` (`Contract ended …` once past). A Task is created only by the firing that writes the log row, so there are no duplicates. Frontend: `CrmNotificationRuleModal` has the two new types (with per-type help text under the select) and an "Also create a task for the owner" checkbox (default on); the rules table gained a "Creates Task" column (`composables/utils/useNotificationEntityType.ts` also fixes the `payment_installment` label lookup).

`recipient_role` resolves to the owner's email (`owner`), or the owner plus every currently-active Sales Manager (`owner_and_managers`); there's no per-rep manager hierarchy in this schema to notify one specific manager (this also applies to `prospect` rules: "managers" still means Sales Manager, who already has oversight visibility into Prospects per `PROSPECT_ROLES`, not Marketing itself). Idempotency is per `(rule_id, entity_id, context)` via a `NotificationLog` row (`context` is the Deal's stage at fire time for `deal` rules, or the Prospect's status for `prospect` rules, so re-idling in a new stage/status can re-fire; empty string for `quote`/`contract` rules, which only ever need to fire once per entity). Degrades safely (no-op) with no `SMTP_*` env vars configured, same as the Task reminder ticker. **Changed 2026-09-28:** a deactivated owner counts as no owner; no Task and no email go to them; with nobody else to alert nothing is logged, so the rule fires for whoever the record is reassigned to. Alert Task titles ("Deal idle N days" etc.) count local calendar days.

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` / `POST` | `/admin/notification-rules` | Admin | List (always active + inactive) / create. `threshold_days` must be `> 0`. **Changed 2026-09-28:** create is atomic (insert + explicit-false flags such as `is_active: false`/`create_task: false` in one transaction via `utils.CreateKeepingFalse`); these endpoints are now in Swagger. |
| `PATCH` / `DELETE` | `/admin/notification-rules/:id` | Admin | Update / deactivate (`DELETE` is a soft `is_active: false` flip, same convention as `/admin/pipeline-stages`). |
| `GET` | `/notification-log` | any | **Changed 2026-09-27:** rows also carry `entity_id` (the rule entity's raw id) and `context` (the dedupe context, a stage, a tier, or a `YYYY-MM-DD` date). `payment_installment` and `contract_expiry` firings now resolve to `deal_id`/`deal_title` (installment firings used to be dropped); `customer_product_renewal` firings resolve to `company_id`/`company_name`. The dashboard's Recent Alerts labels each row by entity type (plus the renewal/end date from `context`) and links to the tab it's about: the Deal's Payments/Contracts/Quotes tab, or the Company's Products tab (`notificationAlertPath`). **2026-12-30:** `lead` firings resolve to `lead_id`/`lead_name`, `deal_close_date` ones to the Deal. **Added 2026-08-21, extended 2026-09-03 for `prospect` firings.** Recent firings, in-app: previously email-only, so a rep with no/misconfigured SMTP had zero visibility. Not `RequireRoles`-gated; scoping happens per-row inside the handler via the existing `CanWrite(c, assignedTo)` helper (`internal/handlers/ownership.go`, used throughout `leads.go`/`deals.go`/`prospects.go`): a Sales Rep only sees firings for Deals they own, a Prospect's own assignee sees their `prospect` firings, Admin/Sales Manager see everything. This approximates `recipientEmails()`'s owner/owner_and_managers resolution without a persisted per-firing recipient list. Response: `{ id, rule_name, entity_type, deal_id?, deal_title?, prospect_id?, prospect_name?, notified_at }[]`, newest first, capped at 20 (over-fetches 200 `NotificationLog` rows before per-viewer scoping + the cap, so a Sales Rep still sees a full list of their own even if their relevant firings aren't among the newest 20 company-wide). `deal_id`/`deal_title` are only present for `deal`/`quote`/`contract` firings (Quote/Contract resolve to their Deal via one extra hop, same as `checkQuoteExpiringRule`/`checkContractStuckRule`); `prospect_id`/`prospect_name` only for `prospect` firings: additive fields, not a rename, so the existing dashboard "Recent Alerts" widget (Deal-only) is unaffected. Backend: `internal/handlers/notification_log.go`. Frontend: a "Recent Alerts" widget on `pages/index.vue` (dashboard), backed by `stores/notificationLog.ts`; modeled directly on the existing "Upcoming Follow-ups" Task widget rather than a new bell-icon/unread-count UI pattern, since nothing like that exists elsewhere in this app and `NotificationLog` doesn't model per-user read state anyway. That widget still only renders Deal-linked firings; a `prospect` firing has nothing for it to link to yet (Marketing's own dashboard surface is a separate, later addition, not part of this widget). |

Backend: `internal/models/notification_rule.go`, `internal/models/notification_log.go`, `internal/handlers/notification_rules.go`, `internal/handlers/notification_log.go`, `internal/notifier/workflow_rules.go`. Frontend: a "Notification Rules" tab on `pages/admin/pipeline-config.vue` (§8.7d), backed by `stores/notificationRules.ts`; the dashboard's "Recent Alerts" widget backed by `stores/notificationLog.ts`.

### 8.7d Admin pipeline-config page layout

`pages/admin/pipeline-config.vue` moved from one long scrolling page of stacked `UCard` sections to a tabbed layout on 2026-08-21 (pure frontend template reorganization, no API/store/handler changes), since grown to six tabs as new config sections were added: **Pipeline Stages**, **Sales Quota & Targets** (quota + per-quarter targets), **Lead Sources & Scoring** (lead/deal sources + lead scoring criteria), **Prospect Stages & Sources**, **Company & Product Data** (industries/sizes/job titles/product categories), **Notification Rules**. Local-`ref` tabs (`activeTab`), same as `pages/admin/trash.vue`, not the route-backed child-route pattern `pages/crm/deals/[id].vue` uses (this page has no natural sub-routes), and not `pages/crm/companies/[id].vue`'s `?tab=`-synced tabs either (see the 2026-09-10 note just below; this page's own `?tab=` only seeds once, on mount, and never rewrites the URL as the rep switches tabs afterward). The "Related Configuration" (Tags) banner stays above the tabs, since it's a nav-out link, not a config section of its own.

**`pages/crm/companies/[id].vue`'s tabs are two-way `?tab=`-synced (added 2026-09-10)**, via `useQuerySyncedRef('tab', 'overview')` (`composables/utils/useQuerySyncedRef.ts`) rather than this page's one-time-seed convention above or a plain local `ref`: a refresh, back-button return, or shared link now lands back on whichever tab (Contacts/Deals/Quotes & Contracts/Products/Projects/Activity/Tasks/Attachments) the rep had open, not always Overview. `pages/crm/deals/[id].vue` still doesn't need this: its tabs are already route-backed child pages (`pages/crm/deals/[id]/quotes.vue` etc.), so the URL already reflects the active tab with no extra plumbing. **`pages/crm/projects/index.vue`'s Projects/Products tab switch was converted the same way (also 2026-09-10)**; it was a plain local `ref('projects')`, the one remaining `UTabs` usage in `pages/crm/` with no URL persistence at all (not even the one-time-seed convention); now `useQuerySyncedRef('tab', 'projects')`, same two-way behavior as Company detail's tabs.

**Deep-linkable via `?tab=` (added 2026-09-09).** `activeTab` now seeds once from `route.query.tab` on mount (falling back to `stages` for a missing/unrecognized value, matched against a single `TAB_VALUES` source of truth `tabItems` also derives from), rather than always resetting to "Pipeline Stages": a one-time seed only, same as this app's other query-param deep links elsewhere (e.g. Prospect's status filter); switching tabs afterward doesn't rewrite the URL. This backs a new Admin-only gear-icon shortcut, `components/Admin/PipelineConfigShortcut.vue` (`tab`/`tooltip` props, gated by `hasRole('Admin')`, matching this page's own `usePageAccess('Admin')` gate since both read the same `effectiveRole` getter), shown in the header of `pages/crm/deals/index.vue` (`?tab=stages`) and `pages/crm/prospects/index.vue` (`?tab=prospects`): a shortcut to the stage-config screen from the page whose Kanban lanes it configures, instead of a separate trip through the Admin nav menu.

### 8.7e External API keys & `/open/*` integration routes (added 2026-09-10/11)

A second, parallel auth mechanism to the staff Bearer-JWT login flow (§2), for server-to-server/external integrations that have no user to log in as. Backend-only work landed first (2026-09-10); the Admin-facing management UI (below) was the last piece, closing the gap.

```ts
interface APIKey {
  id: number
  name: string
  key_prefix: string     // e.g. "sk_live_ab12": enough to tell keys apart; the raw secret is never stored/returned again after Create
  owner_user_id: number  // the key acts AS this User; created_by/updated_by on every write it makes are this user's id, and it can do anything their role can do
  is_active: boolean
  last_used_at: string | null
  created_by?: number | null
  revoked_at?: string | null
  revoked_by?: number | null
  created_at: string
}
```

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/admin/api-keys` | Admin | Paginated list, newest first. Never includes the raw secret, only `key_prefix`. |
| `POST` | `/admin/api-keys` | Admin | Body: `{name, owner_user_id}`; `owner_user_id` must reference an existing, active User (validated same as any FK, 422 if not). Response: `{data: {api_key: APIKey, key: string}}`; `key` is the **only time** the raw secret is ever returned; the frontend must show it to the Admin immediately (a one-time reveal modal, copy-to-clipboard, no dismiss without acknowledging) since it can't be fetched again afterward. Hashed (`utils.HashAPIKey`, SHA-256) before storage, same "never store the recoverable secret" principle as `User.PasswordHash`. |
| `POST` | `/admin/api-keys/:id/revoke` | Admin | Soft-revoke (`is_active: false`, stamps `revoked_at`/`revoked_by`) rather than deleting the row, so the audit trail (who created it, who revoked it, when) survives, same convention as every other soft-delete/deactivate resource in this app. Immediately invalidates `middleware.RequireAPIKey`'s cache for that key's hash, so a revoked key stops working within the request, not just after its ~30s cache TTL expires. |

**`/open/*`: what a key can actually call.** Rate-limited per key (300 req/min, keyed on the `X-API-Key` header) so one runaway/misconfigured integration can't exhaust capacity shared with the staff-facing API or other keys. Currently exposes:
- `GET`/`POST /open/companies`, `GET`/`PUT /open/companies/:id`
- `GET`/`POST /open/contacts`, `GET`/`PUT /open/contacts/:id`

Every call authenticates via `X-API-Key: <raw key>` (checked against the stored hash) instead of `Authorization: Bearer <jwt>`; `middleware.RequireAPIKey` then populates the same `c.Locals` slots `RequireAuth` does from the key's `OwnerUserID`/role, so every handler behaves identically to a normal request from that owning user: no handler-level special-casing needed for "was this an API key or a login session."

**Frontend (2026-09-11)**: `pages/admin/api-keys.vue` (new "API Keys" Admin nav item, gated `roles: ['Admin']` same as Users/Pipeline Config); a list (Name/Key prefix/Acts As/Status/Last Used/Created/Revoke), `components/Admin/CreateApiKeyModal.vue` (Name + an Acts-As picker restricted to active Users, mirroring the backend's own `owner.IsActive` check), and `components/Admin/RevealApiKeyModal.vue` (the one-time reveal, `close`/`dismissible` both `false`, forcing an explicit "Done" click after copying). `stores/apiKeys.ts` / `interfaces/admin.d.ts`'s `APIKey`.

### 8.8 CSV export (`FR-CRM-083`)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/companies/export` | Admin/Sales Manager | Streams a CSV of every non-deleted Company matching the same filter params as `GET /companies` (§4), skipping pagination entirely so the file covers the full dataset. |
| `GET` | `/contacts/export` | Admin/Sales Manager | Same pattern, Contacts (§5). |
| `GET` | `/deals/export` | Admin/Sales Manager | Same pattern, Deals (§7.1). |
| `GET` | `/products/export` | Admin/Sales Manager | Same pattern, Product Catalog (§8.2). |
| `GET` | `/projects/export` | Admin/Sales Manager | Same pattern, Projects (§8.3). |
| `GET` | `/payments/export` | Admin/Sales Manager | Added 2026-10-01. Payments as CSV (Title Case headers, no BOM). Query: `date_from`/`date_to` (`YYYY-MM-DD`, by paid date), `deal_id`, `company_id`, `method` (cash/transfer/card/other); a bad range, a non-positive id or an unknown method is `422`. Frontend: Outstanding Balance report's "Export payments (CSV)" dialog and a Deal's Payments tab (`usePaymentsExport`). |

Backend: `internal/handlers/export.go`'s `ExportHandler`, gated by the same `bulkRoles` (Admin/Sales Manager) middleware as the trash/bulk-action routes. Frontend: an export button per list page + `composables/utils/useCsvExport.ts` (`downloadCsvBlob(path, filename)`).

---

## 9. Dashboard / reporting aggregates

`pages/index.vue` (Sales Pipeline Dashboard) currently computes every stat client-side from the full `deals`/`companies`/`contacts`/`tasks` store contents. That doesn't scale past mock-data volumes (`NFR-003` targets 2s page loads up to ~10,000 records): replace the client-side computation with one aggregate endpoint instead of shipping full record sets to the browser.

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/dashboard/summary` | 🟢 | Query params mirror the dashboard's filter bar exactly: `date_from`, `date_to` (or a `period` preset: `all\|month\|quarter\|year\|last6\|last12`), `business_unit`, `business_unit_item`, `channel`, `assigned_to` (Sales Rep user id, `FR-CRM-055`), `company_tag` (`FR-CRM-055`). Plus one param that's deliberately *not* part of that filter bar: `upsell_min_stale_days` (int, default 60); the Upsell Opportunities widget's own filter, independent of the rest since that widget is Company-centric, not Deal-scoped (same reasoning as `annual_revenue_trend`/`revenue_trend`/`forecast_trend` ignoring the Deal filters too). Returns every stat card + chart the page renders in one response (shape below). |
| `GET` | `/dashboard/prospect-summary` | 🟢 | The Potential Customers section of the Marketing overview, and of a Sales Rep's dashboard (`FR-CRM-107`). Params: `assigned_to`, `date_from`, `date_to`. Not role-gated at the route: any authenticated role, same as `/dashboard/summary`; the frontend decides which role sees which tab. Response: `{ total_prospects, open_prospects, converted_count, conversion_rate, status_breakdown: [{status, count}], source_breakdown: [{source, total, converted, conversion_rate}] }`; `source_breakdown` reuses `GET /reports/prospect-source-conversion`'s own computation (`ReportHandler.fetchProspectSourceConversion`), not a separate query. |
| `GET` | `/dashboard/lead-summary` | 🟢 | The dashboard's Lead Funnel widget (`FR-CRM-115`), mirroring `/dashboard/prospect-summary` one funnel stage later. Params: `assigned_to`, `date_from`, `date_to`. Not role-gated at the route, same convention as the two rows above. Response: `{ total_leads, new_leads, qualified_leads, disqualified_leads, status_breakdown: [{status, count}], source_breakdown: [{source, total, qualified, conversion_rate}] }`; `source_breakdown` reuses `GET /reports/lead-source-conversion`'s own computation (`ReportHandler.fetchLeadSourceConversion`), not a separate query, so any admin-configured Lead Source (`/admin/lead-sources`) shows up here automatically once Leads use it. |
| `GET` | `/pipeline/overview` | 🟢 | **Added 2026-09-23, FR-CRM-123.** One-request payload for the Overview Pipeline page (`internal/handlers/pipeline_overview.go`). Gated to `salesPipelineRoles` (Admin/Sales Rep/Sales Manager/Marketing; Production 403s). Params: `date_from`/`date_to` (`YYYY-MM-DD`, both inclusive; default the last 7 days incl. today; malformed or reversed → `422`), `assigned_to` (user id or `unassigned`), `source` (Prospect/Lead `source`, Deal `channel`), `business_unit`, `tag`, `search` (record name/title or linked Company name), `card_limit` (cards returned per lane, default 30, max 100, lane `count`/`value` are always exact). Response: `{ period: { date_from, date_to, prev_date_from, prev_date_to }, summary: { new_prospects, new_leads, new_deals: { current, previous }, won: { current, previous, value, previous_value }, open_pipeline: { count, value, weighted_value } }, zones: [{ key: 'prospect'|'lead'|'deal', lanes: [{ name, kind: 'open'|'won'|'lost'|'converted'|'other', terminal, count, value, cards: [{ id, name, company_id, company_name, assigned_to, source, value, probability, lost_reason, from_prospect, stage_entered_at, created_at, stage }] }] }] }`. `previous` is the equal-length window immediately before the selected one. Lanes follow the configured stage lists (active `ProspectStage` rows + the reserved `Converted`; active `LeadStage` rows + the derived `Converted`; active `PipelineStage` rows), flagged terminal by `is_disqualified_stage` (Prospect and Lead)/`is_won_stage`/`is_lost_stage`. **Open lanes show every current record regardless of period** (longest-in-stage first); **terminal lanes show only records whose `stage_entered_at` falls inside the period** (most recent first). **Updated 2026-09-23:** a converted Lead (`converted_deal_id` set) sits in the Lead zone's own terminal `Converted` lane for the period it converted in (mirroring Prospect's `Converted` one stage earlier), instead of disappearing from the zone; its lane is derived (`CASE WHEN converted_deal_id IS NOT NULL THEN 'Converted' ELSE status END`) since conversion leaves `status` at Qualified, and conversion now always restamps `stage_entered_at` (existing converted Leads were backfilled to their Deal's `created_at`). Each zone also gets a trailing `kind: 'other'` lane (`name: ""`, never terminal, only present when non-empty) for records whose stage/status isn't one of the zone's lanes (blank, or a stage an Admin deactivated/renamed) so they stay visible instead of dropping off the board while still counting in the summary; each card's `stage` carries its raw value. `won` counts `deals.status = 'won'` with `stage_entered_at` in the window, so a renamed Won stage still counts; `weighted_value` = Σ `value × probability / 100` over open Deals. Not cached. Query shape: per zone, one grouped count/value query and one `ROW_NUMBER() OVER (PARTITION BY lane)` card query; the summary is one `COUNT(*) FILTER (...)` query per entity for current/previous plus one each for Won and open pipeline; about 13 queries per load however many stages are configured. **Updated 2026-09-24 (review accuracy):** the response adds `highlight: { stale, moved, slipped, stale_deals, stale_deal_value }`; exact counts over every open-lane record (open lanes plus `other`), not only the cards returned, so the page's highlight buttons and stale-Deals banner can't undercount a lane past `card_limit`; `stale` uses each lane's own threshold, `moved` = entered its lane inside the period and not merely created there, `slipped` = a move backward. Each open lane carries `stale_days` (its stage's `stale_days`, else 14; Lead statuses likewise from their `LeadStage`; 0 on terminal lanes). Each card carries `previous_stage` (the lane it left on its last move, "" if never moved) and `direction` (`forward`/`backward` in the zone's lane order; won/converted rank above every open lane, lost lanes have no rank, so leaving Lost or a retired stage gives ""). `summary.conversion: { prospect_to_lead, lead_to_deal, deal_to_won }` each `{ cohort, converted }`: of the records created in the period, how many have reached the next step so far (Prospect `converted_lead_id` set, Lead `converted_deal_id` set, Deal `status = won`); unlike comparing two `new_*` counts it can't exceed 100%. |
| `GET` | `/dashboard/forecast-accuracy` | 🟢 | **Added 2026-09-10**, `FR-CRM-052`. Not role-gated at the route (same "frontend decides" convention). Param: `quarters` (int, default 8); how many most-recent `(year, quarter)` periods to return, oldest first. Backed by a new daily background job (`internal/notifier/forecast_snapshots.go`, `StartForecastSnapshots`) that writes one `ForecastSnapshot` row per day into a new `forecast_snapshots` table: that day's Commit/Best Case/Pipeline weighted-forecast split (same formula as `forecast_by_category` below, but scoped to Deals whose `expected_close_date` falls in that snapshot's `(year, quarter)`), that period's `SalesTarget`/`AppSettings` quota, and Won Deal value so far in that period (`actual_won_to_date`). This endpoint returns the *last* snapshot of each closed quarter (or the most recent one so far, for the still-open current quarter) with an `accuracy_ratio` (`actual_won_to_date ÷ weighted_forecast`, 0 if no snapshots yet): the history accrues over time; a fresh install has nothing to show here until the daily job has run for a while. Frontend: `pages/crm/reports/forecast-accuracy.vue` (Reports → Analytics). |

The response is cached process-wide for 30s per exact querystring (`internal/handlers/dashboard.go`'s `summaryCache`/`summaryCacheTTL`): the ~11 underlying aggregate queries are too expensive to repeat on every dashboard refresh under concurrent viewers, and Deal data doesn't need to be second-fresh. `internal/handlers/settings.go`'s `PATCH /admin/settings` (§8.7a) and `internal/handlers/sales_targets.go`'s `POST`/`PATCH`/`DELETE /admin/sales-targets` (§8.7b) are the write paths that change this response's data (`quarterly_sales_target`/`annual_revenue_goal`/`pipeline_coverage_ratio`) without touching the `deals` table the cache is otherwise implicitly kept fresh against, so each explicitly calls `dashboard.go`'s exported `InvalidateDashboardCache()` on a real change, without that call, an Admin who just edited a goal or target would see their own stale pre-write value reflected back for up to the 30s TTL.

**Which date each figure counts by (updated 2026-10-01).** `won_value`, `avg_deal_size`, `win_rate`, and the won/lost parts of `stage_breakdown`/`industry_breakdown`/`team_performance` count Deals **closed** in the date window (won by `Deal.won_at`, lost by entry into the Lost lane) not Deals created in it. Open-pipeline figures, open stages and `deals_count` still count by `created_at`. `avg_deal_size` averages won Deals only (FR-CRM-057). `revenue_trend`/`annual_revenue_trend` bucket by `won_at`. `deals_count`/`total_deals_count` (new) back the filter bar's "Showing X of Y deals", so it honours every filter (Sales Rep and Company tag included).

Response shape (one object covering every widget on `pages/index.vue`):

```json
{
  "data": {
    "open_pipeline_value": 4820000,
    "won_value": 1250000,
    "win_rate": 42,
    "open_deals_count": 18,
    "forecasted_revenue": 1740000,
    "forecast_by_category": { "commit": 620000, "best_case": 540000, "pipeline": 580000 },
    "avg_deal_size": 185000,
    "avg_sales_cycle_days": 34,
    "pipeline_coverage_ratio": 1.6,
    "pipeline_coverage": { "status": "below", "ratio": 1.6, "needed": 2.94, "win_rate": 34, "quarter_pipeline_value": 4800000, "quarter_won_value": 0, "remaining_target": 3000000 },
    "quarterly_sales_target": 3000000,
    "annual_revenue_goal": 12000000,
    "annual_revenue_actual": 5230000,
    "annual_revenue_progress_ratio": 0.44,
    "annual_revenue_trend": [ { "label": "Jan", "actual": 1100000, "goal_pace": 1000000 }, "...Jan through the current month" ],
    "revenue_trend": [ { "label": "Mar", "value": 320000 }, "...6 months, by won_at month" ],
    "forecast_trend": [ { "label": "Mar", "value": 410000 }, "...6 months forward" ],
    "stage_breakdown": [ { "stage": "Qualified", "value": 900000, "count": 4 }, "...per DealStage" ],
    "industry_breakdown": [ { "industry": "Retail", "win_rate": 55, "won_count": 6 }, "..." ],
    "team_performance": [ { "user_id": 3, "name": "...", "won_count": 5, "won_value": 620000, "win_rate": 60, "activity_count": 14 }, "..." ],
    "upsell_opportunities": [ { "id": 12, "name": "Acme Corp", "industry": "Retail", "last_activity_at": null }, "...most-stale first, capped at 30, filtered by ?upsell_min_stale_days (default 60); flat list as of 2026-09-09, was 3 fixed tier groups before" ]
  }
}
```

> **`team_performance[].activity_count` added 2026-09-16** (`FR-CRM-053`, closing the "activity-logged count not included" gap). `DashboardHandler.teamPerformance` runs a second aggregate query, grouping `Activity` rows by `created_by_id` for the same set of reps, filtered by the same `date_from`/`date_to`/`period` window as the rest of this response, both `baseFilter` (Deals) and this query now resolve that window through one shared `applyDateWindow` helper rather than each re-deriving it.

> **`avg_sales_cycle_days` is fixed as of 2026-08-21.** It was previously a hardcoded `0` stub (this doc briefly, incorrectly, documented it as working): `Summary()` now calls `(&ReportHandler{DB: h.DB}).fetchSalesCycle(...)` (the same computation §8.4's `GET /reports/sales-cycle` uses, §8.4's `FR-CRM-099`), passing through only `assigned_to`/`date_from`/`date_to` from this endpoint's own query params (not `business_unit`/`channel`/`company_tag`, which `fetchSalesCycle` doesn't support), rounded to the nearest whole day. A query error leaves it at `0` rather than failing the whole dashboard summary.

`pipeline_coverage` (**added 2026-12-31**, `FR-CRM-058`): `{ status, ratio, needed, win_rate, quarter_pipeline_value, quarter_won_value, remaining_target }`, is there enough in the pipeline to make this quarter's target. Company-wide: it ignores every filter, because the target is the company's. `remaining_target` = the quarter's target less what was won this quarter (`won_at`), never below 0; `ratio` = open Deals expected to close this quarter ÷ `remaining_target`; `needed` = 1 ÷ the win rate of the Deals closed in the last 12 months, or `3` with `win_rate: null` while fewer than 10 closed or none was won. `status`: `no_target` (target 0), `target_met` (nothing remains, `ratio` 0), `on_track` (`ratio >= needed`), else `below`. Use it for any on-track wording; `pipeline_coverage_ratio` follows the filters, divides by the whole target and is kept for older clients.

`quarterly_sales_target` and `annual_revenue_goal` are both sourced server-side from the same `AppSettings` singleton row (§8.7a, `FR-CRM-058`/`FR-CRM-091`: Admin-configurable via `GET`/`PATCH /admin/settings`) rather than a hardcoded frontend constant. `pipeline_coverage_ratio` itself, however, divides `open_pipeline_value` by `currentQuarterTarget()` (§8.7b, `FR-CRM-092`) rather than `quarterly_sales_target / 4` directly: it first checks for a `SalesTarget` row matching *today's* calendar `(year, quarter)`, and only falls back to the flat `quarterly_sales_target / 4` if no such row exists, so the `quarterly_sales_target` value returned in this same response is always the flat singleton figure, which may or may not be what `pipeline_coverage_ratio` was actually computed against for the current quarter. `annual_revenue_actual` is the sum of Won Deal value since Jan 1 of the current calendar year: a fixed company-wide figure that deliberately ignores this endpoint's own filter params (`business_unit`/`channel`/`assigned_to`/`company_tag`/date range), the same convention `revenue_trend`/`forecast_trend` already follow, since the annual goal tracks the whole company against one company-wide target rather than a filtered slice. `annual_revenue_progress_ratio` is `annual_revenue_actual ÷ annual_revenue_goal` (0 if the goal is 0). The frontend's on-track indicator for this stat compares that ratio against how far through the calendar year it currently is (pro-rated), not a flat 100% bar: unlike `pipeline_coverage_ratio`'s on-track threshold, which is a flat `>= 1`.

`annual_revenue_trend` (`internal/handlers/dashboard.go`'s `annualRevenueTrend()`) is the same annual-goal figure broken out by month instead of one snapshot ratio: one point per elapsed month (Jan through the current month), each `actual` a *cumulative* running total (not that month's own delta) and each `goal_pace` a straight-line `annual_revenue_goal × months-elapsed/12` for the same point; lets the "Annual Goal Pace" chart on `pages/index.vue` show whether the company is ahead of or behind pace over the year, not just infer it from today's single ratio. Its last point's `actual` is also where `annual_revenue_actual` above comes from: one grouped query, not a duplicate `SUM`.

`forecast_trend` (`internal/handlers/dashboard.go`'s `forecastTrend()`) is the forward-looking counterpart to `revenue_trend`: instead of bucketing *won* Deal value by month for the trailing 6 months, it buckets *open* Deal value × probability by `expected_close_date` for the current month + 5 forward, mirroring `revenueTrend()`'s exact shape (`{label, value}[]`). Deals with no `expected_close_date` are excluded from these monthly buckets but are still counted in the headline `forecasted_revenue` total above: the two numbers are not required to reconcile bucket-by-bucket. Backs the new "Forecast Trend" chart card on `pages/index.vue`, next to Revenue Trend.

**Added 2026-09-10**, `FR-CRM-052`: `forecast_by_category` (`dashboard.go`'s `forecastByCategory()`) splits `forecasted_revenue`'s exact same weighted formula (open Deal `value × probability/100`) across the three `ForecastCategory` buckets (§7.1) instead of one blended number; the three fields always sum to `forecasted_revenue`. A Deal with no `forecast_category` set (a pre-migration row never backfilled) counts under `pipeline`, matching `StageDefaultForecastCategory`'s own fallback. Backs the "Forecast Breakdown" dashboard section (`components/Dashboard/ForecastBreakdown.vue`): four stat cards: Commit, Best Case, Pipeline, and their total.

---

## 10. Cross-cutting non-functional requirements

Carried over from `feature-spec.md` §5 where they bear directly on the API:

| ID | Requirement |
|---|---|
| NFR-001 | RBAC (§1.7) enforced server-side on every route; never rely on the frontend hiding a button. |
| NFR-003 | List/dashboard endpoints must respond within budget for ~10,000 Company/Contact/Deal rows; this is the reason §9 is one aggregate endpoint instead of the frontend fetching full tables. Resolved for the list views: the Leads (`pages/crm/leads/index.vue`), Contacts (`pages/crm/contacts/index.vue`), Companies (`pages/crm/companies/index.vue`) list pages and the Deals List sub-view (`components/Crm/DealsTable.vue`) now call a new `fetchList()` store action (via `composables/utils/useServerListPage.ts`), which sends `page`/`per_page`/filters to the API and paginates server-side; no more fetching a single `per_page: 200` page and slicing it client-side. **Formerly known exception, now resolved:** the Deals Kanban board (`pages/crm/deals/index.vue`) no longer calls `dealsStore.fetchAll()`. It now fetches each active pipeline stage's Deals separately and in parallel via `dealsStore.fetchList({ stage, per_page: 40, page: 1 })`, with a `columnCounts` prop + `column-footer` "Load more" slot on `components/Crm/PipelineBoard.vue` (§design-system.md's component table) so a column can page in more Deals past the first 40 without ever loading the full unbounded set. **Found and resolved 2026-08-24, then swept across Deal/Contact/Lead the same day:** every `fetchAll()` action (Company/Deal/Contact/Lead) is capped at 200 rows, newest-first, same as every other list endpoint (`internal/utils/response.go`'s `Pagination` clamps `per_page` to 200 and silently falls back to 20 above that, so raising the frontend's requested page size doesn't help). Past ~200 records of a given type, older ones were invisible to every dropdown/picker/detail-page lookup built on that store's cached `items`; this is exactly how a user could add a Company (or Deal/Contact/Lead) and then be unable to find or even open it. Fixed comprehensively:
> - **Detail pages resolving their own subject record** (previously `someStore.items.find(id)`, which fails outright for a record past the cap): `pages/crm/companies/[id].vue`, `pages/crm/contacts/[id].vue`, `pages/crm/leads/[id].vue`, and `composables/utils/useCurrentDeal.ts` (shared by the whole `/crm/deals/:id` tree) now all use each store's new `fetchOne(id)` action (`GET /companies|deals|contacts|leads/:id`, upserts into `items`) when the record isn't already cached.
> - **Pickers/dropdowns/search boxes** (previously `someStore.items.map/filter(...)`, unscoped over the whole table): `components/Input/CompanySelect.vue` (Lead create/edit, Deal create, Contact create/edit, Task modal's Company branch) and the new generic `components/Input/AsyncSelect.vue` (Task modal's Deal/Contact branches) search the server live via `fetchList({ search })` (debounced via the new `composables/utils/useDebouncedSearch.ts`) instead of filtering a preloaded list. `components/Crm/GlobalSearch.vue`'s all four result groups (Deals/Companies/Contacts/Leads) do the same, as a side effect, its Leads group now matches by Company name again too, since `GET /leads?search=` joins to `companies` server-side. `pages/crm/contacts/index.vue`'s Company filter dropdown (missed in the first pass) was converted the same way, inline (kept its "All Companies" sentinel option, which the reusable components don't model).
> - **Related-record display lookups off an already-loaded parent** (lower severity: the parent page still loaded, only a label/sub-list could break): scoped to the specific record's actual company/deal instead of the global cache, via `fetchOne`/`fetchList({ company_id })`, in `pages/crm/quotes/[id].vue` (Deal/Company/Contact), `pages/crm/deals/[id]/index.vue` (Company/Contact name), `pages/crm/companies/[id].vue` and `pages/crm/contacts/[id].vue` (their own Deals/Contacts tabs, now scoped-fetched per-company rather than filtered from the global cache), `pages/crm/quotes/create.vue` and `pages/crm/deals/create.vue` (pre-fill from an originating Deal/Lead, the latter also gained scoped Contact/open-Deal fetches for its Company picker's dependent fields and duplicate-deal check), `pages/crm/projects/index.vue`/`components/Crm/AddProjectModal.vue`/`components/Crm/AddCustomerProductModal.vue` (linked-Deal name/picker), `composables/utils/useBusinessUnitItemOptions.ts` (Project items, now `fetchForCompany`-backed reactively instead of relying on a caller's blanket preload), and `composables/utils/useRelatedRecord.ts` (the Task/Activity related-record resolver shared by the dashboard follow-ups widget and the all-tasks list, now with in-flight-request deduping since it's called once per row).
>
> Not converted: a handful of genuinely bounded/small-scale lookups (e.g. `AddProjectModal`'s own Company picker when used standalone, without a fixed company context) were left as-is: flagged during this sweep as lower-risk, not silently missed.
>
> **`pages/crm/tasks/index.vue` gained client-side pagination (added 2026-09-10).** `tasksStore.fetchAll()` itself is unaffected by this note (Tasks aren't part of the 200-row-cap sweep above: team-wide Task volume is expected to stay well under it), but the list page was rendering every fetched-and-filtered Task in one unbroken `CrmTaskList`, with no page controls at all; the one remaining list-page-shaped view with that gap; every other list page already paginated one way or another. Fixed with `useTablePagination` (`composables/utils/useTablePagination.ts`), the same client-side-slice composable `pages/crm/projects/index.vue` already uses for its Projects/Products tabs, plus a `TablePagination` component instance below the list, not a `fetchList()`/`useServerListPage` conversion, since Tasks stays on `fetchAll()` per above. |
| NFR-004 | HTTPS/TLS only; passwords hashed (bcrypt/argon2); never returned in any response, including the `User` shape in §2.1. |
| NFR-007 | Audit log (§8.5) is append-only: no update/delete route. |

---

## 11. Build order recommendation

1. **Auth + Users** (§2): everything else needs a bearer token to test.
2. **Companies + Contacts** (§4–5), including import (§6.2); every other entity hangs off these (per `feature-spec.md` §8's own build-order note).
3. **Leads + Deals** (§3, §7.1), including the `/deals/:id/stage` Kanban endpoint.
4. **Activities + Tasks + Tags + Payments** (§7.2, §7.3, §7.5, §7.6): needed for the Deal/Company detail pages to be feature-complete against what's already built in the frontend.
5. **Dashboard aggregate** (§9): once Deals/Companies exist with real volume, replace the frontend's client-side computation.
6. **Everything in §8** (Quotes, Contracts, Products/Projects, Audit log): build alongside the corresponding frontend work, since none of it exists on either side yet. Start with Product Catalog + Customer-Product (§8.2), since `feature-spec.md` calls it out as the highest-value gap.
