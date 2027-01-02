<template>
  <div class="flex flex-col gap-4">
    <CrmProjectBriefCard entity="deal" :record-id="dealId" :can-edit="canEdit" @loaded="brief = $event" @saved="brief = $event" />
    <CrmDealCaseStudiesCard :deal-id="dealId" :brief-saved-at="brief?.updated_at ?? ''" />
    <CrmEstimateCard :deal-id="dealId" :can-edit="canEdit" :brief="brief" />
  </div>
</template>

<script setup lang="ts">
// From what the customer needs to a price: the brief (shared with the Lead),
// proof to show them, and the estimate that becomes the quote.
const { dealId, deal } = useCurrentDeal()
const canEdit = useCanEditRecord(() => deal.value?.assigned_to)
const brief = ref<ProjectBrief | null>(null)
</script>
