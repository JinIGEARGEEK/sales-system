// Share of page loads/navigations Sentry traces (plugins/sentry.ts).
// SENTRY_TRACES_SAMPLE_RATE overrides it (a number, clamped to 0..1);
// unset or not a number = 0.1 in production (APP_ENV=production), so a busy
// day doesn't burn the Sentry quota on traces, and 1.0 everywhere else.
export const SENTRY_PRODUCTION_TRACES_SAMPLE_RATE = 0.1

export const sentryTracesSampleRate = (raw: unknown, appEnv: unknown): number => {
  const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : ''
  const parsed = text === '' ? Number.NaN : Number(text)
  if (Number.isFinite(parsed)) return Math.min(1, Math.max(0, parsed))
  return appEnv === 'production' ? SENTRY_PRODUCTION_TRACES_SAMPLE_RATE : 1.0
}
