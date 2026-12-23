import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { AxiosError } from 'axios'
import type { InternalAxiosRequestConfig } from 'axios'

const USER = { id: 5, first_name: 'Jordan', last_name: 'Lee', role: 'Sales Rep', must_change_password: false }

const failWith = (status?: number) => {
  const config = {} as InternalAxiosRequestConfig
  return new AxiosError('failed', 'ERR', config, null, status ? { status, statusText: '', headers: {}, config, data: {} } : undefined)
}

describe('useSessionUser', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.setItem('access_token', 'token')
    useUserStore().$reset()
    useSessionUser().unreachable.value = false
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.removeItem('access_token')
    useSessionUser().unreachable.value = false
  })

  const load = async () => {
    const { load, unreachable } = useSessionUser()
    const done = load()
    await vi.runAllTimersAsync()
    await done
    return unreachable.value
  }

  it.each([[503], [404], [403], [undefined]])('keeps the token and reports unreachable after three tries (status %s)', async (status) => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockRejectedValue(failWith(status))
    expect(await load()).toBe(true)
    expect(get).toHaveBeenCalledTimes(3)
    expect(localStorage.getItem('access_token')).toBe('token')
  })

  it('recovers when a retry answers', async () => {
    vi.spyOn(useNuxtApp().$api, 'get').mockRejectedValueOnce(failWith(503)).mockResolvedValue({ data: { data: USER } })
    expect(await load()).toBe(false)
    expect(useUserStore().id).toBe(5)
  })

  it('does not retry a refused token', async () => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockRejectedValue(failWith(401))
    expect(await load()).toBe(false)
    expect(get).toHaveBeenCalledTimes(1)
  })
})
