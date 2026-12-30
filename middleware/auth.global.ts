const PUBLIC_URL = [
  '/login',
]

const CHANGE_PASSWORD_URL = '/change-password'

// Whether this is the first page of the visit (the app just loaded).
let opening = true

export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated } = useAuth()
  const userStore = useUserStore()

  const authenticated = isAuthenticated()
  const isPublicPage = PUBLIC_URL.includes(to.path)

  if (!authenticated && !isPublicPage) {
    return navigateTo('/login')
  }

  // The app started but the API couldn't say who this is: app.vue shows
  // <ServerUnreachable>, and its retry runs this guard again with the user.
  if (authenticated && !userStore.id && useSessionUser().unreachable.value) {
    return
  }

  if (authenticated && isPublicPage) {
    return navigateTo(startPathFor(userStore.effectiveRole))
  }

  // Server-side already blocks every other endpoint until the password is
  // changed (RequirePasswordChanged); this mirrors that so the user lands on
  // the change-password screen instead of a broken page full of 403s.
  if (authenticated && userStore.must_change_password && to.path !== CHANGE_PASSWORD_URL) {
    return navigateTo(CHANGE_PASSWORD_URL)
  }

  if (authenticated && !userStore.must_change_password && to.path === CHANGE_PASSWORD_URL) {
    return navigateTo(startPathFor(userStore.effectiveRole))
  }

  // Marketing opening the app at its bare address starts on its overview.
  // Only then: `/` stays the Sales dashboard for whoever goes to it.
  const isOpening = opening
  opening = false
  if (authenticated && isOpening && to.fullPath === '/') {
    const start = openingPathFor(userStore.effectiveRole)
    if (start !== '/') return navigateTo(start, { replace: true })
  }
})
