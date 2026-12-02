import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, ref, nextTick } from 'vue'
import { Form } from 'vee-validate'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CustomFieldInputs from '~/components/Crm/CustomFieldInputs.vue'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

const def = (id: number, over: Partial<CustomFieldDefinition> = {}): CustomFieldDefinition => ({
  id,
  entity: 'deal',
  key: `field_${id}`,
  label: `Field ${id}`,
  type: 'text',
  options: null,
  required: false,
  sort_order: id,
  is_active: true,
  created_at: new Date('2026-12-01T00:00:00Z'),
  ...over,
})

const DEFS = [
  def(1, { key: 'budget_code', label: 'Budget code', required: true }),
  def(2, { key: 'notes_long', label: 'Long notes', type: 'long_text' }),
  def(3, { key: 'seats', label: 'Seats', type: 'number' }),
  def(4, { key: 'go_live', label: 'Go-live', type: 'date' }),
  def(5, { key: 'tier', label: 'Tier', type: 'select', options: ['Gold', 'Silver'] }),
  def(6, { key: 'nda', label: 'NDA signed', type: 'checkbox' }),
  def(7, { key: 'old_code', label: 'Old code', is_active: false }),
  def(8, { key: 'company_only', entity: 'company' }),
]

// Mounted inside a real vee-validate <Form>, like on a page; exposes the
// Form so a test can set errors the way useApiFieldErrors does.
const mountInForm = async (initial: CustomFieldFormValues, stored: CustomFieldValues | null = null) => {
  const values = ref<CustomFieldFormValues>(initial)
  const formRef = ref<InstanceType<typeof Form> | null>(null)
  const Host = defineComponent({
    setup: () => () => h(Form, { ref: formRef }, () => h('div', { class: 'grid' }, [
      h(CustomFieldInputs, {
        'entity': 'deal',
        'modelValue': values.value,
        'stored': stored,
        'onUpdate:modelValue': (v: CustomFieldFormValues) => { values.value = v },
      }),
    ])),
  })
  const wrapper = await mountSuspended(Host)
  return { wrapper, values, formRef }
}

describe('CrmCustomFieldInputs', () => {
  beforeEach(() => {
    const store = useCustomFieldsStore()
    store.$reset()
    store.items = DEFS
    store.loaded = true
  })
  afterEach(() => vi.restoreAllMocks())

  it('renders one input per active definition of the entity, in sort order', async () => {
    const { wrapper } = await mountInForm({})
    const cys = wrapper.findAll('[data-cy^="custom-field-"]').map(el => el.attributes('data-cy'))
    for (const key of ['budget_code', 'notes_long', 'seats', 'go_live', 'tier', 'nda']) {
      expect(cys).toContain(`custom-field-${key}`)
    }
    expect(cys).not.toContain('custom-field-old_code')
    expect(cys).not.toContain('custom-field-company_only')
    expect(wrapper.text()).toContain('Budget code')
    expect(wrapper.text().indexOf('Budget code')).toBeLessThan(wrapper.text().indexOf('NDA signed'))
    // A required definition gets the required marker.
    expect(wrapper.html()).toMatch(/Budget code[\s\S]*?\*/)
  })

  it('emits the whole values object with the typed text', async () => {
    const { wrapper, values } = await mountInForm({ seats: '3' })
    const input = wrapper.find('[data-cy="custom-field-budget_code"] input, input[data-cy="custom-field-budget_code"]')
    await input.setValue('BC-9')
    expect(values.value).toEqual({ seats: '3', budget_code: 'BC-9' })
  })

  it('shows a stored value of a retired definition read-only and never as an input', async () => {
    const { wrapper } = await mountInForm({}, { old_code: 'LEGACY-1', budget_code: 'BC' })
    const retired = wrapper.find('[data-cy="custom-fields-retired"]')
    expect(retired.exists()).toBe(true)
    expect(retired.text()).toContain('Old code')
    expect(retired.text()).toContain('LEGACY-1')
  })

  it('a 422 on custom_fields.<key> lands under that input', async () => {
    const { wrapper, formRef } = await mountInForm({})
    formRef.value!.setErrors({ 'custom_fields.tier': 'Pick one of the listed options.' })
    await nextTick()
    await nextTick()
    expect(wrapper.text()).toContain('Pick one of the listed options.')
  })

  it('renders nothing when the entity has no definitions', async () => {
    useCustomFieldsStore().items = []
    const { wrapper } = await mountInForm({})
    expect(wrapper.find('[data-cy="custom-fields-deal"]').exists()).toBe(false)
  })
})
