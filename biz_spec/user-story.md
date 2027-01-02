# User Stories & Use Cases: CRM for Sales Team

**Companion document to:** `feature-spec.md`, `api-system-spec.md` (backend API contract derived from these stories' requirements)
**Version:** 2.5 (adds Thai role/use-case summary; reflects Tasks/Follow-ups now built, plus Deal probability/lost-reason/forecast, Admin-configurable pipeline stages/lead sources, a real audit-log view, CSV export, Lead round-robin auto-assignment, and Task due-date email notifications; updates S-15/M-3/M-8 for Quote `Expired` status, the Forecast Trend chart, and the Deal Owner History card)
**Date:** 2026-08-17

Each story references the Feature Requirement ID(s) it satisfies from `feature-spec.md`, for traceability. Format: *As a [role], I want to [action], so that [benefit].*

> **Implementation status (as of 2026-08-14, corrected 2026-08-22):** Each story now carries a **Status** column derived from `feature-spec.md` §9's gap summary. Legend: ✅ Built · 🚧 Partial · ⬜ Not built. Section 2.5 (Real Products & Projects Tracking) was previously the biggest gap here but its individual rows (S-18–S-22) were stale: Products/CustomerProducts/Projects are now built end-to-end. S-18's FR-CRM-064 (auto-create-on-Won) is **not a remaining gap**: confirmed with the business owner (2026-08-22) that it will not be built; see S-18's own row for the rationale. §2.4's Quote/Contract rows have not been re-audited in this pass; see `feature-spec.md` §9 for the full picture.

---

## บทบาทผู้ใช้และกรณีการใช้งาน (สรุปภาษาไทย)

> สรุปบทบาทผู้ใช้และตัวอย่างการใช้งานจริงเป็นภาษาไทยก่อนเข้าสู่รายการ User Story แบบละเอียดด้านล่าง (เป็นภาษาอังกฤษ)

### บทบาทผู้ใช้ (User Roles)

> **2026-12-05: Production merged into Operation.** The Production role is retired: Operation does everything it did (a Project's `status`/`production_reference`, closing jobs) plus Tasks and Project attachments. Existing Production users were moved to Operation on startup; the role can no longer be given (`422`). Older text below that says "Production" now means Operation.

| บทบาท | หน้าที่หลัก |
|---|---|
| **แอดมิน (Admin)** | จัดการบัญชีผู้ใช้งาน กำหนดสิทธิ์การเข้าถึง และตั้งค่าระบบ (§1 ด้านล่าง) |
| **เซลล์ / ผู้ดูแลลูกค้า (Sales Rep / Account Manager)** | ดูแล Lead, Deal, ผู้ติดต่อ, บริษัท บันทึกการชำระเงิน และสร้าง/ติดตามงาน (Tasks) ของตนเอง (§2 ด้านล่าง) |
| **หัวหน้าทีมขาย (Sales Manager)** | ดู Dashboard ภาพรวมทีม, รายงานยอดขาย, มอบหมาย/โยกย้าย Deal (§3 ด้านล่าง) |
| **การตลาด (Marketing)** | บริหาร Prospect บนบอร์ด Kanban ของตนเอง ก่อนส่งต่อเป็น Lead ให้เซลล์ (§3a ด้านล่าง: เพิ่มเมื่อ 2026-09-01) |
| **ทีม Operation (สิทธิ์จำกัด)** | ทีมที่ส่งมอบงาน: อัปเดตสถานะ Project, ปิดงานพร้อมหลักฐาน, แนบไฟล์ใน Project และรับมอบหมาย Task ได้ (เพิ่ม 2026-12-05) ไม่เป็นผู้รับผิดชอบ Deal/Lead |
| **ทีม Production (สิทธิ์จำกัด)** | อัปเดตสถานะ Project ที่เชื่อมกับ Deal เท่านั้น เมื่อฟีเจอร์นี้ถูกสร้างขึ้น (§4 ด้านล่าง: ยังไม่ได้พัฒนา) |

### กรณีการใช้งานจริง (Use Cases): จากฟีเจอร์ที่สร้างเสร็จแล้ว

**กรณีที่ 1: เซลล์ปิด Deal สำเร็จ พร้อมงานติดตามที่เกิดขึ้นอัตโนมัติ**
เซลล์แปลง Lead เป็น Deal, ลากผ่านขั้นตอนต่าง ๆ บนบอร์ด Kanban, บันทึกการชำระเงินแต่ละงวด แล้วกดปิด Deal สำเร็จ ("Won"): ระบบสร้างงานติดตาม "นัดหมาย Kickoff Call" ให้อัตโนมัติ กำหนดส่งใน 3 วัน มอบหมายให้เจ้าของ Deal ทันที ไม่ต้องมาสร้างเองด้วยมือ. (สอดคล้องกับ S-2, S-3, S-13c, S-13d ด้านล่าง)

**กรณีที่ 2: การบริหารงานติดตามของทั้งทีม**
เซลล์เปิดหน้า "งานติดตาม" (`/crm/tasks`) เพื่อดูงานทั้งหมดของตนในที่เดียว กรองตามสถานะ/ผู้รับผิดชอบ, เปิดโหมด "เลือกรายการ" เพื่อทำเครื่องหมายว่าเสร็จหรือมอบหมายใหม่หลายรายการพร้อมกัน ส่วนหัวหน้าทีมเห็นงานเกินกำหนดของทั้งทีมผ่านวิดเจ็ต "Upcoming Follow-ups" บน Dashboard โดยไม่ต้องเปิดเข้าไปทีละ Deal. (สอดคล้องกับ S-12 ด้านล่าง)

**กรณีที่ 3: หัวหน้าทีมตรวจสอบผลงานทีมและโอกาส Upsell**
หัวหน้าทีมเปิด Dashboard กรองตามช่วงเวลา ดู Win Rate, มูลค่า Pipeline, และ Leaderboard รายบุคคล พร้อมรายชื่อบัญชีลูกค้าที่ไม่ได้ติดต่อมานานเพื่อตามหาโอกาส Upsell. (สอดคล้องกับ M-1, M-2, M-4, M-9, M-10 ด้านล่าง)

> ✅ **Built 2026-09-04** (FR-CRM-108/109): the "accounts not contacted in a while" list was UI-only until now: the Dashboard's "Upsell Opportunities" widget is backed by real data (active Companies grouped into 60/90/120-day staleness tiers), and the Companies list also gained `stale_days`/`has_won_deal` filters plus a reliable server-computed "Last Contact" badge (previously only accurate for companies already visited that session) for building an ad-hoc win-back list directly.
>
> ✅ **Updated 2026-09-10** (FR-CRM-113/114): "last contacted" previously only advanced when someone manually logged a call/email/meeting Activity, which under-counted real contact: a rep moving a Prospect/Lead/Deal to a new stage (following up, disqualifying, closing Won or Lost) is itself evidence of a touchpoint, so that now logs a company-scoped Activity automatically too. A Sales Manager can also manually mark a Company as contacted "now" or on a chosen past date from its Activity tab, for outreach that happened outside the system (e.g. a phone call not otherwise logged).

> หมายเหตุ: กรณีการใช้งานที่เกี่ยวกับ Quote/Contract และ Product/Project Tracking (§2.4, §2.5 ด้านล่าง) ยังใช้งานจริงไม่ได้ เนื่องจากยังไม่ได้พัฒนา

---

## 1. Role: Admin

| # | User Story | Refs | Status |
|---|---|---|---|
| A-1 | As an Admin, I want to create and deactivate user accounts and assign roles, so that access is controlled per team member. | FR-CRM-080 | 🚧 account CRUD (`pages/admin/users/`) works; role has no access-control effect |
| A-2 | As an Admin, I want to customize pipeline stages, lead sources, tags, and custom fields, so that the system matches our actual sales process. | FR-CRM-081 | 🚧 pipeline stages and Lead sources are now Admin-configurable (`pages/admin/pipeline-config.vue`, `/admin/pipeline-stages`, `/admin/lead-sources`); Tags and custom fields still are not |
| A-3 | As an Admin, I want to maintain the Product Catalog (add/edit/deactivate products), so that the list of what we sell stays accurate for Quotes and reporting. | FR-CRM-060, FR-CRM-061 | ⬜ |
| A-4 | As an Admin, I want to view an audit log of key changes (deal stage, won/lost, project/product status), so that I can investigate mistakes or disputes. | FR-CRM-082 | ✅ `/admin/activity-log` now consumes the real `GET /audit-log` endpoint via `stores/auditLog.ts`, filterable by entity type/date range, with a before/after diff view |
| A-5 | As an Admin, I want to export Companies, Contacts, Deals, Products, and Projects to CSV, so that I can analyze data outside the system or back it up. | FR-CRM-083 | ✅ `GET /{companies,contacts,deals,products,projects}/export` (Admin/Sales Manager only) + a frontend export button on each list page |
| A-6 | As an Admin, I want to configure email notification settings, so that the team receives timely alerts. | FR-CRM-084 | ✅ **corrected 2026-09-27**: Admin → Pipeline Config → Notifications: rules per record type (threshold, recipients, active, "also create a task"), with alerts delivered as owner Tasks and dashboard Recent Alerts; email (SMTP, set on the server) is optional and its on/off status is shown there. The weekly digest has its own toggle |
| A-7 | As an Admin, I want to set a specific sales target for an individual quarter (including future quarters and future years) instead of only one flat number always applied to "right now", so that I can plan targets ahead of time and have them take effect automatically when that quarter arrives. | FR-CRM-092 | ✅ new "Quarterly Sales Targets" card on `pages/admin/pipeline-config.vue` (`stores/salesTargets.ts`), full CRUD via `/admin/sales-targets`; a quarter with no explicit target falls back to the existing flat quota (A-2/M-10's FR-CRM-058) |

---

## 2. Role: Sales Rep / Account Manager

### 2.1 Leads & Pipeline

| # | User Story | Refs | Status |
|---|---|---|---|
| S-1 | As a Sales rep, I want to log a new Lead with source and contact details, so that no inbound inquiry is lost, and so we can later see which sources actually convert. | FR-CRM-001, FR-CRM-002, FR-CRM-005 | ✅ create/status built; source analytics built: Lead Source Conversion (FR-CRM-054) and, **2026-09-27**, Source Performance through to won deals and revenue (FR-CRM-005) |
| S-1b | As a Sales rep, I want new Leads to be auto-assigned to me or a teammate (round-robin or rule-based), so that inbound leads get picked up fast even when no one manually assigns them. | FR-CRM-003 | ✅ a new Lead created with no explicit assignee is auto-assigned via `pickAutoAssignee()`: a least-open-load strategy among active Sales Reps, not literal index-based round robin; manual assignment/reassignment still available |
| S-2 | As a Sales rep, I want to convert a Qualified Lead into a Deal (creating the Company/Contact if new) with title, value, currency, owner, and expected close date, so that I can start tracking it through the pipeline. | FR-CRM-004, FR-CRM-020 | ✅ manual "Convert to Deal" on Lead Detail now asks for confirmation first, since it's irreversible |
| S-3 | As a Sales rep, I want to move a Deal across pipeline stages on a Kanban board, so that I can track progress visually. | FR-CRM-021, FR-CRM-022 | ✅ Kanban works; stages are now Admin-configurable via `/admin/pipeline-stages` (see A-2) rather than a fixed list |
| S-4 | As a Sales rep, I want to record a reason when I mark a Deal "Lost," so that we learn from it later. | FR-CRM-023 | ✅ `Deal.lost_reason` (price/timing/competitor/no_budget/other), required once a Deal resolves to Lost; conditional select on the Deal detail page |
| S-5 | As a Sales rep, I want to track multiple open Deals for the same Company, so that I can pursue upsells on an existing account without losing track of the original deal. | FR-CRM-026 | ✅ |

### 2.2 Contacts & Companies

| # | User Story | Refs | Status |
|---|---|---|---|
| S-6 | As a Sales rep, I want to create, edit, and archive Company and Contact records, so that my customer database stays accurate and current. | FR-CRM-010, FR-CRM-011 | ✅ |
| S-7 | As a Sales rep, I want to mark one Contact as "Primary" per Company, so that I always know who to reach first. | FR-CRM-012 | ✅ done (2026-09-10) |
| S-8 | As a Sales rep, I want to tag/segment Companies by industry or tier, so that I can target follow-ups and campaigns. | FR-CRM-013 | ✅ |
| S-9 | As a Sales rep, I want to bulk-import Contacts/Companies from a CSV, so that I don't have to re-enter our existing customer list by hand. | FR-CRM-014 | ✅ **2026-12-02**: Import → "From a CSV or Excel file" takes any file, suggests a Company/Contact field per column (EN/TH headers), validates each row and imports through `POST /companies/import/rows` with the CSV imports' email/domain dedup, then shows created/updated/skipped/failed. Earlier: built for a FlowAccount export (CSV/XLS/XLSX) via an Import button on Companies/Contacts, tagging each record Vendor/Customer; Company dedup now matches by normalized Website domain first, falling back to case-insensitive/trimmed name (Company has no email field); Contact import still dedupes by email only |
| S-10 | As a Sales rep, I want a single Company profile page showing contacts, deals, communications, quotes, contracts, tasks, **and every real Product/Project this customer has with us**, so that I have the full relationship history in one place. | FR-CRM-015 | ✅ **corrected 2026-09-27**: the Company page (`pages/crm/companies/[id].vue`) has Overview, Contacts, Deals, Quotes & Contracts, Products (with renewal dates), Projects, Activity, Tasks and Attachments tabs |

### 2.3 Communication & Tasks

| # | User Story | Refs | Status |
|---|---|---|---|
| S-11 | As a Sales rep, I want to log calls/emails/meeting notes against a Contact or Deal, so that my team has full context on every interaction. | FR-CRM-030, FR-CRM-031 | ✅ **corrected 2026-09-27**: timeline plus a manual Log Activity form (`CrmAddActivityModal`) on Company, Contact and Deal pages, the Activities list, and the Shift+A quick-add; logging can also create the follow-up task |
| S-12 | As a Sales rep, I want to set follow-up reminders on a Deal (or a Contact/Company) with a priority and description, and edit them later, so that I never miss a next step. | FR-CRM-032 | 🚧 Tasks tab on Deal/Contact/Company detail pages, a dedicated all-tasks page (`/crm/tasks`) with filters and bulk mark-done/reassign, one-click mark-done with an Undo toast (a confirm dialog until 2026-10-01; bulk mark-done still confirms), and an auto-created follow-up task on Deal Won (`stores/tasks.ts`); due-date notification is now built as email (a 15-min `internal/notifier` ticker) but needs real SMTP credentials configured to actually send; push notification not built. **Updated 2026-08-22**: added a Low/Medium/High `priority` label and a free-text `description` separate from title, and a task can now be edited after creation (title/description/due date/priority/assignee) via a new `PATCH /tasks/:id`, not just toggled done or bulk-reassigned. |
| S-13 | As a Sales rep, I want to @mention a teammate in a note, so that they're notified and can jump in. | FR-CRM-034 | ⬜ |
| S-13b | As a Sales rep, I want emails I send/receive with a client to be auto-logged against their Contact (via BCC-to-log or inbox sync), so that I don't have to manually copy-paste every thread. | FR-CRM-033 | ⬜ |

### 2.4 Quotes, Contracts & Payments

| # | User Story | Refs | Status |
|---|---|---|---|
| S-13c | As a Sales rep, I want to record a payment received against a Deal (amount, date, method, note), so that I can track installments collected over the life of a project or product sale. | FR-CRM-027 | ✅ `components/Crm/AddPaymentModal.vue` / `stores/payments.ts` **Updated 2026-10-01**: a payment that would take the customer past what they owe (cash + WHT over the receivable) shows a warning on the form and Save becomes **Record anyway**; a future paid date, a Lost Deal and a document number already used are each explained in words. A Won Deal with any payment is protected: only an Admin/Sales Manager can delete it or move it out of Won, giving a reason. |
| S-13d | As a Sales rep, I want the Deal detail page to show total paid and remaining balance at a glance, so that I know how much of the contract value is still outstanding without doing the math myself. | FR-CRM-028 | ✅ Remaining = receivable (the latest Accepted Quote's taxable amount + VAT when it has priced items, else the Deal value) minus settled (Payments' cash + WHT). |
| S-14 | As a Sales rep, I want to build a Quote from Products in our catalog, so that pricing stays consistent and line items are never free-text guesses. | FR-CRM-040, FR-CRM-062 | 🚧 a real per-Deal Quote (`stores/quotes.ts`); each line item can now optionally pick a Product from the catalog via `AddQuoteModal.vue`, snapshotting its name/price at save time: free-text items are still allowed too, so this isn't yet mandatory product-only pricing. **Updated 2026-08-22**, for bespoke-project quotes (this business's primary case, not catalog goods), the Quote also carries a whole-quote `scope_of_work` narrative field (deliverables/phases/terms), and each line item's description is now multi-line, both included in the exported PDF. |
| S-15 | As a Sales rep, I want to send a Quote and track its status (Sent/Accepted/Rejected/Expired), so that I know exactly where a proposal stands. | FR-CRM-041 | ✅ real per-Deal Quote CRUD (`stores/quotes.ts`); `Expired` is a read-derived status (`Quote.EffectiveStatus()`) computed when a `Sent` quote's `validity_date` has passed, without mutating the stored value (served consistently on List/Get/Create/Update/Export-PDF **Updated 2026-10-01**) the status selects offer only the moves the API allows (Rejected is final, an Expired quote can't be Accepted); an Accepted or Rejected quote is read-only apart from its status (Duplicate to revise); only a Draft can be deleted; accepting a quote while another is Accepted offers to reject the others first; and the Deal's value then follows the Accepted quote by itself (read-only, linked to the quote) instead of asking. |
| S-16 | As a Sales rep, I want to export a Quote as a branded PDF, so that I can send something professional to the client. | FR-CRM-042 | 🚧 **corrected 2026-08-22**; this row was stale. `GET /quotes/:id/export-pdf` is built and wired to a Download-PDF button on the Deal's Quotes tab (`pages/crm/deals/[id]/quotes.vue`); the only real gap is the PDF being a plain unbranded layout rather than a company-branded template. |
| S-17 | As a Sales rep, I want to attach a signed Contract to a Deal, so that there's a single source of truth for what was agreed. | FR-CRM-043, FR-CRM-044 | ✅ **corrected 2026-08-22**; this row was stale; both FR-CRM-043 and FR-CRM-044 are built (Contract CRUD + a Contracts tab on the Deal detail page, `POST /contracts/:id/upload` setting the signed file/date and flipping status to Signed). Also updated same day: the Contract's exported PDF now includes the linked Quote's `scope_of_work` narrative alongside its pricing, so "what was agreed" actually covers scope, not just price. **Updated 2026-10-01**: Signed comes only from uploading the signed document (no status select offers it), and a Signed Contract is locked; uploading without an end date first offers to set one. |
| S-17b | As a Sales rep, I want the system to (optionally, per Admin config) block marking a Deal "Won" until its Contract is "Signed," so that we never start delivery on a handshake deal. | FR-CRM-045 | ✅ **built 2026-08-22**: an Admin-only toggle in Pipeline Config's Sales Quota section, off by default; when on, moving a Deal to Won (from the Kanban board, the "Mark Won" button, or the full edit form) is blocked with a clear error unless the Deal already has a Signed Contract. **Updated 2026-09-11**; this was easy to miss (only a generic error after the fact); the Deal Overview and Contracts tabs now show a proactive warning banner when the toggle is on and no Contract is Signed yet, and every place the block can fire shows the specific reason instead of a generic error. |
| S-17c | As a Sales rep, I want to save a Quote's line items/scope/pricing as a reusable template and start a new Quote from it, so that I don't rebuild the same quote from scratch every time. | FR-CRM-116 | ✅ **built 2026-09-11**: "Save as Template" on the Quote editor, "Start from Template" on Create Quote; usable/creatable by any Sales role, not curated by Admin. Delete-only management (no rename/edit) for now. |

### 2.5 Real Products & Projects Tracking (the core new capability)

| # | User Story | Refs | Status |
|---|---|---|---|
| S-18 | As a Sales rep, when I mark a Deal "Won," I want the Products on its Quote to automatically appear as "Active" on the Company's product list, so that I don't have to manually re-enter what they bought. | FR-CRM-063, FR-CRM-064 | ⬜ **superseded 2026-08-22; this story will not be built as written.** Product/CustomerProduct tracking itself is built (FR-CRM-063 ✅), but confirmed with the business owner that auto-creating a CustomerProduct on every Won Deal (FR-CRM-064) is the wrong behavior, not an unfinished one: `Product` represents the company's own packaged products/subscriptions, sold via Contract and charged once/annually, while most Won Deals are custom software projects (→ `Project`, not `CustomerProduct`). A rep adds the CustomerProduct manually (S-19) only for the deals that are genuinely product/package sales, optionally linking it back to the Deal via the Deal picker in `AddCustomerProductModal.vue`. |
| S-19 | As a Sales rep, I want to manually add or update a Company's Product status (e.g., mark a product "Churned" after a failed renewal), so that the record reflects reality even outside a Deal. | FR-CRM-065 | ✅ **corrected 2026-08-22**: built via `AddCustomerProductModal.vue`/`stores/customerProducts.ts`; also gained `start_date` (settable at creation, defaults to today) and `end_date` (settable in edit mode) on 2026-08-22. |
| S-20 | As a Sales rep, when I win a Deal, I want to be prompted to create a Project record (name, dates), so that we start tracking the real engagement right away. | FR-CRM-068 | ✅ **corrected 2026-08-22**; this row was stale; the "disabled placeholder modal" note no longer applies. The Deal-Won flow (and the Contract-Signed flow, `FR-CRM-048`) both prompt `CrmAddProjectModal` via the shared `useDealWonHandoff` composable (`provideDealWonHandoff`/`injectDealWonHandoff`; the modal is in `CrmWonHandoffModals`), creating a real Project linked to the Deal's `company_id`/`deal_id`. The `name` field is now a creatable combobox suggesting previously-used Project names. **Updated 2026-09-08**: the combobox now always shows a "Create '...'" row alongside suggestions as soon as you type (`InputCombobox` default `create-item="{ when: 'always' }"`), instead of only once no suggestion matched, so it no longer reads as select-only when a Company already has Project names on file. |
| S-21 | As a Sales rep, I want to update a Project's status (Not Started/In Progress/On Hold/Completed/Cancelled) and paste in a link/ID to Production's own tracker, so that I can quickly check delivery status without pinging the Production team. | FR-CRM-067, FR-CRM-069 | ✅ **corrected 2026-08-22**: built via `AddProjectModal.vue`/`stores/projects.ts`; no webhook sync (not required per FR-CRM-069). |
| S-22 | As a Sales rep, I want to see every Project (past and current) and every Product a Company has ever had with us, sorted by most recent, right on their Company page, so that I know their full history before a renewal or upsell call. | FR-CRM-066, FR-CRM-070 | ✅ **corrected 2026-08-22**: built via the Company detail page's Products and Projects tabs. |
| S-23 | As a Sales rep, I want sending a quote to also save the PDF, write the message, log it, and remind me to follow up, so that I do it once and nothing is forgotten. | FR-CRM-145 | ✅ **2026-12-30** |
| S-24 | As a Sales rep, I want reminders to disappear once I have dealt with them, so that my task list shows only what is left to do. | FR-CRM-146, FR-CRM-147 | ✅ **2026-12-30** |
| S-25 | As a Sales rep, I want a won deal to lead into its payment schedule and a renewal to start as a filled-in deal, so that I don't type the same figures again. | FR-CRM-149, FR-CRM-151 | ✅ **2026-12-30** |
| S-26 | As a Sales rep, I want to write down what the customer needs during the first call and have it reach the quote, so that nobody asks them twice. | FR-CRM-152, FR-CRM-153 | ✅ **2027-01-02** |
| S-27 | As a Sales Manager, I want to see the margin while a discount is typed, so that we don't sell below cost without knowing. | FR-CRM-153 | ✅ **2027-01-02** |
| S-28 | As a Sales rep, I want extra work on a won project approved and added to the payment schedule, so that we get paid for it. | FR-CRM-154 | ✅ **2027-01-02** |
| S-29 | As a Sales rep, I want the deal to suggest finished work like it, so that I can send proof in one click. | FR-CRM-155 | ✅ **2027-01-02** |

---

## 3. Role: Sales Manager

| # | User Story | Refs | Status |
|---|---|---|---|
| M-1 | As a Sales Manager, I want a pipeline dashboard showing deal count/value per stage, so that I can report on team performance. | FR-CRM-050 | ✅ |
| M-2 | As a Sales Manager, I want to see the team's win rate over a date range, so that I can track sales effectiveness. | FR-CRM-051 | ✅ Time Period presets (This Month/Quarter/Year, Last 6/12 Months) plus a free-form date-range picker both drive win rate |
| M-3 | As a Sales Manager, I want a revenue forecast based on open deal value × probability, so that I can plan for the quarter. | FR-CRM-052, FR-CRM-024 | ✅ `Deal.probability` (defaulted per-stage, manually overridable) feeds `/dashboard/summary`'s `forecasted_revenue` stat card **and** a new "Forecast Trend" chart (`forecast_trend`, a forward 6-month bucketing by `expected_close_date`, mirroring the Revenue Trend chart's shape) on `pages/index.vue`; Deals with no `expected_close_date` are excluded from the monthly buckets but still counted in the headline total |
| M-4 | As a Sales Manager, I want a per-rep leaderboard (deals won, revenue, activity count), so that I can coach the team fairly. | FR-CRM-053 | ✅ **corrected 2026-09-27**: the dashboard's "Team Performance" widget shows deals won, revenue closed, win rate and activities logged per rep |
| M-5 | As a Sales Manager, I want a lead-source report showing conversion rate by source, so that I know where to invest marketing spend. | FR-CRM-054 | ✅ **corrected 2026-09-27**: Reports → Lead Source Conversion (`pages/crm/reports/lead-source.vue`, rep/date filters, CSV); Source Performance (FR-CRM-005) carries it through to won revenue |
| M-6 | As a Sales Manager, I want to filter any report by date range, rep, or company tag, so that I can slice data the way I need. | FR-CRM-055 | ✅ **corrected 2026-09-08**; this row was stale (contradicted FR-CRM-055's own ✅ in feature-spec.md); dashboard filters by date range, Sales Rep (`assigned_to`), Company tag, Business Unit (Project/Product), and Channel: all six live in `components/Dashboard/FilterBar.vue`/`pages/index.vue`. |
| M-7 | As a Sales Manager, I want a report of "which customers use Product X" and "which customers have a Project in status Y," so that I can spot cross-sell opportunities or accounts that need attention. | FR-CRM-056 | ✅ **corrected 2026-09-04**; this row previously said ⬜ but was stale; `pages/crm/reports/customer-product-status.vue` (`GET /reports/customers-by-product-status`) has been built since FR-CRM-056 was marked ✅ in feature-spec.md. Still distinct from the dashboard's Business Unit/Project/Product filter (see M-9), which is a lightweight Deal tag, not this real per-customer Product/Project report; don't conflate the two. |
| M-8 | As a Sales Manager, I want to reassign a Deal to a different rep and see the prior owner history, so that I can rebalance workload without losing accountability. | FR-CRM-025 | ✅ reassignment works; the "Owner History" card on the Deal detail page (`pages/crm/deals/[id]/index.vue`) shows prior owners, sourced from `GET /audit-log` filtered to `reassigned`/`bulk_reassigned` actions for that Deal. **Corrected 2026-09-08**; this was gated Admin-only with the stated reason "the audit-log endpoint is Admin-only," which was already stale (the endpoint had opened to Sales Rep/Sales Manager for Deal stage-change history; see FR-CRM-098-adjacent Activities work). Widened to Admin/Sales Manager: `internal/handlers/auditlog.go`'s `List` now gives Sales Manager `stage_changed` + `reassigned`/`bulk_reassigned` for `entity_type=deal` (Sales Rep still gets `stage_changed` only), matching this story at face value; the Sales Manager doing the reassigning can now see the history they just created. `usersStore.fetchAll()` (Admin-only `/users`) is skipped for a Sales Manager viewer to avoid a 403; actor names fall back to `teamMembersStore` (active staff only, via the non-Admin-only `/team-members`). |
| M-9 | As a Sales Manager, I want to slice the dashboard by Business Unit (Project or Product, with a drill-down to the specific one) and by sales Channel, so that I can see performance by segment without a full custom report builder. | FR-CRM-055 | ✅ |
| M-10 | As a Sales Manager, I want to see average deal size, average sales cycle length, pipeline coverage against quota, a revenue trend chart, and a win-rate breakdown by customer industry, so that I can judge pipeline health beyond raw totals. | FR-CRM-057, FR-CRM-058, FR-CRM-059 | ✅ quota is now Admin-configurable (`AppSettings` singleton, `GET`/`PATCH /admin/settings`), edited from a "Sales Quota" card on `pages/admin/pipeline-config.vue` **Updated 2026-10-01**: coverage counts open deals expected to close this quarter; overdue and undated open deals are shown under it, and the forecast trend's current month shows how much of it is overdue. **Updated 2026-12-31**: coverage is judged by the real win rate against what is left of the target, and the overdue deals moved under Open Deals. |

---

## 3a. Role: Marketing

**Updated 2026-09-23 (FR-CRM-123): Marketing now has full Sales Rep parity on Leads/Deals** (and Quotes/Contracts/Payments under a Deal), so the "no access" rule and the read-only "View Lead" exception below are historical; bulk/export/Trash/Reports stay Admin/Sales Manager only. Its primary job is still the Prospect funnel, and it now also sees where hand-offs go next on the Overview Pipeline page.

Added 2026-09-01. Marketing ~~has no access to Leads/Deals/Quotes/Contracts/Payments~~: its scope is the Prospect funnel that exists *before* a record is ready to become a Lead (§3.1a in `feature-spec.md`). One narrow exception: once a Prospect converts (P-4), its "View Lead" link on the Prospect detail page still reaches the full Lead detail page read-only; no nav/list access, just that one deep link, so Marketing can see where the hand-off landed. **Fixed 2026-09-09**: this page's Mark SQL/Convert to Deal buttons and Save Changes form used to render for anyone who followed that link too, implying Sales-only actions that weren't Marketing's to take; worse, `PUT`/`POST /leads/:id/convert` had no backend role check at all, so those buttons weren't just misleading, they'd have actually worked if clicked. Both are now hidden for non-SALES_PIPELINE_ROLES viewers and rejected server-side (`Admin`/`Sales Rep`/`Sales Manager` only): the read-only "where did it land" visibility this exception exists for is unaffected.

| # | User Story | Refs | Status |
|---|---|---|---|
| P-1 | As someone in Marketing, I want to log a new Prospect (name, contact info, source, notes, optionally an existing or new Company), so that early-funnel outreach has a home before it's qualified enough to hand to Sales. | FR-CRM-105 | ✅ `POST /prospects`, reuses `InputCompanySelect` for the Company field same as Lead/Deal/Contact forms |
| P-2 | As someone in Marketing, I want to see my Prospects on their own Kanban board (New/Engaging/Nurturing/Disqualified), separate from the Sales team's Deals/Leads board, so that I can manage my own funnel stages without cluttering or being cluttered by the sales pipeline. | FR-CRM-105 | ✅ `pages/crm/prospects/index.vue`, standalone `CrmPipelineBoard` instance. **Updated 2026-09-09**: a status/source/assignee-filtered deep link (e.g. from the Dashboard's Marketing tab breakdown rows) used to force List view, since the status filter pill was List-only and the board had no visible controls for its filters; a bigger relative loss for Marketing than for Sales Rep, since Kanban is Marketing's *only* primary view (Sales Rep also has List as an alternative on the Deals board). The status filter is now shown in both views, so a deep link stays on Kanban with the filter already applied instead of losing the board entirely. Also fixed the same day: `GET /admin/prospect-sources` was Admin-only, so this page's own source dropdown/filter (Marketing's own primary page) 403'd and got redirected away from itself; see api-system-spec.md §8.5's note on the wider sweep. **Updated 2026-09-09 (later)**: the four column names listed above are now the *default seed*, not a fixed set: an Admin can rename/reorder/add/deactivate them from "Prospect Stages & Sources" on `pages/admin/pipeline-config.vue` (`ProspectStage`, `/admin/prospect-stages`, api-system-spec.md §8.7), the same `PipelineStage` mechanism Deal stages already use. The board's columns and the status filter's options now come from that config instead of a hardcoded list. |
| P-3 | As someone in Marketing, I want to log follow-up tasks against a Prospect the same way Sales does for a Deal/Contact/Company, so that nurture touchpoints don't get lost. | FR-CRM-032 | ✅ reuses the existing Task model: `'prospect'` added to `TaskRelatedType` |
| P-4 | As someone in Marketing, when a Prospect is sales-ready, I want to convert it into a Lead in one action (reusing or creating its Company/Contact), so that Sales picks up exactly where I left off instead of the record being re-entered from scratch. | FR-CRM-106 | ✅ `POST /prospects/:id/convert`, mirrors `POST /leads/:id/convert`'s Company/Contact resolution and Attachment carry-over one funnel stage earlier. "Convert to Lead" on Prospect Detail now confirms via modal first, since it's irreversible |

### 3a.1 Marketing mode (added 2026-12-30)

| # | User Story | Refs | Status |
|---|---|---|---|
| M-1 | As someone in Marketing, I want my own menu for content and ads work, so that the sales pages don't get in the way. | FR-CRM-127 | ✅ |
| M-2 | As someone in Marketing, I want one button on each card for its next step, so that anyone can move work on without learning the process first. | FR-CRM-128 | ✅ |
| M-3 | As someone in Operation who films or designs, I want approved scripts to reach me with a due date, so that I know what to make next and can hand in the file myself. | FR-CRM-128 | ✅ |
| M-4 | As someone in Marketing, I want to plan every channel's post for a finished piece in one place, so that nothing finished is forgotten. | FR-CRM-129 | ✅ |
| M-5 | As someone in Marketing, I want to see which posts beat what is normal for their channel, so that I repeat what works. | FR-CRM-130 | ✅ |
| M-6 | As someone in Marketing, I want to keep competitors, trends and good first lines in one place and turn them into ideas, so that we don't start from an empty page. | FR-CRM-131 | ✅ |
| M-7 | As a Sales Manager, I want ad spend next to the won deals it led to, so that budget goes to the campaigns that sell. | FR-CRM-132 | ✅ |
| M-8 | As a Sales Rep, I want to send Marketing a question customers keep asking without leaving the Lead, so that there is a post I can point them to next time. | FR-CRM-133 | ✅ |
| M-9 | As a Sales Rep, I want to find a live post and copy its link, so that I can send it to a customer while we are talking. | FR-CRM-134 | ✅ |
| M-10 | As a Sales Rep, I want an alert when a new Lead is mine, so that I can call before it goes cold. | FR-CRM-135 | ✅ |
| M-11 | As someone in Marketing, I want to see what became of the leads I passed on and why some were turned down, so that I send better ones. | FR-CRM-135 | ✅ |
| M-12 | As someone in Marketing, I want to know which post brought in a lead, so that I make more of what sells and not only of what gets views. | FR-CRM-136 | ✅ |
| M-13 | As someone in Marketing, I want to enter a post's numbers once, so that I don't add the same post again in another page. | FR-CRM-137 | ✅ |
| M-14 | As someone in Marketing, I want to be told when it is time to post and find the caption ready to copy, so that nothing scheduled is forgotten. | FR-CRM-138, FR-CRM-139 | ✅ |
| M-15 | As a Sales Rep, I want to hear why my idea wasn't used, so that I know it was read and send better ones. | FR-CRM-138 | ✅ |
| M-16 | As someone in Marketing, I want to put a week of finished pieces on the calendar in one go, so that I don't pick the same times and type the same caption ending for each. | FR-CRM-140 | ✅ |
| M-17 | As someone in Marketing, I want to enter a round of numbers in one sheet, so that Monday's results take minutes. | FR-CRM-141 | ✅ |
| M-18 | As someone in Marketing, I want regular content to come back by itself, so that I only write what is new in it. | FR-CRM-142 | ✅ |

---

## 4. Cross-Team Touchpoint: Production Team (Limited)

The Production team is not a full user of this CRM. Their only interaction is keeping a Project's status/reference current, so Sales has visibility without needing full access to Production's own system.

| # | User Story | Refs | Status |
|---|---|---|---|
| PT-1 | As someone on the Production team, I want to update the status and reference link on a customer's Project record (manually today, possibly via a simple integration later), so that Sales can see accurate delivery status without me repeating it in every account call. | FR-CRM-069 | ✅ **corrected 2026-09-09**; this row was stale; the Production nav-scope work (commit `961a561`) already built it. "Projects" is an unrestricted nav item (`layouts/default.vue`, no `roles` filter) reaching `pages/crm/projects/index.vue`'s row Edit action, which opens `CrmAddProjectModal` in a dedicated `productionEditor` mode (`hasRole('Production') && !!props.project`) showing only Status and Production Reference; every other field (name, dates, notes, company/deal links) is hidden, not just disabled. Enforced server-side too, not just hidden client-side: `PATCH /projects/:id` inspects the raw request body's keys and 403s if a Production caller sends anything beyond `status`/`production_reference` (`internal/handlers/projects.go`'s `productionAllowedKeys`). **Updated 2026-09-09 (later same day)**: Production's Dashboard (`pages/index.vue`) previously had no content tailored to this role at all (neither SALES_PIPELINE_ROLES nor PROSPECT_ROLES, so the entire page rendered empty for them). Added `components/Dashboard/ProductionSummary.vue`: open/not-started Project counts plus a "Projects Needing a Status Update" list (sorted oldest-created first, Project has no `updated_at` to sort by true staleness), each row deep-linking via a new `?edit=<id>` query param on `pages/crm/projects/index.vue` straight into that Project's edit modal; Projects have no per-record detail route, only the list + modal, so a raw id needed this to resolve. No integration exists (still manual, as the story itself allows). |

---

**Scope guardrail (not a story, but an acceptance check: FR-CRM-071):** A Sales Rep or Admin should never need to open a Kanban board, sprint, or backlog inside this CRM to answer "what's the status of Acme's project?"; that answer must come entirely from the summary Project record in §2.5. If implementation ever adds sub-tasks, checklists, or sprint concepts to the Project entity, that's scope creep back into Production's territory and should be rejected.

## 5. Use Cases

> **Status (corrected 2026-08-21, superseded 2026-08-22):** Product Catalog, Quote, Contract, CustomerProduct, and Project are all now built (see §9 of `feature-spec.md`), so UC-1 steps 1–5 and 7–9 and all of UC-2/UC-3 are walkable today. UC-1 step 6 (below) originally described an auto-CustomerProduct-on-Won hook: confirmed with the business owner (2026-08-22) that this will **not** be built: `Product`/`CustomerProduct` model the company's own packaged products/subscriptions (sold via Contract, charged once/annually, tracked manually per FR-CRM-065), a largely separate population of deals from the custom-software-project deals this UC otherwise walks through (which become a `Project` via Quote/Contract instead, not a CustomerProduct). Step 6 below is kept for narrative completeness but describes a manual action, not an automatic one.

### UC-1: Lead to Won Deal to real Product/Project records (end-to-end)
1. Sales rep creates a Lead from a web inquiry (source = "Website").
2. Rep qualifies the Lead, converting it into a Deal in the "Qualified" stage, creating the Company "Acme Co." and its primary Contact.
3. Rep logs a discovery call and attaches notes to the Deal.
4. Rep builds a Quote using two Products from the catalog: "Custom Software Build" and "Annual Support Plan." Sends it; client asks for a discount; rep revises and resends.
5. Client signs; rep attaches the signed Contract and marks the Deal "Won."
6. Rep manually adds a Customer-Product record on Acme's Company page for the packaged product actually sold alongside the custom build, e.g. "Annual Support Plan: Active"; linking it back to this Deal via the Deal picker. (The custom software build itself isn't a Customer-Product at all; it becomes the Project created in step 7 below.)
7. System prompts: "Create a Project for this Deal?" Rep confirms, naming it "Acme Website Revamp," with a start date.
8. Weeks later, the Production team tells the rep (verbally, for now) that delivery has started. Rep opens the Project record and updates status to "In Progress," pasting in a link to Production's own tracker for reference.
9. Six months later, a Sales Manager reviewing Acme's account opens the Company page and immediately sees: 2 active Products, 1 in-progress Project with a link to Production's tracker, and the full deal/communication history; enough to plan a renewal conversation without a single internal Slack message.

### UC-2: Manually tracking a churn and a lapsed product
1. Acme's Annual Support Plan comes up for renewal; the client declines.
2. Sales rep opens Acme's Company page, finds the "Annual Support Plan" Customer-Product record, and changes its status from "Active" to "Churned," with an end date.
3. The change is captured in the audit log.
4. A Sales Manager running the "customers by product status" report sees Acme drop out of the "Active: Annual Support Plan" segment, prompting a win-back task to be created.

### UC-3: Spotting an upsell opportunity from the Product/Project view
1. Sales Manager runs the report "which customers use Product X" for "Custom Software Build" and cross-references it against Companies with no "Annual Support Plan" Customer-Product record.
2. The report surfaces 5 companies that bought custom builds but never added support.
3. Sales Manager assigns a follow-up Task to the account owner of each, referencing the specific Company page where the gap is visible.

---

## 6. Traceability Summary

Every Feature Requirement in `feature-spec.md` should map to at least one story above. If a future FR is added without a corresponding story, add one before implementation to confirm the requirement is actually usable by a real role; this is the acceptance-criteria check for that requirement.
