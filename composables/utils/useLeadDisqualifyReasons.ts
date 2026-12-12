import { useI18n } from 'vue-i18n'

// Lead.disqualified_reason's codes, in display order. Mirrors the API's
// models.ValidLeadDisqualifyReasons; tests/contracts/apiRules.nuxt.spec.ts
// checks it against contracts/api-rules.json (lead_disqualify_reasons), so
// change both together.
export const LEAD_DISQUALIFY_REASONS: readonly LeadDisqualifyReason[] = [
  'no_budget',
  'no_need',
  'no_authority',
  'bad_timing',
  'competitor',
  'unreachable',
  'not_a_fit',
  'duplicate',
  'other',
]

export const isLeadDisqualifyReason = (value: unknown): value is LeadDisqualifyReason =>
  typeof value === 'string' && (LEAD_DISQUALIFY_REASONS as readonly string[]).includes(value)

export const useLeadDisqualifyReasons = () => {
  const { t } = useI18n()

  const options = computed<Select[]>(() => LEAD_DISQUALIFY_REASONS.map(value => ({
    value,
    label: t(`crm.leads.disqualify.reasons.${value}`),
  })))

  // An unknown code (a newer API) shows as itself rather than blank.
  const reasonLabel = (reason: string | null | undefined): string => {
    if (!reason) return ''
    return isLeadDisqualifyReason(reason) ? t(`crm.leads.disqualify.reasons.${reason}`) : reason
  }

  return { options, reasonLabel }
}
