import { describe, it, expect, vi, afterEach } from 'vitest'

// Spy on the real $api (see useLogActivity's spec for why not mockNuxtImport).
const mockGet = () => vi.spyOn(useNuxtApp().$api, 'get')
// No real waiting between attempts.
const FAST = { timeoutMs: 5, retryDelaysMs: [0, 0] }

describe('fetchGoogleSignInConfig', () => {
  afterEach(() => vi.restoreAllMocks())

  it('passes through password_login_enabled: false (Google-only API)', async () => {
    mockGet().mockResolvedValue({ data: { data: { enabled: true, client_id: 'cid', hosted_domain: 'igeargeek.com', password_login_enabled: false } } })
    expect(await fetchGoogleSignInConfig()).toEqual({ enabled: true, client_id: 'cid', hosted_domain: 'igeargeek.com', password_login_enabled: false })
  })

  it('keeps password sign-in off even when Google is off', async () => {
    mockGet().mockResolvedValue({ data: { data: { enabled: false, client_id: '', hosted_domain: '', password_login_enabled: false } } })
    expect(await fetchGoogleSignInConfig()).toMatchObject({ enabled: false, password_login_enabled: false })
  })

  it('an older API without the field keeps password sign-in on', async () => {
    mockGet().mockResolvedValue({ data: { data: { enabled: true, client_id: 'cid', hosted_domain: '' } } })
    expect(await fetchGoogleSignInConfig()).toMatchObject({ enabled: true, password_login_enabled: true })
  })

  it('an older API without the route (404) means Google off, password on', async () => {
    mockGet().mockRejectedValue({ response: { status: 404 } })
    expect(await fetchGoogleSignInConfig(FAST)).toEqual({ enabled: false, client_id: '', hosted_domain: '', password_login_enabled: true })
  })

  it('retries when the API does not answer, with a per-request timeout', async () => {
    const get = mockGet()
      .mockRejectedValueOnce(new Error('timeout of 8000ms exceeded'))
      .mockRejectedValueOnce({ response: { status: 502 } })
      .mockResolvedValue({ data: { data: { enabled: true, client_id: 'cid', hosted_domain: '', password_login_enabled: false } } })
    expect(await fetchGoogleSignInConfig(FAST)).toMatchObject({ enabled: true, client_id: 'cid' })
    expect(get).toHaveBeenCalledTimes(3)
    expect(get.mock.calls[0]![1]).toMatchObject({ timeout: 5 })
  })

  it('throws when no attempt gets an answer, instead of guessing a password form', async () => {
    const get = mockGet().mockRejectedValue(new Error('Network Error'))
    await expect(fetchGoogleSignInConfig(FAST)).rejects.toBeInstanceOf(SignInConfigUnreachableError)
    expect(get).toHaveBeenCalledTimes(3)
  })
})

describe('useSignInConfig', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    useState('sign-in-config').value = null
    useState('sign-in-config-unreachable').value = false
  })

  it('marks the API unreachable, then loads on retry', async () => {
    vi.useFakeTimers()
    const get = mockGet().mockRejectedValue(new Error('Network Error'))
    const { config, unreachable, load, retry, passwordLoginEnabled } = useSignInConfig()
    const first = load()
    await vi.runAllTimersAsync()
    expect(await first).toBeNull()
    expect(unreachable.value).toBe(true)
    expect(config.value).toBeNull()
    expect(passwordLoginEnabled.value).toBe(true)

    get.mockResolvedValue({ data: { data: { enabled: true, client_id: 'cid', hosted_domain: '', password_login_enabled: false } } })
    const second = retry()
    await vi.runAllTimersAsync()
    expect(await second).toMatchObject({ enabled: true })
    expect(unreachable.value).toBe(false)
    expect(passwordLoginEnabled.value).toBe(false)
    vi.useRealTimers()
  })
})
