<template>
  <!-- A soft, glowing take on Google's four-colour "G" for the login
       button: each segment is a gradient (pink-red, orange, teal-green,
       cyan-blue), drawn twice — a blurred copy underneath for the feathered
       halo, then the stroke itself. Gradient/filter ids come from useId()
       so two logos on one page can't share them. -->
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <linearGradient :id="`${id}-red`" gradientUnits="userSpaceOnUse" x1="76" y1="24" x2="16" y2="38">
        <stop offset="0" stop-color="#F0164A" />
        <stop offset="1" stop-color="#E9407A" />
      </linearGradient>
      <linearGradient :id="`${id}-orange`" gradientUnits="userSpaceOnUse" x1="16" y1="38" x2="16" y2="62">
        <stop offset="0" stop-color="#FF8A1F" />
        <stop offset="0.5" stop-color="#FFB547" />
        <stop offset="1" stop-color="#FF8A1F" />
      </linearGradient>
      <linearGradient :id="`${id}-green`" gradientUnits="userSpaceOnUse" x1="16" y1="62" x2="76" y2="76">
        <stop offset="0" stop-color="#2BB5B8" />
        <stop offset="0.55" stop-color="#3FD98A" />
        <stop offset="1" stop-color="#2BC4A8" />
      </linearGradient>
      <linearGradient :id="`${id}-blue`" gradientUnits="userSpaceOnUse" x1="52" y1="50" x2="86" y2="76">
        <stop offset="0" stop-color="#5BE3F0" />
        <stop offset="0.6" stop-color="#3D8BFF" />
        <stop offset="1" stop-color="#2F6BFF" />
      </linearGradient>
      <filter :id="`${id}-halo`" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="3.2" />
      </filter>
      <filter :id="`${id}-soft`" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="0.7" />
      </filter>
    </defs>

    <g v-for="layer in LAYERS" :key="layer.key" :filter="`url(#${id}-${layer.key})`" :opacity="layer.opacity" fill="none" stroke-width="15">
      <!-- Arcs on a radius-36 circle around (50, 50); the opening is top-right. -->
      <path d="M75.46 24.54A36 36 0 0 0 16.17 37.69" :stroke="`url(#${id}-red)`" />
      <path d="M75.46 24.54h0" :stroke="`url(#${id}-red)`" stroke-linecap="round" />
      <path d="M16.17 37.69A36 36 0 0 0 16.17 62.31" :stroke="`url(#${id}-orange)`" />
      <path d="M16.17 62.31A36 36 0 0 0 75.46 75.46" :stroke="`url(#${id}-green)`" />
      <path d="M75.46 75.46A36 36 0 0 0 86 50" :stroke="`url(#${id}-blue)`" />
      <path d="M86 50H52" :stroke="`url(#${id}-blue)`" stroke-linecap="round" />
    </g>
  </svg>
</template>

<script setup lang="ts">
const id = useId()

// The halo (blurred, wide) under the softened stroke.
const LAYERS = [
  { key: 'halo', opacity: 0.75 },
  { key: 'soft', opacity: 0.95 },
] as const
</script>
