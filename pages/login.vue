<template>
  <AuthCard title="CRM System" card-class="-translate-y-21">
    <template #background>
      <!-- The card floats inside a turning particle orb with a Saturn-like
           ring, centred on the page: a little below the card, which sits
           84px up (-translate-y-21). -->
      <AuthParticleOrb />
    </template>

    <!-- Shown once the API has said whether password sign-in is on, so a
         Google-only deployment doesn't flash the form first. -->
    <Form v-if="showPasswordForm" class="relative z-10 flex flex-col gap-3" data-cy="password-login" @submit="onSubmit">
      <InputText
        v-model="state.email"
        :label="t('global.auth.emailLabel')"
        :placeholder="t('global.auth.emailPlaceholder')"
        name="email"
        rules="required"
      />
      <InputPassword
        v-model="state.password"
        :label="t('global.auth.passwordLabel')"
        :placeholder="t('global.auth.passwordPlaceholder')"
        name="password"
        rules="required"
      />

      <button
        type="submit"
        :disabled="loading"
        class="mt-2 w-full rounded-lg bg-[#1d2c66] py-2.5 text-sm font-medium text-white transition hover:bg-[#28398a] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {{ loading ? t('global.loading') : t('global.auth.signIn') }}
      </button>
    </Form>

    <AuthGoogleSignInButton :class="showPasswordForm ? 'mt-4' : ''" :busy="loading" @config="googleDomain = $event.hosted_domain" @credential="onGoogleCredential" />
    <p v-if="noSignIn" class="relative z-10 text-center text-sm text-white/80" data-cy="sign-in-unavailable">
      {{ t('global.auth.signInUnavailable') }}
    </p>
    <!-- Until the API says how to sign in: a spinner, or (when it can't be
         reached after retries) a message and a Retry button rather than an
         empty card. -->
    <div v-if="signInConfigLoading" class="relative z-10 flex justify-center py-2 text-white/80" data-cy="sign-in-loading">
      <UIcon name="material-symbols:progress-activity" class="size-6 animate-spin" />
    </div>
    <div v-else-if="signInConfigUnreachable" class="relative z-10 flex flex-col items-center gap-3 text-center text-sm text-white/80" data-cy="sign-in-unreachable">
      {{ t('global.auth.serverUnreachable') }}
      <button
        type="button"
        class="rounded-lg border border-white/30 px-4 py-2 text-white transition hover:bg-white/10"
        data-cy="sign-in-retry"
        @click="retrySignInConfig()"
      >
        {{ t('global.retry') }}
      </button>
    </div>
    <a
      href="https://www.igeargeek.com"
      target="_blank"
      rel="noopener"
      class="relative z-10 mt-6 ml-auto flex w-fit items-center gap-2 text-xs text-white/70 transition-colors hover:text-white"
      data-cy="powered-by"
    >
      {{ t('global.auth.poweredBy') }}
      <img src="/images/igeargeek-logo.png" alt="I GEAR GEEK" class="h-5 w-auto rounded-sm" draggable="false">
    </a>
  </AuthCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MOCK_DEV_CREDENTIALS, MOCK_DEV_TOKEN, MOCK_DEV_USER } from '~/constants/mockData'

definePageMeta({
  layout: 'blank',
})

const { t } = useI18n()

useHead({ title: t('global.auth.signIn') })

const { setAccessToken } = useAuth()
const { success, error } = useNotify()
const userStore = useUserStore()
type LoginResponse = { access_token: string, user: User }
const { post } = useMutateApi<LoginResponse, { email: string, password: string }>('/auth/login')
const { post: postGoogle } = useMutateApi<LoginResponse, { credential: string }>('/auth/google')

// Session-expiry redirects (plugins/axios.ts) land here with `?redirect=` so
// the user goes back to what they were doing instead of their start page. Only
// accept a same-origin relative path (starts with a single '/') to rule out
// an open-redirect via a crafted `?redirect=` query value.
const route = useRoute()
const redirectTarget = computed(() => {
  const target = route.query.redirect
  return typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') ? target : startPathFor(userStore.effectiveRole)
})

// Password sign-in is off in production: Google only.
const { config: signInConfig, unreachable: signInConfigUnreachable, load: loadSignInConfig, retry: retrySignInConfig, passwordLoginEnabled } = useSignInConfig()
onMounted(loadSignInConfig)
const signInConfigLoading = computed(() => signInConfig.value === null && !signInConfigUnreachable.value)
const showPasswordForm = computed(() => signInConfig.value !== null && passwordLoginEnabled.value)
const noSignIn = computed(() => signInConfig.value !== null && !signInConfig.value.enabled && !passwordLoginEnabled.value)

const state = reactive({
  email: '',
  password: '',
})

// Guarded so the <Form @submit> (fires on Enter-key) and the submit
// button's click can never both trigger an in-flight login request.
const { loading, guard } = useSubmitGuard()
const onSubmit = guard(async () => {
  try {
    // Dev-only mock login so the app is usable without a running backend.
    if (import.meta.dev && state.email === MOCK_DEV_CREDENTIALS.email && state.password === MOCK_DEV_CREDENTIALS.password) {
      setAccessToken(MOCK_DEV_TOKEN)
      userStore.setUser(MOCK_DEV_USER)
      success(t('global.auth.loginSuccess'))
      await navigateTo(redirectTarget.value)
      return
    }

    const response = await post({ email: state.email, password: state.password })
    await startSession(response.data)
  } catch (err) {
    // A page loaded before password sign-in was turned off: say so and
    // leave only Google.
    if (getApiErrorCode(err) === 'PASSWORD_LOGIN_DISABLED') {
      if (signInConfig.value) signInConfig.value = { ...signInConfig.value, password_login_enabled: false }
      error(t('global.auth.passwordLoginDisabled'))
      return
    }
    error(t('global.auth.loginFailed'))
  }
})

const startSession = async (data: LoginResponse) => {
  setAccessToken(data.access_token)
  userStore.setUser(data.user)
  success(t('global.auth.loginSuccess'))
  await navigateTo(redirectTarget.value)
}

// Sign in with Google: the API matches the Google account's email to an
// existing user (it never creates one); say which rule refused it.
const googleDomain = ref('')
const onGoogleCredential = guard(async (credential: string) => {
  try {
    const response = await postGoogle({ credential })
    await startSession(response.data)
  } catch (err) {
    const code = getApiErrorCode(err)
    if (code === 'GOOGLE_ACCOUNT_NOT_REGISTERED') error(t('global.auth.googleNotRegistered'))
    else if (code === 'GOOGLE_DOMAIN_NOT_ALLOWED') error(t('global.auth.googleWrongDomain', { domain: googleDomain.value || 'company' }))
    else if (getApiErrorStatus(err) === 401 && getApiErrorMessage(err, '') === 'Account is inactive') error(t('global.auth.accountInactive'))
    else error(t('global.auth.googleFailed'))
  }
})
</script>
