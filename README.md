# **I GEAR GEEK Sales CRM**

A CRM frontend for I GEAR GEEK's Sales team — leads, companies/contacts, a Kanban deal pipeline, quotes, payments, activity/task tracking, and a filterable sales dashboard.

Built with **Nuxt 4 + Nuxt UI 3 + Tailwind CSS v4**, running as a Single Page Application (SPA, `ssr: false`).

---

## **System Overview**

This app covers the sales lifecycle from an inbound Lead through a Won/Lost Deal, and beyond into ongoing customer/product/project tracking:

- **Leads** (`/crm/leads`) — capture, qualify, convert to a Deal (and Company/Contact if new), or disqualify.
- **Deals** (`/crm/deals`) — a unified Kanban pipeline (Lead → Qualified → Proposition → Negotiation → Won/Lost) where **unconverted Leads render as cards alongside Deals**: dragging a Lead card within Lead/Qualified/Lost just updates its status, while dragging it into Proposition/Negotiation/Won auto-converts it into a real Deal in place. Deals also carry per-Deal Quotes (PDF upload, or line items that can each optionally reference a Product from the catalog alongside free-text entries), Payments (installments toward the Deal's total value), Tasks/follow-ups, file/link Attachments, and an activity timeline. "Proposition" is the display label for the `Proposal Sent` stage value — the underlying `DealStage` type/API contract is unchanged.
- **Companies & Contacts** (`/crm/companies`, `/crm/contacts`) — the customer database, with tagging, per-record Tasks and Attachments, related Deals/Projects, and a FlowAccount-export bulk-import flow.
- **Projects & Products** (`/crm/projects`) — a company-scoped Project catalog (status, target date, an optional link back to the Deal it originated from) and a shared Product Catalog (full CRUD) used to track which Products each Company is using (Customer↔Product).
- **Tags** (`/crm/tags`) — shared segmentation labels (Tier/Industry/Priority) used across Companies and Contacts.
- **Tasks** (`/crm/tasks`) — every follow-up task across all Deals/Contacts/Companies in one filterable list, with bulk mark-done/reassign and a confirm-before-done dialog; a Deal marked "Won" auto-creates a kickoff-call follow-up task.
- **Activities** (`/crm/activities`) — every logged call/email/meeting across all Companies/Contacts/Deals/Prospects/Leads in one searchable, filterable list (by type and related record type), each row linking back to its related record — for customer-support/upsell follow-up, alongside the existing per-record activity timelines. A "Log Activity" form is reachable from this list (with its own Company/Contact/Deal/Prospect picker) and from the Company/Contact/Deal detail pages' own Activity section.
- **Sales Pipeline Dashboard** (`/`) — pipeline value/win rate/revenue trend/forecast trend/pipeline coverage, filterable by date range, Business Unit, and Channel; a per-rep leaderboard; an "Upcoming Follow-ups" task widget; and stale-account upsell prompts.
- **Global search** (top nav) — find a Deal, Company, Contact, or Lead by name from anywhere in the app.
- **Admin** (`/admin/users`, `/admin/activity-log`, `/admin/pipeline-config`, `/admin/api-keys`) — staff account CRUD; a real audit-log viewer backed by `GET /audit-log` (filterable by entity type/date range, with a before/after diff view); Admin-configurable pipeline stages/Lead sources/quarterly sales quota, superseding the old hardcoded `DEAL_STAGE_OPTIONS`/`CHANNEL_OPTIONS`/`LEAD_SOURCE_OPTIONS`/quota constants; and, under **Settings → API Keys**, issuing/revoking the `X-API-Key` credentials external integrations use to create/read/update Company/Contact records without a staff login (see below).

**Current build status:** this app is API-backed by a real Go/Postgres backend — see the sibling [`sales-system-api`](../sales-system-api) repo. Role-based access control (Admin / Sales Rep / Sales Manager / Production) is enforced **server-side**; the frontend mirrors it (via `useRole`) only to hide actions the backend would reject, never as the actual security boundary. `biz_spec/api-system-spec.md` is the API contract both repos are kept in sync against — check it (and `biz_spec/feature-spec.md`'s §9 gap summary) before assuming a given endpoint/requirement is or isn't implemented; a handful of narrower items (Tag/custom-field Admin configurability, Task push notifications) are still unbuilt or partial. The Deals Kanban view now paginates per pipeline stage rather than fetching every open Deal at once.

### Documentation (`biz_spec/`)

The business requirements, acceptance criteria, API contract, and UI conventions behind this codebase are documented separately and kept in sync with what's actually built (each carries a ✅/🚧/⬜ status per requirement):

| Doc | Purpose |
|---|---|
| `biz_spec/feature-spec.md` | Full functional/non-functional requirements (SRS), data model, and an implementation gap summary |
| `biz_spec/user-story.md` | Role-based user stories and use cases, traceable to `feature-spec.md` requirement IDs |
| `biz_spec/api-system-spec.md` | The backend API contract this frontend expects — for a separate backend repo to implement against |
| `biz_spec/design-system.md` | Design tokens, layout conventions, and component patterns actually implemented in this codebase |
| `biz_spec/ux-ui-guidelines/` | Per-pattern UI guidelines (filters, tables, modals, detail layouts, BOF layout) |

Read `feature-spec.md` and `design-system.md` before adding a new page or entity — they describe what already exists so new work stays consistent instead of re-deriving conventions from scratch.

### Creating and using an API key (external integrations)

External systems (a marketing tool, another CRM, a sync job) can create/read/update Company and Contact records via a separate `X-API-Key`-authenticated surface (`/open/companies`, `/open/contacts`) instead of the staff login flow — see `sales-system-api`'s [`docs/OPEN_API_GUIDE.md`](../sales-system-api/docs/OPEN_API_GUIDE.md) for the full integrator-facing reference (request/response shapes, error codes, curl examples). To issue one from this app:

1. Log in as an **Admin**.
2. Sidebar → **Settings** → **API Keys** (`/admin/api-keys`).
3. **Add key** → give it a **Name** and pick an **Acts as** owner (an active staff user — every call made with this key is attributed to them, `created_by`/`updated_by`).
4. The **raw key is shown exactly once**, in a reveal dialog with a copy button — copy it into a secrets manager before clicking Done; it can't be retrieved again afterward, only revoked and replaced with a new one.
5. Hand the copied key to whoever's building the integration. They authenticate every call with an `X-API-Key: <key>` header — no login, no JWT.

The API Keys table lists every key's name, owner, status, and last-used time, with a **Revoke** action per row (immediate; instantly kills that key rather than deleting its row, so the audit trail survives).

---

## **บทบาทผู้ใช้และกรณีการใช้งาน (สรุปภาษาไทย)**

> สรุปภาพรวมเป็นภาษาไทยสำหรับผู้ที่ไม่คุ้นเคยกับศัพท์เทคนิค ก่อนเข้าสู่ส่วน Tech Stack และการติดตั้งด้านล่าง (รายละเอียดฉบับเต็มอยู่ที่ `biz_spec/feature-spec.md` และ `biz_spec/user-story.md`)

### บทบาทผู้ใช้ (User Roles)

| บทบาท | หน้าที่หลัก |
|---|---|
| **แอดมิน (Admin)** | จัดการบัญชีผู้ใช้งาน (`/admin/users`) และภาพรวมระบบ |
| **เซลล์ / ผู้ดูแลลูกค้า (Sales Rep / Account Manager)** | ดูแล Lead, Deal, บริษัท, ผู้ติดต่อของตนเอง บันทึกการชำระเงิน และสร้าง/ติดตามงาน (Tasks) ที่ต้องทำ |
| **หัวหน้าทีมขาย (Sales Manager)** | ดูภาพรวมทีมผ่าน Dashboard, มอบหมาย/โยกย้าย Deal, ติดตามงานเกินกำหนดของทั้งทีม |
| **ทีม Production (สิทธิ์จำกัด)** | อัปเดตสถานะและ Production Reference ของ Project ที่เชื่อมกับ Deal ของบริษัทลูกค้าเท่านั้น |

### กรณีการใช้งานจริง (Use Cases)

- **จาก Lead ถึง Deal ที่ปิดสำเร็จ:** เซลล์สร้าง Lead ใหม่ → การ์ด Lead ปรากฏบนบอร์ด Kanban เดียวกับ Deal ทันที → ลากผ่านขั้นตอนต่าง ๆ (ผ่าน "Qualified" จะแปลงเป็น Deal จริงโดยอัตโนมัติ) → บันทึกการชำระเงินแต่ละงวด → กดปิด Deal สำเร็จ ระบบจะสร้างงานติดตาม "นัดหมาย Kickoff Call" ให้อัตโนมัติทันที
- **บริหารงานติดตามของทั้งทีม:** เซลล์เปิดหน้า "งานติดตาม" (`/crm/tasks`) เพื่อดู กรอง และจัดการงานทั้งหมดของตนในที่เดียว รวมถึงเลือกหลายรายการเพื่อทำเสร็จหรือมอบหมายใหม่พร้อมกัน
- **ตรวจสอบภาพรวมยอดขาย:** หัวหน้าทีมเปิด Dashboard เพื่อดู Win Rate, มูลค่า Pipeline, และ Leaderboard ของทีม พร้อมค้นหา Deal/บริษัท/ผู้ติดต่อที่ต้องการจากช่องค้นหาส่วนกลาง

> หมายเหตุ: ระบบเชื่อมต่อกับ Backend จริง (Go + PostgreSQL, ดู repo `sales-system-api`) แล้ว ไม่ได้ใช้ข้อมูลจำลองอีกต่อไป — ดู `biz_spec/api-system-spec.md` สำหรับ API Contract

---

## **Tech Stack**

| **Technology**         | **Purpose**                              |
| ---------------------- | ---------------------------------------- |
| **Nuxt 4 (SPA Mode)**  | Framework for Single Page Applications   |
| **Nuxt UI 3**          | Vue Component Library (built on Reka UI) |
| **Tailwind CSS v4**    | Utility-first CSS framework              |
| **Pinia**              | Global state management                  |
| **Axios**              | HTTP client for API calls                |
| **Vee-Validate**       | Form validation                          |
| **i18n**               | Internationalization (EN/TH)             |

## **Project Structure**

```bash
sales-system/
├── biz_spec/                     # Business requirements, user stories, API contract, design system (see above)
│
├── assets/
│   └── styles/
│       ├── global.css            # Tailwind v4 config, CSS variables, design tokens
│       └── typography.css        # Font-face declarations, typography utilities
│
├── composables/
│   └── utils/                    # Composables (useAPI, useAuth, useNotify, useFormatter, useDealMetrics, ...)
│
├── components/
│   ├── Crm/                      # Domain components (PipelineBoard, ActivityTimeline, AddPaymentModal, ImportContactsModal, ...)
│   ├── Admin/                    # Admin-only components (UserForm)
│   ├── Button/                   # UButton wrapper (Primary)
│   ├── Input/                    # Form inputs (Text, Password, Select, DatePicker, etc.)
│   ├── Table/                    # Data table with pagination and card types
│   └── Container/                # Layout containers
│
├── constants/mockData/           # Despite the folder name, this is no longer seed data — stores are API-backed. Holds per-stage fallback colors and small pure-JS helpers (e.g. findDuplicateDeals) shared across pages; the old hardcoded DEAL_STAGE_OPTIONS/CHANNEL_OPTIONS/LEAD_SOURCE_OPTIONS lists were removed in favor of the Admin-configurable `stores/pipelineStages.ts`/`stores/leadSources.ts`.
├── contracts/api-rules.json      # The API's business rules (generated by sales-system-api); tests/contracts/apiRules.nuxt.spec.ts checks the frontend's mirrors against it
├── interfaces/                   # TypeScript interfaces (crm.d.ts, auth.d.ts, admin.d.ts, api.d.ts, ...)
├── locales/                      # Language files (en, th)
├── stores/                       # Pinia stores, one per entity — all API-backed (leads, deals, companies, contacts, payments, tags, tasks, projects, products, customerProducts, quotes, contracts, attachments, users, ...)
├── pages/
│   ├── crm/
│   │   ├── leads/ deals/ companies/ contacts/ tags/ tasks/ projects/   # Kanban + list views, bulk actions on Deals/Leads (multi-select toolbar)
│   │   └── reports/               # Admin/Sales-Manager-only: lead-source conversion, customers-by-product-status
│   ├── admin/                    # Staff users, activity log, trash.vue (restore soft-deleted Deals/Leads/Companies/Contacts, one tab each)
│   ├── account/change-password.vue  # Change password (any logged-in user, via the sidebar icon; hidden when the API is Google-only)
│   ├── login.vue                 # Login (password form and/or Google, per GET /auth/google/config)
│   ├── change-password.vue       # Forced password reset for Admin-assigned accounts (must_change_password)
│   └── index.vue                 # Sales Pipeline Dashboard
├── layouts/                      # Nuxt layouts (default, blank)
├── plugins/                      # Nuxt plugins (axios, vee-validate, sentry)
├── app.vue                       # Root component (UApp wrapper)
├── app.config.ts                 # Nuxt UI theme configuration
└── nuxt.config.ts                # Main Nuxt configuration
```

---

## **Prerequisites**

- **Node.js** version >= v22.12.0
- **pnpm** (recommended) or **Yarn**

---

## **Getting Started**

This frontend needs the [`sales-system-api`](../sales-system-api) backend (and a Postgres database) running to actually log in or load any data — it is not a standalone mock-data app. Start the backend first (see that repo's README: `cp .env.example .env`, then `go run ./cmd/api`; the first run seeds an Admin account and prints its email/password to stdout), then come back here.

### **1. Clone the project**

```bash
git clone https://github.com/JinIGEARGEEK/sales-system.git
cd sales-system
```

### **2. Set up environment variables**

```bash
cp .env.example .env
```

Set `API_URL` to wherever the backend is running (`http://localhost:8080` for local dev). The Sentry variables (`SENTRY_DSN`, `APP_ENV`, `SENTRY_TRACES_SAMPLE_RATE`) are explained in `.env.example`; without a DSN the Sentry SDK isn't even downloaded.

### **3. Install dependencies**

```bash
pnpm install
# or
yarn
```

### **4. Run in development mode**

```bash
pnpm dev
# or
yarn dev
```

The app will be available at: **http://localhost:3000**

### **5. Build for production**

```bash
pnpm build
```

This will generate all static files in `.output/public/`.

### **6. Preview the production build**

```bash
pnpm preview
```

Opens the built site on localhost for testing before deployment.

### **7. Refresh the API rules contract**

`contracts/api-rules.json` is a copy of `sales-system-api`'s generated `contracts/rules.json` (VAT, upload limits, campaign types, quote transitions, role lists, lead-scoring metadata). After the API's rules change, regenerate it there and copy it here, then run `pnpm test` to see which frontend mirrors need the same change:

```bash
(cd ../sales-system-api && go run ./cmd/rules-contract > contracts/rules.json)
pnpm rules:sync   # copies ../sales-system-api/contracts/rules.json (or $SALES_SYSTEM_API_DIR) to contracts/api-rules.json
```

---

## **Deployment (Bitbucket CI/CD)**

This project uses **Bitbucket Pipelines** for automated build and deployment to **AWS S3 (Static Hosting)** and **CloudFront (CDN)** using OpenID Connect (OIDC) authentication.

### **Deployment by Branch / Tag**

| **Branch / Tag** | **Environment** |
| ---------------- | --------------- |
| develop          | Development     |
| release/\*       | Staging         |
| prod-\* (tags)   | Production      |

---

## **Deployment Environment Variables**

Configure these in **Bitbucket > Repository Settings > Deployments > Environment Variables** for each environment (develop, stage, production).

> **Note:** `AWS_OIDC_ROLE_ARN` and `AWS_DEFAULT_REGION` are set as **global workspace variables** and do not need to be declared per environment.

| **Variable**               | **Description**                  | **Example Value**       |
| -------------------------- | -------------------------------- | ----------------------- |
| STATIC_SITE_URL            | S3 Bucket name for deployment    | igg-frontend-dev-bucket |
| CLOUDFRONT_DISTRIBUTION_ID | CloudFront Distribution ID       | E123456ABCDEF           |

---

## **AI Integration (Claude Code)**

This project includes a `CLAUDE.md` file at the project root for **Claude Code** AI assistant integration.

### **Before starting the project:**

1. **Review `CLAUDE.md`** — It contains project conventions, architecture decisions, and rules that Claude Code will follow when assisting with development.
2. **Customize for your project** — Update the `CLAUDE.md` file to match your team's specific conventions, API patterns, and coding standards.
3. **Keep it updated** — As the project evolves, update `CLAUDE.md` to reflect new patterns, components, or rules so the AI stays aligned with the codebase.

The `CLAUDE.md` file covers:
- Project structure and tech stack
- Component patterns and naming conventions
- Icon system (Material Symbols)
- State management and API call patterns
- Form validation conventions
- Instructions to always read `.spec` test files before modifying components

> **Tip:** The more accurate your `CLAUDE.md` is, the better Claude Code will understand and assist with your project.

---

## **References**

- [Nuxt 4 Documentation](https://nuxt.com/docs)
- [Nuxt UI 3 Documentation](https://ui.nuxt.com/)
- [Tailwind CSS v4](https://tailwindcss.com/docs)
- [Pinia](https://pinia.vuejs.org/)
- [Vee-Validate](https://vee-validate.logaretm.com/v4/)
- [AWS S3 Static Website Hosting](https://docs.aws.amazon.com/AmazonS3/latest/dev/WebsiteHosting.html)
- [Bitbucket Pipelines OIDC Guide](https://support.atlassian.com/bitbucket-cloud/docs/deploy-to-aws-using-openid-connect/)
