// GET /reports/top-referrers; one row per referrer (an existing Company or
// Contact, per Lead.referred_by_type/referred_by_id, FR-CRM-119), how many
// Leads they referred, how many became Deals, how many of those were Won,
// and total Won revenue (FR-CRM-121).
interface TopReferrerRow {
  referrer_type: 'company' | 'contact'
  referrer_id: number
  referrer_name: string
  leads_referred: number
  deals_created: number
  deals_won: number
  won_revenue: number
}

// GET /reports/lead-source-conversion; one row per Lead source.
interface LeadSourceConversionRow {
  source: LeadSource
  total: number
  qualified: number
  conversion_rate: number
}

// GET /reports/prospect-source-conversion: Marketing's own funnel report,
// one row per Prospect source. "Converted" mirrors LeadSourceConversionRow's
// "qualified": Prospect.Status === 'Converted', set only by
// POST /prospects/:id/convert.
interface ProspectSourceConversionRow {
  source: string
  total: number
  converted: number
  conversion_rate: number
}

// GET /dashboard/prospect-summary: Marketing's own dashboard tab (added
// 2026-09-03, FR-CRM-107). source_breakdown reuses ProspectSourceConversionRow
// exactly (backend computes both from the same fetchProspectSourceConversion).
interface ProspectDashboardSummary {
  total_prospects: number
  open_prospects: number
  converted_count: number
  conversion_rate: number
  status_breakdown: { status: string, count: number }[]
  source_breakdown: ProspectSourceConversionRow[]
}

// GET /dashboard/lead-summary: the Sales dashboard's Lead stats widget.
// source_breakdown reuses LeadSourceConversionRow exactly (backend computes
// both from the same fetchLeadSourceConversion used by
// GET /reports/lead-source-conversion), so any Lead Source configured in
// Admin > Lead Sources (e.g. "Marketing") shows up here automatically once
// leads use it.
interface LeadDashboardSummary {
  total_leads: number
  new_leads: number
  qualified_leads: number
  disqualified_leads: number
  status_breakdown: { status: string, count: number }[]
  source_breakdown: LeadSourceConversionRow[]
}

// GET /reports/customers-by-product-status; one row per Company/Product link.
interface CustomerByProductStatusRow {
  company_id: number
  company_name: string
  product_id: number
  status: CustomerProductStatus
  start_date: string
}

// GET /reports/win-loss-reasons; one row per outcome. `reason` is either
// "won" (every Won deal collapses into this one bucket) or a LostReason
// value (FR-CRM-093).
interface WinLossReasonRow {
  reason: LostReason | 'won'
  count: number
  value: number
}

// GET /reports/stalled-deals: open Deals with no logged Activity for at
// least `min_days` (FR-CRM-094). last_activity_at falls back to the Deal's
// created_at when it has no Activity at all.
interface StalledDealRow {
  deal_id: number
  title: string
  company_name: string
  stage: DealStage
  value: number
  assigned_to: number | null
  last_activity_at: Date
  days_stalled: number
}

// GET /reports/outstanding-balance: Won Deals that still owe money
// (FR-CRM-095). Changed 2026-09-27: the receivable is the most recent Accepted
// Quote's taxable_amount + VAT (after discounts, before WHT), falling back to
// deal_value when there's no Accepted Quote; WHT deducted by the customer
// counts as settled, and rows carry date-bucketed aging from the Deal's
// payment schedule.
interface OutstandingBalanceRow {
  deal_id: number
  deal_title: string
  company_name: string
  deal_value: number
  receivable_amount: number
  receivable_source: 'quote' | 'deal_value'
  // Approved change requests incl. VAT, already part of receivable_amount.
  change_request_amount?: number
  paid_amount: number
  wht_amount: number
  // receivable_amount − paid_amount − wht_amount (> 0.005 to appear at all).
  outstanding_amount: number
  // "overdue"/"upcoming" when the Deal has a PaymentInstallment schedule
  // defined, "none" otherwise.
  aging: 'overdue' | 'upcoming' | 'none'
  // Due date of the earliest past-due, not-fully-covered installment.
  oldest_overdue_due_date: string | null
  days_overdue: number
  // One source for the bucket union: useAgingSummary's AGING_BUCKETS.
  aging_bucket: import('../composables/utils/useAgingSummary').AgingBucket
}

// GET /reports/source-performance (FR-CRM-005, added 2026-09-27): Lead
// source through to Won revenue. `direct_*` counts Won Deals with no
// originating Lead, grouped by the Deal's channel (the row's `source`).
interface SourcePerformanceRow {
  source: string
  leads: number
  qualified: number
  deals_won: number
  won_value: number
  win_rate: number
  direct_deals_won: number
  direct_won_value: number
}

// GET /reports/quotes-expiring-soon: Sent quotes whose validity_date falls
// within the next `within_days` (FR-CRM-096).
interface QuoteExpiringSoonRow {
  quote_id: number
  deal_id: number
  deal_title: string
  company_name: string
  validity_date: string
  total_value: number
}

// GET /reports/contracts-stuck: Draft/Sent contracts unsigned for at least
// `min_days` (FR-CRM-097).
interface ContractStuckRow {
  contract_id: number
  deal_id: number
  deal_title: string
  company_name: string
  status: ContractStatus
  assigned_to: number | null
  days_in_status: number
}

// GET /reports/projects-at-risk: Projects past target_end_date that
// aren't Completed or Cancelled (FR-CRM-098).
interface ProjectAtRiskRow {
  project_id: number
  name: string
  company_id: number
  company_name: string
  status: ProjectStatus
  target_end_date: string
  days_overdue: number
}

// GET /reports/sales-cycle: average time-in-stage and total sales-cycle
// length, broken out by pipeline stage / Sales Rep / Lead source (FR-CRM-099,
// extending FR-CRM-057's single running average). `key` is the stage name,
// the Sales Rep's user id (as a string), or the Lead source name depending on
// which bucket array it's in; this endpoint returns all three breakdowns of
// the same underlying stage-transition data, not three separate reports.
interface SalesCycleBucketRow {
  key: string
  avg_days: number
  count: number
}

interface SalesCycleReport {
  by_stage: SalesCycleBucketRow[]
  by_rep: SalesCycleBucketRow[]
  by_source: SalesCycleBucketRow[]
  avg_sales_cycle_days: number
  closed_deal_count: number
}

// GET /notification-log: recent NotificationRule firings, in-app (FR-CRM-100/
// 101/102's previously email-only notifications). Scoped server-side per
// viewer (a Sales Rep only sees firings for Deals they own).
interface NotificationFiring {
  id: number
  rule_name: string
  entity_type: NotificationEntityType
  // deal_id/deal_title are present for 'deal'/'quote'/'contract' firings;
  // prospect_id/prospect_name for 'prospect' firings (added 2026-09-03,
  // FR-CRM-107); company_id/company_name for 'company' firings (added
  // 2026-09-04, FR-CRM-108); additive fields, not a rename, so existing
  // Deal/Quote/Contract consumers (the dashboard's Recent Alerts widget)
  // are untouched.
  deal_id?: number
  deal_title?: string
  prospect_id?: number
  prospect_name?: string
  company_id?: number
  company_name?: string
  // 'lead' firings (added 2026-12-30).
  lead_id?: number
  lead_name?: string
  notified_at: Date
  // Added 2026-09-27: the raw id of the rule's entity and its dedupe context
  // (a stage, a tier, or a 'YYYY-MM-DD' date for the renewal / contract-
  // expiry / installment rules).
  entity_id?: number
  context?: string
}

// GET /pipeline/overview (FR-CRM-123): the Overview Pipeline page's whole
// payload: a period summary strip plus Prospect/Lead/Deal lanes. Open lanes
// hold every current record; terminal lanes (kind won/lost/converted) hold
// only records that entered them inside the selected period. `count`/`value`
// are exact; `cards` is capped at the request's card_limit.
type PipelineOverviewZoneKey = 'prospect' | 'lead' | 'deal'
// 'other' (only when non-empty, name "") holds records whose stage isn't one
// of the zone's lanes: blank, or a stage an Admin deactivated/renamed.
type PipelineOverviewLaneKind = 'open' | 'won' | 'lost' | 'converted' | 'other'

interface PipelineOverviewCard {
  id: number
  name: string
  company_id: number | null
  company_name: string
  assigned_to: number | null
  source: string
  value: number
  probability: number | null
  lost_reason: string | null
  from_prospect: boolean
  stage_entered_at: string | null
  created_at: string
  // The record's own stage/status value ("" if blank); what an 'other'
  // lane card shows, since that lane's name doesn't say.
  stage: string
  // The lane it left on its last move ("" if it never moved), and whether
  // that move went forward or backward in the zone's lane order ("" when it
  // can't be said, e.g. out of Lost or a retired stage).
  previous_stage: string
  direction: '' | 'forward' | 'backward'
}

interface PipelineOverviewLane {
  name: string
  kind: PipelineOverviewLaneKind
  terminal: boolean
  // Days a card may sit here before it's stale (the stage's own setting,
  // else 14); 0 on terminal lanes, which are never stale.
  stale_days: number
  count: number
  value: number
  cards: PipelineOverviewCard[]
}

interface PipelineOverviewZone {
  key: PipelineOverviewZoneKey
  lanes: PipelineOverviewLane[]
}

interface PipelineOverviewCompare {
  current: number
  previous: number
}

// Of the records created in the period (cohort), how many reached the next
// funnel step so far (converted).
interface PipelineOverviewCohort {
  cohort: number
  converted: number
}

interface PipelineOverview {
  period: { date_from: string, date_to: string, prev_date_from: string, prev_date_to: string }
  // Exact board-wide counts over every open-lane record (not just the
  // cards returned per lane).
  highlight: { stale: number, moved: number, slipped: number, stale_deals: number, stale_deal_value: number }
  summary: {
    new_prospects: PipelineOverviewCompare
    new_leads: PipelineOverviewCompare
    new_deals: PipelineOverviewCompare
    won: PipelineOverviewCompare & { value: number, previous_value: number }
    open_pipeline: { count: number, value: number, weighted_value: number }
    conversion: {
      prospect_to_lead: PipelineOverviewCohort
      lead_to_deal: PipelineOverviewCohort
      deal_to_won: PipelineOverviewCohort
    }
  }
  zones: PipelineOverviewZone[]
}

interface PipelineOverviewParams {
  date_from?: string
  date_to?: string
  assigned_to?: string
  source?: string
  business_unit?: string
  tag?: string
  search?: string
  card_limit?: number
}

// The card a viewer clicked on the Overview Pipeline board, with the lane and
// zone it sits in (frontend-only).
interface PipelineOverviewSelection {
  zone: PipelineOverviewZoneKey
  lane: PipelineOverviewLane
  card: PipelineOverviewCard
}

// GET /admin/weekly-digest/preview: the weekly Overview Pipeline email as
// it would go out now (FR-CRM-123).
interface WeeklyDigestPreview {
  subject: string
  body: string
  recipients: string[]
  week_from: string
  week_to: string
  enabled: boolean
  smtp_configured: boolean
  last_sent_at: string | null
}

// GET /reports/ad-performance (Admin, Sales Manager, Marketing): one row per
// ad campaign (even with zeros), sorted by spend desc then name. Money is
// rounded to satang; won_value is pre-VAT like other revenue figures. The
// three ratios are null when their divisor is 0.
interface AdPerformanceRow {
  ad_campaign_id: number
  name: string
  platform: AdPlatform
  status: AdCampaignStatus
  // AdSpend of every month overlapping [date_from, date_to]; all months without a range.
  spend: number
  // New contacts it brought in the window: Potential Customers + Leads that
  // didn't come from a Potential Customer (so one person counts once).
  leads: number
  // Of those, reached the qualified Lead stage or converted to a Deal.
  qualified_leads: number
  deals: number
  won_deals: number
  won_value: number
  cost_per_lead: number | null
  cost_per_won_deal: number | null
  // won_value / spend
  roas: number | null
  // The platform's own numbers (2026-12-30), null where no month recorded
  // them. reach adds each month's reach up, so one person can count twice.
  impressions: number | null
  reach: number | null
  clicks: number | null
  // Clicks per 100 impressions.
  ctr: number | null
  cpc: number | null
  // Cost per 1,000 impressions.
  cpm: number | null
  // impressions / reach
  frequency: number | null
}
// GET /reports/ad-performance/monthly: oldest first, this month included.
interface AdPerformanceMonth {
  // 'YYYY-MM'
  month: string
  spend: number
  leads: number
  won_deals: number
  won_value: number
}
type AdPerformanceTotals = Omit<AdPerformanceRow, 'ad_campaign_id' | 'name' | 'platform' | 'status'>
interface AdPerformanceReport {
  rows: AdPerformanceRow[]
  totals: AdPerformanceTotals
}

// GET /reports/outcomes (Deal Outcome Factors, Win/Loss Analysis).
interface OutcomeReasonRow {
  // A reason code, "unreviewed", or "legacy_<lost_reason>" for a Lost deal
  // closed before reviews existed.
  reason: string
  count: number
  value: number
}
interface OutcomeFactorRow {
  factor: string
  won: Partial<Record<OutcomeRating, number>>
  lost: Partial<Record<OutcomeRating, number>>
}
interface OutcomeReport {
  won: number
  lost: number
  win_rate: number
  lost_rate: number
  reviewed_won: number
  reviewed_lost: number
  won_value: number
  lost_value: number
  avg_value_won: number
  avg_value_lost: number
  won_reasons: OutcomeReasonRow[]
  lost_reasons: OutcomeReasonRow[]
  pricing: { won_due_to_pricing: number, lost_due_to_pricing: number }
  factors: OutcomeFactorRow[]
}
// GET /reports/outcome-competitors
interface OutcomeCompetitorRow {
  competitor: string
  wins: number
  losses: number
  lost_value: number
  top_loss_reasons: { reason: string, count: number }[]
}
