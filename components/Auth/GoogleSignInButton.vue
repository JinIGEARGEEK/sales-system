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
         below (.google-btn:hover / :focus-within) with the sidebar menu's
         gradient ring and glow (layouts/default.vue .sidebar-nav-link). -->
    <div
      class="google-btn relative h-11 w-full"
      :class="busy || !ready ? 'pointer-events-none' : ''"
      :aria-busy="busy"
      data-cy="google-signin-button"
    >
      <div
        aria-hidden="true"
        class="google-face pointer-events-none absolute inset-0 flex items-center justify-center gap-3 rounded-xl bg-white/10 text-sm font-medium text-white backdrop-blur-md"
        :class="busy || !ready ? 'opacity-60' : ''"
        data-cy="google-signin-face"
      >
        <UIcon v-if="busy" name="material-symbols:progress-activity" class="size-5 animate-spin" />
        <!-- Google's own four-colour "G" (its branding rules allow a custom
             button that uses it unaltered). -->
        <svg v-else viewBox="0 0 48 48" class="size-5 shrink-0">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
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

onMounted(async () => {
  await load()
  emit('config', config.value)
  if (!config.value.enabled) return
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
    loadFailed.value = true
  }
})

// Google's button text follows the page's language.
watch(locale, () => render())
</script>

<style scoped>
/* The sidebar menu's look (layouts/default.vue .sidebar-nav-link): a 1px
   yellow-to-blue gradient ring, drawn by a mask-clipped pseudo-element since
   border-color can't take a gradient — faint at rest like the active menu
   item, full with a gradient tint and glow on hover/focus. */
.google-face {
  transition: background-color 0.2s ease, box-shadow 0.2s ease;
}

.google-face::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(135deg, rgba(250, 204, 21, 0.9), rgba(96, 165, 250, 0.9));
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  opacity: 0.45;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

.google-btn:hover .google-face,
.google-btn:focus-within .google-face {
  background: linear-gradient(135deg, rgba(250, 204, 21, 0.14), rgba(96, 165, 250, 0.14));
  box-shadow: 0 0 12px rgba(250, 204, 21, 0.25), 0 0 18px rgba(96, 165, 250, 0.25);
}

.google-btn:hover .google-face::before,
.google-btn:focus-within .google-face::before {
  opacity: 1;
}
</style>
