<template>
  <!-- Every channel's totals for one day, in one sheet. What is already
  recorded is filled in; a box left empty keeps what is stored. -->
  <UModal
    :open="open"
    :title="t('marketing.statModal.title')"
    :description="t('marketing.statModal.description')"
    :ui="{ content: 'max-w-4xl' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <InputDatePicker v-model="form.day" class="mb-3 sm:w-56" :label="t('marketing.fields.day')" name="day" rules="required|not_future_date" data-cy="social-stat-day" />
        <div v-if="loadingStats" class="flex flex-col gap-3"><USkeleton v-for="n in 4" :key="n" class="h-10 w-full" /></div>
        <MarketingCountGrid v-else v-model="form.counts" :rows="rows" :fields="COUNTS" :rows-label="t('marketing.fields.channel')">
          <template #row="{ row }">
            <span class="flex min-h-8 items-center justify-between gap-2 text-sm">
              <MarketingChannelLabel :channel="row.channel" />
              <UButton
                v-if="recorded(row.channel)"
                size="xs"
                color="neutral"
                variant="ghost"
                icon="material-symbols:delete-outline"
                :aria-label="t('marketing.statModal.delete', { channel: row.label })"
                :title="t('marketing.statModal.delete', { channel: row.label })"
                :data-cy="`social-stat-delete-${row.channel}`"
                @click="onDelete(row.channel)"
              />
            </span>
          </template>
        </MarketingCountGrid>
      </Form>
      <p class="mt-3 text-xs text-(--color-gray)">{{ t(anyRecorded ? 'marketing.statModal.recorded' : 'marketing.postResults.pasteHint') }}</p>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.common.save')" :loading="loading" :disabled="changed.length === 0" data-cy="social-stat-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, channel?: SocialChannel }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const COUNTS = ['views', 'reach', 'engagements', 'shares', 'new_followers', 'followers'] as const
type Counts = Partial<Record<typeof COUNTS[number], number | undefined>>

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { toDateInputValue } = useFormatter()
const { channelLabel } = useMarketingLabels()
const resultsStore = useMarketingResultsStore()

// The page's own channel first.
const rows = computed(() => [...SOCIAL_CHANNELS]
  .sort((a, b) => Number(b === props.channel) - Number(a === props.channel))
  .map(channel => ({ key: channel as string, channel, label: channelLabel(channel) })))

// Yesterday: the last full day, which is what a platform shows in full.
const { form, formRef, validateThenSubmit, loading, guard, guardDismiss, markClean } = useModalForm(() => props.open, () => ({
  day: toDateInputValue(addDays(new Date(), -1)),
  counts: {} as Record<string, Counts>,
}))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const stats = ref<SocialDailyStat[]>([])
const recorded = (channel: SocialChannel) => stats.value.find(stat => stat.channel === channel && stat.day === form.day)
const anyRecorded = computed(() => SOCIAL_CHANNELS.some(channel => recorded(channel)))
const storedOf = (channel: SocialChannel): Counts => Object.fromEntries(COUNTS.map(field => [field, recorded(channel)?.[field] ?? undefined]))
const typedOf = (channel: SocialChannel) => Object.fromEntries(COUNTS.filter(field => typeof form.counts[channel]?.[field] === 'number').map(field => [field, form.counts[channel]![field]]))
const differs = (a: Counts, b: Counts) => COUNTS.some(field => a[field] !== b[field])

// What the boxes were filled with, so a change of day keeps typed numbers and
// swaps only the untouched ones.
let filledWith: Record<string, Counts> = {}
const fill = (channels: readonly SocialChannel[] = SOCIAL_CHANNELS) => {
  const next = { ...form.counts }
  for (const channel of channels) {
    if (differs(form.counts[channel] ?? {}, filledWith[channel] ?? {})) continue
    next[channel] = storedOf(channel)
    filledWith[channel] = storedOf(channel)
  }
  form.counts = next
}
const loadingStats = ref(false)
const loadStats = async () => {
  stats.value = (await Promise.all(SOCIAL_CHANNELS.map(channel => resultsStore.fetchStats(channel).catch(() => [])))).flat()
}
watch(() => props.open, async (open) => {
  if (!open) return
  filledWith = {}
  loadingStats.value = true
  await loadStats()
  loadingStats.value = false
  fill()
  markClean()
})
watch(() => form.day, () => {
  if (loadingStats.value) return
  fill()
})

const changed = computed(() => SOCIAL_CHANNELS.filter((channel) => {
  const typed = typedOf(channel) as Counts
  return Object.keys(typed).length > 0 && differs({ ...storedOf(channel), ...typed }, storedOf(channel))
}))

const onSubmit = guard(async () => {
  if (changed.value.length === 0) return
  const { done, error } = await resultsStore.saveEach([...changed.value], channel => resultsStore.saveStat({ channel, day: form.day, ...typedOf(channel) }))
  if (error) {
    notifyApiError(error)
    // What did go in now counts as stored.
    if (done) await loadStats()
    return
  }
  success(t('marketing.statModal.saved'))
  markClean()
  emit('update:open', false)
})

const onDelete = async (channel: SocialChannel) => {
  const stat = recorded(channel)
  if (!stat) return
  try {
    await resultsStore.removeStat(stat.id)
    stats.value = stats.value.filter(row => row.id !== stat.id)
    form.counts = { ...form.counts, [channel]: {} }
    filledWith[channel] = {}
    success(t('marketing.statModal.deleted'))
  } catch (err) {
    notifyApiError(err)
  }
}
</script>
