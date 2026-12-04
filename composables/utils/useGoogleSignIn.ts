/**
 * "Sign in with Google" (Google Identity Services). The browser gets an ID
 * token from Google; POST /auth/google verifies it and signs in the existing
 * user with that email (never creates one). GET /auth/google/config says
 * whether it's switched on and gives the OAuth client ID, so the ID lives
 * only in the API's GOOGLE_CLIENT_ID.
 */

export interface GoogleSignInConfig {
  enabled: boolean
  client_id: string
  hosted_domain: string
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

/** GET /auth/google/config; "off" when the API doesn't answer (older API, offline). */
export const fetchGoogleSignInConfig = async (): Promise<GoogleSignInConfig> => {
  const off = { enabled: false, client_id: '', hosted_domain: '' }
  try {
    const { data } = await useNuxtApp().$api.get<{ data?: Partial<GoogleSignInConfig> }>('/auth/google/config', { skipErrorRedirect: true })
    const cfg = data?.data
    return cfg?.enabled === true && cfg.client_id ? { enabled: true, client_id: cfg.client_id, hosted_domain: cfg.hosted_domain ?? '' } : off
  } catch {
    return off
  }
}
