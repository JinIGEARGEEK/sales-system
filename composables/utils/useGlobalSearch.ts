import { useI18n } from 'vue-i18n'
import { PROSPECT_ROLES, SALES_PIPELINE_ROLES } from '~/constants/roles'

// The topbar's global search: one query, searched live on the server per
// record type, grouped for display. Shared by the desktop search bar
// (CrmGlobalSearch) and the phone's full-screen search (CrmGlobalSearchMobile),
// both rendering `resultGroups` with CrmGlobalSearchResults.
export const GLOBAL_SEARCH_RESULT_LIMIT = 5
export const GLOBAL_SEARCH_MIN_QUERY_LENGTH = 2

export interface GlobalSearchResultGroup {
  key: string
  label: string
  items: Array<{ path: string, label: string, sublabel?: string | null }>
}

export const useGlobalSearch = () => {
  const { t } = useI18n()
  const RESULT_LIMIT = GLOBAL_SEARCH_RESULT_LIMIT
  const MIN_QUERY_LENGTH = GLOBAL_SEARCH_MIN_QUERY_LENGTH

  const { notifyApiError } = useApiErrorNotifier()
  const { hasRole } = useRole()
  const dealsStore = useDealsStore()
  const companiesStore = useCompaniesStore()
  const contactsStore = useContactsStore()
  const leadsStore = useLeadsStore()
  const prospectsStore = useProspectsStore()
  const quotesStore = useQuotesStore()

  // Deals/Companies/Contacts/Leads aren't a primary destination for Operation
  // (same SALES_PIPELINE_ROLES exclusion as layouts/default.vue's nav); this
  // search bar is the one place that restriction was previously not mirrored,
  // so an Operation user could still jump straight into a Deal/Company/Contact
  // via search even though those links are hidden from their sidebar.
  const canSearchSalesPipeline = computed(() => hasRole(...SALES_PIPELINE_ROLES))
  // Prospects keeps its own gate (PROSPECT_ROLES). The two role lists are
  // currently set-equal (Marketing joined SALES_PIPELINE_ROLES on 2026-09-23),
  // but they're separate rules and may diverge again.
  const canSearchProspects = computed(() => hasRole(...PROSPECT_ROLES))

  const query = ref('')

  // Every group searches the server live as the rep types (useDebouncedSearch)
  // instead of filtering a preloaded-but-capped store cache: fetchAll() is
  // capped at 200 rows, newest-first, per entity (see stores/companies.ts's
  // fetchAll doc for the full explanation), so an older Deal/Company/Contact/
  // Lead/Prospect would otherwise never surface here at all, no matter how
  // exactly its name was typed. This also means the Leads group properly
  // matches by Company name again (GET /leads?search= joins to companies
  // server-side), which a purely client-side filter here never could reliably
  // do anyway.
  const shouldSearch = (term: string) => term.trim().length >= MIN_QUERY_LENGTH && canSearchSalesPipeline.value
  const shouldSearchProspects = (term: string) => term.trim().length >= MIN_QUERY_LENGTH && canSearchProspects.value

  const dealSearch = useDebouncedSearch(async (term: string) => {
    const { items } = await dealsStore.fetchList({ search: term, per_page: RESULT_LIMIT })
    return items
  }, { shouldSearch })

  const companySearch = useDebouncedSearch(async (term: string) => {
    const { items } = await companiesStore.fetchList({ search: term, per_page: RESULT_LIMIT })
    return items
  }, { shouldSearch })

  const contactSearch = useDebouncedSearch(async (term: string) => {
    const { items } = await contactsStore.fetchList({ search: term, per_page: RESULT_LIMIT })
    return items
  }, { shouldSearch })

  const leadSearch = useDebouncedSearch(async (term: string) => {
    const { items } = await leadsStore.fetchList({ search: term, per_page: RESULT_LIMIT })
    return items
  }, { shouldSearch })

  const prospectSearch = useDebouncedSearch(async (term: string) => {
    const { items } = await prospectsStore.fetchList({ search: term, per_page: RESULT_LIMIT })
    return items
  }, { shouldSearch: shouldSearchProspects })

  // Quotes by number / reference number (GET /quotes, salesPipelineRoles:
  // the same gate as Deals, so it shares shouldSearch).
  const quoteSearch = useDebouncedSearch(async (term: string) => {
    const { items } = await quotesStore.search({ search: term, per_page: RESULT_LIMIT })
    return items
  }, { shouldSearch })

  // One input drives every independent debounced search.
  watch(query, (value) => {
    quoteSearch.term.value = value
    dealSearch.term.value = value
    companySearch.term.value = value
    contactSearch.term.value = value
    leadSearch.term.value = value
    prospectSearch.term.value = value
  })

  // The Leads group's sublabel needs each visible lead's Company name:
  // companiesStore.items isn't broadly preloaded anymore, so ensure each
  // result's Company is actually loaded rather than silently showing "-" for
  // one that happens to be older/uncached.
  watch(leadSearch.results, (visibleLeads) => {
    for (const lead of visibleLeads) {
      if (lead.company_id && !companiesStore.items.some(c => c.id === lead.company_id)) {
        companiesStore.fetchOne(lead.company_id).catch(notifyApiError)
      }
    }
  })

  const resultGroups = computed<GlobalSearchResultGroup[]>(() => {
    // Not a per-role gate; each group's own search already stays empty unless
    // its own role check (canSearchSalesPipeline / canSearchProspects) passes,
    // via shouldSearch/shouldSearchProspects above. This only short-circuits
    // once the query itself is too short to search anything, regardless of role.
    if (query.value.trim().length < MIN_QUERY_LENGTH) return []

    return [
      {
        key: 'deals',
        label: t('crm.components.globalSearch.deals'),
        items: dealSearch.results.value.map(deal => ({ path: `/crm/deals/${deal.id}`, label: deal.title, sublabel: deal.stage })),
      },
      {
        key: 'companies',
        label: t('crm.components.globalSearch.companies'),
        items: companySearch.results.value.map(company => ({ path: `/crm/companies/${company.id}`, label: company.name, sublabel: company.industry })),
      },
      {
        key: 'contacts',
        label: t('crm.components.globalSearch.contacts'),
        items: contactSearch.results.value.map(contact => ({ path: `/crm/contacts/${contact.id}`, label: contact.name, sublabel: contact.role_title })),
      },
      {
        key: 'leads',
        label: t('crm.components.globalSearch.leads'),
        items: leadSearch.results.value.map(lead => ({ path: `/crm/leads/${lead.id}`, label: lead.name, sublabel: companiesStore.nameById(lead.company_id) })),
      },
      {
        key: 'prospects',
        label: t('crm.components.globalSearch.prospects'),
        items: prospectSearch.results.value.map(prospect => ({ path: `/crm/prospects/${prospect.id}`, label: prospect.name, sublabel: prospect.status })),
      },
      {
        key: 'quotes',
        label: t('crm.components.globalSearch.quotes'),
        items: quoteSearch.results.value.map(quote => ({
          path: `/crm/quotes/${quote.id}`,
          label: [quote.number || `#${quote.id}`, quote.reference_number].filter(Boolean).join(' · '),
          sublabel: quote.deal_title,
        })),
      },
    ]
  })

  const totalResults = computed(() => resultGroups.value.reduce((sum, group) => sum + group.items.length, 0))

  return { query, resultGroups, totalResults, MIN_QUERY_LENGTH }
}
