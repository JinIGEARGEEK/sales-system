<template>
  <!-- An idea Sales sent in: who sent it and the record it came up on. -->
  <p v-if="card.requested_by" class="flex flex-wrap items-center gap-x-2 text-xs text-(--color-dark-gray)" :data-cy="`requested-by-${card.id}`">
    <span class="inline-flex items-center gap-1">
      <UIcon name="material-symbols:person-outline" class="size-3.5" aria-hidden="true" />{{ t('marketing.sendIdea.sentBy', { name: teamMembersStore.nameOrBlank(card.requested_by) || `#${card.requested_by}` }) }}
    </span>
    <template v-if="path">
      <NuxtLink v-if="canOpen" :to="path" class="text-(--color-primary) hover:underline">{{ about }}</NuxtLink>
      <span v-else>{{ about }}</span>
    </template>
  </p>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SALES_PIPELINE_ROLES } from '~/constants/roles'

const props = defineProps<{ card: Pick<ContentCard, 'id' | 'requested_by' | 'related_type' | 'related_id' | 'related_name'> }>()

const { t } = useI18n()
const { hasRole } = useRole()
const teamMembersStore = useTeamMembersStore()

const PATHS: Record<ActivityRelatedType, string> = {
  deal: 'deals',
  lead: 'leads',
  prospect: 'prospects',
  company: 'companies',
  contact: 'contacts',
}
const path = computed(() => (props.card.related_type && props.card.related_id ? `/crm/${PATHS[props.card.related_type]}/${props.card.related_id}` : ''))
const about = computed(() => t('marketing.sendIdea.about', { name: props.card.related_name || `#${props.card.related_id}` }))
// Operation reads the board but has no pipeline pages.
const canOpen = computed(() => hasRole(...SALES_PIPELINE_ROLES))
</script>
