import { describe, it, expect } from 'vitest'
import { sentryTracesSampleRate, SENTRY_PRODUCTION_TRACES_SAMPLE_RATE } from '~/composables/utils/sentrySampling'

describe('sentryTracesSampleRate', () => {
  it('samples 10% in production and everything elsewhere when unset', () => {
    expect(SENTRY_PRODUCTION_TRACES_SAMPLE_RATE).toBe(0.1)
    expect(sentryTracesSampleRate('', 'production')).toBe(0.1)
    expect(sentryTracesSampleRate(undefined, 'production')).toBe(0.1)
    expect(sentryTracesSampleRate('', 'staging')).toBe(1)
    expect(sentryTracesSampleRate(undefined, 'development')).toBe(1)
  })

  it('uses a configured rate, string or number', () => {
    expect(sentryTracesSampleRate('0.25', 'production')).toBe(0.25)
    expect(sentryTracesSampleRate(' 0.5 ', 'development')).toBe(0.5)
    expect(sentryTracesSampleRate(0, 'development')).toBe(0)
    expect(sentryTracesSampleRate('0', 'production')).toBe(0)
  })

  it('clamps an out-of-range rate to 0..1', () => {
    expect(sentryTracesSampleRate('5', 'production')).toBe(1)
    expect(sentryTracesSampleRate('-1', 'development')).toBe(0)
  })

  it('falls back to the environment default for a value that is not a number', () => {
    expect(sentryTracesSampleRate('abc', 'production')).toBe(0.1)
    expect(sentryTracesSampleRate('NaN', 'staging')).toBe(1)
    expect(sentryTracesSampleRate('Infinity', 'staging')).toBe(1)
    expect(sentryTracesSampleRate(null, 'production')).toBe(0.1)
  })
})
