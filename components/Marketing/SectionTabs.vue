<template>
  <!-- The pages behind one Marketing menu entry (Board and Ideas; Calendar,
  To post and Post scheduler ...), as tabs at the top of each. Nothing when the viewer
  can open only one of them. -->
  <TabStrip
    v-if="tabs.length > 1"
    class="mb-4"
    :model-value="current"
    :items="items"
    data-cy="marketing-section-tabs"
    @update:model-value="path => navigateTo(String(path))"
  />
</template>

<script setup lang="ts">
const route = useRoute()
const { activeTabs } = useNavMenu()

const tabs = computed(() => activeTabs.value ?? [])
const items = computed(() => tabs.value.map(tab => ({ value: tab.path, label: tab.badge ? `${tab.label} (${tab.badge})` : tab.label })))
const current = computed(() => tabs.value.find(tab => route.path.startsWith(tab.path))?.path)
</script>
