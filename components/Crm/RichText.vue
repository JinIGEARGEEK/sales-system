<template>
  <!-- A rich-text note (Activity notes, Team Board comments, Outcome notes)
  shown formatted. The value is sanitized HTML from the API; it is sanitized
  again here with the same allow-list (useRichTextSanitize.ts) before it
  reaches v-html, and a legacy plain-text note is escaped with its line
  breaks kept. `clamp` folds it to that many lines with Show more. -->
  <CrmClampedText v-if="clamp" :lines="clamp" :class="$attrs.class">
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div class="rich-text text-sm" :data-cy="dataCy" v-bind="bodyAttrs" v-html="safeHtml" />
  </CrmClampedText>
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div v-else class="rich-text text-sm" :data-cy="dataCy" v-bind="$attrs" v-html="safeHtml" />
</template>

<script setup lang="ts">
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  // The stored note: sanitized HTML, or a legacy plain-text note.
  html: string | null | undefined
  // Teammates the API recorded as mentioned; only used to highlight the
  // "@Name" in a legacy plain-text note (HTML carries its own mention spans).
  mentionedUserIds?: number[] | null
  // Fold to this many lines (2 to 6) with Show more / Show less.
  clamp?: 2 | 3 | 4 | 5 | 6
  dataCy?: string
}>()

const attrs = useAttrs()
// With a clamp, the wrapper owns class; everything else lands on the body.
const bodyAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})

const teamMembersStore = useTeamMembersStore()

const mentionMembers = computed(() => {
  const ids = props.mentionedUserIds ?? []
  return ids.length ? teamMembersStore.items.filter(member => ids.includes(member.id)) : []
})

const safeHtml = computed(() => richTextToSafeHtml(props.html, mentionMembers.value))

onMounted(() => {
  if (props.mentionedUserIds?.length && !looksLikeHtml(props.html) && !teamMembersStore.items.length) teamMembersStore.fetchAll().catch(() => {})
})
</script>
