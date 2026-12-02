import { describe, expect, it } from 'vitest'
import { LANE_HEIGHT_MAX, LANE_HEIGHT_MIN, fitLaneHeight } from '~/composables/utils/useLaneHeight'

describe('fitLaneHeight', () => {
  it('fills the room below the lanes down to the viewport edge', () => {
    // 900px viewport, lanes start 300px down, 28px of padding below them.
    expect(fitLaneHeight(300, 900)).toBe(572)
  })

  it('stops at 575px on a tall screen', () => {
    expect(fitLaneHeight(250, 1440)).toBe(LANE_HEIGHT_MAX)
  })

  it('never drops below 360px on a short screen (the page scrolls instead)', () => {
    expect(fitLaneHeight(300, 600)).toBe(LANE_HEIGHT_MIN)
  })

  it('takes its own bottom gap and bounds', () => {
    expect(fitLaneHeight(200, 700, { bottomGap: 40 })).toBe(460)
    expect(fitLaneHeight(0, 2000, { max: 800 })).toBe(800)
    expect(fitLaneHeight(500, 600, { min: 120 })).toBe(120)
  })
})
