// Shared by Company and Contact; both are simply active or archived.
type ActiveArchivedStatus = 'active' | 'archived'
// Admin-configurable (LeadStage, /admin/lead-stages): any active stage's
// name. Seeded: New, Contacted, Qualified, Nurturing, Disqualified; read a
// status's meaning from useLeadStagesStore's flags, never its literal name.
type LeadStatus = string
// Lead Scoring (FR-CRM-006/007): server-computed from LeadScoringCriterion rows
// against the Lead's own fields; 'none' means the score is below the configured
// lead_scoring_mql_threshold (AppSettings.lead_scoring_mql_threshold), 'sql' is
// reserved for a Lead that has already converted to a Deal.
type LeadClassification = 'none' | 'mql' | 'sql'
// The closed set of things a scoring criterion can check: mirrors the
// backend's models.LeadScoringFields (see LEAD_SCORING_FIELDS in
// composables/utils/useLeadScoring.ts for each field's part/match/threshold).
type LeadScoringCriterionField =
  | 'source' | 'has_company_name' | 'has_phone' | 'has_email' | 'personal_email'
  | 'company_industry' | 'company_size' | 'company_revenue' | 'business_unit'
  | 'job_title' | 'decision_maker' | 'location' | 'budget_identified'
  | 'activity_call' | 'activity_email' | 'activity_meeting' | 'activity_line' | 'event' | 'no_activity_days'
  | 'status' | 'has_interest_item' | 'company_lead_count' | 'has_tag'
// The four parts of a Lead's score (sales-system-api internal/scoring), each
// 0–100 and weighted into the total. Criteria belong to the first three.
type LeadScoreCategory = 'fit' | 'behavior' | 'intent' | 'recency'
type LeadScoreCriteriaCategory = Exclude<LeadScoreCategory, 'recency'>
// Marketing Score (content/email engagement) vs Sales Score (buying actions).
type LeadScoreTrack = '' | 'marketing' | 'sales'
// Score bands: Cold…Hot (band_style 'stages') or A–D ('grades').
type LeadScoreBand = 'cold' | 'warm' | 'mql' | 'sql' | 'hot' | 'a' | 'b' | 'c' | 'd'
type LeadScoreBandStyle = 'stages' | 'grades'
// Signals recorded against a Lead (models.LeadEventTypes).
type LeadEventType =
  | 'email_open' | 'email_click' | 'website_visit' | 'case_study_download' | 'whitepaper_download' | 'webinar_attended'
  | 'pricing_page_visit' | 'demo_request' | 'contact_sales' | 'trial_signup' | 'enterprise_plan_view'
  | 'competitor_comparison_view' | 'integration_docs_view' | 'product_category_search'
  | 'unsubscribe' | 'email_bounced'
// Workflow Notification Rules (FR-CRM-100/101/102): the closed set of record
// types a rule can watch, and who gets notified when it fires. Mirrors the
// backend's NotificationRule.EntityType/RecipientRole validation.
// 'company' added 2026-09-04 for dormant-company/upsell targeting: an active
// Company with no Activity logged directly against it in at least
// threshold_days (FR-CRM-108, mirrors the backend's NotificationRule.EntityType
// validation).
// 'customer_product_renewal' and 'contract_expiry' added 2026-09-27 (date-based:
// an Active CustomerProduct's renewal_date / a signed Contract's end_date).
// 'lead' (nobody has contacted a new Lead yet) and 'deal_close_date' (an open
// Deal whose expected close date has passed) added 2026-12-30.
type NotificationEntityType = 'deal' | 'quote' | 'contract' | 'prospect' | 'company' | 'payment_installment' | 'customer_product_renewal' | 'contract_expiry' | 'lead' | 'deal_close_date'
type NotificationRecipientRole = 'owner' | 'owner_and_managers'
// Shared by Lead.source and Deal.channel; both describe the same acquisition channel.
type LeadSource = 'Referral' | 'Website' | 'Event' | 'Ads' | 'Other'
type DealStage = 'Lead' | 'Qualified' | 'Proposal Sent' | 'Negotiation' | 'Won' | 'Lost'
type DealStatus = 'open' | 'won' | 'lost'
// 'note' covers both a manually-logged freeform note and a system-generated
// entry (e.g. a Prospect/Lead/Deal stage change bumping the linked Company's
// last-contacted date).
type ActivityType = 'call' | 'email' | 'meeting' | 'line' | 'note'
// 'prospect' added 2026-09-01 for Marketing's pre-Lead funnel (§3.1a): Task
// shares this same union (TaskRelatedType below), so Prospects get a Tasks
// tab for free via the existing polymorphic infra.
// 'lead' added for FR-CRM-112 (multi-entity Campaign targets): Tasks
// bulk-created from a Campaign can now point at a Lead, not just a Company.
type ActivityRelatedType = 'contact' | 'company' | 'deal' | 'prospect' | 'lead'
// Admin-configurable via ProspectStage (GET/POST/PATCH/DELETE
// /admin/prospect-stages): mirrors PipelineStage, not a fixed enum, so
// Prospect.status is typed as a plain string, not this union. 'Converted' is
// the one reserved exception: it's excluded from the ProspectStage table
// entirely and set only by POST /prospects/:id/convert, never chosen
// directly in the create/edit form; see PROSPECT_CONVERTED_STATUS in
// constants/mockData/prospects.ts.
// 'expired' is a read-derived value computed server-side (Quote.EffectiveStatus)
// for display/filtering only; never a value the create/edit status picker sets.
type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired'
type ContractStatus = 'draft' | 'sent' | 'signed' | 'expired'
type PaymentMethod = 'cash' | 'transfer' | 'promptpay' | 'cheque' | 'card' | 'other'
type TaskStatus = 'pending' | 'done'
// Plain triage label, no workflow behavior attached (unlike TaskStatus).
// Not "TaskPriority": TypeScript 6's lib.dom declares a global TaskPriority (the
// Scheduler API's 'background' | 'user-blocking' | 'user-visible') that clashes.
type CrmTaskPriority = 'low' | 'medium' | 'high'
// A CrmPipelineBoard card: a Deal or a Lead shown ahead of conversion (the
// unified Deals board), or a Prospect on its own board (§3.1a). `_lane` is
// the column value it renders under, precomputed by the caller so the board
// never needs to know how a Lead/Prospect's status maps onto its columns.
// What CrmAddProjectModal emits: status + production reference always; the
// rest only in create/full-edit mode (an Operation user's edit sends just
// those two), company_id/deal_id only when creating.
type ProjectModalPayload = {
  status: ProjectStatus
  production_reference: string | null
  name?: string
  target_end_date?: Date | null
  expected_proposal_date?: Date | null
  expected_start_date?: Date | null
  notes?: string
  company_id?: number
  deal_id?: number | null
}
// What CrmPipelineBoard needs of any card: where it sits and how it's ordered
// in its lane. The Deals/Prospects boards use PipelineBoardCard below; the Team
// Board's cards (TeamBoardCard, `_type: 'team_card'`) satisfy it too.
interface BoardCardBase { id: number, _type: string, _lane: string, position: number }
type PipelineBoardCard = ({ id: number, _type: 'deal', _lane: string } & Deal)
  | ({ id: number, _type: 'lead', _lane: string } & Lead)
  | ({ id: number, _type: 'prospect', _lane: string } & Prospect)
// Shared by Task.related_type and Activity.related_type; both point at whichever
// record (deal, contact, company, prospect, or lead) the follow-up/activity is
// attached to.
type TaskRelatedType = ActivityRelatedType
// Campaign is a batch of Tasks created together against a set of targets
// (Companies, Leads, or Contacts): kept as its own union rather than
// reusing an existing enum since nothing else models "reason a batch of
// Tasks was created." Any type can target any Companies, Leads or Contacts.
// The offered list is CAMPAIGN_TYPES (useCampaignTargeting.ts), mirroring the
// API's ValidCampaignTypes; 'new_channel' was retired on 2026-12-05 and only
// appears on older campaigns.
type CampaignType =
  | 'win_back'
  | 'upsell'
  | 'cross_sell'
  | 'renewal'
  | 're_engagement'
  | 'lead_nurturing'
  | 'promotion'
  | 'event_follow_up'
  | 'new_channel'
// How the campaign wizard picks its audience (useCampaignAudience): 'auto' =
// everyone the filters match minus names left out, 'manual' = only the names
// clicked in.
type CampaignAudienceMode = 'auto' | 'manual'
// A single target a Campaign's Tasks get created against; one Task per
// entry. 'type' mirrors the Task's own related_type/related_id for that row.
interface CampaignTarget {
  type: 'company' | 'lead' | 'contact'
  id: number
  name: string
  // The Lead/Contact opted out of marketing (marketing_consent false). Such
  // targets are shown but get no task (campaignSendableTargets; the API
  // skips them too).
  opted_out?: boolean
}
// Submitted by CampaignTaskSetupForm; 'new' creates a fresh Campaign,
// 'existing' appends Tasks to one already listed in stores/campaigns.ts.
type CampaignTaskSetupSubmitPayload =
  | { mode: 'new', name: string, type: CampaignType, title: string, description: string, due_date: Date, priority: CrmTaskPriority, assigned_to: number | null }
  | { mode: 'existing', campaignId: number, title: string, description: string, due_date: Date, priority: CrmTaskPriority, assigned_to: number | null }
type TagCategory = 'Tier' | 'Industry' | 'Priority'
type TagStatus = 'active' | 'inactive'
type LostReason = 'price' | 'timing' | 'competitor' | 'no_budget' | 'other'
// Commit/Best Case/Pipeline forecast bucket for an open Deal; defaulted
// server-side per-stage (Negotiation -> Commit, Proposal Sent -> Best Case,
// everything else -> Pipeline) but manually overridable, same
// default/override pattern as probability.
type ForecastCategory = 'Commit' | 'Best Case' | 'Pipeline'
type BusinessUnit = 'Project' | 'Product'
type ProjectStatus = 'Not Started' | 'In Progress' | 'On Hold' | 'Completed' | 'Cancelled'
type CustomerProductStatus = 'Interested' | 'Trial' | 'Active' | 'Churned'
type CustomerProductBillingCycle = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'one_time'
type AttachmentCategory = 'Quotation' | 'Proposal' | 'Estimation' | 'Plan' | 'Support' | 'Other'
// Differs from ActivityRelatedType: adds 'project' and 'quote', has no 'contact'.
// 'quote' added 2026-08-23 for the
// Quote editor's attachments section (quotation-builder rebuild): reuses this same
// generic model, no dedicated Quote-attachments infrastructure.
// 'prospect' added 2026-09-01: carried over to 'lead' by
// POST /prospects/:id/convert, same as 'lead' is carried to 'deal'.
type AttachmentRelatedType = 'lead' | 'deal' | 'company' | 'project' | 'quote' | 'prospect' | 'team_card'
// Added 2026-08-23 (quotation-builder rebuild): 'excl_tax' is the default (7% VAT added on
// top). Since 2026-10-01 'incl_tax' with VAT on backs VAT out of the prices instead of adding
// it again (see useQuoteTotals / the API's ComputeQuoteTotals).
type QuotePriceType = 'excl_tax' | 'incl_tax'

// A juristic person's entry in the official registry: today the Department
// of Business Development's open data (api-system-spec §4 "Official company
// registry"). Returned by GET /companies/registry-lookup and stored on
// Company.registry. Dates are plain strings: registered_on is YYYY-MM-DD,
// checked_at an ISO timestamp. The registry has no postcode.
interface CompanyRegistry {
  source: string
  juristic_id: string
  name_th: string
  name_en: string
  juristic_type: string
  // The registry's own wording; operating is true only for "still operating".
  status: string
  operating: boolean
  registered_on: string | null
  registered_capital: number | null
  paid_up_capital: number | null
  branch_name: string
  head_office: boolean
  objective_code: string
  objective_th: string
  objective_en: string
  address: string
  sub_district: string
  district: string
  province: string
  checked_at: string
}

interface Company {
  id: number
  name: string
  industry: string
  size: string
  revenue_size: string
  website: string
  tags: string[]
  notes: string
  status: ActiveArchivedStatus
  // Registered-party details used on Contract PDF exports; optional since most
  // Companies predate this field and a Contract can still render without them.
  legal_name?: string | null
  address?: string | null
  tax_id?: string | null
  // Buyer branch ("00000" = head office) and postal code, each 5 digits;
  // needed on full tax invoices (added 2026-09-27 for the accounting sync).
  // The backend keeps both when a PUT omits them, but the forms send them
  // anyway, like every other field.
  branch_code?: string | null
  postal_code?: string | null
  // หมวดธุรกิจ; what the company does, in words (≤ 255 chars): the registered
  // objective when filled from the DBD lookup, else free text. Like
  // branch_code, a PUT that omits it keeps the saved value. Added 2026-12-03.
  business_category?: string | null
  // จังหวัด; free text (the form suggests the 77 provinces); omitted on
  // update = kept.
  province?: string | null
  // Admin-defined custom field values (FR-CRM-081), keyed by
  // CustomFieldDefinition.key; always an object from the API. Optional only
  // so create payloads and test builders needn't carry it.
  custom_fields?: CustomFieldValues
  // The last official-registry (DBD) snapshot, null until someone refreshes
  // it (POST /companies/:id/registry/refresh). Server-written only; never
  // sent on a Company create/PUT. Added 2026-12-03.
  registry?: CompanyRegistry | null
  // Present only on trash-listing responses (GET /companies/trash); absent (undefined) elsewhere.
  deleted_at?: Date | null
  created_at: Date
  updated_at: Date
  // Server-computed: the most recent company-scoped Activity's created_at
  // (null if none). Added 2026-09-04 for dormant-company/upsell targeting:
  // the authoritative "last contacted" signal, sent on both list and detail
  // responses. Kept as a raw ISO string (not parsed to Date in the store),
  // same convention as other API-only date fields consumed via
  // useLastContact()'s own `new Date(...)` call.
  last_activity_at: string | null
}

// Marketing consent (PDPA), on Contact, Prospect and Lead. Written only by
// PUT /{contacts,prospects,leads}/:id/consent (createConsentAction), never by
// the record's own full-replace PUT, which keeps it as stored. null
// marketing_consent = never asked.
interface MarketingConsentFields {
  marketing_consent?: boolean | null
  consent_updated_at?: string | null
  consent_source?: string | null
  unsubscribed_at?: string | null
}

interface Contact extends MarketingConsentFields {
  id: number
  company_id: number
  name: string
  email: string
  phone: string
  // Optional LINE ID (filled from the Potential Customer/Lead on conversion).
  line_id?: string | null
  role_title: string
  tags: string[]
  status: ActiveArchivedStatus
  // The one Contact per Company a Sales rep should reach first (FR-CRM-012).
  // Server-enforced at most one per company_id: setting this true on one
  // Contact clears it on every other Contact in the same Company.
  is_primary: boolean
  // Admin-defined custom field values (FR-CRM-081), keyed by
  // CustomFieldDefinition.key; always an object from the API. Optional only
  // so create payloads and test builders needn't carry it.
  custom_fields?: CustomFieldValues
  // Present only on trash-listing responses (GET /contacts/trash); absent (undefined) elsewhere.
  deleted_at?: Date | null
  created_at: Date
}

// POST /companies/:id/merge and POST /contacts/:id/merge (Admin/Sales
// Manager), body { source_ids } (1–20 ids of the same type, not the target):
// the sources' linked records move to the target, the target's empty fields
// are filled from them, and the sources go to Trash. `moved` counts what moved
// per kind (e.g. deals, contacts, activities) plus `total`; `filled` names
// the target fields that were empty and got a source's value; `conflicts` are
// fields where a source had a different value: the target kept its own.
interface MergeConflict {
  field: string
  source_id: number
  value: unknown
}

interface MergeResult<T> {
  target: T
  moved: Record<string, number> & { total: number }
  filled: string[]
  conflicts: MergeConflict[]
}

// stores/companies.ts / stores/contacts.ts update() parameter types; same
// reasoning as LeadUpdatePayload below: PUT /companies/:id and
// PUT /contacts/:id overwrite these fields unconditionally, so they're
// required rather than Partial<...>. Optional ones are those the backend keeps
// when omitted: a Company's status/branch_code/postal_code, and a Contact's
// status and company_id (0 also means "keep"). custom_fields is optional on
// all three (Company, Contact, Deal): omitted keeps every stored value, sent
// merges by key; see CustomFieldChanges.
type CompanyUpdatePayload = Required<Pick<Company, 'name' | 'industry' | 'size' | 'revenue_size' | 'website' | 'tags' | 'notes' | 'legal_name' | 'address' | 'tax_id'>> & Partial<Pick<Company, 'status' | 'branch_code' | 'postal_code' | 'business_category' | 'province'>> & CustomFieldsUpdate
type ContactUpdatePayload = Required<Pick<Contact, 'name' | 'email' | 'phone' | 'role_title' | 'tags' | 'is_primary'>> & Partial<Pick<Contact, 'status' | 'company_id' | 'line_id'>> & CustomFieldsUpdate
// stores/companies.ts / stores/contacts.ts patch() parameter types: PATCH
// /companies/:id and /contacts/:id (API 2026-12-12) change only the keys sent,
// so every key is optional. A key takes the same values as on the PUT, null
// included where the record's field is nullable (it clears the field); the API
// 422s a null on a required one. custom_fields merges by key as on PUT.
type CompanyPatchPayload = Partial<CompanyUpdatePayload>
type ContactPatchPayload = Partial<ContactUpdatePayload>

// ── Custom fields (FR-CRM-081) ───────────────────────────────────
// Admin-defined extra fields on Deals, Companies and Contacts:
// GET (every role) / POST / PATCH / DELETE (Admin) /admin/custom-fields.
// entity, key and type are fixed once created (API 422 "immutable");
// DELETE deactivates: stored values stay on records, forms stop showing it.
type CustomFieldEntity = 'deal' | 'company' | 'contact'
type CustomFieldType = 'text' | 'long_text' | 'number' | 'date' | 'select' | 'checkbox'

interface CustomFieldDefinition {
  id: number
  entity: CustomFieldEntity
  // ^[a-z][a-z0-9_]{0,49}$, unique per entity; the custom_fields map key.
  key: string
  label: string
  type: CustomFieldType
  // select only, in display order; null/empty for every other type.
  options: string[] | null
  // Never true on a checkbox (the API rejects it).
  required: boolean
  sort_order: number
  is_active: boolean
  created_at: Date
}

// POST body; PATCH takes the same minus entity/key/type (fixed). is_active
// is kept when omitted.
type CustomFieldDefinitionCreatePayload = Pick<CustomFieldDefinition, 'entity' | 'key' | 'label' | 'type' | 'options' | 'required' | 'sort_order'> & Partial<Pick<CustomFieldDefinition, 'is_active'>>
type CustomFieldDefinitionUpdatePayload = Pick<CustomFieldDefinition, 'label' | 'options' | 'required' | 'sort_order'> & Partial<Pick<CustomFieldDefinition, 'is_active'>>

// A stored value: text/long_text/select as a string, date as 'YYYY-MM-DD'
// (date-only, never through new Date()), number as a number, checkbox a boolean.
type CustomFieldValue = string | number | boolean
type CustomFieldValues = Record<string, CustomFieldValue>
// What a write sends: each key replaces that value, null clears it, keys not
// sent keep their stored values (the API merges by key).
type CustomFieldChanges = Record<string, CustomFieldValue | null>
// The one exception to the full-record PUT rule (design-system.md §8): an
// omitted custom_fields keeps every stored value, so a patch() or a write
// that doesn't render the custom fields leaves it out and a Kanban drag or a one-field
// edit can never wipe them. Only a form that renders the custom fields sends it.
interface CustomFieldsUpdate {
  custom_fields?: CustomFieldChanges
}
// A form's custom field inputs (CrmCustomFieldInputs), keyed like the stored
// values: a checkbox is a boolean, everything else the input's string ('' =
// empty). useCustomFields.ts converts to and from CustomFieldValues.
type CustomFieldFormValues = Record<string, string | boolean>

// Ad attribution (2026-12-05): which ad a Potential Customer / Lead / Deal
// came from. Same 8 keys on all three records and in their API responses.
// Optional on the record types only because older API builds didn't send
// them. On the full-record PUTs they are optional too (omitted = the API
// keeps the stored value, like custom_fields), so a patch() leaves them
// out; only a form that renders CrmAdAttributionFields
// sends them. Conversions (Prospect -> Lead -> Deal) carry them over server-side.
type AdPlatform = 'facebook' | 'google' | 'tiktok' | 'line' | 'linkedin' | 'other'
type AdCampaignStatus = 'active' | 'ended'
interface AdAttributionFields {
  // FK to AdCampaign (a soft-deleted campaign stays referenced). The API
  // fills it when utm_campaign matches exactly one campaign's utm_campaign.
  ad_campaign_id: number | null
  // FK to the content card (a post) it came from. The API fills it when
  // utm_campaign is that card's tracked link ("post-12").
  content_card_id: number | null
  utm_source: string
  utm_medium: string
  utm_campaign: string
  utm_content: string
  utm_term: string
  // gclid / fbclid etc.
  click_id: string
}
type AdAttributionKey = keyof AdAttributionFields

// GET /ad-campaigns (+ :id with `spend`). total_spend is read-only: the sum
// of its AdSpend rows. start_date/end_date are date-only 'YYYY-MM-DD' strings.
interface AdCampaign {
  id: number
  name: string
  platform: AdPlatform
  // The utm_campaign tag on this ad's links ('' = none); unique
  // (case-insensitive) among campaigns, 409 on a clash.
  utm_campaign: string
  start_date: string | null
  end_date: string | null
  // Planned total (THB, pre-VAT like other revenue figures); null = none set.
  budget: number | null
  status: AdCampaignStatus
  notes: string
  total_spend: number
  created_at: string
  // Only on GET/PUT /ad-campaigns/:id and the spend endpoints; newest month first.
  spend?: AdSpend[]
}
// POST /ad-campaigns, PUT /ad-campaigns/:id (a full update of every field).
type AdCampaignPayload = Pick<AdCampaign, 'name' | 'platform' | 'utm_campaign' | 'start_date' | 'end_date' | 'budget' | 'status' | 'notes'>
interface AdSpend {
  id: number
  ad_campaign_id: number
  // 'YYYY-MM'
  month: string
  amount: number
  // What the platform reports for the month; null = not recorded.
  impressions?: number | null
  reach?: number | null
  clicks?: number | null
}
type AdDeliveryKey = 'impressions' | 'reach' | 'clicks'
// Sent with a month's amount: left out = kept, null = cleared.
type AdDelivery = Partial<Record<AdDeliveryKey, number | null>>
// POST /ad-campaigns/spend/import: rows summed per (campaign, month), each
// sum replacing that month's amount.
interface AdSpendImportRow {
  // Matched by utm_campaign, then by name (case-insensitive, trimmed).
  campaign: string
  // 'YYYY-MM', 'YYYY-MM-DD' or an ISO datetime: only its month counts.
  date: string
  amount: number
  // Summed per month like the amount; left out = the stored number is kept.
  impressions?: number
  reach?: number
  clicks?: number
}
type AdSpendImportSkipReason = 'unknown_campaign' | 'invalid_date' | 'invalid_amount' | 'invalid_number'
interface AdSpendImportResult {
  months_updated: number
  rows_used: number
  // `row` is the 1-based index into the sent rows.
  skipped: { row: number, reason: AdSpendImportSkipReason }[]
}

interface TeamMember {
  id: number
  name: string
  email: string
  // Assignee pickers leave out a role that can't own records (Operation);
  // optional so a member without one is still offered.
  role?: Role
}

interface Lead extends MarketingConsentFields, Partial<AdAttributionFields> {
  id: number
  name: string
  // Replaced free-text company_name 2026-08-24; a real Company FK, same as
  // Deal.company_id/Contact.company_id. Nullable (unlike Deal/Contact): a
  // Lead can still exist with no company picked, matching company_name's
  // old optional-ness. Set via InputCompanySelect on the create/edit pages:
  // picking an existing Company links to it directly; typing a new name
  // creates a real Company (POST /companies) and links to that instead of
  // ever staying a free-text stand-in.
  company_id: number | null
  email: string
  phone: string
  // Optional LINE ID (carried over from the Potential Customer).
  line_id?: string | null
  source: LeadSource
  status: LeadStatus
  notes: string
  assigned_to: number | null
  tags?: string[] | null
  // Set once this Lead has been converted into a Deal (see Deal.lead_id); null until then.
  converted_deal_id: number | null
  // The Contact record of this person (server-written: set when a Potential
  // Customer converts into this Lead; Convert to Deal reuses it). Optional:
  // older API builds don't send it.
  contact_id?: number | null
  // Server-computed Lead Scoring (FR-CRM-006/007): score (0–100) = the four
  // 0–100 part scores weighted; score_band is its band (cold…hot or a–d);
  // marketing_score/sales_score split engagement by track; last_engaged_at
  // is what Recency counts from. classification is the older 3-way bucket
  // ('sql' = sales_ready or an sql/hot band). Optional only because older
  // API builds didn't send them.
  score: number
  score_fit?: number
  score_behavior?: number
  score_intent?: number
  score_recency?: number
  score_band?: LeadScoreBand | ''
  marketing_score?: number
  sales_score?: number
  last_engaged_at?: string | null
  // A rep's manual "Mark Sales Ready"; classification stays 'sql' while set.
  sales_ready?: boolean
  // Fit inputs for scoring.
  job_title?: string
  is_decision_maker?: boolean
  location?: string
  budget_identified?: boolean
  classification: LeadClassification
  // Set when this Lead originated from a Marketing Prospect via
  // POST /prospects/:id/convert; null for a Lead created directly. Mirrors
  // Deal.lead_id's back-reference to its own originating record.
  prospect_id?: number | null
  // Mirrors Deal's own business_unit/business_unit_item; a lightweight tag
  // of which Project or Product this Lead is interested in, not a real FK.
  // Carried over to the Deal on conversion (deals/create.vue pre-fills from
  // it), same as channel/source already are.
  business_unit: BusinessUnit | null
  business_unit_item: string | null
  // Which existing Company or Contact referred this Lead in; optional,
  // both-or-neither (api-system-spec.md §3). Typically set alongside
  // source: 'Referral', but not enforced to only that source server-side.
  referred_by_type?: 'company' | 'contact' | null
  referred_by_id?: number | null
  // Orders this Lead's Kanban card within its own status lane only; never
  // compared across lanes. Set server-side (see stores/leads.ts's
  // updateStatus, PATCH /leads/:id/status); never sent by a create/update form.
  position: number
  // When this Lead entered its current status lane (ISO string). Server-set on
  // create and on every real status change; drives the Overview Pipeline's
  // days-in-stage figures (FR-CRM-123).
  stage_entered_at?: string | null
  // Why the Lead was disqualified (2026-12-12). Set only while its status is
  // the Disqualified-flagged stage; the API clears it on any move out.
  disqualified_reason?: LeadDisqualifyReason | null
  // Present only on trash-listing responses (GET /leads/trash); absent (undefined) elsewhere.
  deleted_at?: Date | null
  created_at: Date
}

// Lead.disqualified_reason's codes: mirrors the API's
// models.ValidLeadDisqualifyReasons (LEAD_DISQUALIFY_REASONS in
// useLeadDisqualifyReasons.ts, checked against the rules contract).
type LeadDisqualifyReason = 'no_budget' | 'no_need' | 'no_authority' | 'bad_timing' | 'competitor' | 'unreachable' | 'not_a_fit' | 'duplicate' | 'other'

// GET /leads/:id/duplicates (2026-12-12): other Leads and Contacts with the
// same email or phone. `matched` says which.
// GET /leads|contacts|prospects/:id/duplicates rows (createDuplicatesActions).
type DuplicateKind = 'lead' | 'contact' | 'prospect'
interface DuplicateMatch {
  id: number
  name: string
  email: string
  phone: string
  matched: Array<'email' | 'phone'>
}
interface RecordDuplicates {
  leads: Array<DuplicateMatch & { status: string, converted_deal_id: number | null }>
  contacts: Array<DuplicateMatch & { company_id: number }>
  prospects: Array<DuplicateMatch & { status: string, converted_lead_id: number | null }>
}

// stores/leads.ts's update() parameter type. PUT /leads/:id overwrites every
// one of these fields unconditionally from the request body (it isn't a
// partial-merge PATCH, see leads.go's Update handler), a field left out of
// the payload doesn't stay unchanged server-side, it gets zeroed out. Every
// field below is therefore required (not Partial<Lead>) so a call site that
// forgets one is a compile error, not a card silently losing data at runtime
//: see the 2026-09-15 Kanban-drag bug in biz_spec/design-system.md §8.
// `classification` is the one deliberate exception: the backend explicitly
// treats an omitted classification as "leave the current value alone", so
// it's optional here to match.
// The scoring fields, sales_ready and disqualified_reason are optional: the
// API keeps their stored values when omitted (sales_ready: false clears a
// Sales Ready mark; disqualified_reason is cleared whenever the status isn't
// the Disqualified one).
type LeadUpdatePayload = Required<Pick<Lead, 'name' | 'company_id' | 'email' | 'phone' | 'source' | 'status' | 'assigned_to' | 'business_unit' | 'business_unit_item' | 'notes' | 'referred_by_type' | 'referred_by_id'>>
  & Partial<Pick<Lead, 'job_title' | 'is_decision_maker' | 'location' | 'budget_identified' | 'sales_ready' | 'line_id' | 'disqualified_reason'>>
  & { classification?: LeadClassification }
  & Partial<AdAttributionFields>
// stores/leads.ts's patch() parameter type: PATCH /leads/:id (API
// 2026-12-12) changes only the keys sent (null clears a nullable field, 422 on
// a required one), so every LeadUpdatePayload key is optional here.
type LeadPatchPayload = Partial<LeadUpdatePayload>

// The pre-Lead marketing funnel entity (§3.1a): Marketing works a Prospect,
// with an optional linked Company (same nullable-FK shape as Lead.company_id),
// before it's ready to hand off to Sales via Convert. Endpoint/field shape
// deliberately mirrors Lead one funnel stage earlier.
interface Prospect extends MarketingConsentFields, Partial<AdAttributionFields> {
  id: number
  name: string
  company_id: number | null
  email: string
  phone: string
  // LINE ID (optional); omitted on update = kept.
  line_id?: string | null
  // Validated against the same Admin list as Lead.source/Deal.channel
  // (LeadSourceOption, /admin/lead-sources) since 2026-12-08. A Prospect saved
  // before then may hold a value from the retired Prospect-only list
  // ("LINE OA", ...); forms keep it selectable (leadSourcesStore.optionsWith).
  source: string
  // A plain string, not a fixed union; Prospect's working stages
  // (ProspectStage, /admin/prospect-stages) are admin-configurable, same as
  // Deal's PipelineStage. 'Converted' is the one reserved value outside that
  // table (see ProspectStage's own doc / PROSPECT_CONVERTED_STATUS).
  status: string
  notes: string
  assigned_to: number | null
  tags?: string[] | null
  // Set once this Prospect has been converted into a Lead; null until then.
  converted_lead_id: number | null
  // Mirrors Deal's own business_unit/business_unit_item; a lightweight tag
  // of which Project or Product this Prospect is interested in, not a real
  // FK. Carried over to the Lead automatically on conversion (server-side).
  business_unit: BusinessUnit | null
  business_unit_item: string | null
  // Orders this Prospect's Kanban card within its own status lane only;
  // never compared across lanes. Set server-side (see stores/prospects.ts's
  // updateStatus, PATCH /prospects/:id/status); never sent by a create/update form.
  position: number
  // When this Prospect entered its current status lane (ISO string). Server-set on
  // create and on every real status change; drives the Overview Pipeline's
  // days-in-stage figures (FR-CRM-123).
  stage_entered_at?: string | null
  // Present only on trash-listing responses (GET /prospects/trash); absent (undefined) elsewhere.
  deleted_at?: Date | null
  created_at: Date
}

// stores/prospects.ts's update() parameter type; same reasoning as
// LeadUpdatePayload above: PUT /prospects/:id overwrites every field
// unconditionally, so every field here is required rather than Partial<Prospect>.
// Unlike Lead, Prospect's `tags` IS settable directly through this endpoint
// (see prospectForm on the backend), so it's included and required too: a
// call site that means "leave tags alone" must pass the record's current
// `tags` back, not omit the key.
type ProspectUpdatePayload = Required<Pick<Prospect, 'name' | 'company_id' | 'email' | 'phone' | 'source' | 'status' | 'assigned_to' | 'business_unit' | 'business_unit_item' | 'tags' | 'notes'>> & Partial<Pick<Prospect, 'line_id'>> & Partial<AdAttributionFields>
// stores/prospects.ts's patch() parameter type (PATCH /prospects/:id): only
// the keys sent change, same as LeadPatchPayload.
type ProspectPatchPayload = Partial<ProspectUpdatePayload>

// stores/deals.ts's update() parameter type; same reasoning as
// LeadUpdatePayload: PUT /deals/:id overwrites every field of the API's
// dealForm, so all 14 are required. Editing a few fields of a loaded Deal
// uses patch() (DealPatchPayload below) instead of building one.
// custom_fields (CustomFieldsUpdate) and the ad attribution keys are the
// optional exceptions: omitted = kept.
type DealUpdatePayload = Required<Pick<Deal, 'company_id' | 'contact_id' | 'title' | 'value' | 'stage' | 'status' | 'expected_close_date' | 'assigned_to' | 'channel' | 'business_unit' | 'business_unit_item' | 'probability' | 'lost_reason' | 'forecast_category'>> & CustomFieldsUpdate & Partial<AdAttributionFields>
// stores/deals.ts's patch() parameter type (PATCH /deals/:id): only the keys
// sent change, same as LeadPatchPayload. A `value` while value_quote_id is set
// is a 422 (synced_from_quote), as on PUT; a stage/status move out of Won goes
// through useWonDealGuard's patch() for the 409s.
type DealPatchPayload = Partial<DealUpdatePayload>

interface Deal extends Partial<AdAttributionFields> {
  id: number
  company_id: number
  contact_id: number
  title: string
  value: number
  stage: DealStage
  status: DealStatus
  expected_close_date: Date | null
  assigned_to: number | null
  channel: LeadSource
  business_unit: BusinessUnit | null
  business_unit_item: string | null
  tags?: string[] | null
  // Set when this Deal was auto-created by converting a Lead; null for Deals created directly.
  lead_id: number | null
  // 0-100 win-probability, defaulted server-side per-stage but manually overridable.
  probability: number | null
  // Required (server-validated) only while stage/status is Lost; cleared once it moves elsewhere.
  lost_reason: LostReason | null
  // Commit/Best Case/Pipeline forecast bucket, defaulted server-side per-stage but
  // manually overridable; see ForecastCategory's own doc.
  forecast_category: ForecastCategory | null
  // Orders this Deal's Kanban card within its own stage lane only; never
  // compared across lanes. Set server-side (see stores/deals.ts's
  // updateStage, PATCH /deals/:id/stage); never sent by a create/update form.
  position: number
  // When this Deal entered its current stage lane (ISO string). Server-set on
  // create and on every real stage change; drives the Overview Pipeline's
  // days-in-stage figures (FR-CRM-123).
  stage_entered_at?: string | null
  // When the Deal became Won (ISO string), null while it isn't; server-set on
  // every move into won, cleared on a reopen. What the dashboard counts "won
  // this period" by. Read-only, never sent.
  won_at?: string | null
  // The Accepted Quote this Deal's value follows, and its number; server-set,
  // read-only, never sent. While set, `value` is that quote's pre-VAT amount
  // and PUT /deals/:id with a different value is 422 value
  // ["synced_from_quote"]; null when no quote is Accepted. Optional only so
  // create payloads (Omit<Deal, ...>) needn't carry them.
  value_quote_id?: number | null
  value_quote_number?: string | null
  // Admin-defined custom field values (FR-CRM-081), keyed by
  // CustomFieldDefinition.key; always an object from the API. Optional only
  // so create payloads and test builders needn't carry it.
  custom_fields?: CustomFieldValues
  // Present only on trash-listing responses (GET /deals/trash); absent (undefined) elsewhere.
  deleted_at?: Date | null
  created_at: Date
}

// An Admin-configurable pipeline stage: GET/POST/PATCH/DELETE /admin/pipeline-stages.
// Replaces the previously hardcoded DealStage enum as the source of truth for what
// stages exist; DealStage itself stays a plain string so existing Deal rows keep working.
interface PipelineStage {
  id: number
  name: string
  sort_order: number
  is_active: boolean
  is_won_stage: boolean
  is_lost_stage: boolean
  // Overview Pipeline stale threshold in days; null means the default (14).
  stale_days?: number | null
  // The subtitle under the stage's name on the Kanban lanes (Admin-set);
  // null = the built-in text for a seeded name, else none.
  description?: string | null
  // Read-only, server-derived (utils.DefaultProbabilityFor): the probability a
  // Deal entering this stage gets when none is sent; 100 Won, 0 Lost, else
  // spread 10..90 across the open funnel. The single source for the Deal
  // forms' probability prefill; depends on every open stage, so the store
  // refetches the list after a stage write.
  default_probability?: number
  created_at: Date
}

// An Admin-configurable source: GET/POST/PATCH/DELETE /admin/lead-sources.
// Replaces the previously hardcoded LeadSource enum; shared by Prospect.source,
// Lead.source and Deal.channel.
interface LeadSourceOption {
  id: number
  name: string
  is_active: boolean
  created_at: Date
}

// A LeadStage's meaning, from its flags (leadStageMeaning, stores/leadStages.ts).
type LeadStageMeaning = 'normal' | 'qualified' | 'parked' | 'disqualified'

interface LeadStage {
  id: number
  name: string
  sort_order: number
  is_active: boolean
  // A status has at most one of these; qualified and disqualified belong to
  // one status each (the API moves the flag), parked to any number.
  is_qualified_stage: boolean
  is_disqualified_stage: boolean
  is_parked_stage: boolean
  // Overview Pipeline stale threshold in days; null means the default (14).
  stale_days?: number | null
  description?: string | null
  created_at: Date
}

// An Admin-configurable Prospect funnel stage: GET/POST/PATCH/DELETE
// /admin/prospect-stages. Replaces the previously hardcoded ProspectStatus
// working-stage enum, mirroring PipelineStage above minus the won/lost
// flags (Prospect stages are a straight funnel sequence, no win/loss
// concept): except is_disqualified_stage, which mirrors is_won_stage/
// is_lost_stage so frontend code (the "Convert to Lead" action's
// visibility, the status badge color) can resolve the disqualified-
// equivalent stage without hardcoding the literal name "Disqualified",
// since an Admin can rename it. 'Converted' is deliberately never a row
// here: see Prospect.status's own comment.
interface ProspectStage {
  id: number
  name: string
  sort_order: number
  is_active: boolean
  is_disqualified_stage: boolean
  // Overview Pipeline stale threshold in days; null means the default (14).
  stale_days?: number | null
  // Same as PipelineStage.description.
  description?: string | null
  created_at: Date
}

// An Admin-configurable Company industry option: GET/POST/PATCH/DELETE
// /admin/industries. Replaces the previously hardcoded INDUSTRY_OPTIONS
// constant as the source of truth for what industries exist.
interface IndustryOption {
  id: number
  name: string
  is_active: boolean
  created_at: Date
}

// An Admin-configurable Company size option: GET/POST/PATCH/DELETE
// /admin/company-sizes. Replaces the previously free-text Company.size field.
interface CompanySizeOption {
  id: number
  name: string
  is_active: boolean
  created_at: Date
}

// An Admin-configurable Company revenue size option: GET/POST/PATCH/DELETE
// /admin/revenue-sizes. Replaces the previously free-text Company.revenue_size field.
interface RevenueSizeOption {
  id: number
  name: string
  is_active: boolean
  created_at: Date
}

// An Admin-configurable Contact job title/role option: GET/POST/PATCH/DELETE
// /admin/job-titles. Replaces the previously free-text Contact.role_title field.
interface JobTitleOption {
  id: number
  name: string
  is_active: boolean
  created_at: Date
}

// An Admin-configurable Product category option: GET/POST/PATCH/DELETE
// /admin/product-categories. Replaces the previously free-text Product.category field.
interface ProductCategoryOption {
  id: number
  name: string
  is_active: boolean
  created_at: Date
}

// An Admin-configurable lead-scoring rule: GET/POST/PATCH/DELETE
// /admin/lead-scoring-criteria (FR-CRM-006/007). Each active criterion whose
// `field` matches a Lead (against `match_value`, where applicable) adds
// `weight` to that Lead's score server-side; the resulting total is bucketed
// into Lead.classification against AppSettings.lead_scoring_mql_threshold.
interface LeadScoringCriterion {
  id: number
  name: string
  field: LeadScoringCriterionField
  // The part its points go to (fixed by the field, except `event` and `has_tag`).
  category: LeadScoreCriteriaCategory
  // Compared against the Lead for fields that need one (source, status, tag,
  // event type, industry, …); the API clears it for the rest.
  match_value: string
  // Points (negative = a penalty). Per occurrence when threshold is 0 on an
  // occurrences field.
  weight: number
  // Occurrences fields: 0 = every time (decayed), N = once at N+ times;
  // no_activity_days: days; company_lead_count: people.
  threshold: number
  track: LeadScoreTrack
  is_active: boolean
  created_at: Date
}

// Admin config update() parameter types. Each handler overwrites the required
// fields here on every PUT (or rejects a request without `name`), and keeps the
// optional ones when omitted; so, as with LeadUpdatePayload, a call site that
// leaves out a required field is a compile error, not a zeroed-out column.
// OptionUpdatePayload covers the seven name + is_active option lists, which
// share one backend handler (option_crud.go).
type OptionUpdatePayload = Pick<IndustryOption, 'name'> & Partial<Pick<IndustryOption, 'is_active'>>
type PipelineStageUpdatePayload = Pick<PipelineStage, 'name' | 'sort_order' | 'is_won_stage' | 'is_lost_stage'> & Partial<Pick<PipelineStage, 'is_active' | 'stale_days' | 'description'>>
type LeadStageUpdatePayload = Pick<LeadStage, 'name' | 'sort_order' | 'is_qualified_stage' | 'is_disqualified_stage' | 'is_parked_stage'> & Partial<Pick<LeadStage, 'is_active' | 'stale_days' | 'description'>>
type ProspectStageUpdatePayload = Pick<ProspectStage, 'name' | 'sort_order' | 'is_disqualified_stage'> & Partial<Pick<ProspectStage, 'is_active' | 'stale_days' | 'description'>>
type LeadScoringCriterionUpdatePayload = Pick<LeadScoringCriterion, 'name' | 'field' | 'match_value' | 'weight' | 'threshold' | 'category' | 'track'> & Partial<Pick<LeadScoringCriterion, 'is_active'>>

// GET /leads/scoring-model (every sales pipeline role) / PUT
// /admin/lead-scoring-model (Admin, full replace; every field required).
interface LeadScoreWeights { fit: number, behavior: number, intent: number, recency: number }
interface LeadRecencyTier { within_days: number, score: number }
interface LeadScoringModel {
  weights: LeadScoreWeights // percent, sum 100
  full_points: { fit: number, behavior: number, intent: number } // points that make a part 100
  recency_tiers: LeadRecencyTier[]
  decay_percent: number
  decay_period_days: number
  band_style: LeadScoreBandStyle
  stage_thresholds: { warm: number, mql: number, sql: number, hot: number }
  grade_thresholds: { c: number, b: number, a: number }
  criteria: LeadScoringCriterion[] // active only
  event_types: { type: LeadEventType, track: LeadScoreTrack, negative: boolean }[]
}
type LeadScoringModelUpdatePayload = Omit<LeadScoringModel, 'criteria' | 'event_types'>

// One part of a score breakdown: `points` (raw, after decay) normalized
// against `full_points` into `score` (0–100), then × `weight`% = `weighted`.
interface LeadScorePart {
  category: LeadScoreCategory
  points: number
  full_points: number
  score: number
  weight: number
  weighted: number
  items: { id: number, name: string, field: LeadScoringCriterionField, match_value: string, weight: number, track: LeadScoreTrack, count: number, points: number }[]
}

// GET /leads/:id/score-breakdown (FR-CRM-007); recomputed live.
interface LeadScoreBreakdown {
  score: number
  score_exact: number
  band: LeadScoreBand
  band_style: LeadScoreBandStyle
  classification: LeadClassification
  sales_ready: boolean
  parts: LeadScorePart[] // fit, behavior, intent, recency
  marketing_score: number
  sales_score: number
  last_engaged_at: string
  days_since_engaged: number
}

// A signal recorded against a Lead: GET/POST /leads/:id/events,
// DELETE /leads/:id/events/:eventId (source 'api' = sent via the Open API).
interface LeadEvent {
  id: number
  lead_id: number
  type: LeadEventType
  note: string
  occurred_at: string
  source: 'manual' | 'api'
  created_by_id: number | null
  created_at: string
}

// An Admin-configurable workflow notification rule: GET/POST/PATCH/DELETE
// /admin/notification-rules (FR-CRM-100/101/102). Each active rule watches one
// entity_type for a stale/at-risk condition (an open Deal sitting in its stage,
// a Sent Quote nearing its validity date, or a Draft/Sent Contract left unsigned)
// for threshold_days, and notifies either just the Deal owner or the owner plus
// all active Sales Managers.
interface NotificationRule {
  id: number
  name: string
  entity_type: NotificationEntityType
  threshold_days: number
  recipient_role: NotificationRecipientRole
  is_active: boolean
  // Added 2026-09-27, default true: each firing also creates a Task for the
  // record's owner; the main alert channel, since email (SMTP) is optional.
  create_task: boolean
  created_at: Date
}

// POST /admin/notification-rules and PATCH /:id (PATCH still requires name,
// entity_type, threshold_days and recipient_role).
type NotificationRulePayload = Omit<NotificationRule, 'id' | 'created_at'>

// The Admin-configurable app-wide settings singleton: GET/PATCH /admin/settings.
// Holds the quarterly sales quota (FR-CRM-058) and the annual revenue goal
// (FR-CRM-091), both previously hardcoded in the dashboard summary handler.
interface AppSettings extends CompanyProfile {
  id: number
  quarterly_sales_target: number
  annual_revenue_goal: number
  // MQL threshold for Lead Scoring (FR-CRM-006/007); a Lead's computed
  // `score` at or above this value is classified 'mql' rather than 'none'.
  lead_scoring_mql_threshold: number
  // FR-CRM-045; "configurable, not hard-enforced by default" (so this
  // defaults false). Once true, the backend blocks a Deal from moving into
  // Won unless it already has at least one Contract with status Signed.
  require_signed_contract_before_won: boolean
  // The Monday-morning Overview Pipeline email to Admins/Sales Managers
  // (on by default; only sends when SMTP is configured), and when it last
  // went out (server-set).
  weekly_digest_enabled: boolean
  // The most people one campaign run may take (Admin-set, 1 to 5000; 200
  // by default). POST /campaigns/:id/tasks is a 422 above it.
  campaign_max_targets: number
  last_weekly_digest_at: string | null
  // Neither figure resets itself on a new quarter/year; this is surfaced in
  // the Admin config UI as a "last updated" hint so a stale value (e.g. last
  // year's annual goal still sitting there in February) doesn't go unnoticed.
  updated_at: Date
  // Read-only, derived server-side from whether SMTP_HOST is set (never
  // Admin-settable; there's no UI to change it, just to see it). Task
  // due-date email reminders silently no-op with no SMTP configured; this is
  // the only place that's visible from the app itself.
  smtp_configured: boolean
}

// Our own company's letterhead on the Quote PDF (FR-CRM-042): flat fields on
// the AppSettings row. All optional free text ('' = left off the PDF);
// company_tax_id is stored normalized, company_branch_code is 5 digits or ''.
interface CompanyProfile {
  company_name: string
  company_name_en: string
  company_address: string
  company_tax_id: string
  company_branch_code: string
  company_phone: string
  company_email: string
  company_website: string
  // Standard terms printed on every Quote PDF below the quote's own notes.
  quote_terms: string
}

// stores/appSettings.ts update() parameter type: PATCH /settings requires both
// revenue figures on every call and keeps the rest when omitted.
type AppSettingsUpdatePayload = Pick<AppSettings, 'quarterly_sales_target' | 'annual_revenue_goal'> & Partial<Pick<AppSettings, 'lead_scoring_mql_threshold' | 'require_signed_contract_before_won' | 'weekly_digest_enabled' | 'campaign_max_targets'>> & Partial<CompanyProfile>

// An Admin-configurable target for one specific (year, quarter) period:
// GET/POST/PATCH/DELETE /admin/sales-targets, FR-CRM-092. Overrides
// AppSettings.quarterly_sales_target/4 for its period in the dashboard's
// pipeline_coverage_ratio calc; a period with no row here just falls back to
// that flat quarterly figure, so this is purely additive on top of it.
interface SalesTarget {
  id: number
  year: number
  // Plain number, not a 1|2|3|4 literal union: the backend sends/accepts a
  // bare int with no compile-time narrowing, and the literal union caused a
  // real typecheck failure at the one call site that actually constructs
  // this shape from a form payload (pages/admin/pipeline-config.vue's
  // onSubmitTarget); TS can't narrow a plain `number` down to the literal
  // union without an explicit assertion. Runtime validity (1-4) is enforced
  // server-side (internal/handlers/sales_targets.go's salesTargetForm.validate).
  quarter: number
  target_value: number
  created_at: Date
  updated_at: Date
}

interface Activity {
  id: number
  type: ActivityType
  subject: string
  notes: string
  related_type: ActivityRelatedType
  related_id: number
  created_by: string
  created_at: Date
  // Teammates the notes @mention (FR-CRM-034), each notified in-app; the
  // notes keep the readable "@First Last" (useMentions). null on activities
  // logged before mentions existed.
  mentioned_user_ids?: number[] | null
  // The author's user id; only they may edit it (PUT /activities/:id).
  created_by_id?: number
  // When the author last edited it; null if never.
  edited_at?: Date | null
  // POST /activities only: the Lead's new status, when logging its first
  // call, email or meeting moved it on. Absent when nothing moved.
  lead_status?: LeadStatus
}

// PUT /activities/:id; what the author can change. `type` omitted keeps
// the current one; subject and notes are replaced.
interface ActivityUpdatePayload {
  type?: ActivityType
  subject: string
  notes: string
  mentioned_user_ids?: number[]
}

// What CrmAddActivityModal emits on submit. related_type/related_id are set
// only in its showRelatedPicker mode (the /crm/activities page); followUp only
// when "Create follow-up task" is ticked: useLogActivity then creates that
// Task on the same record after the activity is saved.
// A note-only activity: the type defaults to 'note' and there's no subject
// (useLogActivity sends an empty one).
interface ActivityFormSubmit {
  type: ActivityType
  notes: string
  created_at?: string
  related_type?: ActivityRelatedType
  related_id?: number
  // Ids of the teammates the notes @mention (useMentions.mentionedIdsIn).
  mentioned_user_ids?: number[]
  followUp?: { title: string, due_date: Date }
}

// One in-app notification (GET /notifications, api-system-spec.md §7.8):
// the top-bar bell. Named InAppNotification so it doesn't shadow the DOM's
// own Notification type.
type InAppNotificationKind = 'task_due' | 'task_overdue' | 'mention' | 'team_card_assigned' | 'team_card_mention' | 'content_card_assigned'
  // Sales and Marketing: the idea you sent in is live, a Lead is now yours.
  | 'content_request_posted' | 'lead_assigned'
  // Marketing (api-system-spec.md §7.10 "Alerts"): an idea came in, yours was
  // dropped (`body` = why), a file was handed in, it is time to post (`body` =
  // the channels and times), a card is late, results are waiting (`body` = the
  // titles).
  | 'content_idea_received' | 'content_request_dropped' | 'content_card_ready' | 'content_post_due' | 'content_card_overdue' | 'content_results_due'
  // A manager's nudge: a new Lead its owner hasn't contacted in time.
  | 'lead_uncontacted'
  // Last week's pipeline in figures (`data`), Monday morning, to Admins and
  // Sales Managers.
  | 'weekly_digest'

// `data` of a weekly_digest notification: last week, Monday to Sunday.
interface WeeklyDigestFigures {
  week_from: string
  week_to: string
  new_leads: number
  new_deals: number
  won: number
  won_value: number
  lost: number
  stale_deals: number
  stale_value: number
  open_pipeline_value: number
  // Sent to themselves by an Admin from CRM Settings.
  test: boolean
}

interface InAppNotification {
  id: number
  kind: InAppNotificationKind
  task_id: number | null
  activity_id: number | null
  actor_id: number | null
  title: string
  body: string
  read_at: Date | null
  created_at: Date
  // The CRM record to open, resolved server-side from the Task/Activity;
  // related_id 0 when the source has none.
  related_type: ActivityRelatedType | 'team_card' | 'content_card' | ''
  related_id: number
  related_name: string
  actor_name: string
  task_status?: TaskStatus
  due_date?: Date
  // weekly_digest only.
  data?: WeeklyDigestFigures
}

// Frontend-only shape composables/utils/useDealStageHistory.ts maps a raw
// AuditLogEntry (entity_type=deal, action=stage_changed) into; not a real
// backend model. Deliberately kept separate from Activity: a stage change is
// system-recorded audit history, not something a rep logged.
interface DealStageChangeEntry {
  id: number
  dealId: number
  fromStage: string | null
  toStage: string
  actorName: string
  created_at: Date
}

interface Tag {
  id: number
  name: string
  category: TagCategory
  description: string
  status: TagStatus
  created_at: Date
}

// stores/tags.ts update() parameter type: PUT /tags/:id overwrites name,
// category and description, and keeps status when omitted.
type TagUpdatePayload = Pick<Tag, 'name' | 'category' | 'description'> & Partial<Pick<Tag, 'status'>>

// Editable-row shape used by components/Crm/QuoteItemsEditor.vue and the
// Quote create/edit pages (a superset of QuoteItem with the UI-only `key`
// (stable v-for identity) and `kind` (explicit scope-vs-product toggle,
// never sent to the backend) product_id already implies it on submit).
interface QuoteItemRow {
  key: number
  description: string
  qty: number
  price: number
  product_id: string | null
  kind: 'scope' | 'product'
  discount_percent: number
}

interface QuoteItem {
  description: string
  qty: number
  price: number
  // Optional link to the Product catalog. When set, the backend snapshots
  // that Product's current name/price into description/price at save
  // time (not a live reference): later Product edits never retroactively
  // change a saved quote's line item. Left unset, the item is pure free
  // text, exactly as before this field existed.
  product_id?: number | null
  // 0-100, reduces this item's own line total; independent of Quote's own
  // discount_total below. Added 2026-08-23 (quotation-builder rebuild).
  discount_percent?: number
}

interface Quote {
  id: number
  deal_id: number
  items: QuoteItem[]
  // Generated document number (e.g. "QT2026080004"), assigned once at create
  // time; never user-edited. Quotes created before this field existed have
  // no number. Added 2026-08-23.
  number?: string
  // Free-text narrative for the overall engagement (deliverables/phases/terms)
  //; separate from each line item's own short description. Optional; shows
  // as a wrapped paragraph above the line-items table in the exported PDF.
  scope_of_work: string
  validity_date: Date | null
  status: QuoteStatus
  // Set when the quotation is an uploaded PDF (e.g. exported from FlowAccount)
  // rather than entered line-by-line: `items` stays empty for these.
  file_name?: string
  file_url?: string
  file_size?: number
  uploaded_at?: Date
  // All added 2026-08-23 (quotation-builder rebuild); see useQuoteTotals for
  // how they combine into the totals block, mirroring the backend's
  // utils.ComputeQuoteTotals so the two never disagree.
  reference_number?: string | null
  issue_date: Date | null
  credit_days: number
  price_type: QuotePriceType
  vat_enabled: boolean
  wht_enabled: boolean
  wht_rate: number
  discount_total: number
  notes?: string | null
  internal_notes?: string | null
  // Set only on Quotes created via the PDF-upload flow (never on manually
  // created ones); the outcome of best-effort field extraction from a
  // FlowAccount export (see api-system-spec.md §7.4's Upload row). 'ok': every
  // field extraction looked for was found and self-consistent. 'partial':
  // some fields were pre-filled, extraction_warnings lists what's missing or
  // suspect (e.g. a recomputed total that doesn't match the PDF's printed
  // one): worth a second look before Sending. 'failed': the file is still
  // attached but didn't look like a FlowAccount export, so nothing was
  // pre-filled. Added 2026-08-23.
  extraction_status?: 'ok' | 'partial' | 'failed' | null
  extraction_warnings?: string[] | null
  // Revision chain (POST /quotes/:id/duplicate, Review round 2): a copy
  // points at the chain's root quote and is numbered max + 1; an original
  // has revision_no 0 and no revision_of_id. Shown as "Rev N".
  revision_of_id?: number | null
  revision_no?: number
}

// A named, deal-independent starting point for a new Quote: see the
// backend's models.QuoteTemplate doc for why it deliberately excludes every
// deal-specific Quote field (validity_date/reference_number/status/etc.) and
// has no Update endpoint (delete-and-resave instead).
interface QuoteTemplate {
  id: number
  name: string
  items: QuoteItem[]
  scope_of_work: string
  price_type: QuotePriceType
  vat_enabled: boolean
  wht_enabled: boolean
  wht_rate: number
  discount_total: number
  notes: string
  created_at: Date
}

// A Contract attached to a Deal: optionally linked to the Quote it prices from
// (quote_id), tracked through draft/sent/signed/expired, with a signed-document
// upload replacing e-signature (api-system-spec.md §8.1).
interface Contract {
  id: number
  deal_id: number
  quote_id: number | null
  // The stored status; what the Won gate (useContractGate) checks and the
  // only status ever sent back.
  status: ContractStatus
  // Read-only, server-derived: 'expired' once a signed contract's end_date has
  // passed, else `status`. Display it; never send it (status stays 'signed').
  effective_status?: ContractStatus
  signed_file_url: string | null
  signed_date: Date | null
  // Date-only (added 2026-09-27): kept as the API's 'YYYY-MM-DD' prefix
  // string, never a Date, so it can't shift a day through local time.
  // Feeds the contract_expiry notification rule (signed contracts only).
  end_date: string | null
  // Read-only: 'expired' once a signed contract's end_date has passed
  // (server-local day); `status` stays 'signed' (and locked).
  effective_status?: ContractStatus
  created_at: Date
}

// The company's fixed product catalog (api-system-spec.md §8.2).
interface Product {
  id: number
  name: string
  category: string
  description: string
  price: number
  is_active: boolean
}

// Links a Company to a Product it's interested in/using. GET /companies/:id/products
// is the only way the frontend lists these, and it always merges the Product in;
// there's no bare CustomerProduct-without-product response to model separately.
interface CustomerProduct {
  id: number
  company_id: number
  product_id: number
  status: CustomerProductStatus
  start_date: Date
  end_date: Date | null
  source_deal_id: number | null
  // Renewal fields (added 2026-09-27), informational only; invoicing stays
  // in FlowAccount. renewal_date is date-only, kept as 'YYYY-MM-DD'.
  renewal_date: string | null
  billing_cycle: CustomerProductBillingCycle | null
  price: number | null
  product: Product
}

// A summary record only; no sub-resources for tasks/sprints/milestones (api-system-spec.md §8.3).
interface Project {
  id: number
  company_id: number
  deal_id: number | null
  name: string
  status: ProjectStatus
  start_date: Date
  target_end_date: Date | null
  // Planning estimates set by Sales before work is confirmed; distinct from
  // start_date (record-creation time, not a schedule) and target_end_date
  // (the deadline the projects-at-risk report checks against). Both
  // nullable: unknown until estimated.
  expected_proposal_date: Date | null
  expected_start_date: Date | null
  production_reference: string | null
  notes: string
  // Job closure (2026-12-05): set only by POST /projects/:id/complete
  // (projectsStore.complete), which needs a note and an evidence file; a
  // plain PATCH to Completed is a 422. Reopening clears completed_at/
  // completed_by; the last note and file stay as history.
  completion_note?: string
  completion_file_url?: string | null
  completion_file_name?: string | null
  // Every evidence file of the last closure (0 to 5); completion_file_url/
  // completion_file_name mirror the first. Older closures may have only those.
  completion_files?: { url: string, name: string }[]
  completed_at?: Date | null
  completed_by?: number | null
  // Only present on rows from GET /projects (the cross-company list); the
  // per-company GET /companies/:id/projects doesn't merge this in since the
  // company is already known from context.
  company_name?: string
}

// A single installment paid against a Deal, one of possibly many partial
// payments over the life of a project or product sale. What the customer owes
// (the receivable) is the latest Accepted Quote's taxable amount + VAT, else
// the Deal value (dealReceivable); each Payment's `amount` + `wht_amount`
// comes off it.
// Added 2026-09-27: `amount` is the cash actually received, net of the
// withholding tax the customer deducted (`wht_amount`, which also counts as
// settled). `document_number` is the FlowAccount receipt/tax-invoice number;
// `installment_id` optionally links the payment to one PaymentInstallment on
// the same Deal (that installment is settled first).
interface Payment {
  id: number
  deal_id: number
  amount: number
  paid_at: Date
  method: PaymentMethod
  note: string
  wht_amount: number
  wht_certificate_received: boolean
  document_number: string | null
  installment_id: number | null
}

// Body for POST /deals/:dealId/payments and PUT /payments/:id (a real
// partial merge; the modal still sends every field).
interface PaymentPayload {
  amount: number
  paid_at: Date
  method: PaymentMethod
  note: string
  wht_amount: number
  wht_certificate_received: boolean
  document_number: string | null
  installment_id: number | null
  // Record a payment that takes cash + WHT past the Deal's receivable (the
  // API's 422 amount ["exceeds_receivable"] otherwise); sent only after the
  // user chose "Record anyway".
  allow_overpayment?: boolean
}

// Query for GET /payments/export (CSV, Admin/Sales Manager): paid-date range
// as YYYY-MM-DD (inclusive), and the optional record/method filters.
interface PaymentsExportParams {
  date_from?: string
  date_to?: string
  deal_id?: number
  company_id?: number
  method?: PaymentMethod
}

// A planned installment on a Deal's payment schedule, defined before money
// actually arrives: distinct from Payment above, which only records money
// already received. No status is stored on the row itself; GET
// /deals/:dealId/payment-installments always returns it wrapped in
// PaymentInstallmentStatus (api-system-spec.md §7.5a).
interface PaymentInstallment {
  id: number
  deal_id: number
  amount: number
  due_date: Date
  note: string
}

type PaymentInstallmentStatusValue = 'paid' | 'partial' | 'overdue' | 'upcoming'

// Server-derived status for one installment: a cumulative "waterfall"
// allocation against the Deal's actual Payments (no explicit link between a
// specific Payment and a specific installment).
interface PaymentInstallmentStatus {
  installment: PaymentInstallment
  covered: number
  status: PaymentInstallmentStatusValue
}

// A follow-up/reminder attached to a Deal, Contact, or Company: e.g. "call back
// Thursday" or "send renewal quote". Kept separate from Activity: Activity is a log
// of things already done, Task is a to-do with a due date that hasn't happened yet.
interface Task {
  id: number
  related_type: TaskRelatedType
  related_id: number
  title: string
  description: string
  due_date: Date
  status: TaskStatus
  priority: CrmTaskPriority
  assigned_to: number | null
  created_at: Date
  // Set only for a Task created in bulk from a Campaign (e.g. win-back
  // outreach across many Companies): null/undefined for every other Task.
  campaign_id?: number | null
  // How the follow-up went, picked when it's marked done (a campaign task's
  // Done menu). Only ever set while status is 'done'; reopening clears it.
  outcome?: TaskOutcome | null
  // Set when the API closed an alert's Task by itself, because what it warned
  // about is settled (the Lead was contacted, the Deal moved); reopening
  // clears it.
  auto_closed_at?: string | null
}

// PATCH /tasks/:id/toggle's optional outcome. interested, not_now and
// not_interested count as "reached" in a campaign's response rate.
type TaskOutcome = 'interested' | 'not_now' | 'not_interested' | 'no_answer' | 'wrong_contact'

// stores/tasks.ts update() parameter type: the Task edit form sends all five
// editable fields. Editing one field of a loaded Task uses patch() with just
// that key (TaskPatchPayload below). status has its own toggle endpoint;
// related_type/related_id are immutable.
type TaskUpdatePayload = Pick<Task, 'title' | 'description' | 'due_date' | 'priority' | 'assigned_to'>
// stores/tasks.ts's patch() parameter type: since the API's 2026-12-12
// change PATCH /tasks/:id keeps every key the body omits.
type TaskPatchPayload = Partial<TaskUpdatePayload>

// A batch of Tasks created together against a set of targets (see
// CampaignTarget/CampaignType above).
interface Campaign {
  id: number
  name: string
  type: CampaignType
  created_by: number
  created_at: Date
}

// GET /campaigns/:id/progress response; tallies of the Campaign's own Tasks
// by status, plus how many of the underlying targets have since converted
// (won a Deal, resolved through the target's own company for Lead/Contact
// targets) as a result of the outreach.
interface CampaignProgress {
  total: number
  done: number
  pending: number
  converted: number
  // Done Tasks per outcome (every key present; done Tasks with no outcome
  // aren't counted). Optional only for an API older than this field.
  outcomes?: Record<TaskOutcome, number>
  // Deals the targets opened since the campaign started (each Deal once,
  // pre-VAT value): still open = pipeline, Won = revenue.
  open_deals?: number
  pipeline_value?: number
  won_deals?: number
  won_value?: number
}

// A file or external link attached to a Lead/Deal/Company/Project: quotations,
// proposals, estimations, plans, etc. Distinct from Quote's own PDF export and
// Contract.signed_file_url, which stay purpose-specific (api-system-spec.md §8.6).
// Exactly one of file_url/external_url is set.
interface Attachment {
  id: number
  related_type: AttachmentRelatedType
  related_id: number
  category: AttachmentCategory
  file_name: string
  file_url: string | null
  external_url: string | null
  file_size: number | null
  mime_type: string | null
  // An optional line about the file, shown under its name.
  caption?: string | null
  uploaded_by: number
  created_at: Date
}

// What CrmAddAttachmentModal submits: an upload or a link, plus its
// category and optional caption (attachmentsStore.addFromForm).
type AttachmentFormSubmit = ({ files: File[] } | { fileName: string, externalUrl: string }) & {
  category: AttachmentCategory
  caption: string | null
}

// GET /dashboard/summary's pipeline_coverage (FR-CRM-058). ratio is this
// quarter's open deals ÷ what is left of the target; needed is the ratio that
// makes the target at the last 12 months' win rate (1 ÷ win rate; 3 while
// win_rate is null, too few closed deals to tell). on_track: ratio >= needed.
interface PipelineCoverage {
  status: 'no_target' | 'target_met' | 'on_track' | 'below'
  ratio: number
  needed: number
  win_rate: number | null
  quarter_pipeline_value: number
  quarter_won_value: number
  remaining_target: number
}

// GET /dashboard/summary: api-system-spec.md §9.
interface DashboardSummary {
  open_pipeline_value: number
  won_value: number
  win_rate: number
  open_deals_count: number
  // The filter bar's "Showing X of Y deals": Deals matching every filter
  // (created in the date window) and all Deals.
  deals_count: number
  total_deals_count: number
  forecasted_revenue: number
  // Same probability-weighted formula as forecasted_revenue, split by open
  // Deals' ForecastCategory; breaks the single blended figure above into
  // three auditable numbers (a Deal with no category counts as Pipeline).
  forecast_by_category: { commit: number, best_case: number, pipeline: number }
  avg_deal_size: number
  avg_sales_cycle_days: number
  // Is this quarter's pipeline enough? Company-wide: it ignores every filter.
  pipeline_coverage: PipelineCoverage
  // quarter_pipeline_value ÷ quarterly_sales_target: only open deals expected
  // to close this quarter (server-local), not the whole open pipeline.
  // Filtered, against the company's whole target: judge by pipeline_coverage.
  pipeline_coverage_ratio: number
  quarter_pipeline_value: number
  // Open deals whose expected_close_date is before today (any quarter).
  overdue_pipeline_value: number
  overdue_pipeline_count: number
  // Open deals with no (readable) expected_close_date; left out of coverage
  // and forecast_trend, reported here so they don't silently disappear.
  undated_pipeline_value: number
  undated_pipeline_count: number
  quarterly_sales_target: number
  // Company-wide annual revenue goal (FR-CRM-091), Admin-configurable via
  // AppSettings above; annual_revenue_actual is Won Deal value since Jan 1
  // of the current calendar year, ignoring the dashboard's own filter bar
  // (same convention as revenue_trend/forecast_trend below).
  annual_revenue_goal: number
  annual_revenue_actual: number
  annual_revenue_progress_ratio: number
  // Cumulative Won value by month, Jan through the current month, alongside
  // a straight-line goal_pace (annual_revenue_goal × months-elapsed/12) for
  // the same point; lets the dashboard chart whether the company is ahead
  // of or behind pace over the year, not just infer it from today's ratio.
  annual_revenue_trend: { label: string, actual: number, goal_pace: number }[]
  revenue_trend: { label: string, value: number }[]
  // Forward-looking counterpart to revenue_trend: probability-weighted value of
  // open deals bucketed by ExpectedCloseDate month (next 6 months), with the
  // dashboard filters applied. Overdue open deals land in the first (current
  // month) point; its `overdue` is that part of `value` (0 on the others).
  // Undated deals are excluded, so the points may sum to less than
  // forecasted_revenue above: don't present this as the full forecast.
  forecast_trend: { label: string, value: number, overdue: number }[]
  stage_breakdown: { stage: DealStage, value: number, count: number }[]
  industry_breakdown: { industry: string, win_rate: number, won_count: number }[]
  team_performance: { user_id: number, name: string, won_count: number, won_value: number, win_rate: number, activity_count: number }[]
  // Dormant-company/upsell targeting (added 2026-09-04). **Updated
  // 2026-09-09**: was always all 3 fixed 60/90/120-day tier objects
  // (possibly empty); now a flat, most-stale-first list filtered by the
  // widget's own `?upsell_min_stale_days` query param (defaults to 60 when
  // omitted, matching the old tier1 cutoff); see
  // UPSELL_STALE_DAYS_OPTIONS/pages/index.vue's upsellMinStaleDays ref. Each
  // company here is a subset of the full Company shape; only what the
  // widget needs to render a candidate row plus link to its detail page.
  upsell_opportunities: { id: number, name: string, industry: string, last_activity_at: string | null }[]
}

// GET /dashboard/forecast-accuracy; one row per (year, quarter), oldest
// first: the last daily ForecastSnapshot taken during that quarter (or the
// most recent one so far, for the still-open current quarter) paired with
// its own actual_won_to_date. accuracy_ratio is actual ÷ weighted_forecast
// (0 when weighted_forecast is 0, e.g. a quarter with no snapshots yet).
interface ForecastAccuracyQuarter {
  year: number
  quarter: number
  snapshot_date: string
  commit_value: number
  best_case_value: number
  pipeline_value: number
  weighted_forecast: number
  sales_target: number
  actual_won_to_date: number
  accuracy_ratio: number
}

// PATCH /deals/bulk-archive: 200 { archived, skipped }. A Won Deal with money
// attached (a Payment, an installment or a signed Contract) is skipped, not
// archived. Lead/Prospect bulk-archive answer 204,
// which stores/helpers.ts normalizes to "everything archived".
type BulkArchiveSkipReason = 'won_deal_with_money'
interface BulkArchiveSkip {
  id: number
  reason: BulkArchiveSkipReason | string
}
interface BulkArchiveResult {
  archived: number[]
  skipped: BulkArchiveSkip[]
}

// Deal Outcome Factors (win/loss + lead qualification review). Codes are
// the API's fixed lists (useOutcomeFactors.ts, checked against the rules
// contract's `outcomes`). A deal review has result won/lost, a lead review
// qualified/disqualified; several may exist per record (closed, reopened,
// closed again), the newest is the current one.
type OutcomeEntity = 'deal' | 'lead'
type OutcomeResult = 'won' | 'lost' | 'qualified' | 'disqualified'
type OutcomeRating = 'excellent' | 'good' | 'neutral' | 'poor' | 'not_applicable'

// The editable fields: the body of POST/PUT and of a quick-move's
// `outcome_review`. Deal-only fields (factors, competitor_*) are stored
// empty on a lead review.
interface OutcomeReviewInput {
  primary_reason: string
  other_reasons: string[]
  // Date-only 'YYYY-MM-DD' (useDateOnly), the decision / meeting date.
  decision_date: string
  summary: string
  factors: Record<string, OutcomeRating>
  competitor_name: string
  competitor_selected: boolean | null
  competitor_advantage: string
  competitor_price_feedback: string
  decision_maker: string
  decision_criteria: string[]
  customer_feedback: string
  customer_concerns: string
  went_well: string
  improvements: string
  recommendation: string
}

interface OutcomeReview extends OutcomeReviewInput {
  id: number
  entity_type: OutcomeEntity
  entity_id: number
  result: OutcomeResult
  // Deals: the value when the review was created (server-set); leads: null.
  deal_value: number | null
  reviewed_by: number | null
  updated_by: number | null
  created_at: string
  updated_at: string
}

// Post-closure notes: insights logged after the record closed.
interface OutcomeNoteInput {
  note_date: string
  // Optional tags from OUTCOME_NOTE_TYPES ([] when none yet): a note can be
  // saved untagged and tagged later.
  note_types: string[]
  content: string
}

interface OutcomeNote extends OutcomeNoteInput {
  id: number
  entity_type: OutcomeEntity
  entity_id: number
  created_by: number | null
  created_at: string
  updated_at: string
}

// Lanes are Admin-configurable (TeamBoardLane, /admin/team-board-lanes; read
// them from useTeamBoardLanesStore). A card's `status` is its lane's `key`.
type TeamBoardStatus = string
type TeamBoardPriority = 'low' | 'medium' | 'high'
type TeamBoardRecurrence = 'none' | 'daily' | 'weekly' | 'monthly'
interface TeamBoardChecklistItem { id: string, text: string, done: boolean }
// What the card dialog edits: an item added there has no `id` yet (the API
// assigns one on save) and a local `key` for v-for.
interface TeamBoardChecklistDraft { key: string, id?: string, text: string, done: boolean }
interface TeamBoardCard {
  id: number
  title: string
  description: string
  status: TeamBoardStatus
  priority: TeamBoardPriority
  // Everyone on the card, all equal (no owner); order = order added, max 10.
  assignee_ids: number[]
  // Legacy mirror of the first assignee: the Team Board never reads it.
  assigned_to?: number | null
  // Date-only 'YYYY-MM-DD' (useDateOnly.ts), never passed through new Date().
  due_date: string | null
  // Orders the card inside its lane only (same fractional scheme as Deal.position).
  position: number
  labels: string[]
  checklist: TeamBoardChecklistItem[]
  // Anything but 'none' needs a due_date; entering a done lane makes the API
  // create the next card and reset this one to 'none'.
  recurrence: TeamBoardRecurrence
  comment_count: number
  attachment_count: number
  created_by: number
  created_at: Date
  updated_at: Date
  // Set while the card sits in a done lane.
  completed_at: Date | null
  // Trash only.
  deleted_at?: Date | null
}
// A card on the board: TeamBoardCard plus what CrmPipelineBoard places it by.
type TeamBoardBoardCard = TeamBoardCard & { _type: 'team_card', _lane: TeamBoardStatus }
// POST /team-board/cards. A new card is appended to its lane's end.
interface TeamBoardCreatePayload {
  title: string
  description?: string
  status?: TeamBoardStatus
  priority?: TeamBoardPriority
  // Max 10, unique; [] clears (PATCH).
  assignee_ids?: number[]
  due_date?: string | null
  labels?: string[]
  // Items without an `id` get one from the server.
  checklist?: Array<{ id?: string, text: string, done: boolean }>
  recurrence?: TeamBoardRecurrence
}
// PATCH /team-board/cards/:id is a true partial update: only the keys sent
// change, null clears due_date, [] clears assignee_ids.
type TeamBoardPatchPayload = Partial<Pick<TeamBoardCreatePayload, 'title' | 'description' | 'priority' | 'assignee_ids' | 'due_date' | 'labels' | 'checklist' | 'recurrence'>>
// One lane (GET /team-board/lanes, Admin CRUD at /admin/team-board-lanes).
interface TeamBoardLane {
  id: number
  key: string
  name: string
  description: string
  // '#RRGGBB'.
  color: string
  sort_order: number
  // A card entering it is complete (completed_at, recurrence, overdue ends).
  is_done: boolean
  is_active: boolean
  created_at: Date
  updated_at: Date
}
// POST takes name + optional description/color/is_done (a new lane goes last);
// PUT sends the whole record. `sort_order` is how a reorder is saved (as for
// Lead statuses); assumed accepted on PUT, see stores/teamBoardLanes.ts.
interface TeamBoardLaneUpdatePayload {
  name: string
  description: string
  color: string
  is_done: boolean
  is_active: boolean
  sort_order?: number
}
type TeamBoardLaneCreatePayload = Pick<TeamBoardLaneUpdatePayload, 'name'> & Partial<Pick<TeamBoardLaneUpdatePayload, 'description' | 'color' | 'is_done'>>
interface TeamBoardComment {
  id: number
  card_id: number
  body: string
  author_id: number
  mentioned_user_ids: number[]
  created_at: Date
  updated_at: Date
}
type TeamBoardHistoryAction = 'created' | 'updated' | 'moved' | 'reassigned' | 'deleted' | 'restored'
interface TeamBoardHistoryEntry {
  id: number
  action: TeamBoardHistoryAction
  user_id: number | null
  user_name: string
  // moved: { from, to } lane keys; reassigned: { added, removed } user ids (older
  // entries: { from, to } user ids or null); updated: { fields }.
  details: { from?: string | number | null, to?: string | number | null, fields?: string[], added?: number[], removed?: number[] } | null
  created_at: Date
}
