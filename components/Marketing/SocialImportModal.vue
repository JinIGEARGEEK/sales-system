<template>
  <!-- Social results from a platform's export: what the file holds and its
  channel are read from it, the columns are last time's (else guessed from the
  headers); check the first rows, import. The same shape as CrmAdSpendImportModal. -->
  <UModal
    :open="open"
    :title="t('marketing.import.title')"
    :description="t('marketing.import.description')"
    :dismissible="!importing"
    :close="!importing"
    :ui="{ content: 'sm:max-w-3xl max-h-[85vh]' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <div class="flex flex-col gap-4" data-cy="social-import-body">
        <div v-if="step !== 'result'" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputSelect :model-value="kind" :options="kindOptions" :label="t('marketing.import.kind')" name="kind" :disable="importing" data-cy="social-import-kind" @update:model-value="onKind" />
          <InputSelect :model-value="channel" :options="channelOptions" :label="t('marketing.fields.channel')" name="import_channel" :disable="importing" data-cy="social-import-channel" @update:model-value="onChannel" />
        </div>

        <template v-if="step === 'upload'">
          <!-- sr-only, not `hidden`: see ImportContactsModal. -->
          <label class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-(--color-light-gray-2) p-6 text-center hover:bg-(--color-light-gray-1) has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-(--color-focus)">
            <GlassIcon name="material-symbols:upload-file-outline" size="sm" />
            <span class="text-sm font-medium">{{ t('marketing.import.chooseFile') }}</span>
            <span class="text-xs text-(--color-gray)">{{ t('marketing.import.acceptedFormats', { max: maxRowsLabel }) }}</span>
            <input type="file" accept=".csv,.xls,.xlsx" class="sr-only" data-cy="social-import-file" @change="onFileChange">
          </label>
          <UAlert v-if="fileError" color="error" variant="subtle" icon="material-symbols:error-outline" :title="fileError" data-cy="social-import-file-error" />
        </template>

        <template v-else-if="step === 'map'">
          <p v-if="detected" class="flex items-center gap-1.5 text-xs text-(--color-dark-gray)" data-cy="social-import-detected">
            <UIcon name="material-symbols:info-outline" class="size-4 shrink-0" aria-hidden="true" />{{ t('marketing.import.detected', { channel: channelLabel(channel as SocialChannel), kind: t(`marketing.import.detectedKinds.${kind}`) }) }}
          </p>
          <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span class="flex items-center gap-2">
              <UIcon name="material-symbols:description-outline" class="size-5 text-(--color-gray)" />
              {{ t('marketing.import.fileSummary', { file: fileName, rows: sheetRows.length }) }}
            </span>
            <UButton variant="link" icon="material-symbols:swap-horiz" :label="t('marketing.import.chooseAnother')" :disabled="importing" @click="reset" />
          </div>

          <section class="flex flex-col gap-2">
            <h3 class="text-sm font-medium">{{ t('marketing.import.columnsHeading') }}</h3>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InputSelect
                v-for="field in SOCIAL_IMPORT_FIELDS[kind]"
                :key="field"
                :model-value="mapping[field] === undefined ? NOT_IN_FILE : String(mapping[field])"
                :options="headerOptions"
                :label="fieldLabel(field)"
                :name="`column-${field}`"
                :disable="importing"
                :data-cy="`social-import-column-${field}`"
                @update:model-value="setColumn(field, $event)"
              />
            </div>
            <InputSelect
              v-if="askDateOrder"
              class="sm:w-1/2"
              :model-value="order"
              :options="orderOptions"
              :label="t('marketing.import.dateOrder')"
              name="date_order"
              data-cy="social-import-date-order"
              @update:model-value="pickedOrder = $event as DateOrder"
            />
            <UAlert v-if="missing.length" color="warning" variant="subtle" icon="material-symbols:warning-outline" :title="t('marketing.import.pickColumns', { columns: missing.map(fieldLabel).join(', ') })" />
          </section>

          <section v-if="!missing.length" class="flex flex-col gap-2">
            <h3 class="text-sm font-medium">{{ t('marketing.import.previewHeading', { count: preview.length }) }}</h3>
            <div class="scrollbar-thin overflow-x-auto rounded-lg ring-1 ring-(--color-light-gray-2)">
              <table class="w-full text-left text-xs" data-cy="social-import-preview">
                <thead class="bg-(--color-light-gray-1)">
                  <tr>
                    <th class="px-2 py-1.5">{{ t('marketing.import.row') }}</th>
                    <th v-if="kind === 'posts'" class="px-2 py-1.5">{{ t('marketing.fields.title') }}</th>
                    <th class="px-2 py-1.5">{{ t('marketing.fields.date') }}</th>
                    <th class="px-2 py-1.5 text-right">{{ t('marketing.fields.views') }}</th>
                    <th class="px-2 py-1.5">{{ t('marketing.import.check') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in preview" :key="row.sheetRow" class="border-t border-(--color-light-gray-2)">
                    <td class="px-2 py-1.5 text-(--color-gray)">{{ row.sheetRow }}</td>
                    <td v-if="kind === 'posts'" class="max-w-56 truncate px-2 py-1.5">{{ row.title || '-' }}</td>
                    <td class="px-2 py-1.5 whitespace-nowrap">{{ row.date ? dateFormat(row.date) : row.dateText || '-' }}</td>
                    <td class="px-2 py-1.5 text-right">{{ typeof row.values.views === 'number' ? row.values.views.toLocaleString('en-US') : '-' }}</td>
                    <td class="px-2 py-1.5 whitespace-nowrap">
                      <span v-if="row.problem" class="text-(--color-danger-text)">{{ t(`marketing.import.problems.${row.problem}`) }}</span>
                      <span v-else class="text-(--color-success-text)">{{ t('marketing.import.rowOk') }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="text-sm" data-cy="social-import-summary">{{ t('marketing.import.summary', { rows: valid.length, skipped: prepared.length - valid.length }) }}</p>
          </section>
        </template>

        <template v-else-if="result">
          <div class="grid grid-cols-3 gap-3" data-cy="social-import-result">
            <div v-for="tile in resultTiles" :key="tile.key" class="rounded-lg bg-(--color-light-gray-1) p-3">
              <p class="text-xs text-(--color-gray)">{{ t(`marketing.import.${tile.key}`) }}</p>
              <p class="text-xl font-medium" :data-cy="`social-import-${tile.key}`">{{ tile.value }}</p>
            </div>
          </div>
          <ul v-if="skipped.length" class="list-disc pl-5 text-xs">
            <li v-for="row in skipped.slice(0, SKIPPED_SHOWN)" :key="row.sheetRow">
              {{ t('marketing.import.skippedRow', { row: row.sheetRow, reason: t(`marketing.import.problems.${row.reason}`) }) }}
            </li>
            <li v-if="skipped.length > SKIPPED_SHOWN" class="list-none text-(--color-gray)">{{ t('marketing.import.moreSkipped', { count: skipped.length - SKIPPED_SHOWN }) }}</li>
          </ul>
        </template>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary v-if="step === 'result'" :label="t('marketing.import.done')" data-cy="social-import-done" @click="onUpdateOpen(false)" />
        <template v-else>
          <ButtonPrimary :label="t('marketing.common.cancel')" cancel :disabled="importing" @click="onUpdateOpen(false)" />
          <ButtonPrimary :label="t('marketing.import.import')" :loading="importing" :disabled="step !== 'map' || missing.length > 0 || valid.length === 0" data-cy="social-import-submit" @click="onImport" />
        </template>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ImportSheetRow } from '~/composables/utils/genericImport'
import type { DateOrder, SocialImportField, SocialImportKind, SocialImportMapping } from '~/composables/utils/useSocialImport'

const props = defineProps<{ open: boolean, defaultChannel?: SocialChannel }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const NOT_IN_FILE = 'none'
const PREVIEW_ROWS = 5
const SKIPPED_SHOWN = 10
const maxRowsLabel = MAX_SOCIAL_IMPORT_ROWS.toLocaleString('en-US')

const { t } = useI18n()
const { dateFormat } = useFormatter()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { channelLabel, channelOptions } = useMarketingLabels()
const resultsStore = useMarketingResultsStore()

const step = ref<'upload' | 'map' | 'result'>('upload')
const kind = ref<SocialImportKind>('posts')
const channel = ref<string>('instagram')
const fileName = ref('')
const fileError = ref('')
// The file as read, so changing "What's in the file" reads it again.
const rawRows = shallowRef<unknown[][]>([])
const headers = ref<string[]>([])
const sheetRows = shallowRef<ImportSheetRow[]>([])
const mapping = ref<SocialImportMapping>({})
const pickedOrder = ref<DateOrder | null>(null)
const importing = ref(false)
// The file itself said which channel it is from.
const detected = ref(false)
const result = ref<SocialImportResult | null>(null)
const skipped = ref<{ sheetRow: number, reason: SocialImportSkipReason }[]>([])

const reset = () => {
  step.value = 'upload'
  fileName.value = ''
  fileError.value = ''
  rawRows.value = []
  headers.value = []
  sheetRows.value = []
  mapping.value = {}
  pickedOrder.value = null
  detected.value = false
  result.value = null
  skipped.value = []
}
watch(() => props.open, (open) => {
  if (!open) return
  reset()
  channel.value = props.defaultChannel ?? 'instagram'
})
const onUpdateOpen = (value: boolean) => {
  if (!value && importing.value) return
  emit('update:open', value)
}

const kindOptions = computed<Select[]>(() => (['posts', 'stats'] as const).map(value => ({ value, label: t(`marketing.import.kinds.${value}`) })))
const orderOptions = computed<Select[]>(() => (['dmy', 'mdy'] as const).map(value => ({ value, label: t(`marketing.import.dateOrders.${value}`) })))
const headerOptions = computed<Select[]>(() => [
  { value: NOT_IN_FILE, label: t('marketing.import.notInFile') },
  ...headers.value.map((label, index) => ({ label, value: String(index) })),
])
const fieldLabel = (field: SocialImportField) => `${t(`marketing.fields.${field}`)}${SOCIAL_IMPORT_REQUIRED[kind.value].includes(field) ? ' *' : ''}`
const setColumn = (field: SocialImportField, value: string | number | null) => {
  const { [field]: _dropped, ...rest } = mapping.value as Record<string, number | undefined>
  mapping.value = value === NOT_IN_FILE || value === null || value === '' ? rest : { ...rest, [field]: Number(value) }
}
const missing = computed(() => SOCIAL_IMPORT_REQUIRED[kind.value].filter(field => mapping.value[field] === undefined))

// 1/2/2026 could be either day first or month first: ask only when no row says.
const detectedOrder = computed(() => detectDateOrder(sheetRows.value.map(row => (mapping.value.date === undefined ? '' : row.cells[mapping.value.date] ?? ''))))
const askDateOrder = computed(() => mapping.value.date !== undefined && detectedOrder.value === null)
const order = computed<DateOrder>(() => detectedOrder.value ?? pickedOrder.value ?? 'dmy')

const prepared = computed(() => (missing.value.length ? [] : prepareSocialRows(sheetRows.value, mapping.value, kind.value, order.value)))
const preview = computed(() => prepared.value.slice(0, PREVIEW_ROWS))
const valid = computed(() => prepared.value.filter(row => !row.problem))

const readSheet = () => {
  const parsed = parseSocialSheet(rawRows.value, kind.value)
  if (!parsed.ok) {
    step.value = 'upload'
    fileError.value = t(`marketing.import.errors.${parsed.reason}`, { max: maxRowsLabel })
    return
  }
  headers.value = parsed.headers
  sheetRows.value = parsed.rows
  pickColumns()
  step.value = 'map'
}
// The columns used last time for this channel, else a guess.
const pickColumns = () => {
  const remembered = recallImportColumns(kind.value, channel.value as SocialChannel, headers.value)
  mapping.value = remembered?.mapping ?? guessSocialColumns(headers.value, kind.value)
  pickedOrder.value = remembered?.order ?? null
}
const onChannel = (value: string | number | null) => {
  if (value === null || value === channel.value) return
  channel.value = String(value)
  detected.value = false
  if (step.value === 'map' && recallImportColumns(kind.value, channel.value as SocialChannel, headers.value)) pickColumns()
}
const onKind = (value: string | number | null) => {
  if (value !== 'posts' && value !== 'stats') return
  kind.value = value
  detected.value = false
  if (step.value === 'map') readSheet()
}

const onFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // Lets the same file be picked again.
  input.value = ''
  if (!file) return
  fileError.value = ''
  fileName.value = file.name
  try {
    // SheetJS loads only when a file is picked. raw keeps a CSV cell's text.
    const XLSX = await import('xlsx')
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true })
    const sheet = workbook.SheetNames[0] ? workbook.Sheets[workbook.SheetNames[0]] : undefined
    rawRows.value = sheet ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '', dateNF: 'yyyy-mm-dd' }) : []
    const from = detectImportChannel(file.name, rawRows.value)
    if (from) channel.value = from
    kind.value = detectImportKind(rawRows.value) ?? kind.value
    detected.value = !!from
    readSheet()
  } catch {
    fileError.value = t('marketing.import.errors.parseFailed')
  }
}

const onImport = async () => {
  if (importing.value || !valid.value.length) return
  importing.value = true
  try {
    const sent = valid.value
    const response = await resultsStore.importRows(kind.value, channel.value as SocialChannel, sent.map(row => row.values))
    skipped.value = [
      ...prepared.value.filter(row => row.problem).map(row => ({ sheetRow: row.sheetRow, reason: row.problem! })),
      ...response.skipped.map(skip => ({ sheetRow: sent[skip.row - 1]?.sheetRow ?? skip.row, reason: skip.reason })),
    ].sort((a, b) => a.sheetRow - b.sheetRow)
    result.value = response
    step.value = 'result'
    rememberImportColumns(kind.value, channel.value as SocialChannel, headers.value, mapping.value, pickedOrder.value)
    success(t('marketing.import.imported'))
  } catch (err) {
    // Nothing was written (one transaction): the columns stay for a retry.
    notifyApiError(err)
  } finally {
    importing.value = false
  }
}
const resultTiles = computed(() => [
  { key: 'created', value: result.value?.created ?? 0 },
  { key: 'updated', value: result.value?.updated ?? 0 },
  { key: 'skipped', value: skipped.value.length },
])
</script>
