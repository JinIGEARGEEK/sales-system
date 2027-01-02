// The software-project sales flow (sales-system-api internal/models/scoping.go,
// api-system-spec.md §7.11). The lists are mirrored in useScoping.ts.

type WorkType = 'website' | 'web_app' | 'mobile_app' | 'ecommerce' | 'integration' | 'ux_ui' | 'ai_data' | 'maintenance' | 'other'
type BriefPlatform = 'web' | 'ios' | 'android' | 'line' | 'desktop' | 'other'

// What the customer needs. A Lead and the Deal it became share one.
interface ProjectBrief {
  id: number
  lead_id: number | null
  deal_id: number | null
  problem: string
  // Must-haves, one per line.
  features: string
  users: string
  work_types: WorkType[]
  platforms: BriefPlatform[]
  integrations: string
  // In the customer's own words ("around 500k").
  budget: string
  // 'YYYY-MM-DD'.
  deadline: string | null
  decision_maker: string
  updated_at: string
}

type ProjectBriefPayload = Omit<ProjectBrief, 'id' | 'lead_id' | 'deal_id' | 'updated_at'>

// One row of the Admin's rate card. day_cost is null when it isn't set, and
// always null for anyone but Admin/Sales Manager.
interface EstimateRole {
  id: number
  name: string
  day_rate: number
  day_cost: number | null
  is_active: boolean
}

type EstimateRolePayload = Omit<EstimateRole, 'id'>

interface EstimateEffort {
  role_id: number
  days: number
}

interface EstimateModule {
  name: string
  notes: string
  efforts: EstimateEffort[]
}

// A role's rate as it was when the estimate took it from the rate card.
interface EstimateRate {
  role_id: number
  name: string
  day_rate: number
  day_cost: number | null
}

interface Estimate {
  id: number
  deal_id: number
  modules: EstimateModule[]
  buffer_percent: number
  rates: EstimateRate[]
  updated_at: string
}

interface EstimatePayload {
  modules: EstimateModule[]
  buffer_percent: number
  // true: take every role's rate from the rate card again.
  refresh_rates?: boolean
}

type ChangeRequestStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'cancelled'

// Scope added to a Won Deal. Approved ones are owed on top of the quote.
interface ChangeRequest {
  id: number
  deal_id: number
  // 1, 2, 3 within the Deal; shown as "CR-1".
  number: number
  title: string
  description: string
  // Before VAT; total_amount is with VAT when vat_enabled.
  amount: number
  vat_enabled: boolean
  total_amount: number
  status: ChangeRequestStatus
  approved_by_name: string
  // 'YYYY-MM-DD'.
  approved_on: string | null
  installment_id: number | null
  cancel_reason: string
  created_at: string
}

type ChangeRequestPayload = Pick<ChangeRequest, 'title' | 'description' | 'amount' | 'vat_enabled'>

interface ChangeRequestApproval {
  approved_by_name: string
  approved_on: string
  // null only for a change without a price.
  due_date: string | null
}

// Finished work to show a customer. client_name is empty for a client who
// doesn't want to be named.
interface CaseStudy {
  id: number
  title: string
  client_name: string
  industry: string
  work_types: WorkType[]
  summary: string
  result: string
  url: string
  is_active: boolean
}

type CaseStudyPayload = Omit<CaseStudy, 'id'>

interface CaseStudyMatch extends CaseStudy {
  matches_industry: boolean
  matched_work_types: WorkType[]
}
