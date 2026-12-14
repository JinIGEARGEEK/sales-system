<template>
  <CrmOutcomeTab
    v-if="deal"
    entity="deal"
    :record-id="dealId"
    :result="dealOutcomeResult(deal.status)"
    :assigned-to="deal.assigned_to"
  />
</template>

<script setup lang="ts">
// Deal Outcome Factors: the win/loss review and post-closure notes.
const { dealId, deal } = useCurrentDeal()
</script>
