<template>
  <!-- "Sign in with Google", under the password form or on its own when
       password sign-in is off. Renders nothing until the API says Google
       sign-in is on (GOOGLE_CLIENT_ID set), so a deployment without it keeps
       the plain login page. Google draws the button itself (its branding
       rules); we only place it. -->
  <div v-if="config.enabled" class="relative z-10 flex flex-col gap-3" data-cy="google-signin">
    <div v-if="config.password_login_enabled" class="flex items-center gap-3 text-xs text-white/70">
      <span class="h-px flex-1 bg-white/25" />
      {{ t('global.auth.or') }}
      <span class="h-px flex-1 bg-white/25" />
    </div>
    <div
      ref="host"
      class="flex min-h-10 justify-center transition-opacity"
      :class="busy ? 'pointer-events-none opacity-60' : ''"
      :aria-busy="busy"
      data-cy="google-signin-button"
    />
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
      // Google's button takes a pixel width (max 400): the card's.
      width: Math.min(400, Math.max(200, host.value.clientWidth)),
      locale: locale.value === 'th' ? 'th' : 'en',
    })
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
