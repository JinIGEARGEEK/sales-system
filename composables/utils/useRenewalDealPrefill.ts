import { useI18n } from 'vue-i18n'

// "Create renewal deal" on a Company's Products tab opens the Deal create
// page with ?company_id=&renew_product=<customer product id>; this works out
// what that Deal starts with: the product, its price, the renewal date, and
// the owner and contact of the deal that sold it.
export interface RenewalDealPrefill {
  title: string
  value: number
  business_unit: BusinessUnit
  business_unit_item: string
  // 'YYYY-MM-DD', or '' when the renewal date is missing or already passed:
  // a close date in the past would raise its own alert.
  expected_close_date: string
  assigned_to: string
  contact_id: string
}

export const renewalDealPrefill = (
  record: Pick<CustomerProduct, 'price' | 'renewal_date' | 'product'>,
  sourceDeal: Pick<Deal, 'assigned_to' | 'contact_id'> | null,
  title: string,
  today: Date = new Date(),
): RenewalDealPrefill => ({
  title,
  value: record.price ?? record.product.price ?? 0,
  business_unit: 'Product',
  business_unit_item: record.product.name,
  expected_close_date: record.renewal_date && daysUntilDateOnly(record.renewal_date, today) >= 0 ? record.renewal_date : '',
  assigned_to: sourceDeal?.assigned_to ? String(sourceDeal.assigned_to) : '',
  contact_id: sourceDeal?.contact_id ? String(sourceDeal.contact_id) : '',
})

export const useRenewalDealPrefill = () => {
  const { t } = useI18n()
  const customerProductsStore = useCustomerProductsStore()
  const dealsStore = useDealsStore()

  // null when the record isn't one of that Company's products any more. The
  // deal that sold it may be deleted or out of reach: then there's just no
  // owner or contact to carry over.
  const load = async (companyId: number, customerProductId: number): Promise<RenewalDealPrefill | null> => {
    const record = (await customerProductsStore.fetchForCompany(companyId)).find(r => r.id === customerProductId)
    if (!record) return null
    const sourceDeal = record.source_deal_id
      ? dealsStore.items.find(d => d.id === record.source_deal_id) ?? await dealsStore.fetchOne(record.source_deal_id).catch(() => null)
      : null
    return renewalDealPrefill(record, sourceDeal, t('crm.deals.create.renewalTitle', { product: record.product.name }))
  }

  return { load }
}
