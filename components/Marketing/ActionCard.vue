<template>
  <!-- The one "do this next" card of a page: a solid navy card, so it is the
  first thing read. At most one per page; its text always carries the numbers
  behind the advice. -->
  <section class="dark-surface flex flex-col items-start gap-2 rounded-lg bg-(--color-primary) p-4 text-white shadow-xl" data-cy="marketing-action-card">
    <p class="flex items-center gap-1.5 text-xs text-white/80">
      <UIcon name="material-symbols:assistant-navigation-outline" class="size-4" aria-hidden="true" />
      {{ label || t('marketing.action.label') }}
    </p>
    <h3 class="text-base font-medium">{{ title }}</h3>
    <p v-if="body" class="text-sm text-white/85">{{ body }}</p>
    <slot />
    <UButton
      v-if="actionLabel"
      color="neutral"
      variant="outline"
      class="mt-1 rounded-full px-4"
      trailing-icon="material-symbols:arrow-forward-rounded"
      :label="actionLabel"
      :to="to"
      data-cy="marketing-action-button"
      @click="emit('action')"
    />
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  title: string
  body?: string
  // Replaces "Do this next".
  label?: string
  actionLabel?: string
  // A link; without it the button emits `action`.
  to?: string
}>()
const emit = defineEmits<{ action: [] }>()

const { t } = useI18n()
</script>
