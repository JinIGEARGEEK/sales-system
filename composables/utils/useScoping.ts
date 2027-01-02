// The software-project sales flow's lists, limits and sums (Brief & estimate,
// change requests, case studies). Lists and limits mirror the API's
// internal/models/scoping.go and are checked against contracts/api-rules.json
// (tests/contracts/apiRules.nuxt.spec.ts).

export const WORK_TYPES: WorkType[] = ['website', 'web_app', 'mobile_app', 'ecommerce', 'integration', 'ux_ui', 'ai_data', 'maintenance', 'other']
export const BRIEF_PLATFORMS: BriefPlatform[] = ['web', 'ios', 'android', 'line', 'desktop', 'other']
export const CHANGE_REQUEST_STATUSES: ChangeRequestStatus[] = ['draft', 'sent', 'approved', 'rejected', 'cancelled']
// What a plain PATCH may set; approve and cancel have their own endpoints.
export const CHANGE_REQUEST_EDITABLE_STATUSES: ChangeRequestStatus[] = ['draft', 'sent', 'rejected']

export const SCOPING_LIMITS = {
  brief_text: 5000,
  brief_short: 200,
  estimate_modules: 50,
  estimate_efforts: 20,
  estimate_name: 200,
  estimate_notes: 2000,
  estimate_days: 1000,
  estimate_buffer: 100,
  estimate_role_name: 100,
  change_request_title: 200,
  change_request_text: 5000,
  cancel_reason: 500,
  case_study_title: 200,
  case_study_summary: 1000,
  case_study_result: 500,
}

export const CHANGE_REQUEST_COLORS: Record<ChangeRequestStatus, 'neutral' | 'info' | 'success' | 'error'> = {
  draft: 'neutral',
  sent: 'info',
  approved: 'success',
  rejected: 'error',
  cancelled: 'neutral',
}

// Typed text, one item per line, without bullets or blank lines.
export const linesOf = (text: string): string[] =>
  text.split('\n').map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean)

export interface EstimateTotals {
  days: number
  // Each module's price with the buffer, in order: what its quote line costs.
  modulePrices: number[]
  // The sum of those, so the quote's lines add up to it.
  price: number
  // What the work costs the company if the buffer is used up too; null when
  // the day cost of a role in use isn't known (or isn't the viewer's to see).
  cost: number | null
}

export const estimateTotals = (modules: EstimateModule[], rates: Pick<EstimateRate, 'role_id' | 'day_rate' | 'day_cost'>[], bufferPercent: number): EstimateTotals => {
  const byRole = new Map(rates.map(rate => [rate.role_id, rate]))
  const withBuffer = 1 + (Number(bufferPercent) || 0) / 100
  let days = 0
  let cost: number | null = 0
  const modulePrices = modules.map((module) => {
    let price = 0
    for (const effort of module.efforts) {
      const rate = byRole.get(effort.role_id)
      days += effort.days
      price += effort.days * (rate?.day_rate ?? 0)
      cost = cost === null || rate?.day_cost == null ? null : cost + effort.days * rate.day_cost
    }
    return roundSatang(price * withBuffer)
  })
  return {
    days: roundSatang(days),
    modulePrices,
    price: roundSatang(modulePrices.reduce((sum, price) => sum + price, 0)),
    cost: cost === null || days === 0 ? null : roundSatang(cost * withBuffer),
  }
}

// What is left of `revenue` (before VAT, after discounts) once the work is
// paid for; percent is null without any revenue.
export const marginOf = (revenue: number, cost: number): { amount: number, percent: number | null } => {
  const amount = roundSatang(revenue - cost)
  return { amount, percent: revenue > 0 ? Math.round(amount / revenue * 1000) / 10 : null }
}

// Quote lines from an estimate: one per priced module. Days and rates stay
// internal; the customer sees what they get and what it costs.
export const estimateQuoteItems = (estimate: Estimate): Pick<QuoteItem, 'description' | 'qty' | 'price'>[] => {
  const { modulePrices } = estimateTotals(estimate.modules, estimate.rates, estimate.buffer_percent)
  return estimate.modules
    .map((module, index) => ({ description: module.name, qty: 1, price: modulePrices[index]! }))
    .filter(item => item.price > 0)
}

export interface ScopeLabels {
  goal: string
  modules: string
  features: string
  platforms: string
  integrations: string
  platformOf: (platform: BriefPlatform) => string
}

// The quote's Scope of Work from the brief and the estimate. Budget and
// decision maker are left out: they're for the team, not for the document.
export const scopeOfWorkFrom = (brief: ProjectBrief | null, estimate: Estimate | null, labels: ScopeLabels): string => {
  const list = (items: string[]) => items.map(item => `- ${item}`).join('\n')
  const section = (title: string, body: string) => (body ? `${title}\n${body}` : '')
  return [
    section(labels.goal, brief?.problem.trim() ?? ''),
    section(labels.features, list(linesOf(brief?.features ?? ''))),
    section(labels.modules, list((estimate?.modules ?? []).map(module => (module.notes ? `${module.name}: ${linesOf(module.notes).join(', ')}` : module.name)))),
    section(labels.platforms, (brief?.platforms ?? []).map(labels.platformOf).join(', ')),
    section(labels.integrations, list(linesOf(brief?.integrations ?? ''))),
  ].filter(Boolean).join('\n\n')
}

// What approved change requests add to what the customer owes, VAT included:
// the API's approvedChangeTotals.
export const approvedChangeTotal = (requests: Pick<ChangeRequest, 'status' | 'total_amount'>[]): number =>
  roundSatang(requests.filter(request => request.status === 'approved').reduce((sum, request) => sum + request.total_amount, 0))

export const changeRequestTotal = (amount: number, vatEnabled: boolean): number =>
  roundSatang(vatEnabled ? amount + amount * VAT_PERCENT / 100 : amount)

// A case study as a chat message.
export const caseStudyMessage = (study: CaseStudy): string =>
  [study.client_name ? `${study.title} (${study.client_name})` : study.title, study.summary, study.result, study.url].filter(Boolean).join('\n')

// Who may edit a record's brief, estimate and change requests: managers, its
// owner, or any Sales role while it has none (the API's CanWrite).
export const useCanEditRecord = (assignedTo: () => number | null | undefined) => {
  const { hasRole } = useRole()
  const userStore = useUserStore()
  return computed(() => hasRole('Admin', 'Sales Manager')
    || (hasRole('Sales Rep', 'Marketing') && (assignedTo() == null || assignedTo() === userStore.id)))
}
