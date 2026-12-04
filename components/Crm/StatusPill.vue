<template>
  <!-- Pick-one pills (statuses, periods) with the sidebar's hover/active
  glow (.nav-glow, global.css). One scrollable row on narrow screens: labels never wrap ("All Status"
  used to break onto two lines inside its pill on mobile); the group scrolls
  sideways instead, with the scrollbar chrome hidden like other tab strips. -->
  <div class="flex min-w-0 max-w-full gap-2 overflow-x-auto scrollbar-hide">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="nav-glow inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-(--ui-radius) border px-3 text-sm text-(--color-black) cursor-pointer"
      :class="isActive(option)
        ? 'is-active pill-selected border-transparent font-medium'
        : 'border-(--color-light-gray-2) bg-white hover:border-transparent focus-visible:border-transparent'"
      :aria-pressed="isActive(option)"
      @click="emit('update:modelValue', String(option.value))"
    >
      <!-- The check says "this one" without relying on the tint alone. -->
      <UIcon v-if="isActive(option)" name="material-symbols:check-rounded" class="-ml-0.5 size-4 shrink-0 text-(--color-primary)" />
      <!-- Optional per-option content (e.g. an icon or count badge); defaults
      to the plain label. -->
      <slot name="option" :option="option" :active="isActive(option)">
        {{ option.label }}
      </slot>
    </button>
  </div>
</template>

<script setup lang="ts" generic="T extends Select">
const props = defineProps<{
  modelValue: string
  options: T[]
}>()

// Option values may be numbers; the model is always a string.
const isActive = (option: T) => props.modelValue === String(option.value)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>
