/**
 * On app init, rehydrates the user store from the backend when a valid access
 * token already exists in localStorage (e.g. after a page refresh); without
 * this, the JWT survives but the store (name/role shown in the UI) is empty
 * until the next login. A failure keeps the token unless the API refused it
 * (see useSessionUser).
 */
import { MOCK_DEV_TOKEN, MOCK_DEV_USER } from '~/constants/mockData'

export default defineNuxtPlugin(async () => {
  const { isAuthenticated, getAccessToken } = useAuth()

  if (!isAuthenticated()) {
    return
  }

  // Dev-only mock session: rehydrate locally instead of calling the backend.
  if (import.meta.dev && getAccessToken() === MOCK_DEV_TOKEN) {
    useUserStore().setUser(MOCK_DEV_USER)
    return
  }

  await useSessionUser().load()
})
