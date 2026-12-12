<template>
  <!-- Not dismissible mid-import: the request keeps running server-side and
  its result would have nowhere to show. -->
  <UModal
    :open="open"
    :title="t('crm.components.importMappedModal.title')"
    :description="t('crm.components.importMappedModal.description')"
    :dismissible="!importing"
    :close="!importing"
    :ui="{ content: 'sm:max-w-4xl max-h-[80vh]' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <div class="flex flex-col gap-4" data-cy="import-mapped-body">
        <template v-if="step === 'upload'">
          <!-- sr-only, not `hidden`: see ImportContactsModal. -->
          <label
            class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-(--color-light-gray-2) p-6 text-center hover:bg-(--color-light-gray-1) has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-(--color-focus)"
          >
            <GlassIcon name="material-symbols:upload-file-outline" size="sm" />
            <span class="text-sm font-medium">{{ t('crm.components.importMappedModal.chooseFile') }}</span>
            <span class="text-xs text-(--color-gray)">{{ t('crm.components.importMappedModal.acceptedFormats', { max: maxRowsLabel }) }}</span>
            <input type="file" accept=".csv,.xls,.xlsx" class="sr-only" data-cy="import-mapped-file" @change="onFileChange" >
          </label>
          <UAlert
            v-if="fileError"
            color="error"
            variant="subtle"
            icon="material-symbols:error-outline"
            :title="fileError"
            data-cy="import-mapped-file-error"
          />
        </template>

        <template v-else-if="step === 'map'">
          <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span class="flex items-center gap-2">
              <UIcon name="material-symbols:description-outline" class="size-5 text-(--color-gray)" />
              {{ t('crm.components.importMappedModal.fileSummary', { file: fileName, rows: sheetRows.length }) }}
            </span>
            <UButton
              variant="link"
              icon="material-symbols:swap-horiz"
              :label="t('crm.components.importMappedModal.chooseAnother')"
              :disabled="importing"
              data-cy="import-mapped-choose-another"
              @click="reset"
            />
          </div>

          <section class="flex flex-col gap-2">
            <h3 class="text-sm font-medium">{{ t('crm.components.importMappedModal.mapHeading') }}</h3>
            <p class="text-xs text-(--color-gray)">{{ t('crm.components.importMappedModal.mapHint') }}</p>
            <UAlert
              v-if="mappingErrors.length > 0"
              color="error"
              variant="subtle"
              icon="material-symbols:error-outline"
              :title="mappingErrors.join(' ')"
              data-cy="import-mapped-mapping-error"
            />
            <ul class="divide-y divide-(--color-light-gray-2) rounded-lg ring-1 ring-(--color-light-gray-2)">
              <li
                v-for="(header, index) in headers"
                :key="index"
                class="grid grid-cols-1 items-center gap-2 px-3 py-2 sm:grid-cols-2"
                :data-cy="`import-mapped-column-${index}`"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium">{{ header }}</p>
                  <p class="truncate text-xs text-(--color-gray)">{{ columnSample(index) }}</p>
                </div>
                <InputSelect
                  v-model="mapping[index]"
                  :name="`import-column-${index}`"
                  :aria-label="header"
                  :options="targetOptions"
                  :disable="importing"
                  size="sm"
                  :data-cy="`import-mapped-target-${index}`"
                />
              </li>
            </ul>
          </section>

          <section v-if="previewFields.length > 0" class="flex flex-col gap-2">
            <h3 class="text-sm font-medium">{{ t('crm.components.importMappedModal.previewHeading', { count: previewRows.length }) }}</h3>
            <div class="scrollbar-thin overflow-x-auto rounded-lg ring-1 ring-(--color-light-gray-2)">
              <table class="w-full text-left text-xs" data-cy="import-mapped-preview">
                <thead class="bg-(--color-light-gray-1)">
                  <tr>
                    <th class="px-2 py-1.5 font-medium">{{ t('crm.components.importMappedModal.rowColumn') }}</th>
                    <th v-for="field in previewFields" :key="field" class="px-2 py-1.5 font-medium whitespace-nowrap">
                      {{ fieldLabel(field) }}
                    </th>
                    <th class="px-2 py-1.5 font-medium">{{ t('crm.components.importMappedModal.statusColumn') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in previewRows" :key="row.sheetRow" class="border-t border-(--color-light-gray-2)">
                    <td class="px-2 py-1.5 text-(--color-gray)">{{ row.sheetRow }}</td>
                    <td
                      v-for="field in previewFields"
                      :key="field"
                      class="max-w-48 truncate px-2 py-1.5"
                      :class="{ 'bg-(--color-error-bg) text-(--color-danger-text)': row.error && IMPORT_ERROR_FIELD[row.error] === field }"
                    >
                      {{ row.values[field] }}
                    </td>
                    <td class="px-2 py-1.5 whitespace-nowrap">
                      <span v-if="row.error" class="text-(--color-danger-text)">{{ errorText(row.error) }}</span>
                      <span v-else class="text-(--color-success-text)">{{ t('crm.components.importMappedModal.rowOk') }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <template v-if="!hasMappingProblems(problems)">
            <UAlert
              v-if="invalidRows.length > 0"
              color="warning"
              variant="subtle"
              icon="material-symbols:warning-outline"
              :title="t('crm.components.importMappedModal.readySummary', { valid: validRows.length, total: mappedRows.length })"
              data-cy="import-mapped-invalid"
            >
              <template #description>
                <p class="mt-1">{{ t('crm.components.importMappedModal.invalidSummary', { count: invalidRows.length }) }}</p>
                <ul class="mt-1 list-disc pl-5">
                  <li v-for="row in invalidRows.slice(0, PROBLEMS_SHOWN)" :key="row.sheetRow">
                    {{ t('crm.components.importMappedModal.rowError', { row: row.sheetRow, message: errorText(row.error!) }) }}
                  </li>
                </ul>
                <p v-if="invalidRows.length > PROBLEMS_SHOWN" class="mt-1">
                  {{ t('crm.components.importMappedModal.moreProblems', { count: invalidRows.length - PROBLEMS_SHOWN }) }}
                </p>
                <UButton
                  class="mt-2"
                  size="sm"
                  variant="outline"
                  color="neutral"
                  icon="material-symbols:download"
                  :label="t('crm.components.importMappedModal.downloadProblems')"
                  data-cy="import-mapped-download-invalid"
                  @click="downloadProblems(invalidRowErrors)"
                />
              </template>
            </UAlert>
            <UAlert
              v-else
              color="success"
              variant="subtle"
              icon="material-symbols:check-circle-outline"
              :title="t('crm.components.importMappedModal.readySummary', { valid: validRows.length, total: mappedRows.length })"
              data-cy="import-mapped-ready"
            />
          </template>
          <p class="text-xs text-(--color-gray)">{{ t('crm.components.importMappedModal.dedupeNote') }}</p>
        </template>

        <template v-else-if="result">
          <h3 class="text-sm font-medium">{{ t('crm.components.importMappedModal.resultHeading') }}</h3>
          <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4" data-cy="import-mapped-result">
            <div v-for="tile in resultTiles" :key="tile.key" class="rounded-lg bg-(--color-light-gray-1) p-3" :data-cy="`import-mapped-result-${tile.key}`">
              <dt class="text-xs text-(--color-gray)">{{ tile.label }}</dt>
              <dd class="text-xl font-medium">{{ tile.value }}</dd>
              <dd class="text-xs text-(--color-gray)">{{ tile.detail }}</dd>
            </div>
          </dl>
          <UAlert
            v-if="resultErrors.length > 0"
            color="warning"
            variant="subtle"
            icon="material-symbols:warning-outline"
            :title="t('crm.components.importMappedModal.resultProblems')"
            data-cy="import-mapped-result-errors"
          >
            <template #description>
              <ul class="mt-1 list-disc pl-5">
                <li v-for="rowError in resultErrors.slice(0, PROBLEMS_SHOWN)" :key="`${rowError.row}-${rowError.message}`">
                  {{ t('crm.components.importMappedModal.rowError', { row: rowError.row, message: rowError.message }) }}
                </li>
              </ul>
              <p v-if="resultErrors.length > PROBLEMS_SHOWN" class="mt-1">
                {{ t('crm.components.importMappedModal.moreProblems', { count: resultErrors.length - PROBLEMS_SHOWN }) }}
              </p>
              <UButton
                class="mt-2"
                size="sm"
                variant="outline"
                color="neutral"
                icon="material-symbols:download"
                :label="t('crm.components.importMappedModal.downloadProblems')"
                data-cy="import-mapped-download-result"
                @click="downloadProblems(resultErrors)"
              />
            </template>
          </UAlert>
        </template>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full gap-3">
        <ButtonPrimary
          class="flex-1"
          :label="step === 'result' ? t('crm.components.importMappedModal.close') : t('crm.components.importMappedModal.cancel')"
          cancel
          :disabled="importing"
          @click="onUpdateOpen(false)"
        />
        <ButtonPrimary
          v-if="step !== 'result'"
          class="flex-1"
          :label="t('crm.components.importMappedModal.importButton', { count: validRows.length })"
          :disabled="importing || step !== 'map' || hasMappingProblems(problems) || validRows.length === 0"
          :loading="importing"
          :loading-auto="false"
          data-cy="import-mapped-confirm"
          @click="onImport"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t, te } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const companiesStore = useCompaniesStore()
const jobTitleOptionsStore = useJobTitleOptionsStore()

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  imported: [result: MappedImportResult]
}>()

const PREVIEW_ROWS = 5
const PROBLEMS_SHOWN = 10
const maxRowsLabel = MAX_IMPORT_ROWS.toLocaleString('en-US')

const step = ref<'upload' | 'map' | 'result'>('upload')
const fileName = ref('')
const fileError = ref('')
const headers = ref<string[]>([])
const sheetRows = ref<ImportSheetRow[]>([])
const mapping = ref<ImportColumnTarget[]>([])
const result = ref<MappedImportResult | null>(null)
const importing = ref(false)
// Rows the client didn't send (invalid), kept for the result's error list.
const skippedRowErrors = ref<ImportRowError[]>([])
// Active job titles, or null when the list couldn't be loaded (the API then
// checks them on its own).
const jobTitles = ref<string[] | null>(null)

const reset = () => {
  step.value = 'upload'
  fileName.value = ''
  fileError.value = ''
  headers.value = []
  sheetRows.value = []
  mapping.value = []
  result.value = null
  skippedRowErrors.value = []
}

const onUpdateOpen = (value: boolean) => {
  if (!value) reset()
  emit('update:open', value)
}

watch(() => props.open, async (open) => {
  if (!open) return
  try {
    if (jobTitleOptionsStore.items.length === 0) await jobTitleOptionsStore.fetchAll()
    jobTitles.value = jobTitleOptionsStore.items.filter(j => j.is_active).map(j => j.name)
  } catch {
    jobTitles.value = null
  }
}, { immediate: true })

const fieldLabel = (field: ImportField) => t(`crm.components.importMappedModal.fields.${field}`)

const targetOptions = computed<Select[]>(() => [
  { label: t('crm.components.importMappedModal.skipOption'), value: SKIP_COLUMN },
  ...IMPORT_FIELDS.map(field => ({ label: fieldLabel(field), value: field })),
])

const errorText = (code: string, fallback = '') => {
  const key = `crm.components.importMappedModal.errors.${code}`
  return te(key) ? t(key) : (fallback || t('global.genericError'))
}

const columnSample = (index: number) => {
  const values = [...new Set(sheetRows.value.map(r => r.cells[index]).filter(Boolean))].slice(0, 3)
  return values.length > 0
    ? t('crm.components.importMappedModal.sample', { values: values.join(', ') })
    : t('crm.components.importMappedModal.noSample')
}

const problems = computed(() => mappingProblems(mapping.value))
const mappingErrors = computed(() => [
  ...(problems.value.missing.length > 0
    ? [t('crm.components.importMappedModal.missingRequired', { fields: problems.value.missing.map(fieldLabel).join(', ') })]
    : []),
  ...problems.value.duplicated.map(field => t('crm.components.importMappedModal.duplicated', { field: fieldLabel(field) })),
])

const mappedRows = computed(() => buildImportRows(sheetRows.value, mapping.value, jobTitles.value))
const validRows = computed(() => mappedRows.value.filter(r => !r.error))
const invalidRows = computed(() => mappedRows.value.filter(r => r.error))
const invalidRowErrors = computed<ImportRowError[]>(() =>
  invalidRows.value.map(r => ({ row: r.sheetRow, code: r.error!, message: errorText(r.error!) })),
)
const previewRows = computed(() => mappedRows.value.slice(0, PREVIEW_ROWS))
// The mapped fields, in the fields' own order (not the file's).
const previewFields = computed(() => IMPORT_FIELDS.filter(field => mapping.value.includes(field)))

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
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' })
    const firstSheetName = workbook.SheetNames[0]
    const sheet = firstSheetName ? workbook.Sheets[firstSheetName] : undefined
    const parsed = parseImportSheet(sheet ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' }) : [])
    if (!parsed.ok) {
      fileError.value = {
        noHeader: t('crm.components.importMappedModal.errorNoHeader'),
        noRows: t('crm.components.importMappedModal.errorNoRows'),
        tooManyRows: t('crm.components.importMappedModal.errorTooManyRows', { max: maxRowsLabel }),
      }[parsed.reason]
      return
    }
    headers.value = parsed.headers
    sheetRows.value = parsed.rows
    mapping.value = suggestMapping(parsed.headers)
    step.value = 'map'
  } catch {
    fileError.value = t('crm.components.importMappedModal.errorParseFailed')
  }
}

const onImport = async () => {
  if (importing.value || hasMappingProblems(problems.value) || validRows.value.length === 0) return
  importing.value = true
  try {
    const skipped = invalidRowErrors.value
    const response = await companiesStore.importRows(validRows.value.map(r => r.payload))
    skippedRowErrors.value = skipped
    result.value = response
    step.value = 'result'
    emit('imported', response)
  } catch (err) {
    // Nothing was written (one transaction): the mapping stays for a retry.
    notifyApiError(err)
  } finally {
    importing.value = false
  }
}

// Everything that didn't fully import, in row order: rows the client held
// back plus the ones the API skipped or failed to save.
const resultErrors = computed<ImportRowError[]>(() => {
  if (!result.value) return []
  const fromApi = result.value.errors.map(e => ({ ...e, message: errorText(e.code, e.message) }))
  return [...skippedRowErrors.value, ...fromApi].sort((a, b) => a.row - b.row)
})

const resultTiles = computed(() => {
  const r = result.value
  if (!r) return []
  return [
    {
      key: 'created',
      label: t('crm.components.importMappedModal.created'),
      value: r.companies.created + r.contacts.created,
      detail: t('crm.components.importMappedModal.createdDetail', { companies: r.companies.created, contacts: r.contacts.created }),
    },
    {
      key: 'updated',
      label: t('crm.components.importMappedModal.updated'),
      value: r.companies.updated + r.contacts.updated,
      detail: t('crm.components.importMappedModal.createdDetail', { companies: r.companies.updated, contacts: r.contacts.updated }),
    },
    {
      key: 'skipped',
      label: t('crm.components.importMappedModal.skipped'),
      value: skippedRowErrors.value.length + r.skipped,
      detail: t('crm.components.importMappedModal.skippedDetail'),
    },
    {
      key: 'failed',
      label: t('crm.components.importMappedModal.failed'),
      value: r.failed,
      detail: t('crm.components.importMappedModal.failedDetail'),
    },
  ]
})

const downloadProblems = async (errors: ImportRowError[]) => {
  try {
    // SheetJS loads on demand (see onFileChange).
    const XLSX = await import('xlsx')
    const sheet = errorRowsSheet(headers.value, sheetRows.value, errors, t('crm.components.importMappedModal.problemColumn'))
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sheet), 'Problems')
    XLSX.writeFile(workbook, t('crm.components.importMappedModal.problemsFileName'))
  } catch (err) {
    notifyApiError(err)
  }
}
</script>
