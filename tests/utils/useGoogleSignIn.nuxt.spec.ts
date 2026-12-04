import { describe, it, expect, vi, afterEach } from 'vitest'

// Spy on the real $api (see useLogActivity's spec for why not mockNuxtImport).
const mockGet = () => vi.spyOn(useNuxtApp().$api, 'get')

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

  it('a failed request never hides the password form', async () => {
    mockGet().mockRejectedValue(new Error('offline'))
    expect(await fetchGoogleSignInConfig()).toEqual({ enabled: false, client_id: '', hosted_domain: '', password_login_enabled: true })
  })
})
