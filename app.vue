<template>
  <UApp :toaster="{ position: 'top-right' }">
    <ServerUnreachable v-if="unreachable" />
    <NuxtLayout v-else>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>

<script setup lang="ts">
const { unreachable } = useSessionUser()
</script>
