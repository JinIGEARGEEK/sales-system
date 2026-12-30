import { describe, it, expect } from 'vitest'

const product = { id: 2, name: 'CRM Pro', category: '', description: '', price: 900, is_active: true } as Product
const today = new Date(2026, 11, 30)

describe('renewalDealPrefill', () => {
  it('starts from the product, its price, the renewal date and the original deal', () => {
    expect(renewalDealPrefill({ product, price: 1200, renewal_date: '2027-01-31' }, { assigned_to: 4, contact_id: 9 }, 'Renewal: CRM Pro', today)).toEqual({
      title: 'Renewal: CRM Pro',
      value: 1200,
      business_unit: 'Product',
      business_unit_item: 'CRM Pro',
      expected_close_date: '2027-01-31',
      assigned_to: '4',
      contact_id: '9',
    })
  })

  it('uses the catalog price when the customer has none, and no owner or contact without a deal', () => {
    const prefill = renewalDealPrefill({ product, price: null, renewal_date: null }, null, 'x', today)
    expect(prefill).toMatchObject({ value: 900, expected_close_date: '', assigned_to: '', contact_id: '' })
  })

  it('leaves the close date empty once the renewal date has passed', () => {
    expect(renewalDealPrefill({ product, price: 1, renewal_date: '2026-12-01' }, null, 'x', today).expected_close_date).toBe('')
    expect(renewalDealPrefill({ product, price: 1, renewal_date: '2026-12-30' }, null, 'x', today).expected_close_date).toBe('2026-12-30')
  })
})
