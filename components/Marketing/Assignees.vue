<template>
  <!-- Who works on a card: up to three initials and "+N", names on hover
  (the Team Board's look). -->
  <div v-if="people.shown.length" class="flex items-center" role="group" :aria-label="t('marketing.content.assignedTo', { names: ids.map(nameOf).join(', ') })">
    <UTooltip v-for="id in people.shown" :key="id" :text="nameOf(id)" :delay-duration="0">
      <span class="-ml-1.5 flex size-6 items-center justify-center rounded-full bg-(--color-primary) text-[10px] text-white ring-2 ring-white first:ml-0" role="img" :aria-label="nameOf(id)">{{ initialsOf(nameOf(id)) || '?' }}</span>
    </UTooltip>
    <span v-if="people.more" class="-ml-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-(--color-light-gray-2) px-1 text-[10px] ring-2 ring-white">+{{ people.more }}</span>
  </div>
  <p v-else class="flex items-center gap-1 text-xs text-(--color-gray)">
    <UIcon name="material-symbols:person-outline" class="size-4 shrink-0" aria-hidden="true" />{{ t('marketing.content.unassigned') }}
  </p>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ ids: number[] }>()
const { t } = useI18n()
const teamMembersStore = useTeamMembersStore()
const nameOf = (id: number) => teamMembersStore.nameOrBlank(id) || `#${id}`
const people = computed(() => visibleAssignees(props.ids))
</script>
