// One wording for a missing company name, everywhere (design-system §5.7):
// - a record with no company at all: a muted "No company" in tables and
//   summary strips (companyLabelById / CrmCompanyLabel), and no line at all
//   on a Kanban/Overview card (companyCardLine returns null), never "-";
// - a Company whose name is blank: "Unnamed company". Converting a Prospect
//   with no linked company creates one (backend convert.go, by design), and
//   rendered raw that's a blank row or link nobody can identify or click.
export const useCompanyName = () => {
  const { t } = useI18n()
  const companiesStore = useCompaniesStore()

  const isUnnamed = (name?: string | null) => !name || !name.trim()

  const companyName = (name?: string | null) => (isUnnamed(name) ? t('global.unnamedCompany') : name!.trim())

  // A record's company by id: "No company" for no id, the name (or
  // "Unnamed company") once loaded, '-' while that Company isn't loaded yet.
  const companyLabelById = (id: number | null | undefined) => {
    if (!id) return t('global.noCompany')
    const company = companiesStore.items.find(c => c.id === id)
    return company ? companyName(company.name) : '-'
  }

  // A card's company line: null (leave the line out) for no company.
  const companyCardLine = (id: number | null | undefined): string | null => (id ? companyLabelById(id) : null)

  return { companyName, isUnnamed, companyLabelById, companyCardLine }
}
