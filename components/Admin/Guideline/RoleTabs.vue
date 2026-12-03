<template>
  <TabStrip v-model="activeTab" class="mb-4" :items="tabItems" />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GUIDELINE_TABS } from './tabs'

const activeTab = defineModel<string>({ required: true })

const { t } = useI18n()

const tabItems = computed(() => GUIDELINE_TABS.map(tab => ({
  label: t(`admin.guideline.roleTabs.${tab.value}`),
  value: tab.value,
})))
</script>
