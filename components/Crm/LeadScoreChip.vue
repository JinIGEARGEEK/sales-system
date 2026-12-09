<template>
  <!-- A Lead's score as one chip, the same everywhere (Deals board cards, Lead
  detail header, the score breakdown): the band's temperature icon and name in
  its colour (useLeadScoreBadge), the number quieter after it. A Lead with no
  band yet shows the gauge + number. The Leads table renders the same values
  through TableCardStatus (badgeIcon/detail/hint). -->
  <UBadge
    size="sm"
    :color="badge.color"
    variant="subtle"
    :icon="badge.icon"
    class="rounded-full"
    :title="t('leadScoring.scoreOutOf', { score: badge.score })"
  >
    <span v-if="badge.name">{{ badge.name }}</span>
    <span v-if="!hideScore" :class="{ 'opacity-70': badge.name }">{{ badge.score }}<template v-if="salesReadyStar && lead.sales_ready"> ★</template></span>
  </UBadge>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  lead: Pick<Lead, 'score' | 'classification'> & Partial<Pick<Lead, 'score_band' | 'sales_ready'>>
  // Band only (the breakdown's footer, where the total sits just above).
  hideScore?: boolean
  // ★ after the number for a manual Sales Ready mark (where no separate
  // Sales Ready badge is shown).
  salesReadyStar?: boolean
}>(), { hideScore: false, salesReadyStar: false })

const { t } = useI18n()
const scoreBadge = useLeadScoreBadge()
const badge = computed(() => scoreBadge(props.lead))
</script>
