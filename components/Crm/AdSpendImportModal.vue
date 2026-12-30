<template>
  <!-- Ad spend from a Facebook Ads / Google Ads CSV export: pick the file,
  confirm which columns are the campaign, date and amount (guessed from the
  headers), check the first rows, then POST /ad-campaigns/spend/import.
  Not dismissible mid-import, like CrmImportMappedModal. -->
  <UModal
    :open="open"
    :title="t('crm.adCampaigns.import.title')"
    :description="t('crm.adCampaigns.import.description')"
    :dismissible="!importing"
    :close="!importing"
    :ui="{ content: 'sm:max-w-3xl max-h-[85vh]' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <div class="flex flex-col gap-4" data-cy="ad-spend-import-body">
        <UAlert color="info" variant="subtle" icon="material-symbols:info-outline" :description="t('crm.adCampaigns.import.matchHint')" />

        <template v-if="step === 'upload'">
          <!-- sr-only, not `hidden`: see ImportContactsModal. -->
          <label
            class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-(--color-light-gray-2) p-6 text-center hover:bg-(--color-light-gray-1) has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-(--color-focus)"
          >
            <GlassIcon name="material-symbols:upload-file-outline" size="sm" />
            <span class="text-sm font-medium">{{ t('crm.adCampaigns.import.chooseFile') }}</span>
            <span class="text-xs text-(--color-gray)">{{ t('crm.adCampaigns.import.acceptedFormats', { max: maxRowsLabel }) }}</span>
            <input type="file" accept=".csv,text/csv" class="sr-only" data-cy="ad-spend-import-file" @change="onFileChange">
          </label>
          <UAlert
            v-if="fileError"
            color="error"
            variant="subtle"
            icon="material-symbols:error-outline"
            :title="fileError"
            data-cy="ad-spend-import-file-error"
          />
        </template>

        <template v-else-if="step === 'map'">
          <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span class="flex items-center gap-2">
              <UIcon name="material-symbols:description-outline" class="size-5 text-(--color-gray)" />
              {{ t('crm.adCampaigns.import.fileSummary', { file: fileName, rows: sheetRows.length }) }}
            </span>
            <UButton
              variant="link"
              icon="material-symbols:swap-horiz"
              :label="t('crm.adCampaigns.import.chooseAnother')"
              :disabled="importing"
              @click="reset"
            />
          </div>

          <section class="flex flex-col gap-2">
            <h3 class="text-sm font-medium">{{ t('crm.adCampaigns.import.columnsHeading') }}</h3>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InputSelect
                v-for="column in AD_SPEND_COLUMNS"
                :key="column"
                :model-value="columnValue(column)"
                :options="headerOptions"
                :label="t(`crm.adCampaigns.import.columns.${column}`)"
                :placeholder="t('crm.adCampaigns.import.pickColumn')"
                :name="`ad-spend-column-${column}`"
                :disable="importing"
                :data-cy="`ad-spend-import-column-${column}`"
                @update:model-value="setColumn(column, $event)"
              />
            </div>
            <h3 class="mt-2 text-sm font-medium">{{ t('crm.adCampaigns.import.deliveryHeading') }}</h3>
            <p class="text-xs text-(--color-gray)">{{ t('crm.adCampaigns.import.deliveryHint') }}</p>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InputSelect
                v-for="column in AD_DELIVERY_COLUMNS"
                :key="column"
                :model-value="String(deliveryColumns[column])"
                :options="deliveryOptions"
                :label="t(`crm.adCampaigns.delivery.${column}`)"
                :name="`ad-spend-column-${column}`"
                :disable="importing"
                :data-cy="`ad-spend-import-column-${column}`"
                @update:model-value="setDeliveryColumn(column, $event)"
              />
            </div>
            <UAlert
              v-if="!allColumnsPicked"
              color="warning"
              variant="subtle"
              icon="material-symbols:warning-outline"
              :title="t('crm.adCampaigns.import.pickAllColumns')"
            />
          </section>

          <section v-if="allColumnsPicked" class="flex flex-col gap-2">
            <h3 class="text-sm font-medium">{{ t('crm.adCampaigns.import.previewHeading', { count: previewRows.length }) }}</h3>
            <div class="scrollbar-thin overflow-x-auto rounded-lg ring-1 ring-(--color-light-gray-2)">
              <table class="w-full text-left text-xs" data-cy="ad-spend-import-preview">
                <thead class="bg-(--color-light-gray-1)">
                  <tr>
                    <th class="px-2 py-1.5 font-medium">{{ t('crm.adCampaigns.import.rowColumn') }}</th>
                    <th class="px-2 py-1.5 font-medium">{{ t('crm.adCampaigns.import.columns.campaign') }}</th>
                    <th class="px-2 py-1.5 font-medium">{{ t('crm.adCampaigns.import.monthColumn') }}</th>
                    <th class="px-2 py-1.5 text-right font-medium">{{ t('crm.adCampaigns.import.columns.amount') }}</th>
                    <th class="px-2 py-1.5 font-medium">{{ t('crm.adCampaigns.import.checkColumn') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in previewRows" :key="row.sheetRow" class="border-t border-(--color-light-gray-2)">
                    <td class="px-2 py-1.5 text-(--color-gray)">{{ row.sheetRow }}</td>
                    <td class="max-w-56 truncate px-2 py-1.5">{{ row.campaign }}</td>
                    <td class="px-2 py-1.5 whitespace-nowrap">{{ row.month ?? row.dateText }}</td>
                    <td class="px-2 py-1.5 text-right whitespace-nowrap">{{ row.amount === null ? '-' : currency(row.amount) }}</td>
                    <td class="px-2 py-1.5 whitespace-nowrap">
                      <span v-if="row.problem" class="text-(--color-danger-text)">{{ problemText(row.problem) }}</span>
                      <span v-else class="text-(--color-success-text)">{{ t('crm.adCampaigns.import.rowOk') }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="text-sm" data-cy="ad-spend-import-summary">
              {{ t('crm.adCampaigns.import.summary', { rows: payload.rows.length, months: monthTotals.length }) }}
            </p>
            <p v-if="leftOut > 0" class="text-xs text-(--color-gray)">{{ t('crm.adCampaigns.import.leftOut', { count: leftOut }) }}</p>
          </section>
        </template>

        <template v-else-if="step === 'result' && result">
          <div class="grid grid-cols-3 gap-3" data-cy="ad-spend-import-result">
            <div v-for="tile in resultTiles" :key="tile.key" class="rounded-lg bg-(--color-light-gray-1) p-3">
              <p class="text-xs text-(--color-gray)">{{ tile.label }}</p>
              <p class="text-xl font-medium" :data-cy="`ad-spend-import-${tile.key}`">{{ tile.value }}</p>
            </div>
          </div>
          <section v-if="skippedRows.length > 0" class="flex flex-col gap-1">
            <h3 class="text-sm font-medium">{{ t('crm.adCampaigns.import.skippedHeading') }}</h3>
            <ul class="list-disc pl-5 text-xs">
              <li v-for="row in skippedRows.slice(0, SKIPPED_SHOWN)" :key="row.sheetRow">
                {{ t('crm.adCampaigns.import.skippedRow', { row: row.sheetRow, reason: problemText(row.reason) }) }}
              </li>
            </ul>
            <p v-if="skippedRows.length > SKIPPED_SHOWN" class="text-xs text-(--color-gray)">
              {{ t('crm.adCampaigns.import.moreSkipped', { count: skippedRows.length - SKIPPED_SHOWN }) }}
            </p>
          </section>
        </template>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <template v-if="step === 'result'">
          <ButtonPrimary :label="t('crm.adCampaigns.import.done')" data-cy="ad-spend-import-done" @click="onUpdateOpen(false)" />
        </template>
        <template v-else>
          <ButtonPrimary :label="t('crm.adCampaigns.import.cancel')" cancel :disabled="importing" @click="onUpdateOpen(false)" />
          <ButtonPrimary
            :label="t('crm.adCampaigns.import.import')"
            :loading="importing"
            :disabled="step !== 'map' || !allColumnsPicked || payload.rows.length === 0"
            data-cy="ad-spend-import-submit"
            @click="onImport"
          />
        </template>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { currency } = useFormatter()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const adCampaignsStore = useAdCampaignsStore()

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  imported: [result: AdSpendImportResult]
}>()

const PREVIEW_ROWS = 5
const SKIPPED_SHOWN = 10
const maxRowsLabel = MAX_AD_SPEND_ROWS.toLocaleString('en-US')

const step = ref<'upload' | 'map' | 'result'>('upload')
const fileName = ref('')
const fileError = ref('')
const headers = ref<string[]>([])
const sheetRows = ref<AdSpendSheetRow[]>([])
const columns = ref<AdSpendColumnMap>({ campaign: -1, date: -1, amount: -1 })
const deliveryColumns = ref<AdDeliveryColumnMap>({ impressions: -1, reach: -1, clicks: -1 })
const importing = ref(false)
const result = ref<AdSpendImportResult | null>(null)
const skippedRows = ref<{ sheetRow: number, reason: AdSpendRowProblem }[]>([])

const reset = () => {
  step.value = 'upload'
  fileName.value = ''
  fileError.value = ''
  headers.value = []
  sheetRows.value = []
  columns.value = { campaign: -1, date: -1, amount: -1 }
  deliveryColumns.value = { impressions: -1, reach: -1, clicks: -1 }
  result.value = null
  skippedRows.value = []
}

watch(() => props.open, (open) => {
  if (open) reset()
})

const onUpdateOpen = (value: boolean) => {
  if (!value && importing.value) return
  emit('update:open', value)
}

const headerOptions = computed<Select[]>(() => headers.value.map((header, index) => ({ label: header, value: String(index) })))
const columnValue = (column: AdSpendColumn) => (columns.value[column] === -1 ? null : String(columns.value[column]))
const setColumn = (column: AdSpendColumn, value: string | number | null) => {
  columns.value = { ...columns.value, [column]: value === null || value === '' ? -1 : Number(value) }
}
// Optional counts: "Not in this file" is a real choice, so it's an option.
const deliveryOptions = computed<Select[]>(() => [{ label: t('crm.adCampaigns.import.notInFile'), value: '-1' }, ...headerOptions.value])
const setDeliveryColumn = (column: AdDeliveryKey, value: string | number | null) => {
  deliveryColumns.value = { ...deliveryColumns.value, [column]: value === null || value === '' ? -1 : Number(value) }
}
const allColumnsPicked = computed(() => AD_SPEND_COLUMNS.every(column => columns.value[column] !== -1))

const prepared = computed(() => (allColumnsPicked.value ? prepareAdSpendRows(sheetRows.value, columns.value, deliveryColumns.value) : []))
const previewRows = computed(() => prepared.value.slice(0, PREVIEW_ROWS))
const payload = computed(() => adSpendPayload(prepared.value))
const monthTotals = computed(() => summarizeAdSpend(prepared.value))
const leftOut = computed(() => prepared.value.length - payload.value.rows.length)

const problemText = (problem: AdSpendRowProblem) => t(`crm.adCampaigns.import.problems.${problem}`)

const onFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // Lets the same file be picked again after "Choose another file".
  input.value = ''
  if (!file) return
  fileError.value = ''
  fileName.value = file.name
  try {
    // SheetJS (~150 KB gzip) loads only when a file is picked, not with the page.
    const XLSX = await import('xlsx')
    // raw: keep every cell as its text, so a date stays "2026-11-01" rather
    // than being re-formatted by the sheet parser.
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true })
    const firstSheetName = workbook.SheetNames[0]
    const sheet = firstSheetName ? workbook.Sheets[firstSheetName] : undefined
    const parsed = parseAdSpendSheet(sheet ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' }) : [])
    if (!parsed.ok) {
      fileError.value = t(`crm.adCampaigns.import.errors.${parsed.reason}`, { max: maxRowsLabel })
      return
    }
    headers.value = parsed.headers
    sheetRows.value = parsed.rows
    columns.value = guessAdSpendColumns(parsed.headers)
    deliveryColumns.value = guessAdDeliveryColumns(parsed.headers, columns.value)
    step.value = 'map'
  } catch {
    fileError.value = t('crm.adCampaigns.import.errors.parseFailed')
  }
}

const onImport = async () => {
  if (importing.value || payload.value.rows.length === 0) return
  importing.value = true
  try {
    const { rows, sheetRows: sentSheetRows } = payload.value
    const heldBack = prepared.value.filter(row => row.problem).map(row => ({ sheetRow: row.sheetRow, reason: row.problem! }))
    const response = await adCampaignsStore.importSpend(rows)
    // The API's `row` is a 1-based index into what was sent.
    const fromApi = response.skipped.map(skip => ({ sheetRow: sentSheetRows[skip.row - 1] ?? skip.row, reason: skip.reason as AdSpendRowProblem }))
    skippedRows.value = [...heldBack, ...fromApi].sort((a, b) => a.sheetRow - b.sheetRow)
    result.value = response
    step.value = 'result'
    success(t('crm.adCampaigns.import.importSuccess'))
    emit('imported', response)
  } catch (err) {
    // Nothing was written (one transaction): the columns stay for a retry.
    notifyApiError(err)
  } finally {
    importing.value = false
  }
}

const resultTiles = computed(() => [
  { key: 'months', label: t('crm.adCampaigns.import.monthsUpdated'), value: result.value?.months_updated ?? 0 },
  { key: 'used', label: t('crm.adCampaigns.import.rowsUsed'), value: result.value?.rows_used ?? 0 },
  { key: 'skipped', label: t('crm.adCampaigns.import.rowsSkipped'), value: skippedRows.value.length },
])
</script>
