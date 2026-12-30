<template>
  <!-- The weekly look at every competitor's follower count: open the account,
  type the number, save them all at once. A box left empty isn't touched. -->
  <UModal :open="open" :title="t('marketing.competitors.countsTitle')" :description="t('marketing.competitors.countsDescription')" :ui="{ content: 'max-w-2xl' }" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <MarketingCountGrid v-model="form.counts" :rows="rows" :fields="FIELDS" :rows-label="t('marketing.competitors.name')">
          <template #row="{ row }">
            <p class="text-sm break-words">{{ row.label }}</p>
            <p class="flex flex-wrap items-center gap-x-2 text-xs text-(--color-gray)">
              <MarketingChannelLabel :channel="row.competitor.channel" />
              {{ lastText(row.competitor) }}
              <a v-if="row.competitor.url" :href="row.competitor.url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-0.5 text-(--color-primary) hover:underline"><UIcon name="material-symbols:open-in-new" class="size-3.5" aria-hidden="true" />{{ t('marketing.competitors.openAccount') }}</a>
            </p>
          </template>
        </MarketingCountGrid>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.common.save')" :loading="loading" :disabled="typed.length === 0" data-cy="competitor-counts-save" @click="onSubmit" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, competitors: MarketingCompetitor[] }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const FIELDS = ['followers'] as const

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { toDateInputValue } = useFormatter()
const { shortDay } = useMarketingLabels()
const researchStore = useMarketingResearchStore()
const resultsStore = useMarketingResultsStore()

const { form, formRef, loading, guard, guardDismiss, markClean } = useModalForm(() => props.open, () => ({
  counts: {} as Record<string, { followers?: number }>,
}))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Grouped by platform, so one app at a time is enough.
const rows = computed(() => [...props.competitors]
  .sort((a, b) => SOCIAL_CHANNELS.indexOf(a.channel) - SOCIAL_CHANNELS.indexOf(b.channel) || a.name.localeCompare(b.name))
  .map(competitor => ({ key: String(competitor.id), label: competitor.name, competitor })))
const typed = computed(() => rows.value.filter(row => typeof form.counts[row.key]?.followers === 'number'))
const lastText = (competitor: MarketingCompetitor) => {
  const count = competitor.followers.toLocaleString('en-US')
  return competitor.checked_on ? t('marketing.competitors.lastCount', { count, date: shortDay(competitor.checked_on) }) : count
}

const onSubmit = guard(async () => {
  if (typed.value.length === 0) return
  const checked_on = toDateInputValue(new Date())
  const { done, error } = await resultsStore.saveEach([...typed.value], async (row) => {
    await researchStore.patchCompetitor(row.competitor.id, { followers: form.counts[row.key]!.followers!, checked_on })
    const { [row.key]: _saved, ...rest } = form.counts
    form.counts = rest
  })
  if (done) success(t('marketing.competitors.countsSaved', { count: done }, done))
  if (error) return notifyApiError(error)
  markClean()
  emit('update:open', false)
})
</script>
