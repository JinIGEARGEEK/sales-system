import { isAxiosError } from 'axios'
import { sentryTracesSampleRate } from '~/composables/utils/sentrySampling'

// Only what this plugin calls: destructuring the dynamic import is what lets
// the bundler tree-shake the rest of the SDK (replay, feedback, ...); a whole
// `import('@sentry/vue')` namespace would ship all of it.
type SentryApi = Pick<typeof import('@sentry/vue'), 'captureEvent'>

export default defineNuxtPlugin((nuxtApp) => {
  const { SENTRY_DSN, SENTRY_TRACES_SAMPLE_RATE, APP_ENV } = nuxtApp.$config.public

  // The SDK was ~110 KB (~40 KB gzip) of the entry chunk. It loads in its own
  // chunk, started right away but off the first render's critical path, and
  // not at all without a DSN (local dev, tests: the SDK would no-op anyway).
  const sentry: Promise<SentryApi | null> = SENTRY_DSN
    ? import('@sentry/vue').then(({ init, captureEvent }) => {
        init({
          app: nuxtApp.vueApp,
          dsn: SENTRY_DSN,
          tracesSampleRate: sentryTracesSampleRate(SENTRY_TRACES_SAMPLE_RATE, APP_ENV),
          environment: APP_ENV,
        })
        return { captureEvent }
      }).catch(() => null)
    : Promise.resolve(null)

  const sentryError = (message: string, error: unknown) => {
    void sentry.then((Sentry) => {
      if (!Sentry) return
      if (isAxiosError(error) && error.response) {
        if (error.response.status >= 500) {
          const errorMessage = `${error.response.status}: ${error.response.data?.message}`
          Sentry.captureEvent({ message: `${message}: ${errorMessage}`, level: 'error' })
        }
      } else {
        Sentry.captureEvent({ message: `${message}: ${error}`, level: 'error' })
      }
    })
  }

  return {
    provide: {
      sentryError,
    },
  }
})
