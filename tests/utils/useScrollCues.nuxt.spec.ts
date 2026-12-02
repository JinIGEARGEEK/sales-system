import { describe, expect, it } from 'vitest'
import { scrollEdges } from '~/composables/utils/useScrollCues'

describe('scrollEdges', () => {
  it('reports nothing to scroll when the content fits', () => {
    expect(scrollEdges({ scrollLeft: 0, clientWidth: 1000, scrollWidth: 1000 })).toEqual({ left: false, right: false })
  })

  it('reports only the right edge at the start of a wider board', () => {
    expect(scrollEdges({ scrollLeft: 0, clientWidth: 1000, scrollWidth: 1600 })).toEqual({ left: false, right: true })
  })

  it('reports both edges mid-scroll', () => {
    expect(scrollEdges({ scrollLeft: 300, clientWidth: 1000, scrollWidth: 1600 })).toEqual({ left: true, right: true })
  })

  it('reports only the left edge at the end, allowing 1px of sub-pixel slack', () => {
    expect(scrollEdges({ scrollLeft: 599.5, clientWidth: 1000, scrollWidth: 1600 })).toEqual({ left: true, right: false })
    expect(scrollEdges({ scrollLeft: 0.5, clientWidth: 1000, scrollWidth: 1600 }).left).toBe(false)
  })
})
