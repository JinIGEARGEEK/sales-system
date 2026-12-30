<template>
  <!-- Every finished piece onto the calendar in one go: a day each, on the
  channels and at the times from the board settings, captions started. -->
  <UModal :open="open" :title="t('marketing.scheduleAll.title')" :description="t('marketing.scheduleAll.description')" :dismissible="!saving" :ui="{ content: 'max-w-2xl' }" @update:open="onUpdateOpen">
    <template #body>
      <p v-if="channels.length === 0" class="rounded-md bg-(--color-light-gray-1) p-3 text-sm" data-cy="schedule-all-no-channel">{{ t('marketing.scheduleAll.noChannel') }}</p>
      <div v-else class="flex flex-col gap-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputDatePicker v-model="start" :label="t('marketing.scheduleAll.start')" name="start" data-cy="schedule-all-start" />
          <InputSelect v-model="every" :options="everyOptions" :label="t('marketing.scheduleAll.every')" name="every" data-cy="schedule-all-every" />
        </div>
        <ul class="divide-y divide-(--color-light-gray-2)" data-cy="schedule-all-list">
          <li v-for="row in rows" :key="row.card.id" class="flex items-start gap-3 py-2.5" :data-cy="`schedule-all-${row.card.id}`">
            <UCheckbox class="mt-0.5" :model-value="!left.has(row.card.id)" :disabled="saving" :aria-label="row.card.title" @update:model-value="toggle(row.card.id)" />
            <div class="min-w-0 flex-1 text-sm">
              <p class="break-words" :class="{ 'text-(--color-gray)': !row.slots.length }">{{ row.card.title }}</p>
              <ul v-if="row.slots.length" class="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-(--color-dark-gray)">
                <li v-for="slot in row.slots" :key="slot.channel" class="inline-flex items-center gap-1">
                  <UIcon :name="SOCIAL_CHANNEL_ICONS[slot.channel]" class="size-3.5" role="img" :aria-label="channelLabel(slot.channel)" />{{ weekdayDay(slot.post_date) }} {{ slot.post_time }}
                </li>
              </ul>
              <p v-else class="mt-0.5 text-xs text-(--color-gray)">{{ t('marketing.scheduleAll.leftOut') }}</p>
            </div>
          </li>
        </ul>
        <p class="text-xs text-(--color-dark-gray)">{{ t('marketing.scheduleAll.captions') }}</p>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel :disabled="saving" @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.scheduleAll.save', { count: picked.length }, picked.length)" :loading="saving" :disabled="!start || picked.length === 0 || channels.length === 0" data-cy="schedule-all-save" @click="save" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  open: boolean
  // Ready to schedule, in the order they should go out.
  cards: ContentCard[]
  taken: TakenDays
}>()
const emit = defineEmits<{ 'update:open': [value: boolean], saved: [firstDay: string, complete: boolean] }>()

const EVERY = [1, 2, 3, 7]

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { toDateInputValue } = useFormatter()
const { channelLabel, weekdayDay } = useMarketingLabels()
const contentStore = useMarketingContentStore()
const resultsStore = useMarketingResultsStore()
const settingsStore = useMarketingSettingsStore()

const channels = computed(() => settingsStore.settings.channels.filter(channel => channel.enabled))
const start = ref('')
const every = ref<string>('1')
const everyOptions = computed<Select[]>(() => EVERY.map(days => ({ value: String(days), label: t(`marketing.scheduleAll.everyDays.${days}`) })))
// Unticked ones.
const left = ref(new Set<number>())
watch(() => props.open, (open) => {
  if (!open) return
  start.value = toDateInputValue(addDays(new Date(), 1))
  left.value = new Set()
})
const toggle = (id: number) => {
  const next = new Set(left.value)
  if (!next.delete(id)) next.add(id)
  left.value = next
}

const picked = computed(() => props.cards.filter(card => !left.value.has(card.id)))
const slots = computed(() => {
  if (!start.value) return new Map<number, ContentScheduleSlot[]>()
  const plan = bulkSlots(picked.value.length, channels.value, { start: start.value, every: Number(every.value), taken: props.taken })
  return new Map(picked.value.map((card, index) => [card.id, plan[index]!]))
})
const rows = computed(() => props.cards.map(card => ({ card, slots: slots.value.get(card.id) ?? [] })))

const saving = ref(false)
const onUpdateOpen = (value: boolean) => {
  if (!saving.value) emit('update:open', value)
}
const save = async () => {
  if (saving.value || picked.value.length === 0) return
  saving.value = true
  const plan = picked.value.map(card => ({ card, posts: slots.value.get(card.id)! }))
  const website = settingsStore.settings.website_url
  const { done, error } = await resultsStore.saveEach(plan, ({ card, posts }) => {
    const started = Object.fromEntries(channels.value.flatMap((channel) => {
      const caption = card.captions[channel.channel] ?? captionStart(card, channel, website)
      return caption ? [[channel.channel, caption]] : []
    })) as ContentCaptions
    return contentStore.schedule(card.id, posts, { ...card.captions, ...started })
  })
  saving.value = false
  if (done) {
    success(t('marketing.scheduleAll.saved', { count: done }, done))
    emit('saved', plan.slice(0, done).flatMap(row => row.posts.map(post => post.post_date)).sort()[0]!, !error)
  }
  if (error) notifyApiError(error)
  else emit('update:open', false)
}
</script>
