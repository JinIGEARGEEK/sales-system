<template>
  <!-- The glyph itself is a small see-through blue glass object, frosted in
       the middle and deeper blue at its edges, turned a little in 3D and
       floating over a soft shadow on the "floor": the one look for a big
       standalone icon in a wide, otherwise empty area (empty states, upload
       drop zones, "can't show this" placeholders).
       Decorative: the text next to it carries the meaning. -->
  <span class="glass-icon inline-flex shrink-0 flex-col items-center" aria-hidden="true">
    <span class="glass-icon-body relative" :class="[sizeClass, `glass-icon-${size}`]">
      <UIcon :name="solidName" mode="css" class="glass-icon-depth absolute inset-0 block" :class="sizeClass" />
      <!-- The glass: its own box clipped to the glyph by Nuxt Icon's CSS-mode
           class for this icon (the UIcon inside mounts that CSS), so the
           blurred frost inside it stays within the glyph's edges. -->
      <span class="glass-icon-glass relative block overflow-hidden" :class="[shapeClass, sizeClass]">
        <span class="glass-icon-frost absolute inset-0 block">
          <UIcon :name="solidName" mode="css" class="glass-icon-frost-fill block" :class="sizeClass" />
        </span>
      </span>
      <UIcon :name="solidName" mode="css" class="glass-icon-sheen absolute inset-0 block" :class="sizeClass" />
    </span>
    <span class="glass-icon-floor" />
  </span>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  // Any Material Symbols name; an `-outline` one is drawn from its filled
  // twin (every outline icon the app uses has one), since glass needs a
  // solid body, not thin strokes.
  name: string
  // md: empty states (44px glyph). sm: inside upload drop zones (32px).
  size?: 'sm' | 'md'
}>(), {
  size: 'md',
})

const solidName = computed(() => props.name.replace(/-outline$/, ''))
const sizeClass = computed(() => (props.size === 'sm' ? 'size-8' : 'size-11'))

// The class Nuxt Icon's CSS mode gives this icon (its mask is the glyph).
const iconPrefix = (useAppConfig().icon as { cssSelectorPrefix?: string } | undefined)?.cssSelectorPrefix ?? 'i-'
const shapeClass = computed(() => `${iconPrefix}${solidName.value}`)
</script>

<style scoped>
/* Turned like an object on a desk: top tipped back, right side receding.
   The drop-shadows follow the glyph's own shape (a bright rim, then soft
   blue depth); they sit on this wrapper because a filter on a masked
   element is clipped away by its own mask. */
.glass-icon-body {
  --frost-blur: 4px;
  transform: perspective(240px) rotateX(14deg) rotateY(-22deg) rotateZ(-4deg);
  filter:
    drop-shadow(0 0 0.6px rgb(255 255 255 / 0.95))
    drop-shadow(0 4px 6px rgb(36 58 144 / 0.2));
}

.glass-icon-sm {
  --frost-blur: 3px;
}

/* Every layer below is clipped to the glyph by an Iconify CSS-mode mask,
   so its background fills just the glyph's shape. Colours are the app
   shell's blues (#C3D3F2/#A9C0EC) deepening to the sign-in screen's
   #3F64D9, all translucent so what's behind shows through, blurred. */
.glass-icon-glass {
  background-color: transparent;
  background-image: linear-gradient(150deg,
    rgb(169 192 236 / 0.7) 0%,
    rgb(120 150 228 / 0.72) 40%,
    rgb(80 115 220 / 0.8) 75%,
    rgb(52 86 200 / 0.88) 100%);
  backdrop-filter: blur(6px) saturate(1.4);
}

/* The frost: a blurred white copy of the glyph, clipped by the glass, so
   the middle reads milky and the edges stay clear blue like a glass rim. */
.glass-icon-frost {
  filter: blur(var(--frost-blur));
}

.glass-icon-frost-fill {
  background-color: transparent;
  background-image: linear-gradient(150deg, rgb(255 255 255 / 0.85) 0%, rgb(240 245 255 / 0.55) 55%, rgb(225 234 255 / 0.15) 100%);
}

/* The glass's thickness: a faint deeper blue edge just behind and below. */
.glass-icon-depth {
  background-color: transparent;
  background-image: linear-gradient(150deg, rgb(63 100 217 / 0.45), rgb(36 58 144 / 0.7));
  transform: translate(1.5px, 2px);
}

/* Light catching the top-left face. */
.glass-icon-sheen {
  background-color: transparent;
  background-image:
    radial-gradient(70% 45% at 26% 10%, rgb(255 255 255 / 0.85) 0%, rgb(255 255 255 / 0) 70%),
    linear-gradient(150deg, rgb(255 255 255 / 0) 55%, rgb(255 255 255 / 0.3) 62%, rgb(255 255 255 / 0) 70%);
}

/* The soft shadow it floats over. */
.glass-icon-floor {
  width: 80%;
  height: 6px;
  margin-top: 6px;
  border-radius: 9999px;
  background: radial-gradient(closest-side, rgb(36 58 144 / 0.24), rgb(36 58 144 / 0));
}

@media (forced-colors: active) {
  .glass-icon-body {
    transform: none;
    filter: none;
  }

  .glass-icon-glass {
    background-image: none;
    background-color: CanvasText;
    backdrop-filter: none;
  }

  .glass-icon-depth,
  .glass-icon-frost,
  .glass-icon-sheen,
  .glass-icon-floor {
    display: none;
  }
}
</style>
