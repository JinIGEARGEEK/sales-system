<template>
  <!-- Top of a converted Lead's Overview: the work has moved to the Deal, so
       say which one and when, with a way there. The Deal is read for its
       title and date only; if it's gone (deleted), the banner still says the
       Lead was converted. -->
  <UAlert
    color="success"
    variant="subtle"
    icon="material-symbols:swap-horiz"
    class="mb-4"
    :title="deal ? t('crm.leads.detail.converted.title', { deal: deal.title }) : t('crm.leads.detail.converted.titleNoDeal')"
    :description="deal ? t('crm.leads.detail.converted.description', { date: dateFormat(deal.created_at) }) : t('crm.leads.detail.converted.descriptionNoDeal')"
    :actions="deal ? [{ label: t('crm.leads.detail.converted.open'), to: `/crm/deals/${dealId}`, color: 'success', variant: 'outline', trailingIcon: 'material-symbols:arrow-forward' }] : []"
    data-cy="lead-converted-banner"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ dealId: number }>()

const { t } = useI18n()
const { dateFormat } = useFormatter()
const dealsStore = useDealsStore()

const deal = computed(() => dealsStore.items.find(d => d.id === props.dealId) ?? null)

watch(() => props.dealId, (id) => {
  if (!dealsStore.items.some(d => d.id === id)) dealsStore.fetchOne(id).catch(() => {})
}, { immediate: true })
</script>
