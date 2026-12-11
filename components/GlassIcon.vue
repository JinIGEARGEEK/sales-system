<template>
  <!-- A frosted-glass tile with a periwinkle-to-violet gradient glyph: the
       one look for a big standalone icon in a wide, otherwise empty area
       (empty states, upload drop zones, "can't show this" placeholders).
       Decorative: the text next to it carries the meaning. -->
  <span
    class="glass-icon relative inline-grid shrink-0 place-items-center overflow-hidden"
    :class="sizeClasses.tile"
    aria-hidden="true"
  >
    <span class="glass-icon-sheen pointer-events-none absolute inset-0" />
    <span class="glass-icon-glyph relative">
      <UIcon :name="name" mode="css" class="glass-icon-fill block" :class="sizeClasses.icon" />
    </span>
  </span>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  name: string
  // md: empty states (56px tile). sm: inside upload drop zones (48px).
  size?: 'sm' | 'md'
}>(), {
  size: 'md',
})

const sizeClasses = computed(() => (props.size === 'sm'
  ? { tile: 'size-12 rounded-2xl', icon: 'size-6' }
  : { tile: 'size-14 rounded-[1.25rem]', icon: 'size-8' }))
</script>

<style scoped>
.glass-icon {
  background:
    linear-gradient(160deg, rgb(255 255 255 / 0.85) 0%, rgb(236 238 252 / 0.55) 55%, rgb(214 218 246 / 0.45) 100%);
  border: 1px solid rgb(255 255 255 / 0.9);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.95),
    inset 0 -6px 12px rgb(169 185 238 / 0.25),
    0 8px 20px -6px rgb(107 92 165 / 0.35),
    0 2px 6px rgb(27 34 51 / 0.06);
  backdrop-filter: blur(10px) saturate(1.4);
}

/* The soft specular glint across the top-left, like light on glass. */
.glass-icon-sheen {
  background: radial-gradient(120% 70% at 25% 0%, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0) 60%);
}

/* Depth under the glyph. On the wrapper: a filter on the masked icon itself
   would be clipped away by its own mask. */
.glass-icon-glyph {
  filter: drop-shadow(0 3px 4px rgb(107 92 165 / 0.35));
}

/* The glyph is an Iconify CSS-mode mask, so a background gradient fills
   just its shape. */
.glass-icon-fill {
  background-color: transparent;
  background-image: linear-gradient(155deg, #C9C2F5 0%, #9B8BE0 45%, #6B5CA5 100%);
}

@media (forced-colors: active) {
  .glass-icon-fill {
    background-image: none;
    background-color: CanvasText;
  }
}
</style>
