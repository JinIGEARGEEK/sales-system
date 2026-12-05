<template>
  <!-- "Sign in with Google", under the password form or on its own when
       password sign-in is off. Renders nothing until the API says Google
       sign-in is on (GOOGLE_CLIENT_ID set), so a deployment without it keeps
       the plain login page. -->
  <div v-if="config.enabled" class="relative z-10 flex flex-col gap-3" data-cy="google-signin">
    <div v-if="config.password_login_enabled" class="flex items-center gap-3 text-xs text-white/70">
      <span class="h-px flex-1 bg-white/25" />
      {{ t('global.auth.or') }}
      <span class="h-px flex-1 bg-white/25" />
    </div>
    <!-- Our own glass button, with Google's real one laid over it almost
         invisibly (opacity 0.01): Google draws its button in an iframe we
         can't restyle, and only that button yields the ID token, so the
         click must land on it. Hover/focus on the iframe light up the face
         below (.google-btn:hover / :focus-within): a gradient ring, tint
         and glow in Google's four colours, drawn the way the sidebar menu
         draws its ring (.nav-glow in assets/styles/global.css). -->
    <div
      class="google-btn relative h-11 w-full"
      :class="busy || !ready ? 'pointer-events-none' : ''"
      :aria-busy="busy"
      data-cy="google-signin-button"
    >
      <div
        aria-hidden="true"
        class="google-face pointer-events-none absolute inset-0 flex items-center justify-center gap-3 rounded-xl text-sm font-medium text-white backdrop-blur-md"
        :class="busy || !ready ? 'opacity-60' : ''"
        data-cy="google-signin-face"
      >
        <UIcon v-if="busy" name="material-symbols:progress-activity" class="size-5 animate-spin" />
        <AuthGoogleLogo v-else class="size-6 shrink-0" />
        {{ busy ? t('global.loading') : t('global.auth.loginWithGoogle') }}
      </div>
      <div ref="host" class="absolute inset-0 flex items-center justify-center overflow-hidden rounded-xl opacity-[0.01]" />
    </div>
    <p v-if="loadFailed" class="text-center text-xs text-white/80" data-cy="google-signin-unavailable">
      {{ t(config.password_login_enabled ? 'global.auth.googleUnavailable' : 'global.auth.googleUnavailableOnly') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ busy?: boolean }>()
const emit = defineEmits<{
  credential: [credential: string]
  config: [config: GoogleSignInConfig]
}>()

const { t, locale } = useI18n()
const { config: loaded, load } = useSignInConfig()
const config = computed<GoogleSignInConfig>(() => loaded.value ?? { enabled: false, client_id: '', hosted_domain: '', password_login_enabled: true })
const host = useTemplateRef<HTMLElement>('host')
const loadFailed = ref(false)
// Google's button is in place (until then a click would do nothing).
const ready = ref(false)

const render = async () => {
  if (!config.value.enabled || !host.value) return
  try {
    const google = await loadGoogleIdentity()
    loadFailed.value = false
    google.renderButton(host.value, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'signin_with',
      shape: 'rectangular',
      logo_alignment: 'center',
      // Google's button takes a pixel width (max 400): ours, so the whole
      // pill is clickable.
      width: Math.min(400, Math.max(200, host.value.clientWidth)),
      locale: locale.value === 'th' ? 'th' : 'en',
    })
    ready.value = true
  } catch {
    loadFailed.value = true
  }
}

// Set Google up once the config says it's on: on mount, or later when the
// login page's Retry gets the config after the API couldn't be reached.
let initialized = false
const init = async () => {
  if (initialized || !config.value.enabled) return
  initialized = true
  await nextTick()
  try {
    const google = await loadGoogleIdentity()
    google.initialize({
      client_id: config.value.client_id,
      callback: ({ credential }) => emit('credential', credential),
      ux_mode: 'popup',
      auto_select: false,
      itp_support: true,
      ...(config.value.hosted_domain ? { hd: config.value.hosted_domain } : {}),
    })
    await render()
  } catch {
    initialized = false // the page's reload/retry may try again
    loadFailed.value = true
  }
}

const onConfig = (value: GoogleSignInConfig | null) => {
  if (!value) return
  emit('config', value)
  init()
}
// A config that arrives later (the login page's Retry)...
watch(loaded, onConfig)
// ...or one already loaded, or loaded now.
onMounted(async () => {
  if (loaded.value) onConfig(loaded.value)
  else await load()
})

// Google's button text follows the page's language.
watch(locale, () => render())
</script>

<style scoped>
/* Google's four colours, softened (the same tones as AuthGoogleLogo). The
   ring is a 1px gradient drawn by a mask-clipped pseudo-element, as on the
   sidebar menu (border-color can't take a gradient): faint at rest, full
   with a stronger tint and a four-colour glow on hover/focus. */
.google-face {
  background:
    linear-gradient(100deg, rgba(240, 22, 74, 0.16), rgba(255, 159, 40, 0.14) 35%, rgba(63, 217, 138, 0.14) 65%, rgba(61, 139, 255, 0.18)),
    rgba(255, 255, 255, 0.08);
  transition: background 0.2s ease, box-shadow 0.2s ease;
}

.google-face::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(100deg, #f0164a, #ff9f28 35%, #3fd98a 65%, #3d8bff);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  opacity: 0.55;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

.google-btn:hover .google-face,
.google-btn:focus-within .google-face {
  background:
    linear-gradient(100deg, rgba(240, 22, 74, 0.28), rgba(255, 159, 40, 0.24) 35%, rgba(63, 217, 138, 0.24) 65%, rgba(61, 139, 255, 0.3)),
    rgba(255, 255, 255, 0.1);
  box-shadow:
    -10px 0 18px -6px rgba(240, 22, 74, 0.45),
    0 6px 18px -8px rgba(63, 217, 138, 0.45),
    10px 0 18px -6px rgba(61, 139, 255, 0.5);
}

.google-btn:hover .google-face::before,
.google-btn:focus-within .google-face::before {
  opacity: 1;
}
</style>
