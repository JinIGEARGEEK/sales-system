<template>
  <!-- How a Completed job was closed: when, by whom, the note, and the
  evidence files (opened through useOpenUpload: uploads need the token). -->
  <div class="rounded-lg border border-(--color-success-toast)/40 bg-(--color-success-toast)/10 p-3 text-sm" data-cy="project-closure-summary">
    <p class="flex items-center gap-1.5 font-medium">
      <UIcon name="material-symbols:task-alt" class="size-4 text-(--color-success-text)" aria-hidden="true" />
      {{ t('crm.components.completeProjectModal.closedOn', { date: project.completed_at ? dateFormat(project.completed_at.toISOString()) : '-', name: closedByName }) }}
    </p>
    <p v-if="project.completion_note" class="mt-1 whitespace-pre-line text-(--color-dark-gray)">{{ project.completion_note }}</p>
    <div v-if="evidence.length" class="mt-1 flex flex-wrap gap-x-3">
      <UButton
        v-for="file in evidence"
        :key="file.url"
        class="-ml-2"
        variant="link"
        size="sm"
        icon="material-symbols:attach-file"
        :loading="opening === file.url"
        :label="file.name || t('crm.components.completeProjectModal.evidence')"
        data-cy="project-closure-evidence"
        @click="onOpen(file)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ project: Project }>()

const { t } = useI18n()
const { dateFormat } = useFormatter()
const { openUpload, opening } = useOpenUpload()
const teamMembersStore = useTeamMembersStore()

// nameById says "Unassigned" for an unknown id, which reads wrong here.
const closedByName = computed(() => teamMembersStore.items.find(member => member.id === props.project.completed_by)?.name ?? '-')
onMounted(() => { if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(() => {}) })

const onOpen = (file: { url: string, name: string }) => {
  openUpload(file.url, file.name || 'evidence')
}

// The closure's files; a closure from before multi-file evidence has only
// completion_file_url/completion_file_name.
const evidence = computed(() => {
  if (props.project.completion_files?.length) return props.project.completion_files
  return props.project.completion_file_url
    ? [{ url: props.project.completion_file_url, name: props.project.completion_file_name ?? '' }]
    : []
})
</script>
