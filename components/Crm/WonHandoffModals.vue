<template>
  <CrmAddProjectModal
    v-model:open="projectModal"
    :title="t('crm.deals.detail.createProjectModalTitle')"
    :default-name="handoffDeal?.title"
    :default-target-end-date="handoffDeal?.expected_close_date"
    :description="t('crm.deals.detail.createProjectModalBody')"
    @submit="onCreateProject"
  />
  <CrmGeneratePaymentScheduleModal
    v-model:open="scheduleModal"
    :description="t(scheduleFromQuote ? 'crm.deals.detail.wonScheduleBodyQuote' : 'crm.deals.detail.wonScheduleBody', { title: handoffDeal?.title ?? '', amount: currency(scheduleAmount) })"
    :cancel-label="t('crm.deals.detail.wonScheduleSkip')"
    :default-total-amount="scheduleAmount"
    :max-total-amount="scheduleAmount"
    @submit="onCreateSchedule"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// The Won hand-off's two offers, bound to a useDealWonHandoff() instance:
// "Create Project from this Deal?", then the payment schedule. Each opens
// when the hand-off sets its flag, prefills from the Deal being handed off,
// and saves through the hand-off, which keeps it open on failure.
const props = defineProps<{
  handoff: DealWonHandoff
}>()

const { t } = useI18n()
const { currency } = useFormatter()
// Top-level bindings so the template unwraps the refs.
const { projectModal, handoffDeal, onCreateProject, scheduleModal, scheduleAmount, scheduleFromQuote, onCreateSchedule } = props.handoff
</script>
