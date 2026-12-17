<template>
  <!-- The right rail's short timeline: a record's last few Activities
       (newest first), with a link to its full Activity tab/section. -->
  <UCard data-cy="recent-activity-card">
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <CardTitle>{{ t('crm.components.recordDetail.recentActivity.title') }}</CardTitle>
        <UButton
          v-if="items.length > 0"
          variant="link"
          size="xs"
          class="p-0"
          trailing-icon="material-symbols:chevron-right"
          :label="t('crm.components.recordDetail.recentActivity.viewAll')"
          data-cy="recent-activity-view-all"
          @click="emit('viewAll')"
        />
      </div>
    </template>
    <p v-if="items.length === 0" class="py-2 text-center text-sm text-(--color-gray)" data-cy="recent-activity-empty">
      {{ t('crm.components.recordDetail.recentActivity.empty') }}
    </p>
    <ol v-else class="flex flex-col">
      <li
        v-for="(item, index) in shown"
        :key="item.id"
        class="relative flex gap-3 pb-3 last:pb-0"
        data-cy="recent-activity-item"
      >
        <!-- The timeline's thread between the icons. -->
        <span v-if="index < shown.length - 1" class="absolute top-7 bottom-0 left-3.5 w-px bg-(--color-light-gray-2)" aria-hidden="true" />
        <div class="relative flex size-7 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg)">
          <UIcon :name="iconFor(item.type)" class="size-3.5 text-(--color-primary)" aria-hidden="true" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm" :title="item.subject || plainText(item.notes)">{{ item.subject || plainText(item.notes) || activityTypeLabel(item.type) }}</p>
          <p class="text-xs text-(--color-gray)">
            {{ activityTypeLabel(item.type) }} · {{ item.created_by }} · {{ dateTimeFormat(item.created_at) }}
          </p>
        </div>
      </li>
    </ol>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  // The record's Activities (useRecordFollowUp's `activities`, newest first).
  items: Activity[]
  limit?: number
}>(), { limit: 5 })

const emit = defineEmits<{ viewAll: [] }>()

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const { activityTypeLabel } = useActivityTypeMeta()

const shown = computed(() => props.items.slice(0, props.limit))

const ICONS: Record<ActivityType, string> = {
  call: 'material-symbols:call-outline',
  email: 'material-symbols:mail-outline',
  meeting: 'material-symbols:groups-outline',
  note: 'material-symbols:sticky-note-2-outline',
}
const iconFor = (type: ActivityType) => ICONS[type] ?? 'material-symbols:history'
</script>
