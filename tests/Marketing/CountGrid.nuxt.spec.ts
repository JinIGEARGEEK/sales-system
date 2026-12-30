import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CountGrid from '~/components/Marketing/CountGrid.vue'

type Counts = Record<string, { views?: number, likes?: number }>

const mount = async (start: Counts = {}) => {
  let counts = start
  const wrapper = await mountSuspended(CountGrid as never, {
    props: {
      'modelValue': start,
      'rows': [{ key: 'a', label: 'First' }, { key: 'b', label: 'Second' }],
      'fields': ['views', 'likes'],
      'rowsLabel': 'Post',
      'onUpdate:modelValue': (value: Counts) => {
        counts = value
        return wrapper.setProps({ modelValue: value } as never)
      },
    },
  } as never)
  const box = (cell: string) => wrapper.find<HTMLInputElement>(`input[data-cy="count-${cell}"]`)
  // Whether the sheet took the paste over from the box.
  const paste = async (cell: string, text: string) => {
    const event = new Event('paste', { bubbles: true, cancelable: true })
    Object.assign(event, { clipboardData: { getData: () => text } })
    box(cell).element.dispatchEvent(event)
    await nextTick()
    return event.defaultPrevented
  }
  return { counts: () => counts, box, paste }
}

describe('MarketingCountGrid', () => {
  it('spreads copied cells from the box they are pasted into, past no edge', async () => {
    const { counts, box, paste } = await mount({ b: { likes: 7 } })
    expect(await paste('a-views', '1,200\t45\t9\n300\n5')).toBe(true)
    expect(counts()).toEqual({ a: { views: 1200, likes: 45 }, b: { views: 300, likes: 7 } })
    expect(box('a-views').element.value).toBe('1,200')
    expect(await paste('b-likes', '8\t8')).toBe(true)
    expect(counts().b).toEqual({ views: 300, likes: 8 })
  })

  it('leaves one plain number to the box, and names each box by its row', async () => {
    const { counts, box, paste } = await mount()
    expect(await paste('a-views', '1200')).toBe(false)
    expect(counts()).toEqual({})
    expect(box('b-likes').attributes('aria-label')).toMatch(/, Second$/)
  })
})
