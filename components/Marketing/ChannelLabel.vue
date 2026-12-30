<template>
  <span class="inline-flex min-w-0 items-center gap-1.5">
    <UIcon :name="SOCIAL_CHANNEL_ICONS[channel]" class="size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
    <span class="truncate">{{ channelLabel(channel) }}</span>
  </span>
</template>

<script setup lang="ts">
defineProps<{ channel: SocialChannel }>()
const { channelLabel } = useMarketingLabels()
</script>
