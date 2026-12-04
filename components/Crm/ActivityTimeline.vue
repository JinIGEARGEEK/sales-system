<template>
  <div>
    <div v-if="items.length === 0" class="py-6 text-center text-sm text-(--color-gray)">
      {{ t('crm.components.activityTimeline.noActivity') }}
    </div>
    <div v-else class="flex flex-col gap-4">
      <div v-for="item in sortedItems" :key="item.id" class="flex gap-3">
        <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg)">
          <UIcon :name="iconFor(item.type)" class="size-4 text-(--color-primary)" />
        </div>
        <div class="min-w-0 flex-1 border-b border-(--color-light-gray-2) pb-3 last:border-none">
          <!-- Older activities (and the API's own change entries) have a
               subject with the note under it; a note-only one (the inline
               composer) shows the note itself as the entry. -->
          <div class="flex items-start justify-between gap-2">
            <p class="text-xs text-(--color-gray)">
              <span class="font-medium text-(--color-dark-gray)">{{ item.created_by }}</span>
              · {{ activityTypeLabel(item.type) }}
            </p>
            <span class="shrink-0 text-xs text-(--color-gray)">{{ dateTimeFormat(item.created_at.toISOString()) }}</span>
          </div>
          <p v-if="item.subject" class="mt-1 text-sm font-medium">{{ item.subject }}</p>
          <!-- A meeting summary can run to pages — the first 4 lines, then
               Show more. -->
          <CrmClampedText v-if="item.notes" class="mt-1">
            <p class="text-sm whitespace-pre-line" :class="item.subject ? 'text-(--color-gray)' : ''" data-cy="activity-note">
              <CrmMentionText :text="item.notes" :mentioned-user-ids="item.mentioned_user_ids" />
            </p>
          </CrmClampedText>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  items: Activity[]
}>()

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const { activityTypeLabel } = useActivityTypeMeta()

const sortedItems = computed(() =>
  [...props.items].sort((a, b) => b.created_at.getTime() - a.created_at.getTime()),
)

const iconFor = (type: ActivityType) => {
  switch (type) {
    case 'call':
      return 'material-symbols:call-outline'
    case 'email':
      return 'material-symbols:mail-outline'
    case 'meeting':
      return 'material-symbols:groups-outline'
    case 'note':
      return 'material-symbols:sticky-note-2-outline'
  }
}
</script>
