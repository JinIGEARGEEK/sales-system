import { useI18n } from 'vue-i18n'

// Custom fields on Deal/Company/Contact forms (FR-CRM-081). A record form
// keeps its custom inputs in `form.custom_fields` (CustomFieldFormValues, so
// the unsaved-changes guard sees them), renders them with
// <CrmCustomFieldInputs>, and on save sends:
//   - create: `custom_fields: customFieldCreateValues(defs, form.custom_fields)`
//   - update: `custom_fields: customFieldChanges(defs, form.custom_fields)` —
//     every *active* definition's key, null when empty. Retired definitions'
//     values aren't sent, so the API keeps them (it merges by key).
// Anything else that PUTs the record (Kanban drag, a one-field edit through
// fullDealUpdatePayload()) leaves custom_fields out, which keeps them all.

// The Field name an input registers under — matches the API's 422
// `error.fields` key, so useApiFieldErrors lands the error on it.
export const customFieldName = (key: string) => `custom_fields.${key}`

// Stored values → form values (every stored key, retired ones included).
export const customFieldFormValues = (stored?: CustomFieldValues | null): CustomFieldFormValues => {
  const out: CustomFieldFormValues = {}
  for (const [key, value] of Object.entries(stored ?? {})) {
    out[key] = typeof value === 'boolean' ? value : String(value)
  }
  return out
}

// One form value → what the API stores, or null for "empty".
export const customFieldApiValue = (def: CustomFieldDefinition, value: unknown): CustomFieldValue | null => {
  if (def.type === 'checkbox') return typeof value === 'boolean' ? value : null
  // A number input may hand back a number rather than its text.
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
  if (text === '') return null
  if (def.type === 'number') {
    const n = Number(text.replace(/,/g, ''))
    // Not a number: sent as typed, so the API's 422 lands on the input.
    return Number.isFinite(n) ? n : text
  }
  return text
}

// The update payload's custom_fields: every active definition's key.
export const customFieldChanges = (defs: CustomFieldDefinition[], values: CustomFieldFormValues): CustomFieldChanges => {
  const out: CustomFieldChanges = {}
  for (const def of defs) out[def.key] = customFieldApiValue(def, values[def.key])
  return out
}

// The create payload's custom_fields: only the filled-in ones.
export const customFieldCreateValues = (defs: CustomFieldDefinition[], values: CustomFieldFormValues): CustomFieldValues => {
  const out: CustomFieldValues = {}
  for (const [key, value] of Object.entries(customFieldChanges(defs, values))) {
    if (value !== null) out[key] = value
  }
  return out
}

// vee-validate rules for a definition's input (the API re-checks all of it).
export const customFieldRules = (def: CustomFieldDefinition): string => [
  def.required ? 'required' : '',
  def.type === 'text' ? 'max:500' : '',
  def.type === 'long_text' ? 'max:5000' : '',
].filter(Boolean).join('|')

// The active definitions for one entity, loaded on mount (once per session),
// plus their Field names for useApiFieldErrors' explicit-list callers.
export const useCustomFields = (entity: CustomFieldEntity) => {
  const store = useCustomFieldsStore()
  const { notifyApiError } = useApiErrorNotifier()
  const definitions = computed(() => store.activeFor(entity))
  const fieldNames = computed(() => definitions.value.map(d => customFieldName(d.key)))
  onMounted(() => {
    store.ensureLoaded().catch(notifyApiError)
  })
  return { definitions, fieldNames }
}

// A stored value as text for read-only display; '' when unset.
export const useCustomFieldDisplay = () => {
  const { t } = useI18n()
  const { dateFormat } = useFormatter()
  return (def: Pick<CustomFieldDefinition, 'type'>, value: CustomFieldValue | null | undefined): string => {
    if (value === null || value === undefined || value === '') return ''
    if (def.type === 'checkbox' || typeof value === 'boolean') {
      return value ? t('crm.components.customFields.yes') : t('crm.components.customFields.no')
    }
    if (def.type === 'date' && typeof value === 'string') {
      const date = toDateOnly(value)
      return date ? dateFormat(dateOnlyToLocalNoon(date)) : value
    }
    if (def.type === 'number' && typeof value === 'number') return value.toLocaleString()
    return String(value)
  }
}
