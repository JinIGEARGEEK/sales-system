<template>
  <!-- The content board: a lane per stage, and on each card one button for its
  next step. No drag and drop on purpose: every step needs something (a
  script, a file, a time), so a card moves by doing the step. Phones show one
  lane at a time, picked above. -->
  <div>
    <CrmStatusPill
      v-if="isPhone"
      v-model="phoneStage"
      class="mb-3"
      :options="phoneOptions"
      :aria-label="t('marketing.content.pickStage')"
      data-cy="content-stage-pill"
    />
    <div class="relative">
      <CrmKanbanScrollCues :can-scroll="canScroll" data-cy="content" @scroll="scrollBy" />
      <div ref="boardRef" class="scrollbar-thin flex items-stretch gap-3 pb-1.5 md:overflow-x-auto" :style="{ '--lane-h': laneHeight }" @scroll.passive="update">
        <section
          v-for="lane in lanes"
          :key="lane.stage"
          class="flex min-w-48 flex-1 flex-col overflow-hidden rounded-lg border shadow-xl md:h-(--lane-h)"
          :style="{ borderColor: borderTintOf(lane.color) }"
          :aria-label="lane.label"
          :data-cy="`content-lane-${lane.stage}`"
        >
          <header class="flex items-start justify-between gap-2 px-3 py-2 text-white" :style="{ backgroundColor: headerTintOf(lane.color) }">
            <span class="min-w-0">
              <span class="block text-sm font-medium">{{ lane.label }}</span>
              <span class="block text-[11px] text-white/80">{{ t(`marketing.content.stageHints.${lane.stage}`) }}</span>
            </span>
            <span class="shrink-0 rounded-full bg-white/25 px-2 py-0.5 text-xs">{{ lane.cards.length }}</span>
          </header>
          <div class="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2" :style="{ backgroundColor: bodyTintOf(lane.color) }">
            <template v-if="loading"><USkeleton v-for="n in 3" :key="n" class="h-28 w-full shrink-0 rounded-lg" /></template>
            <template v-else>
              <article
                v-for="card in lane.shown"
                :key="card.id"
                class="flex shrink-0 flex-col gap-2 rounded-lg border bg-white p-2.5"
                :class="isContentOverdue(card) || hasFailedPost(card) ? 'border-(--color-danger-toast)' : 'border-(--color-card-border)'"
                :data-cy="`content-card-${card.id}`"
              >
                <button type="button" class="line-clamp-3 rounded text-left text-sm font-medium break-words hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)" :data-cy="`content-open-${card.id}`" @click="emit('open', card)">
                  {{ card.title }}
                </button>
                <MarketingContentChips :card="card" />
                <p v-if="lane.stage === 'scheduled' || lane.stage === 'posted'" class="flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-(--color-dark-gray)">
                  <span v-for="post in livePosts(card)" :key="post.id" class="inline-flex items-center gap-1" :title="t(`marketing.postStatus.${post.status}`)">
                    <UIcon :name="POST_STATUS_ICONS[post.status]" class="size-3.5" :class="POST_STATUS_CLASSES[post.status]" aria-hidden="true" />
                    {{ channelLabel(post.channel) }}
                    <span class="sr-only">{{ t(`marketing.postStatus.${post.status}`) }}</span>
                  </span>
                </p>
                <MarketingAssignees :ids="card.assignee_ids" />
                <UButton
                  v-if="canTakeNextStep(contentCardAccess(card, userStore.id, userStore.effectiveRole), contentNextStep(card))"
                  block
                  size="sm"
                  color="primary"
                  variant="outline"
                  class="rounded-full"
                  :label="t(`marketing.content.next.${contentNextStep(card)}`)"
                  :loading="busyId === card.id"
                  :data-cy="`content-next-${card.id}`"
                  @click="emit('next', card)"
                />
              </article>
              <UButton
                v-if="lane.cards.length > lane.shown.length"
                size="xs"
                color="neutral"
                variant="ghost"
                block
                to="/marketing/ideas"
                :label="t('marketing.content.moreIdeas', { count: lane.cards.length - lane.shown.length })"
              />
              <p v-if="lane.cards.length === 0" class="py-4 text-center text-xs text-(--color-dark-gray)">{{ t('marketing.content.emptyLane') }}</p>
              <UButton
                v-if="lane.stage === 'idea' && canAdd"
                size="sm"
                color="neutral"
                variant="ghost"
                block
                icon="material-symbols:add"
                :label="t('marketing.content.addIdea')"
                data-cy="content-lane-add"
                @click="emit('add')"
              />
            </template>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { POST_STATUS_CLASSES, POST_STATUS_ICONS } from '~/constants/marketing'

const props = defineProps<{
  cards: ContentCard[]
  loading?: boolean
  canAdd?: boolean
  // The card whose next step is being saved.
  busyId?: number | null
}>()
const emit = defineEmits<{ open: [card: ContentCard], next: [card: ContentCard], add: [] }>()

// The idea lane keeps to the first few; the Ideas page has them all.
const IDEAS_SHOWN = 5

const { t } = useI18n()
const userStore = useUserStore()
const { channelLabel, stageLabel } = useMarketingLabels()
const { headerTintOf, bodyTintOf, borderTintOf } = usePipelineStageColors()

const isPhone = usePhoneBoard()
const phoneStage = ref<string>(userStore.effectiveRole === 'Operation' ? 'production' : 'script')

const allLanes = computed(() => CONTENT_BOARD_STAGES.map((stage) => {
  const cards = sortContentCards(props.cards.filter(card => card.stage === stage), stage)
  return { stage, cards, shown: stage === 'idea' ? cards.slice(0, IDEAS_SHOWN) : cards, color: CONTENT_STAGE_COLORS[stage], label: stageLabel(stage) }
}))
const lanes = computed(() => (isPhone.value ? allLanes.value.filter(lane => lane.stage === phoneStage.value) : allLanes.value))
const phoneOptions = computed<Select[]>(() => allLanes.value.map(lane => ({ value: lane.stage, label: `${lane.label} (${lane.cards.length})` })))

const boardRef = useTemplateRef<HTMLElement>('boardRef')
const laneHeight = useLaneHeight(boardRef)
const { canScroll, update, scrollBy } = useScrollCues(boardRef)
</script>
