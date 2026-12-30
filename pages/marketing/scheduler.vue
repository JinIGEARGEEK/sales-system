<template>
  <CrmListPage page-key="marketing-scheduler" :title="t('marketing.scheduler.heading')" :description="t('marketing.scheduler.subheading')" :actions="headerActions" :can-access="canAccess">
    <template #tabs><MarketingSectionTabs /></template>
    <USkeleton v-if="loading" class="h-80 w-full rounded-lg" />
    <TableEmpty
      v-else-if="!card && ready.length === 0"
      icon="material-symbols:schedule-send-outline"
      :title="t('marketing.scheduler.emptyTitle')"
      :description="t('marketing.scheduler.emptyDescription')"
      :action-label="t('marketing.scheduler.openBoard')"
      action-to="/marketing/content"
    />
    <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="flex min-w-0 flex-col gap-4">
        <MarketingPanel :title="t('marketing.scheduler.pick')" :hint="t('marketing.scheduler.pickHint')">
          <InputSelect :model-value="cardId || null" :options="cardOptions" :placeholder="t('marketing.scheduler.pickPlaceholder')" :aria-label="t('marketing.scheduler.pick')" name="card" data-cy="scheduler-card" @update:model-value="pickCard" />
          <div v-if="card" class="mt-3 flex flex-wrap items-center gap-3">
            <MarketingContentChips :card="card" />
            <UButton v-if="card.file_url" size="xs" color="neutral" variant="outline" icon="material-symbols:open-in-new" :label="t('marketing.card.openFile')" :to="card.file_url" target="_blank" external />
          </div>
        </MarketingPanel>

        <MarketingPanel v-if="card" :title="t('marketing.scheduler.channels')" :hint="t('marketing.scheduler.channelsHint')">
          <ul class="flex flex-col gap-3" data-cy="scheduler-channels">
            <li v-for="row in plan" :key="row.channel" class="rounded-lg border p-3" :class="row.on || row.posted ? 'border-(--color-card-border)' : 'border-transparent bg-(--color-light-gray-1)'" :data-cy="`scheduler-${row.channel}`">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <MarketingChannelLabel class="text-sm" :channel="row.channel" />
                <UBadge v-if="row.posted" color="success" variant="subtle" size="sm" class="gap-1"><UIcon :name="POST_STATUS_ICONS.posted" class="size-3.5" aria-hidden="true" />{{ t('marketing.postStatus.posted') }}</UBadge>
                <USwitch v-else v-model="row.on" :aria-label="t('marketing.scheduler.toggle', { channel: channelLabel(row.channel) })" :data-cy="`scheduler-toggle-${row.channel}`" />
              </div>
              <div v-if="row.on && !row.posted" class="mt-3 flex flex-col gap-3">
                <div class="grid grid-cols-2 gap-3 sm:max-w-md">
                  <InputDatePicker v-model="row.post_date" :label="t('marketing.fields.date')" :name="`${row.channel}-date`" />
                  <InputText v-model="row.post_time" type="time" :label="t('marketing.fields.time')" :name="`${row.channel}-time`" :data-cy="`scheduler-time-${row.channel}`" />
                </div>
                <p v-if="errors[row.channel]" class="text-xs text-(--color-danger-text)" role="alert" :data-cy="`scheduler-error-${row.channel}`">{{ errors[row.channel] }}</p>
                <p v-else-if="isSuggested(row)" class="text-xs text-(--color-gray)">{{ t('marketing.scheduler.suggested') }}</p>
                <UButton v-if="!isSuggested(row)" class="self-start p-0" size="xs" variant="link" :label="t('marketing.scheduler.useSuggested', { time: slotText(suggestionOf(row.channel)) })" @click="resetSlot(row)" />
                <p v-if="row.started && row.caption === row.started" class="-mb-2 text-xs text-(--color-gray)">{{ t('marketing.scheduler.captionStarted') }}</p>
                <InputTextarea v-model="row.caption" :label="t('marketing.scheduler.caption')" :name="`${row.channel}-caption`" rows="3" autoresize maxrows="12" :rules="`max:${CONTENT_LIMITS.max_caption_length}`" :data-cy="`scheduler-caption-${row.channel}`" />
                <UButton v-if="row.caption.trim() && openRows.length > 1" class="self-start" size="xs" color="neutral" variant="outline" icon="material-symbols:content-copy-outline" :label="t('marketing.scheduler.copyCaption')" @click="copyCaption(row)" />
              </div>
            </li>
          </ul>
        </MarketingPanel>
      </div>

      <MarketingPanel v-if="card" class="self-start lg:sticky lg:top-4" :title="t('marketing.scheduler.summary')" :hint="t('marketing.scheduler.byHand')">
        <ul class="mb-3 flex flex-col gap-2 text-sm" data-cy="scheduler-summary">
          <li v-for="row in openRows" :key="row.channel" class="flex items-center justify-between gap-2"><MarketingChannelLabel :channel="row.channel" /><span class="text-right tabular-nums">{{ slotText(row) }}</span></li>
          <li v-if="openRows.length === 0" class="text-(--color-gray)">{{ t('marketing.scheduler.noChannel') }}</li>
        </ul>
        <ButtonPrimary block :label="t(card.stage === 'ready' ? 'marketing.scheduler.confirm' : 'marketing.scheduler.confirmChange')" icon="material-symbols:schedule-send-outline" :disabled="openRows.length === 0 || hasErrors" :loading="saving" data-cy="scheduler-confirm" @click="save" />
        <UButton block class="mt-2" size="sm" color="neutral" variant="ghost" icon="material-symbols:add-link" :label="t('marketing.trackedLink.button')" data-cy="scheduler-tracked-link" @click="() => { linkOpen = true }" />
        <MarketingTrackedLinkModal v-model:open="linkOpen" :card="card" />
      </MarketingPanel>
    </div>
    <template #modals>
      <MarketingScheduleAllModal v-model:open="allOpen" :cards="ready" :taken="takenDays(cards)" @saved="onAllSaved" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { POST_STATUS_ICONS } from '~/constants/marketing'
import { MARKETING_ROLES } from '~/constants/roles'

// When and where a finished piece goes out. Saving plans it and puts it on
// the calendar; the CRM doesn't publish, someone posts by hand.
interface PlanRow extends ContentScheduleSlot {
  on: boolean
  posted: boolean
  caption: string
  // What the caption was filled in with, if anything.
  started: string
}

const { t, te } = useI18n()
useHead({ title: t('marketing.scheduler.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { success, info } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { channelLabel, stageLabel, weekdayDay } = useMarketingLabels()
const contentStore = useMarketingContentStore()
const settingsStore = useMarketingSettingsStore()

const loading = ref(true)
const cardId = useQuerySyncedRef('card', '')
const cards = ref<ContentCard[]>([])
const card = computed(() => cards.value.find(item => String(item.id) === cardId.value) ?? null)
const ready = computed(() => cards.value.filter(item => item.stage === 'ready'))
const cardOptions = computed<Select[]>(() => cards.value.map(item => ({
  value: String(item.id),
  label: item.stage === 'ready' ? item.title : `${item.title} (${stageLabel(item.stage)})`,
})))

// ── The plan ───────────────────────────────────────────────────────────

const plan = ref<PlanRow[]>([])
const settingOf = (channel: SocialChannel) => settingsStore.settings.channels.find(row => row.channel === channel) ?? DEFAULT_CONTENT_CHANNELS.find(row => row.channel === channel)!
// The usual time, on the first day that channel has nothing else.
const taken = computed(() => takenDays(cards.value, Number(cardId.value) || undefined))
const suggestionOf = (channel: SocialChannel) => suggestedSlot(settingOf(channel), new Date(), taken.value)
const planOf = (target: ContentCard): PlanRow[] => {
  const live = livePosts(target)
  return SOCIAL_CHANNELS.map((channel) => {
    const post = live.find(item => item.channel === channel)
    // A planned time that has passed (a failed post) starts from a new one.
    const slot = post && !isSlotInPast(post) ? { channel, post_date: post.post_date, post_time: post.post_time } : suggestionOf(channel)
    const saved = target.captions[channel]
    const started = saved === undefined && !post ? captionStart(target, settingOf(channel), settingsStore.settings.website_url) : ''
    return { ...slot, posted: post?.status === 'posted', on: live.length ? !!post : settingOf(channel).enabled, caption: saved ?? started, started }
  })
}
const openRows = computed(() => plan.value.filter(row => row.on && !row.posted))
const isSuggested = (row: PlanRow) => {
  const slot = suggestionOf(row.channel)
  return row.post_date === slot.post_date && row.post_time === slot.post_time
}
const resetSlot = (row: PlanRow) => {
  Object.assign(row, suggestionOf(row.channel))
}
const copyCaption = (from: PlanRow) => {
  for (const row of openRows.value) row.caption = from.caption
}
const slotText = (slot: ContentScheduleSlot) => (slot.post_date && slot.post_time ? `${weekdayDay(slot.post_date)} ${slot.post_time}` : '-')

// The API's answer per channel, until that row changes.
const apiErrors = ref<Partial<Record<SocialChannel, string>>>({})
const errors = computed<Partial<Record<SocialChannel, string>>>(() => Object.fromEntries(openRows.value.flatMap((row) => {
  if (!row.post_date || !row.post_time) return [[row.channel, t('marketing.scheduler.timeMissing')]]
  if (isSlotInPast(row)) return [[row.channel, t('global.apiFieldError.in_past')]]
  if (row.caption.length > CONTENT_LIMITS.max_caption_length) return [[row.channel, t('global.apiFieldError.too_long')]]
  return apiErrors.value[row.channel] ? [[row.channel, apiErrors.value[row.channel]!]] : []
})))
const hasErrors = computed(() => openRows.value.some(row => errors.value[row.channel]))
watch(plan, () => { apiErrors.value = {} }, { deep: true })

const { markClean, isDirty } = useUnsavedChangesGuard(() => plan.value)
watch(card, (target, previous) => {
  if (target?.id === previous?.id) return
  plan.value = target ? planOf(target) : []
  markClean()
})
const pickCard = (value: string | number | null) => {
  if (value === null || String(value) === cardId.value) return
  // Captions typed for one card must not be lost by a slip in this select.
  if (isDirty()) info(t('marketing.scheduler.unsaved'))
  else cardId.value = String(value)
}

const load = async () => {
  try {
    await settingsStore.ensureLoaded().catch(notifyApiError)
    const loaded = await contentStore.fetchAll({ stage: 'ready,scheduled' })
    // A link may name a card outside those (posted on some channels).
    const linked = Number(cardId.value)
    if (linked > 0 && !loaded.some(item => item.id === linked)) {
      const extra = await contentStore.fetchOne(linked).catch(() => null)
      if (extra?.stage === 'posted') loaded.push(extra)
      else {
        info(t('marketing.scheduler.notReady'))
        cardId.value = ''
      }
    }
    cards.value = [...sortContentCards(loaded.filter(item => item.stage === 'ready'), 'ready'), ...loaded.filter(item => item.stage !== 'ready')]
    if (!cardId.value && ready.value[0]) cardId.value = String(ready.value[0].id)
  } catch (err) {
    notifyApiError(err, load)
  } finally {
    loading.value = false
  }
}
guardMounted(load)

// ── Every ready piece at once ──────────────────────────────────────────

const allOpen = ref(false)
const onAllSaved = async (firstDay: string, complete: boolean) => {
  if (complete) await navigateTo({ path: '/marketing/calendar', query: { month: firstDay.slice(0, 7) } })
  else await load()
}
const headerActions = computed<CrmHeaderAction[]>(() => (ready.value.length > 1
  ? [{
      key: 'all',
      label: t('marketing.scheduleAll.button', { count: ready.value.length }),
      icon: 'material-symbols:event-upcoming-outline',
      primary: true,
      dataCy: 'schedule-all',
      // What was typed for the open card would be left behind.
      onSelect: () => { if (isDirty()) info(t('marketing.scheduler.unsaved')); else allOpen.value = true },
    }]
  : []))

const linkOpen = ref(false)
const saving = ref(false)
const save = async () => {
  const target = card.value
  if (!target || saving.value || hasErrors.value || openRows.value.length === 0) return
  saving.value = true
  try {
    const slots = openRows.value.map(({ channel, post_date, post_time }) => ({ channel, post_date, post_time }))
    // Captions of channels switched off stay as they were typed; one that was
    // only filled in for them isn't kept.
    const captions = Object.fromEntries(plan.value.filter(row => row.caption.trim() && (row.on || row.caption !== row.started)).map(row => [row.channel, row.caption.trim()])) as ContentCaptions
    await contentStore.schedule(target.id, slots, captions)
    success(t('marketing.scheduler.saved'))
    markClean()
    const first = slots.map(slot => slot.post_date).sort()[0]!
    await navigateTo({ path: '/marketing/calendar', query: { month: first.slice(0, 7) } })
  } catch (err) {
    const fields = getApiErrorFields(err) ?? {}
    apiErrors.value = Object.fromEntries(SOCIAL_CHANNELS.filter(channel => fields[`posts.${channel}`]).map(channel => [channel, apiFieldErrorMessage(fields[`posts.${channel}`]![0], t, te)]))
    notifyApiError(err)
  } finally {
    saving.value = false
  }
}
</script>
