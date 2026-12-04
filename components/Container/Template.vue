<template>
  <!-- box-shadow (`shadow-sm`), not `drop-shadow`: Tailwind v4's drop-shadow
  is a CSS filter, which makes the browser repaint the whole card as one
  filtered layer on every scroll, hover or change inside it (very slow on
  tall cards with scrolling lists, e.g. /crm/campaigns/new). -->
  <div
    class="bg-white rounded-xl p-5 shadow-sm"
  >
    <slot />
  </div>
</template>
