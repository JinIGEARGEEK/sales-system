/**
 * "Sign in with Google" (Google Identity Services). The browser gets an ID
 * token from Google; POST /auth/google verifies it and signs in the existing
 * user with that email (never creates one). GET /auth/google/config says
 * whether it's switched on and gives the OAuth client ID, so the ID lives
 * only in the API's GOOGLE_CLIENT_ID. The same response says whether email +
 * password sign-in is on (PASSWORD_LOGIN_ENABLED, off in production).
 */

export interface GoogleSignInConfig {
  enabled: boolean
  client_id: string
  hosted_domain: string
  /** False when the API only accepts Google: no password form, no password fields. */
  password_login_enabled: boolean
}

// The slice of the GIS library this app uses.
interface GoogleIdentity {
  initialize: (options: {
    client_id: string
    callback: (response: { credential: string }) => void
    ux_mode?: 'popup' | 'redirect'
    auto_select?: boolean
    itp_support?: boolean
    hd?: string
  }) => void
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleIdentity } }
  }
}

export const GOOGLE_IDENTITY_SCRIPT = 'https://accounts.google.com/gsi/client'

let loading: Promise<GoogleIdentity> | undefined

/** Loads Google's script once per page; rejects if it can't be reached. */
export const loadGoogleIdentity = (): Promise<GoogleIdentity> => {
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const ready = () => {
      const id = window.google?.accounts?.id
      if (id) resolve(id)
      else reject(new Error('Google Identity Services did not load'))
    }
    if (window.google?.accounts?.id) return ready()
    const script = document.createElement('script')
    script.src = GOOGLE_IDENTITY_SCRIPT
    script.async = true
    script.onload = ready
    script.onerror = () => reject(new Error('Google Identity Services did not load'))
    document.head.appendChild(script)
  }).catch((err) => {
    loading = undefined // let a later visit try again
    throw err
  })
  return loading
}

/** How long one GET /auth/google/config may take before it's retried. */
export const SIGN_IN_CONFIG_TIMEOUT_MS = 8000
/** Waits before the 2nd and 3rd attempt. */
export const SIGN_IN_CONFIG_RETRY_DELAYS_MS = [1000, 3000]

/** The API couldn't be reached for the sign-in config (offline, timed out, 5xx). */
export class SignInConfigUnreachableError extends Error {
  constructor (cause?: unknown) {
    super('Sign-in config unreachable', { cause })
    this.name = 'SignInConfigUnreachableError'
  }
}

const OFF: GoogleSignInConfig = { enabled: false, client_id: '', hosted_domain: '', password_login_enabled: true }

/** An HTTP status the API really answered with (4xx), as opposed to no answer or a server error. */
const answeredStatus = (err: unknown): number | undefined => {
  const status = (err as { response?: { status?: number } })?.response?.status
  return status !== undefined && status >= 400 && status < 500 ? status : undefined
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * GET /auth/google/config, each attempt bounded by `timeoutMs` and retried
 * after `retryDelaysMs` when the API doesn't answer (offline, timeout, 5xx).
 * A real 4xx (an older API without the route) means Google is off and
 * password sign-in on. When no attempt gets an answer, throws
 * SignInConfigUnreachableError: guessing "Google off, password on" there
 * hid the Google button and, on a Google-only API, offered a password form
 * that can't work.
 */
export const fetchGoogleSignInConfig = async (
  { timeoutMs = SIGN_IN_CONFIG_TIMEOUT_MS, retryDelaysMs = SIGN_IN_CONFIG_RETRY_DELAYS_MS } = {},
): Promise<GoogleSignInConfig> => {
  let lastError: unknown
  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
    if (attempt > 0) await wait(retryDelaysMs[attempt - 1]!)
    try {
      const { data } = await useNuxtApp().$api.get<{ data?: Partial<GoogleSignInConfig> }>('/auth/google/config', { skipErrorRedirect: true, timeout: timeoutMs })
      const cfg = data?.data
      const password_login_enabled = cfg?.password_login_enabled !== false
      return cfg?.enabled === true && cfg.client_id
        ? { enabled: true, client_id: cfg.client_id, hosted_domain: cfg.hosted_domain ?? '', password_login_enabled }
        : { ...OFF, password_login_enabled }
    } catch (err) {
      if (answeredStatus(err) !== undefined) return OFF
      lastError = err
    }
  }
  throw new SignInConfigUnreachableError(lastError)
}

let configRequest: Promise<GoogleSignInConfig> | undefined

/**
 * The sign-in config, fetched once per page load and shared by the login
 * page, the sidebar, the Users form and the change-password page.
 * `passwordLoginEnabled` is true until it has loaded. When the API can't be
 * reached, `config` stays null and `unreachable` is true until `retry()`
 * (or a later `load()`) gets an answer.
 */
export const useSignInConfig = () => {
  const config = useState<GoogleSignInConfig | null>('sign-in-config', () => null)
  const unreachable = useState<boolean>('sign-in-config-unreachable', () => false)
  const load = async (): Promise<GoogleSignInConfig | null> => {
    if (config.value) return config.value
    configRequest ??= fetchGoogleSignInConfig()
    try {
      config.value = await configRequest
      unreachable.value = false
    } catch {
      configRequest = undefined // let the next load() try again
      unreachable.value = true
    }
    return config.value
  }
  const retry = () => {
    unreachable.value = false
    return load()
  }
  const passwordLoginEnabled = computed(() => config.value?.password_login_enabled ?? true)
  return { config, unreachable, load, retry, passwordLoginEnabled }
}
