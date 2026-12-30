<template>
  <!-- A sheet of numbers: one row per post, channel or account, one box per
  count. Cells copied from a spreadsheet fill it from the box they are pasted
  into. On a phone each row stands on its own, with its boxes labelled. -->
  <div :style="{ '--count-columns': `minmax(0, 1fr) repeat(${fields.length}, minmax(4.75rem, ${fields.length === 1 ? '9rem' : '5.75rem'}))` }">
    <div class="hidden gap-2 border-b border-(--color-light-gray-2) pb-1.5 text-xs text-(--color-gray) md:grid md:grid-cols-(--count-columns)" aria-hidden="true">
      <span>{{ rowsLabel }}</span>
      <span v-for="field in fields" :key="field">{{ t(`marketing.fields.${field}`) }}</span>
    </div>
    <ul class="divide-y divide-(--color-light-gray-2)">
      <li v-for="(row, rowIndex) in rows" :key="row.key" class="flex flex-col gap-2 py-3 md:grid md:grid-cols-(--count-columns) md:items-start" :data-cy="`count-row-${row.key}`">
        <div class="min-w-0"><slot name="row" :row="row" /></div>
        <div class="grid grid-cols-3 gap-2 md:contents">
          <div v-for="(field, fieldIndex) in fields" :key="field" class="min-w-0" @paste="onPaste($event, rowIndex, fieldIndex)">
            <span class="mb-0.5 block truncate text-xs text-(--color-gray) md:hidden" aria-hidden="true">{{ t(`marketing.fields.${field}`) }}</span>
            <InputText
              :model-value="counts[row.key]?.[field]"
              thousands
              size="sm"
              :name="`${row.key}.${field}`"
              :aria-label="`${t(`marketing.fields.${field}`)}, ${row.label}`"
              :data-cy="`count-${row.key}-${field}`"
              @update:model-value="value => set([[row.key, field, value]])"
            />
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts" generic="Row extends { key: string, label: string }, Field extends string">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  rows: Row[]
  // Keys of marketing.fields.
  fields: readonly Field[]
  // The first column's heading.
  rowsLabel: string
}>()
// By row key, then field; a box left empty is undefined.
const counts = defineModel<Record<string, Partial<Record<Field, number | undefined>>>>({ required: true })

const { t } = useI18n()

const set = (cells: [string, Field, unknown][]) => {
  const next = { ...counts.value }
  for (const [key, field, value] of cells) next[key] = { ...next[key], [field]: typeof value === 'number' ? value : undefined } as Partial<Record<Field, number | undefined>>
  counts.value = next
}
const onPaste = (event: ClipboardEvent, rowIndex: number, fieldIndex: number) => {
  const pasted = pastedCounts(event.clipboardData?.getData('text') ?? '')
  if (!pasted) return
  event.preventDefault()
  set(pasted.flatMap((line, down) => line.flatMap((value, right): [string, Field, unknown][] => {
    const row = props.rows[rowIndex + down]
    const field = props.fields[fieldIndex + right]
    return row && field && value !== undefined ? [[row.key, field, value]] : []
  })))
}
</script>
