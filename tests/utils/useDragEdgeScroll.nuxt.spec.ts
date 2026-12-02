import { describe, expect, it } from 'vitest'
import { DRAG_EDGE_MAX_SPEED, dragEdgeSpeed } from '~/composables/utils/useDragEdgeScroll'

const BOARD = { left: 200, right: 1200 }

describe('dragEdgeSpeed', () => {
  it('does nothing away from the edges', () => {
    expect(dragEdgeSpeed(700, BOARD)).toBe(0)
    expect(dragEdgeSpeed(280, BOARD)).toBe(0)
  })

  it('scrolls left near the left edge, fastest at the edge', () => {
    expect(dragEdgeSpeed(200, BOARD)).toBe(-DRAG_EDGE_MAX_SPEED)
    expect(dragEdgeSpeed(240, BOARD)).toBe(-10)
  })

  it('scrolls right near the right edge, fastest at the edge', () => {
    expect(dragEdgeSpeed(1200, BOARD)).toBe(DRAG_EDGE_MAX_SPEED)
    expect(dragEdgeSpeed(1160, BOARD)).toBe(10)
  })

  it('ignores a pointer outside the board', () => {
    expect(dragEdgeSpeed(150, BOARD)).toBe(0)
    expect(dragEdgeSpeed(1250, BOARD)).toBe(0)
  })

  it('takes its own zone and speed', () => {
    expect(dragEdgeSpeed(210, BOARD, { zone: 20, max: 8 })).toBe(-4)
  })
})
