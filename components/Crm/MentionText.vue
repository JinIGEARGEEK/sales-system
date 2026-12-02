<template>
  <!-- An Activity's notes with its @mentions highlighted — only the
  teammates the API recorded as mentioned (mentioned_user_ids), so an
  "@" that notified nobody stays plain text. -->
  <span><template v-for="(segment, index) in segments" :key="index"><span
    v-if="segment.mention"
    class="rounded bg-(--color-primary-bg) px-0.5 text-(--color-primary)"
    data-cy="mention-chip"
  >{{ segment.text }}</span><template v-else>{{ segment.text }}</template></template></span>
</template>

<script setup lang="ts">
const props = defineProps<{
  text: string
  mentionedUserIds?: number[] | null
}>()

const teamMembersStore = useTeamMembersStore()

const segments = computed(() => {
  const ids = props.mentionedUserIds ?? []
  if (!ids.length) return [{ text: props.text, mention: false }]
  return splitMentions(props.text, teamMembersStore.items.filter(m => ids.includes(m.id)))
})

onMounted(() => {
  if (props.mentionedUserIds?.length && !teamMembersStore.items.length) teamMembersStore.fetchAll().catch(() => {})
})
</script>
