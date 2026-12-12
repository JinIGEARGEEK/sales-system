<template>
  <!-- An Admin stage list ordered by dragging (CRM Settings: Pipeline
       Stages, Lead Statuses, Potential Customer Stages). Each row: a drag
       handle (also the keyboard handle: Alt+Up/Down moves the row), its
       position, the name with the page's own facts (#meta), Move up/down
       buttons and the Edit/Deactivate menu. Emits `move(id, toIndex)`; the
       panel saves it (useStageReorder). -->
  <div :aria-busy="loading || saving" :data-cy="dataCy">
    <div v-if="loading && rows.length === 0" class="flex flex-col gap-2">
      <USkeleton v-for="n in 4" :key="n" class="h-14 w-full" />
    </div>
    <p v-else-if="rows.length === 0" class="py-6 text-center text-sm text-(--color-gray)">{{ t('admin.pipelineConfig.order.empty') }}</p>
    <template v-else>
      <p :id="hintId" class="mb-2 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.order.hint') }}</p>
      <ol class="flex flex-col gap-2" :aria-describedby="hintId">
        <li
          v-for="(row, index) in rows"
          :key="row.id"
          class="flex items-center gap-2 rounded-lg border bg-white px-2 py-2 transition-colors sm:gap-3"
          :class="[
            dropIndex === index && dragId !== null && dragId !== row.id ? 'border-(--color-primary) ring-2 ring-(--color-primary)/30' : 'border-(--color-light-gray-2)',
            dragId === row.id ? 'opacity-50' : '',
          ]"
          :draggable="!saving"
          data-cy="stage-order-row"
          :data-stage-name="row.name"
          @dragstart="onDragStart($event, row.id)"
          @dragover.prevent="onDragOver(index)"
          @drop.prevent="onDrop(index)"
          @dragend="onDragEnd"
        >
          <UButton
            icon="material-symbols:drag-indicator"
            color="neutral"
            variant="ghost"
            size="sm"
            class="shrink-0 cursor-grab active:cursor-grabbing"
            :aria-label="t('admin.pipelineConfig.order.handle', { name: row.name, position: index + 1, total: rows.length })"
            data-cy="stage-order-handle"
            @keydown="onHandleKeydown($event, row.id, index)"
          />
          <span class="w-6 shrink-0 text-center text-sm text-(--color-gray) tabular-nums" aria-hidden="true">{{ index + 1 }}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium" :class="row.is_active ? '' : 'text-(--color-gray)'">{{ row.name }}</p>
            <div class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--color-gray)">
              <slot name="meta" :row="row" />
            </div>
          </div>
          <div class="flex shrink-0 items-center">
            <UButton
              icon="material-symbols:arrow-upward"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('admin.pipelineConfig.order.moveUp', { name: row.name })"
              :disabled="index === 0"
              data-cy="stage-order-up"
              @click="emit('move', row.id, index - 1)"
            />
            <UButton
              icon="material-symbols:arrow-downward"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('admin.pipelineConfig.order.moveDown', { name: row.name })"
              :disabled="index === rows.length - 1"
              data-cy="stage-order-down"
              @click="emit('move', row.id, index + 1)"
            />
            <UDropdownMenu :items="menuItems(row)" :content="{ align: 'end' }">
              <UButton
                icon="material-symbols:more-vert"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="t('admin.pipelineConfig.order.actions', { name: row.name })"
                data-cy="stage-order-menu"
              />
            </UDropdownMenu>
          </div>
        </li>
      </ol>
    </template>
  </div>
</template>

<script setup lang="ts" generic="T extends { id: number, name: string, is_active: boolean }">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  // In board order (useStageReorder's rows).
  rows: T[]
  loading?: boolean
  saving?: boolean
  dataCy?: string
}>()

const emit = defineEmits<{
  move: [id: number, toIndex: number]
  edit: [row: T]
  deactivate: [row: T]
}>()

const { t } = useI18n()
const hintId = useId()

const menuItems = (row: T): DropdownMenuItem[] => [
  { label: t('admin.pipelineConfig.edit'), icon: 'material-symbols:edit-outline', onSelect: () => emit('edit', row) },
  ...(row.is_active
    ? [{ label: t('admin.pipelineConfig.deactivate'), icon: 'material-symbols:block', color: 'warning' as const, onSelect: () => emit('deactivate', row) }]
    : []),
]

// Native HTML5 drag and drop: the row being dragged and where it would land.
const dragId = ref<number | null>(null)
const dropIndex = ref<number | null>(null)

const onDragStart = (event: DragEvent, id: number) => {
  if (props.saving) return
  dragId.value = id
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    // Firefox starts a drag only with some data set.
    event.dataTransfer.setData('text/plain', String(id))
  }
}
const onDragOver = (index: number) => {
  if (dragId.value !== null) dropIndex.value = index
}
const onDrop = (index: number) => {
  const id = dragId.value
  onDragEnd()
  if (id !== null) emit('move', id, index)
}
const onDragEnd = () => {
  dragId.value = null
  dropIndex.value = null
}

// Alt+Up / Alt+Down on the handle moves the row (focus follows it). The
// controls stay enabled while a move saves (a disabled button drops focus);
// useStageReorder ignores a move until the previous one is saved.
const onHandleKeydown = async (event: KeyboardEvent, id: number, index: number) => {
  if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
  event.preventDefault()
  const to = event.key === 'ArrowUp' ? index - 1 : index + 1
  if (to < 0 || to >= props.rows.length) return
  const handle = event.currentTarget as HTMLElement | null
  emit('move', id, to)
  await nextTick()
  // The row re-renders in its new place (same key, same element): keep focus.
  handle?.focus()
}
</script>
