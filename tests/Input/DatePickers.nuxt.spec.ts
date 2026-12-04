import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import DatePicker from '~/components/Input/DatePicker.vue'
import DateRangePicker from '~/components/Input/DateRangePicker.vue'

// The popover trigger around each picker's input passes type="button" down
// to it, and a button-type input never draws its placeholder (Activity Log's
// "Date Range" box showed empty). Each picker pins type="text".
describe('date picker inputs', () => {
  const props = { name: 'when', placeholder: 'Pick a date' }

  it('InputDatePicker stays a text input so its placeholder shows', async () => {
    const input = (await mountSuspended(DatePicker, { props })).get('input')
    expect(input.attributes('type')).toBe('text')
    expect(input.attributes('placeholder')).toBe('Pick a date')
  })

  it('InputDateRangePicker stays a text input so its placeholder shows', async () => {
    const input = (await mountSuspended(DateRangePicker, { props })).get('input')
    expect(input.attributes('type')).toBe('text')
    expect(input.attributes('placeholder')).toBe('Pick a date')
  })
})
