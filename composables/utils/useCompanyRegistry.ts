// Official company registry (DBD) lookup on the Company forms — Phase 1 of
// the registry integration (api-system-spec §4 "Official company registry").
// The API looks the tax ID up server-side (cached, rate-limited); the form
// shows what it found and fills only the fields the user ticks, never
// overwriting a typed value silently. The registry has no postcode, so
// postal_code stays manual.

// The Company form fields a registry entry can fill.
export type CompanyRegistryFillField = 'name' | 'legal_name' | 'business_category' | 'province' | 'address'

export interface CompanyRegistryFillProposal {
  field: CompanyRegistryFillField
  current: string
  proposed: string
  // Pre-ticked only when the form field is empty: replacing something the
  // user typed is always an explicit choice.
  checked: boolean
}

type CompanyRegistryFillForm = Record<CompanyRegistryFillField, string>

// What the registry entry would change on the form: the Thai registered name
// fills legal_name (and name when that's still blank — a CRM name is often a
// brand, so it isn't offered over a typed one), the registered objective
// fills business_category (Thai, else English), the head office's province
// fills province, and its address fills address. A field already equal to the registry value is left out.
export function registryFillProposals (snap: CompanyRegistry, form: CompanyRegistryFillForm): CompanyRegistryFillProposal[] {
  const candidates: Array<[CompanyRegistryFillField, string]> = [
    ['legal_name', snap.name_th],
    ['business_category', snap.objective_th || snap.objective_en],
    ['province', snap.province ?? ''],
    ['address', snap.address],
  ]
  if (!form.name.trim()) candidates.unshift(['name', snap.name_th])
  return candidates
    .map(([field, proposed]) => ({ field, current: form[field] ?? '', proposed: proposed.trim() }))
    .filter(p => p.proposed && p.proposed !== p.current.trim())
    .map(p => ({ ...p, checked: !p.current.trim() }))
}

// The user-facing reason a lookup or refresh failed: not in the registry,
// registry unreachable (or switched off), or a tax ID the API rejected.
export function useCompanyRegistryError () {
  const { $i18n } = useNuxtApp()
  const t = (key: string) => $i18n.t(key)
  return (err: unknown): string => {
    const code = getApiErrorCode(err)
    if (code === 'REGISTRY_NOT_FOUND') return t('crm.companies.registry.notFound')
    if (code === 'REGISTRY_UNAVAILABLE' || getApiErrorStatus(err) === 503) return t('crm.companies.registry.unavailable')
    if (getApiErrorStatus(err) === 422) return t('crm.companies.registry.invalidTaxId')
    return getApiErrorMessage(err, t('crm.companies.registry.unavailable'))
  }
}

// Stores the registry snapshot on a Company saved with the tax ID that was
// just looked up on its form (Company.registry is server-written, so it's a
// refresh, answered from the API's cache). Wire `remember` to
// CrmCompanyRegistryLookup's `found` and call `storeIfLookedUp` with the
// saved Company. Skipped when the record already holds that tax ID's
// snapshot. Best-effort: the Company is saved either way, and the detail
// page's Registered details card can check again.
export function useRegistrySnapshotOnSave () {
  const companiesStore = useCompaniesStore()
  const lookedUpTaxId = ref('')
  const remember = (snap: CompanyRegistry) => { lookedUpTaxId.value = snap.juristic_id }
  const storeIfLookedUp = async (company: Company) => {
    const taxId = company.tax_id
    if (!taxId || taxId !== lookedUpTaxId.value || company.registry?.juristic_id === taxId) return
    await companiesStore.refreshRegistry(company.id).catch(() => {})
  }
  return { remember, storeIfLookedUp }
}
