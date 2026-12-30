<template>
  <!-- Sales | Marketing: which menu the sidebar shows (useWorkspaceMode).
  Links, not buttons: each opens that workspace's first page, so it can be
  opened in a new tab. Nothing for a role with only the Sales menu. -->
  <div
    v-if="canSwitch"
    class="grid grid-cols-2 gap-0.5 rounded-lg p-0.5"
    :class="dark ? 'bg-white/10' : 'bg-(--color-light-gray-1)'"
    role="group"
    :aria-label="t('layout.workspace.label')"
    data-cy="workspace-switch"
  >
    <NuxtLink
      v-for="option in WORKSPACES"
      :key="option"
      :to="homeOf(option)"
      class="rounded-md px-1.5 py-1 text-center text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
      :class="optionClass(option)"
      :aria-current="mode === option ? 'true' : undefined"
      :data-cy="`workspace-${option}`"
      @click="emit('navigate')"
    >
      {{ t(`layout.workspace.${option}`) }}
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { WorkspaceMode } from '~/composables/utils/useWorkspaceMode'

const props = defineProps<{
  // On the dark sidebar (the phone drawer is white).
  dark?: boolean
}>()
// A link was followed: the phone drawer closes itself.
const emit = defineEmits<{ navigate: [] }>()

const WORKSPACES: WorkspaceMode[] = ['sales', 'marketing']

const { t } = useI18n()
const { mode, canSwitch } = useWorkspaceMode()
const { homeOf } = useNavMenu()

const optionClass = (option: WorkspaceMode) => {
  if (mode.value === option) return 'bg-white text-(--color-black) shadow-sm'
  return props.dark ? 'text-white/70 hover:text-white' : 'text-(--color-dark-gray) hover:text-(--color-black)'
}
</script>
