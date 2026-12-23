<template>
  <!-- app.vue shows this instead of the page when the app starts with a saved
  sign-in but the API can't be reached (useSessionUser). -->
  <main class="flex min-h-screen items-center justify-center bg-(--color-content-bg) p-4" data-cy="server-unreachable">
    <UCard class="w-full max-w-md text-center" :ui="{ body: 'flex flex-col items-center gap-3 p-8' }">
      <div class="flex size-14 items-center justify-center rounded-full bg-(--color-light-gray-1)">
        <UIcon name="material-symbols:cloud-off-outline" class="size-7 text-(--color-dark-gray)" aria-hidden="true" />
      </div>
      <h1 class="text-xl font-medium">{{ t('global.serverUnreachable.title') }}</h1>
      <p class="text-sm text-(--color-dark-gray)" role="status">{{ t('global.serverUnreachable.message') }}</p>
      <ButtonPrimary
        class="mt-2"
        :label="t('global.serverUnreachable.tryAgain')"
        icon="material-symbols:refresh"
        :loading="loading"
        data-cy="server-unreachable-retry"
        @click="onRetry"
      />
      <UButton
        color="neutral"
        variant="link"
        :label="t('global.serverUnreachable.signInAgain')"
        :disabled="loading"
        data-cy="server-unreachable-sign-in"
        @click="signInAgain"
      />
    </UCard>
  </main>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { retry, signInAgain } = useSessionUser()
const { loading, guard } = useSubmitGuard()
const onRetry = guard(retry)

useHead({ title: () => t('global.serverUnreachable.title') })
</script>
