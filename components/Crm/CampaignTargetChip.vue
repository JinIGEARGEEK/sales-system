<template>
  <!-- One picked person in the campaign wizard's manual "picked" box
  (pages/crm/campaigns/new.vue); clicking removes them. The matches
  themselves are a checkbox list (CrmCampaignAudienceList). -->
  <button
    type="button"
    class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-(--color-primary) bg-white px-2 py-0.5 text-left text-xs text-(--color-black)"
    :aria-label="t('crm.campaigns.new.step1.unpick', { name: target.name })"
    @click="emit('remove')"
  >
    {{ target.name }}
    <UIcon name="material-symbols:close" class="size-3.5 shrink-0" />
  </button>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ target: CampaignTarget }>()

const emit = defineEmits<{ remove: [] }>()

const { t } = useI18n()
</script>
