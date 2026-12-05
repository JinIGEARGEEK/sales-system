<template>
  <!-- One figure in the Dashboard's compact secondary KPI row: label over
  value, an optional info tooltip, and an optional line under the value. -->
  <div class="min-w-0 px-3 py-2" :aria-busy="loading || undefined">
    <div class="flex items-start gap-1">
      <p class="line-clamp-2 text-xs break-words text-(--color-gray)">{{ label }}</p>
      <UTooltip v-if="tooltip" :text="tooltip">
        <button
          type="button"
          class="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
          :aria-label="t('global.infoAbout', { name: label })"
        >
          <UIcon name="material-symbols:info-outline" class="size-3 text-(--color-gray)" aria-hidden="true" />
        </button>
      </UTooltip>
    </div>
    <USkeleton v-if="loading" class="mt-1 h-5 w-16" />
    <p v-else class="text-base font-medium" :class="valueClass">
      <slot />
    </p>
    <p v-if="$slots.hint && !loading" class="text-[11px] leading-tight">
      <slot name="hint" />
    </p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

withDefaults(defineProps<{
  label: string
  tooltip?: string
  valueClass?: string
  loading?: boolean
}>(), {
  tooltip: '',
  valueClass: 'text-(--color-black)',
  loading: false,
})

const { t } = useI18n()
</script>
