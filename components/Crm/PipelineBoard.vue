<template>
  <!-- Desktop/tablet: drag-and-drop columns side by side. Native HTML5 drag
       doesn't suit touch: a tablet holds a card to drag it instead
       (useTouchCardDrag), and phones (usePhoneBoard) get the board further
       down. -->
  <!-- Lanes are as tall as fits on screen below the board's top (at most
       575px, at least 360px; useLaneHeight), same as the Overview Pipeline's
       lanes; their cards scroll inside them. Like the Overview Pipeline, the
       board gets edge cues while lanes sit off-screen and rounds its
       clipping edges to the lanes' rounded-lg (useScrollCues). -->
  <!-- Rebuilt when a mouse is plugged in or out (key): SortableJS strips the
       cards' `draggable` on its way out. -->
  <div v-if="!isPhoneBoard" :key="isTouchScreen ? 'touch' : 'mouse'" class="relative" @dragover.capture="onEdgeDragOver">
  <!-- Read out on every card (aria-describedby): the keyboard moves. -->
  <span :id="keyboardHintId" class="sr-only">{{ t('crm.components.pipelineBoard.keyboardHint') }}</span>
  <CrmKanbanScrollCues :can-scroll="canScroll" data-cy="pipeline" @scroll="scrollBy" />
  <div ref="boardRef" class="scrollbar-thin scroll-edge-rounded flex items-stretch gap-4 overflow-x-auto pb-1.5 [--scroll-edge-radius:0.5rem] motion-reduce:scroll-auto" :class="{ 'scroll-smooth': !dragging }" :style="{ '--lane-h': laneHeight, ...edgeStyle }" @scroll.passive="update">
    <div
      v-for="column in columns"
      :key="column.value"
      class="flex h-(--lane-h) w-64 shrink-0 flex-col overflow-hidden rounded-lg border shadow-xl"
      :style="{ borderColor: borderTint(String(column.value)) }"
      :data-cy="`pipeline-column-${column.value}`"
      @dragover="onLaneDragOver($event, column.value)"
      @drop="onDrop(column.value)"
    >
      <div
        class="flex items-start justify-between gap-2 border-b border-white/40 px-3 py-2 backdrop-blur-2xl"
        :style="{ backgroundColor: headerTint(String(column.value)) }"
      >
        <div class="flex min-w-0 flex-col">
          <span class="text-sm font-medium text-white">{{ column.label }}</span>
          <span class="text-[11px] text-white/70">{{ stageDescription(String(column.value)) }}</span>
          <!-- Optional per-lane figure under the title (the Deals board's
               lane value + weighted value): white text on the header tint. -->
          <slot name="column-summary" :column="column" />
        </div>
        <span class="shrink-0 rounded-full bg-white/25 px-2 py-0.5 text-xs font-medium text-white">
          {{ columnCounts?.[column.value] ?? (grouped[column.value]?.length || 0) }}
        </span>
      </div>

      <div
        class="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 backdrop-blur-xl"
        :class="{ 'cursor-pointer': allowQuickAdd && !isLocked(column.value) }"
        :style="{ backgroundColor: bodyTint(String(column.value)) }"
        :data-drag-lane="column.value"
        :data-drag-locked="isLocked(column.value)"
        @click.self="onEmptyAreaClick(column.value)"
      >
        <!-- First load: placeholder cards instead of an empty lane that
             would read as "nothing here". -->
        <template v-if="loading">
          <USkeleton
            v-for="i in SKELETON_CARDS"
            :key="`skeleton-${column.value}-${i}`"
            class="h-[104px] w-full rounded-lg"
            :data-cy="`pipeline-skeleton-${column.value}`"
          />
        </template>
        <template v-for="(item, idx) in loading ? [] : grouped[column.value] || []" :key="`${item._type}-${item.id}`">
          <!-- Trello-style "insert here" gap: invisible until hovered, sits
               above every card (including the first) so a card can be added
               ahead of any existing one, not just appended at the bottom. -->
          <button
            v-if="allowQuickAdd && !isLocked(column.value)"
            type="button"
            :aria-label="t('crm.components.pipelineBoard.addInColumn')"
            class="-my-1 flex h-2 shrink-0 pointer-coarse:hidden cursor-pointer items-center opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100"
            @click="emitAddInColumn(column.value)"
          >
            <span class="h-px flex-1 border-t border-dashed border-(--color-gray)" />
            <UIcon name="material-symbols:add-circle" class="mx-1 size-4 shrink-0 text-(--color-gray)" />
            <span class="h-px flex-1 border-t border-dashed border-(--color-gray)" />
          </button>

          <!-- Drag-reorder insertion indicator; only visible mid-drag,
               driven by dropTarget rather than hover/click like the
               quick-add gap above. Marks where the dragged card will land
               within this lane if dropped now, including reordering among
               its own current siblings (not just moving between lanes). -->
          <div
            v-if="isDropTargetAt(String(column.value), idx)"
            class="-my-1 h-1 shrink-0 rounded-full bg-(--color-primary)"
          />

          <div class="group relative pointer-coarse:select-none [-webkit-touch-callout:none]" :data-drag-card="cardKey(item)">
            <!-- A locked lane's cards (lockedColumns) open on click but
                 don't drag, move or take Shift + arrows. -->
            <div
              :draggable="!isTouchScreen && !isLocked(column.value)"
              role="button"
              tabindex="0"
              :data-cy="`pipeline-card-${item._type}-${item.id}`"
              :aria-describedby="isLocked(column.value) ? undefined : keyboardHintId"
              :aria-keyshortcuts="isLocked(column.value) ? undefined : 'ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight'"
              class="flex min-h-[104px] flex-col justify-between rounded-lg border border-(--color-card-border) bg-white p-3 pointer-coarse:pr-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
              :class="isLocked(column.value) ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'"
              @dragstart="onDragStart(item)"
              @dragend="onDragEnd"
              @dragover.prevent.stop="onCardDragOver($event, String(column.value), idx)"
              @click="onCardSelect(item)"
              @keydown.enter.space.prevent="onCardSelect(item)"
              @keydown="onCardKeydown($event, item, String(column.value), idx)"
            >
              <slot name="card" :item="item" />
            </div>
            <!-- Non-drag move (keyboard / no mouse): a sibling of the card, not
                 inside it, so it isn't a button nested in a button. Hidden
                 until the card is hovered or anything in it has focus; always
                 there on touch screens, which can't hover. Emits
                 the same `move` as a drop, so the caller's lost-reason /
                 Won hand-off applies. -->
            <UDropdownMenu v-if="!isLocked(column.value)" :items="moveMenuItems(item)" :content="{ align: 'end' }">
              <UButton
                icon="material-symbols:more-horiz"
                variant="ghost"
                color="neutral"
                size="xs"
                data-no-drag
                class="absolute right-1 bottom-1 pointer-coarse:right-0 pointer-coarse:bottom-0 pointer-coarse:size-11 pointer-coarse:justify-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 data-[state=open]:opacity-100"
                :aria-label="t('crm.components.pipelineBoard.moveMenu')"
                :data-cy="`pipeline-move-${item._type}-${item.id}`"
              />
            </UDropdownMenu>
          </div>
        </template>
        <div
          v-if="isDropTargetAt(String(column.value), grouped[column.value]?.length || 0)"
          class="-my-1 h-1 shrink-0 rounded-full bg-(--color-primary)"
        />

        <!-- Static "+ Add" row: always visible under the last card (or
             alone, in an empty lane), same as Trello's persistent "+ Add a
             card" rather than only appearing once the lane is empty. -->
        <button
          v-if="allowQuickAdd && !loading && !isLocked(column.value)"
          type="button"
          :data-cy="`pipeline-add-${column.value}`"
          class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg py-2 pointer-coarse:min-h-11 text-xs text-(--color-gray) transition-colors hover:text-(--color-black) focus-visible:outline-2 focus-visible:outline-(--color-primary)"
          @click="emitAddInColumn(column.value)"
        >
          <UIcon name="material-symbols:add" class="size-4" />
          {{ t('crm.components.pipelineBoard.addInColumn') }}
        </button>
        <div v-else-if="!loading && !grouped[column.value]?.length" class="py-4 text-center text-xs text-(--color-gray)">
          {{ t('crm.components.pipelineBoard.noItems') }}
        </div>

        <!-- Optional per-column "Load more" affordance (e.g. paginated Deals):
             composed by the caller since only it knows loaded-vs-total counts. -->
        <slot name="column-footer" :column="column" />
      </div>
    </div>
  </div>
  </div>

  <!-- Phones: a Trello-style board. One lane fills most of the screen with the
  next one peeking, swiped sideways with snapping; chips above jump to a lane.
  Hold a card to drag it (useTouchCardDrag), or use its "Move to" button. -->
  <div v-else data-cy="pipeline-mobile">
    <div ref="chipsRef" class="scrollbar-hide mb-2 flex gap-2 overflow-x-auto">
      <button
        v-for="(column, index) in columns"
        :key="column.value"
        type="button"
        class="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-xs"
        :class="activeLane === index ? 'border-transparent text-white' : 'border-(--color-card-border) bg-white/70'"
        :style="activeLane === index ? { backgroundColor: headerTint(String(column.value)) } : undefined"
        :aria-current="activeLane === index ? 'true' : undefined"
        :data-cy="`pipeline-chip-${column.value}`"
        @click="goToLane(index)"
      >
        {{ column.label }}
        <span class="tabular-nums">{{ laneCount(column.value) }}</span>
      </button>
    </div>

    <!-- Snapping is off mid-drag, or it fights the drag's edge scrolling. -->
    <div
      ref="mobileRef"
      class="scrollbar-hide relative flex h-[calc(100dvh-var(--layout-header-height)-var(--layout-bottom-nav-height)-env(safe-area-inset-bottom)-var(--layout-banner-height,0px)-5rem)] min-h-96 gap-3 md:h-[calc(100dvh-var(--layout-header-height)-var(--layout-banner-height,0px)-5rem)] md:min-h-60 overflow-x-auto overscroll-x-contain"
      :class="{ 'snap-x snap-mandatory': !dragging }"
      @scroll.passive="onMobileScroll"
    >
      <div
        v-for="column in columns"
        :key="column.value"
        class="flex w-[85%] shrink-0 snap-start md:w-72 flex-col overflow-hidden rounded-lg border"
        :style="{ borderColor: borderTint(String(column.value)) }"
        :data-cy="`pipeline-mobile-column-${column.value}`"
      >
        <div
          class="flex items-start justify-between gap-2 px-3 py-2 backdrop-blur-2xl"
          :style="{ backgroundColor: headerTint(String(column.value)) }"
        >
          <div class="flex min-w-0 flex-col">
            <span class="text-sm font-medium text-white">{{ column.label }}</span>
            <span class="text-[11px] text-white/70">{{ stageDescription(String(column.value)) }}</span>
            <slot name="column-summary" :column="column" />
          </div>
          <span class="shrink-0 rounded-full bg-white/25 px-2 py-0.5 text-xs font-medium text-white">
            {{ laneCount(column.value) }}
          </span>
        </div>

        <div
          class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain p-3 backdrop-blur-xl"
          :style="{ backgroundColor: bodyTint(String(column.value)) }"
          :data-drag-lane="column.value"
          :data-drag-locked="isLocked(column.value)"
        >
          <template v-if="loading">
            <USkeleton v-for="i in SKELETON_CARDS" :key="`mobile-skeleton-${column.value}-${i}`" class="h-24 w-full shrink-0 rounded-lg" />
          </template>
          <div
            v-for="item in loading ? [] : grouped[column.value] || []"
            :key="`${item._type}-${item.id}`"
            class="flex shrink-0 items-start gap-1 rounded-lg border border-(--color-card-border) bg-white p-3 select-none [-webkit-touch-callout:none]"
            :data-drag-card="cardKey(item)"
            :data-cy="`pipeline-mobile-card-${item._type}-${item.id}`"
          >
            <div
              role="button"
              tabindex="0"
              class="min-w-0 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
              @click="onCardSelect(item)"
              @keydown.enter.space.prevent="onCardSelect(item)"
            >
              <slot name="card" :item="item" />
            </div>
            <UButton
              v-if="!isLocked(column.value)"
              icon="material-symbols:more-horiz"
              variant="ghost"
              color="neutral"
              size="sm"
              class="-mt-3 -mr-3 size-11 shrink-0 justify-center"
              data-no-drag
              :aria-label="t('crm.components.pipelineBoard.moveMenu')"
              :data-cy="`pipeline-mobile-move-${item._type}-${item.id}`"
              @click="openMoveSheet(item)"
            />
          </div>
          <div v-if="!loading && !grouped[column.value]?.length" class="py-4 text-center text-xs text-(--color-gray)">
            {{ t('crm.components.pipelineBoard.noItems') }}
          </div>
        </div>

        <!-- Pinned under the cards, like Trello's "+ Add a card". -->
        <div class="flex flex-col px-3 pb-1 empty:hidden" :style="{ backgroundColor: bodyTint(String(column.value)) }">
          <button
            v-if="allowQuickAdd && !loading && !isLocked(column.value)"
            type="button"
            class="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg min-h-11 text-xs text-(--color-gray)"
            :data-cy="`pipeline-mobile-add-${column.value}`"
            @click="emitAddInColumn(column.value)"
          >
            <UIcon name="material-symbols:add" class="size-4" />
            {{ t('crm.components.pipelineBoard.addInColumn') }}
          </button>
          <slot name="column-footer" :column="column" />
        </div>
      </div>
    </div>

    <!-- A drawer, so it also closes with a swipe down. -->
    <UDrawer
      v-model:open="moveSheetOpen"
      :title="t('crm.components.pipelineBoard.moveMenu')"
      :content="moveSheetContent"
      :ui="{ container: moveSheetScrolls ? '' : 'touch-none', title: 'font-medium' }"
    >
      <template #body>
        <div ref="moveListRef" class="flex flex-col gap-2 pb-[env(safe-area-inset-bottom)]">
          <UButton
            v-for="column in moveTargets"
            :key="column.value"
            block
            size="lg"
            class="min-h-11"
            color="neutral"
            variant="outline"
            :label="column.label"
            :data-cy="`pipeline-move-to-${column.value}`"
            @click="pickMoveTarget(column.value)"
          />
          <UButton
            block
            size="lg"
            class="min-h-11"
            color="neutral"
            variant="ghost"
            :label="t('crm.components.pipelineBoard.moveCancel')"
            data-cy="pipeline-move-cancel"
            @click="() => { moveSheetOpen = false }"
          />
        </div>
      </template>
    </UDrawer>
  </div>
</template>

<script setup lang="ts" generic="T extends BoardCardBase">
import { useI18n } from 'vue-i18n'
import type { StageEntity } from '~/composables/utils/usePipelineStageColors'
import type { BoardPlace } from '~/composables/utils/useBoardPlace'

const { t } = useI18n()
const isPhoneBoard = usePhoneBoard()
const isTouchScreen = useTouchScreen()

// Generic over the caller's own card type (`BoardCardBase` in
// interfaces/crm.d.ts narrowed to what that board holds: Deals + Leads on
// the Deals board, Prospects on the Prospects board), so @move/@select and
// the #card slot hand back that narrower type instead of the full union.
type PipelineCard = T

const props = defineProps<{
  columns: Select[]
  items: PipelineCard[]
  // Optional override for the header's count badge, keyed by column.value;
  // lets a caller show a server-side total (e.g. Deals paginated per stage)
  // instead of the number of items actually loaded/rendered in that column.
  // Falls back to grouped[column.value]?.length when a column is absent/undefined.
  columnCounts?: Record<string, number>
  // Opt-in per caller. `addInColumn` always means "create a new item of
  // *this* board's own primary entity in this lane": on the Deals board a
  // lane can already hold both Deal and Lead cards, but a blank-area click
  // still only ever creates a Deal (mirroring the header's own "+ Add Deal"
  // button), never a Lead.
  allowQuickAdd?: boolean
  // Whose stages these columns are ('deal' on the Deals board, 'prospect' on
  // the Prospects board): stage colors/descriptions then come only from that
  // entity's own config, so a same-named stage of another entity can't leak
  // its color in (see usePipelineStageColors).
  entity?: StageEntity
  // The caller's first fetch is still in flight: every lane shows skeleton
  // cards (and no "+ Add"/"No items" row) until it settles.
  loading?: boolean
  // Lanes that only show where records went (the Potential Customers
  // board's Converted lane): nothing is dropped or quick-added into them, and
  // their cards open on click but aren't dragged or moved out. Left out of
  // every "Move to" choice.
  lockedColumns?: string[]
  // A board whose lanes aren't Deal/Lead/Prospect stages (the Team Board's
  // fixed lanes) names each lane's colour and subtitle itself, keyed by
  // column.value; a lane it leaves out falls back to the stage lookup.
  laneColors?: Record<string, string>
  laneDescriptions?: Record<string, string>
}>()

const isLocked = (value: string | number) => !!props.lockedColumns?.includes(String(value))
// Where a card may be moved: every lane but the locked ones.
const movableColumns = computed(() => props.columns.filter(column => !isLocked(column.value)))

const SKELETON_CARDS = 3

const {
  getColumnHeaderTint, getColumnTint, getColumnBorderTint, getStageDescription,
  headerTintOf, bodyTintOf, borderTintOf,
} = usePipelineStageColors()

const headerTint = (value: string) => props.laneColors?.[value] ? headerTintOf(props.laneColors[value]) : getColumnHeaderTint(value, props.entity)
const bodyTint = (value: string) => props.laneColors?.[value] ? bodyTintOf(props.laneColors[value]) : getColumnTint(value, props.entity)
const borderTint = (value: string) => props.laneColors?.[value] ? borderTintOf(props.laneColors[value]) : getColumnBorderTint(value, props.entity)
const stageDescription = (value: string) => props.laneDescriptions?.[value] ?? getStageDescription(value, props.entity)

const emit = defineEmits<{
  // position is the drag's own computed insertion point within newValue's
  // lane (undefined for the "Move to" menu and sheet, which have no drag geometry
  // to compute one from: the backend then auto-appends to the lane's end).
  move: [item: PipelineCard, newValue: string, position?: number]
  select: [item: PipelineCard]
  addInColumn: [value: string]
}>()

// Shared by the hover "insert here" gaps and the static "+ Add" rows
// (desktop and mobile): keeps the `column.value` -> string cast (`Select`'s
// value can be a number) in one place.
const emitAddInColumn = (value: string | number) => emit('addInColumn', String(value))

// Bound via `@click.self` on the desktop lane's own background (not `.card`
// or the mobile lane, which has no leftover background to click below its
// last card): fires on any click that lands on the lane container itself
// rather than bubbling up from a card, whether the lane is empty or just has
// blank space below its cards. Mouse-only convenience by design: the lane
// background isn't focusable, and keyboard/screen-reader users get the same
// action from the always-rendered static "+ Add" <button> at the bottom of
// every lane (plus the focusable "insert here" gaps between cards).
const onEmptyAreaClick = (value: string | number) => {
  if (props.allowQuickAdd && !isLocked(value)) emitAddInColumn(value)
}

const draggingItem = ref<PipelineCard | null>(null)

// Where the dragged card would land if dropped right now: set by
// onCardDragOver/onColumnDragOver as the pointer moves, read by onDrop to
// compute the actual position and by isDropTargetAt to render the insertion
// indicator. `index` is a position within the *displayed* (position-sorted)
// list for `lane`, including the dragged card's own current slot if it's
// being reordered within its own lane.
const dropTarget = ref<{ lane: string, index: number } | null>(null)

// Phone drag: SortableJS is holding the lanes' DOM, so a refetch landing
// mid-drag waits until the card is let go.
const heldItems = shallowRef<PipelineCard[] | null>(null)

const grouped = computed(() => {
  const result: Record<string, PipelineCard[]> = {}
  for (const item of heldItems.value ?? props.items) {
    (result[item._lane] ||= []).push(item)
  }
  for (const lane of Object.keys(result)) {
    result[lane]!.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  }
  return result
})

const isDropTargetAt = (lane: string, index: number) =>
  !!draggingItem.value && dropTarget.value?.lane === lane && dropTarget.value.index === index

const onDragStart = (item: PipelineCard) => {
  draggingItem.value = item
}

const onDragEnd = () => {
  draggingItem.value = null
  dropTarget.value = null
}

// Bound with .stop so it doesn't also bubble into onColumnDragOver below:
// hovering a specific card always wins over the column's own "append at the
// end" fallback.
const onCardDragOver = (event: DragEvent, lane: string, index: number) => {
  if (!draggingItem.value || isLocked(lane)) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const insertBefore = event.clientY < rect.top + rect.height / 2
  dropTarget.value = { lane, index: insertBefore ? index : index + 1 }
}

// Fires for dragover anywhere in a lane that isn't over a specific card
// (blank space below the last card, or an empty lane): appends at the end.
const onColumnDragOver = (columnValue: string | number) => {
  if (!draggingItem.value || isLocked(columnValue)) return
  const lane = String(columnValue)
  dropTarget.value = { lane, index: grouped.value[lane]?.length || 0 }
}

// Computes the fractional position to persist for a drop at `index` within
// `lane`'s displayed (position-sorted) list: the midpoint of its new
// neighbors' real Position values, excluding the dragged card itself from
// that neighbor lookup so reordering within its own lane works. See
// Deal.Position's doc comment (sales-system-api models/deal.go) for the full
// per-lane fractional-index scheme this mirrors.
//
// `index` comes from dropTarget/onColumnDragOver's fallback, both computed
// against the lane's full (unfiltered) displayed list: for a same-lane
// reorder that list still includes the dragged card itself, so once it's
// filtered out below, every slot after the dragged card's own current one
// shifts left by one. Without correcting for that, dropping a card anywhere
// after its own current position landed one slot short of where it visually
// appeared to go (e.g. "move to the very end" silently became "move to
// second-to-last").
const computeDropPosition = (lane: string, index: number, dragged: PipelineCard): number => {
  const laneItems = grouped.value[lane] || []
  const draggedIndex = laneItems.findIndex(i => i._type === dragged._type && i.id === dragged.id)
  const adjustedIndex = draggedIndex !== -1 && draggedIndex < index ? index - 1 : index
  const siblings = laneItems.filter(i => !(i._type === dragged._type && i.id === dragged.id))
  const prev = siblings[adjustedIndex - 1]
  const next = siblings[adjustedIndex]
  if (prev && next) return (prev.position + next.position) / 2
  if (prev) return prev.position + 1
  if (next) return next.position - 1
  return 1
}

// A locked lane doesn't call preventDefault, so the browser shows "no drop"
// over it and never fires its drop.
const onLaneDragOver = (event: DragEvent, columnValue: string | number) => {
  if (isLocked(columnValue)) return
  event.preventDefault()
  onColumnDragOver(columnValue)
}

const onDrop = (columnValue: string | number) => {
  const dragged = draggingItem.value
  if (!dragged || isLocked(columnValue)) return
  const lane = String(columnValue)
  const index = dropTarget.value?.lane === lane ? dropTarget.value.index : (grouped.value[lane]?.length || 0)
  const position = computeDropPosition(lane, index, dragged)
  emit('move', dragged, lane, position)
  draggingItem.value = null
  dropTarget.value = null
}

// Desktop card's "Move to…" menu: every other column. No position, like the
// phone's move sheet: the backend appends to the target lane's end.
const moveMenuItems = (item: PipelineCard) => movableColumns.value
  .filter(column => String(column.value) !== item._lane)
  .map(column => ({
    label: t('crm.components.pipelineBoard.moveTo', { stage: column.label }),
    onSelect: () => emit('move', item, String(column.value)),
  }))

// Keyboard on a focused desktop card: arrows go to the card above/below or
// the nearest card in the next non-empty stage left/right; Shift + arrows
// move the card itself (up/down within its lane, left/right one stage over,
// keeping its row where possible) through the same `move` as a drop. Focus
// follows the moved card: the caller re-renders it in its new lane when the
// API answers (often via a refetch), so for a few seconds every re-render
// puts focus back on it; but only if focus fell to the page, never away
// from a dialog the move opened (Lost reason, reopen confirm) or a card the
// user has since moved to.
const cardSelector = (item: PipelineCard) => `[data-cy="pipeline-card-${item._type}-${item.id}"]`
const focusCard = (item: PipelineCard | undefined) => {
  if (!item) return
  boardRef.value?.querySelector<HTMLElement>(cardSelector(item))?.focus()
}
const REFOCUS_WINDOW_MS = 5000
let pendingFocus: { item: PipelineCard, until: number } | null = null
const restorePendingFocus = () => {
  if (!pendingFocus) return
  if (Date.now() > pendingFocus.until) {
    pendingFocus = null
    return
  }
  const active = document.activeElement
  if (!active || active === document.body) focusCard(pendingFocus.item)
}
watch(grouped, restorePendingFocus, { flush: 'post' })
const refocusAfterMove = (item: PipelineCard) => {
  pendingFocus = { item, until: Date.now() + REFOCUS_WINDOW_MS }
}

const onCardKeydown = (event: KeyboardEvent, item: PipelineCard, lane: string, idx: number) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const vertical = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
  const horizontal = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
  if (!vertical && !horizontal) return
  event.preventDefault()
  const laneItems = grouped.value[lane] || []
  const laneIndex = props.columns.findIndex(column => String(column.value) === lane)

  if (!event.shiftKey) {
    if (vertical) return focusCard(laneItems[idx + vertical])
    for (let i = laneIndex + horizontal; i >= 0 && i < props.columns.length; i += horizontal) {
      const target = grouped.value[String(props.columns[i]!.value)] || []
      if (target.length) return focusCard(target[Math.min(idx, target.length - 1)])
    }
    return
  }

  if (isLocked(lane)) return
  if (vertical) {
    const to = idx + vertical
    if (to < 0 || to >= laneItems.length) return
    // Insert before the card above, or after the card below.
    emit('move', item, lane, computeDropPosition(lane, vertical < 0 ? to : to + 1, item))
  } else {
    const column = props.columns[laneIndex + horizontal]
    if (!column || isLocked(column.value)) return
    const target = String(column.value)
    emit('move', item, target, computeDropPosition(target, Math.min(idx, grouped.value[target]?.length || 0), item))
  }
  refocusAfterMove(item)
}

// ── Phone board ────────────────────────────────────────────────────────
const cardKey = (item: PipelineCard) => `${item._type}-${item.id}`
const laneCount = (value: string | number) => props.columnCounts?.[value] ?? (grouped.value[value]?.length || 0)

// The "Move to" sheet: the card it was opened for (kept while it closes, so
// the list doesn't change on the way out).
const moveSheetOpen = ref(false)
const moving = shallowRef<PipelineCard | null>(null)
const moveTargets = computed(() => movableColumns.value.filter(column => String(column.value) !== moving.value?._lane))
// The drawer's body scrolls, so the browser would take a swipe over it and
// cancel the drawer's own drag, leaving it stuck half way: no browser panning
// while the list fits, and a cancelled drag counts as let go when it doesn't.
const moveListRef = useTemplateRef<HTMLElement>('moveListRef')
const moveSheetScrolls = ref(false)
watch(moveListRef, (el) => {
  const scroller = el?.closest('.overflow-y-auto')
  moveSheetScrolls.value = !!scroller && scroller.scrollHeight > scroller.clientHeight + 1
}, { flush: 'post' })
// `object`: Nuxt UI passes listeners on, but its type doesn't list this one.
const moveSheetContent: object = {
  onPointercancel: (event: PointerEvent) => event.currentTarget?.dispatchEvent(new PointerEvent('pointerup', event)),
}
const openMoveSheet = (item: PipelineCard) => {
  moving.value = item
  moveSheetOpen.value = true
}
const pickMoveTarget = (value: string | number) => {
  const item = moving.value
  moveSheetOpen.value = false
  if (item) emit('move', item, String(value))
}

// The chip of the lane at the board's left edge is the current one; scrolled
// to the end, the last lane is (it can't reach the left edge).
const mobileRef = useTemplateRef<HTMLElement>('mobileRef')
// The side-by-side board's scroller (desktop, tablets).
const boardRef = useTemplateRef<HTMLElement>('boardRef')
const chipsRef = useTemplateRef<HTMLElement>('chipsRef')
const activeLane = ref(0)
const laneElements = () => Array.from(mobileRef.value?.children ?? []) as HTMLElement[]
const onMobileScroll = () => {
  const el = mobileRef.value
  if (!el) return
  const lanes = laneElements()
  const atEnd = el.scrollLeft > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
  const distance = (lane: HTMLElement) => Math.abs(lane.offsetLeft - el.scrollLeft)
  activeLane.value = atEnd
    ? lanes.length - 1
    : lanes.reduce((best, lane, i) => (distance(lane) < distance(lanes[best]!) ? i : best), 0)
}
const scrollBehavior = () => (prefersReducedMotion() ? 'instant' : 'smooth')
const goToLane = (index: number) => {
  const lane = laneElements()[index]
  if (lane) mobileRef.value?.scrollTo({ left: lane.offsetLeft, behavior: scrollBehavior() })
}
// The board reopens where the viewer left it (useBoardPlace): the lane as
// soon as the lanes exist, its own scroll once its cards do.
const pagePath = useRoute().path
const savePlace = (top = 0) => {
  const column = props.columns[activeLane.value]
  if (column) saveBoardPlace(pagePath, { lane: String(column.value), top })
}
let place: BoardPlace | null = null
let laneRestored = false
const restorePlace = () => {
  const index = props.columns.findIndex(column => String(column.value) === place?.lane)
  const lane = laneElements()[index]
  if (!place || !lane) return
  if (!laneRestored) {
    mobileRef.value!.scrollLeft = lane.offsetLeft
    laneRestored = true
  }
  if (props.loading || !grouped.value[place.lane]?.length) return
  lane.querySelector('[data-drag-lane]')!.scrollTop = place.top
  place = null
}
watch(mobileRef, (el) => {
  place = el ? readBoardPlace(pagePath) : null
  laneRestored = false
}, { flush: 'post' })
watch([mobileRef, () => props.columns, () => props.loading, grouped], restorePlace, { flush: 'post' })

// Keeps the current chip in view without scrolling the page.
watch(activeLane, (index) => {
  savePlace()
  const row = chipsRef.value
  const chip = row?.children[index] as HTMLElement | undefined
  if (row && chip) row.scrollTo({ left: chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: scrollBehavior() })
})

const { dragging, justDragged } = useTouchCardDrag(() => (isPhoneBoard.value ? mobileRef.value : isTouchScreen.value ? boardRef.value : null), {
  watchSource: () => [props.loading, props.columns.map(column => column.value).join(), props.lockedColumns?.join()].join('|'),
  onDrop: ({ key, from, to, oldIndex, newIndex }) => {
    const item = grouped.value[from]?.find(card => cardKey(card) === key)
    if (!item || (from === to && oldIndex === newIndex)) return
    // computeDropPosition counts the dragged card's own slot within its lane.
    const index = from === to && newIndex > oldIndex ? newIndex + 1 : newIndex
    emit('move', item, to, computeDropPosition(to, index, item))
  },
})

watch(dragging, (on) => { heldItems.value = on ? props.items : null }, { flush: 'sync' })

const onCardSelect = (item: PipelineCard) => {
  if (justDragged()) return
  if (!isPhoneBoard.value) return emit('select', item)
  const index = props.columns.findIndex(column => String(column.value) === item._lane)
  // A card in the peeking lane keeps the current lane as the place.
  savePlace(index === activeLane.value ? laneElements()[index]?.querySelector('[data-drag-lane]')?.scrollTop : 0)
  emit('select', item)
}

// pb-1.5 under the lanes + the board's 8px scrollbar (scrollbar-thin) + the
// page's p-5.
const laneHeight = useLaneHeight(boardRef, { bottomGap: 34 })
const { canScroll, edgeStyle, update, refresh, scrollBy } = useScrollCues(boardRef)
// Dragging a card near the board's left/right edge scrolls it along.
const { onDragOver: onEdgeDragOver } = useDragEdgeScroll(boardRef, () => !!draggingItem.value)
const keyboardHintId = useId()
watch(() => props.columns.length, refresh)
</script>
