<template>
  <!-- A post's views against the channel's normal: green from twice normal
  (the API's winner rule), amber below normal. -->
  <UBadge :color="color" variant="subtle" size="sm" class="whitespace-nowrap" :title="t('marketing.normal.hint')">{{ timesNormalText(times) }}</UBadge>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ times: number | null }>()
const { t } = useI18n()
const { timesNormalText } = useMarketingLabels()
const color = computed(() => {
  if (props.times === null) return 'neutral'
  if (props.times >= MARKETING_RESULT_RULES.winning_multiple) return 'success'
  return props.times < 1 ? 'warning' : 'neutral'
})
</script>
