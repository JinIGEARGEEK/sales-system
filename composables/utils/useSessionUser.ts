// Who is signed in, read from GET /auth/me when the app starts. Every tab
// shares one token, so it is only ever dropped when the API itself refuses it
// (401, done by plugins/axios.ts). Any other failure (server restarting, no
// connection, the tab closing mid-request) says nothing about the token: keep
// it, retry briefly, then let app.vue show <ServerUnreachable>.
const RETRY_DELAYS_MS = [500, 1500]
// A request that hangs would otherwise leave the starting app blank.
const REQUEST_TIMEOUT_MS = 15_000

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export const useSessionUser = () => {
  const { $api } = useNuxtApp()
  const router = useRouter()
  const userStore = useUserStore()
  const { removeAccessToken } = useAuth()
  // True while a token exists but the API couldn't say whose it is.
  const unreachable = useState('session-unreachable', () => false)

  const fetchUser = async (): Promise<'ok' | 'expired' | 'unreachable'> => {
    try {
      // skipErrorRedirect: a hosting proxy answers 403/404 while the API is
      // down, which must not navigate or show the "not found" page.
      const response = await $api.get<ApiResponse<User>>('/auth/me', { skipErrorRedirect: true, timeout: REQUEST_TIMEOUT_MS })
      userStore.setUser(response.data.data)
      return 'ok'
    } catch (err) {
      return getApiErrorStatus(err) === 401 ? 'expired' : 'unreachable'
    }
  }

  // App start (plugins/hydrate-auth.client.ts).
  const load = async () => {
    let result = await fetchUser()
    for (const delay of RETRY_DELAYS_MS) {
      if (result !== 'unreachable') break
      await sleep(delay)
      result = await fetchUser()
    }
    unreachable.value = result === 'unreachable'
  }

  // The screen's Try again. The page only mounts once the route guard has run
  // again with the real user (a forced password change, for one).
  const retry = async () => {
    const { path, query, hash, fullPath } = router.currentRoute.value
    const result = await fetchUser()
    if (result === 'unreachable') return
    if (result === 'expired') {
      await router.push({ path: '/login', query: fullPath !== '/' ? { redirect: fullPath } : undefined })
    } else {
      await router.replace({ path, query, hash, force: true })
    }
    unreachable.value = false
  }

  const signInAgain = async () => {
    removeAccessToken()
    await router.push('/login')
    unreachable.value = false
  }

  return { unreachable, load, retry, signInAgain }
}
