<template>
  <!-- One content card: what it is, its script, its file, its posts and its
  history. The footer's main button does the card's next step and saves what
  was typed with it, in one request. -->
  <UModal
    :open="open"
    :title="card ? card.title : t('marketing.card.addTitle')"
    :description="card ? stageLine : t('marketing.card.addDescription')"
    :ui="{ content: 'max-w-3xl' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <TabStrip v-if="card" v-model="activeTab" class="mb-4" :items="tabItems" data-cy="content-card-tabs" />
      <p v-if="access !== 'full'" class="mb-3 rounded-md bg-(--color-light-gray-1) px-3 py-2 text-xs text-(--color-dark-gray)" data-cy="content-card-access">
        {{ t(`marketing.card.access.${access}`) }}
      </p>

      <Form ref="formRef">
        <MarketingRequestedBy v-if="card?.requested_by" v-show="shows('details')" class="mb-3" :card="card" />
        <div v-show="shows('details')" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputText v-model="form.title" class="sm:col-span-2" :label="t('marketing.card.title')" name="title" :rules="`required|max:${CONTENT_LIMITS.max_title_length}`" :disable="!can('title')" data-cy="content-title" />
          <InputSelect v-model="form.format" :options="formatOptions" :label="t('marketing.fields.format')" name="format" rules="required" :disable="!can('format')" data-cy="content-format" />
          <InputSelect v-model="form.source" :options="sourceOptions" :label="t('marketing.card.source')" name="source" rules="required" :disable="!can('source')" />
          <div v-if="card">
            <InputDatePicker v-model="form.due_date" :label="t('marketing.card.dueDate')" name="due_date" :disable="!can('due_date')" />
            <p class="text-xs text-(--color-gray)">{{ t('marketing.card.dueDateHint') }}</p>
          </div>
          <!-- Nothing left to repeat once it is out: the next card has it. -->
          <div v-if="!card || (card.stage !== 'posted' && card.stage !== 'dropped')">
            <InputSelect v-model="form.repeat" :options="repeatOptions" :label="t('marketing.repeat.label')" name="repeat" :disable="!can('repeat')" data-cy="content-repeat" />
            <p v-if="form.repeat !== 'none'" class="mt-1 text-xs text-(--color-gray)">{{ t('marketing.repeat.hint') }}</p>
          </div>
          <InputText v-model="form.hot_reason" :class="{ 'sm:col-span-2': !card }" :label="t('marketing.card.hotReason')" :placeholder="t('marketing.card.hotReasonPlaceholder')" name="hot_reason" :rules="`max:${CONTENT_LIMITS.max_hot_reason_length}`" :disable="!can('hot_reason')" />
          <InputTextarea v-model="form.note" class="sm:col-span-2" :label="t('marketing.card.note')" name="note" rows="3" autoresize maxrows="10" :rules="`max:${CONTENT_LIMITS.max_note_length}`" :disable="!can('note')" data-cy="content-note" />
          <CrmTeamMemberMultiSelect
            v-if="can('assignee_ids')"
            v-model="form.assignee_ids"
            class="sm:col-span-2"
            name="assignee_ids"
            :label="t('marketing.card.assignees')"
            :placeholder="card ? undefined : t('marketing.card.assigneesDefault')"
            :max="CONTENT_LIMITS.max_assignees"
            :roles="MARKETING_CONTENT_ROLES"
            data-cy="content-assignees"
          />
          <div v-else-if="card" class="sm:col-span-2">
            <p class="mb-1 text-sm">{{ t('marketing.card.assignees') }}</p>
            <MarketingAssignees :ids="card.assignee_ids" />
          </div>
        </div>

        <div v-show="shows('script')" class="flex flex-col gap-3" :class="{ 'mt-4': !card }">
          <fieldset class="flex flex-col gap-2">
            <legend class="mb-1 text-sm">{{ t('marketing.card.hooks') }}</legend>
            <p class="text-xs text-(--color-gray)">{{ t('marketing.card.hooksHint', { max: CONTENT_LIMITS.max_hooks }) }}</p>
            <div v-for="(_, index) in form.hook_options" :key="index" class="flex items-center gap-2">
              <input
                type="radio"
                class="size-4 shrink-0 accent-(--color-primary)"
                name="selected_hook"
                :checked="form.selected_hook === index"
                :disabled="!can('selected_hook')"
                :aria-label="t('marketing.card.useHook', { number: index + 1 })"
                :data-cy="`content-hook-pick-${index}`"
                @change="() => { form.selected_hook = index }"
              >
              <InputText v-model="form.hook_options[index]" class="min-w-0 flex-1" :aria-label="t('marketing.card.hookNumber', { number: index + 1 })" :name="`hook_options.${index}`" :rules="`max:${CONTENT_LIMITS.max_hook_length}`" :disable="!can('hook_options')" :data-cy="`content-hook-${index}`" />
              <UButton v-if="can('hook_options') && form.hook_options.length > 1" size="sm" color="neutral" variant="ghost" icon="material-symbols:close" :aria-label="t('marketing.card.removeHook', { number: index + 1 })" @click="removeHook(index)" />
            </div>
            <div v-if="can('script')" class="flex flex-wrap gap-2">
              <UButton v-if="form.hook_options.length < CONTENT_LIMITS.max_hooks" size="xs" color="neutral" variant="outline" icon="material-symbols:add" :label="t('marketing.card.addHook')" @click="() => { form.hook_options.push('') }" />
              <UButton size="xs" color="neutral" variant="outline" icon="material-symbols:edit-note-outline" :label="t('marketing.card.fillTemplate')" :disabled="!chosenHook" data-cy="content-fill-template" @click="fillTemplate()" />
            </div>
          </fieldset>
          <!-- The template never replaces typed text without asking. -->
          <UAlert
            v-if="askReplace"
            color="warning"
            variant="subtle"
            icon="material-symbols:warning-outline"
            :title="t('marketing.card.replaceTitle')"
            :description="t('marketing.card.replaceBody')"
            :actions="[
              { label: t('marketing.card.replaceYes'), color: 'warning', size: 'xs', onClick: () => fillTemplate(true) },
              { label: t('marketing.card.replaceNo'), color: 'neutral', variant: 'outline', size: 'xs', onClick: () => { askReplace = false } },
            ]"
            data-cy="content-replace-script"
          />
          <InputTextarea v-model="form.script" :label="t('marketing.card.script')" name="script" rows="8" autoresize maxrows="18" :rules="`max:${CONTENT_LIMITS.max_script_length}`" :disable="!can('script')" data-cy="content-script" />
        </div>

        <div v-if="card" v-show="shows('file')" class="flex flex-col gap-3">
          <InputText v-model="form.file_url" :label="t('marketing.card.fileUrl')" name="file_url" inputmode="url" placeholder="https://drive.google.com/..." :disable="!can('file_url')" data-cy="content-file-url" />
          <UButton v-if="card.file_url" class="self-start" size="xs" color="neutral" variant="outline" icon="material-symbols:open-in-new" :label="t('marketing.card.openFile')" :to="card.file_url" target="_blank" external />
          <div>
            <Field v-slot="{ errors }" name="file_public" :model-value="form.file_public">
              <UCheckbox v-model="form.file_public" :label="t('marketing.card.filePublic')" :disabled="!can('file_public') || !form.file_url.trim()" data-cy="content-file-public" />
              <p v-if="errors.length" class="mt-1 text-xs text-(--color-danger-text)" data-cy="content-file-public-error">{{ errors[0] }}</p>
            </Field>
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('marketing.card.filePublicHint') }}</p>
          </div>
          <InputText v-model="form.length" class="sm:w-1/2" :label="t('marketing.card.length')" :placeholder="t('marketing.card.lengthPlaceholder')" name="length" rules="max:40" :disable="!can('length')" />
        </div>
      </Form>

      <MarketingContentPosts v-if="card && activeTab === 'posts'" :card="card" :can-edit="access === 'full'" />
      <MarketingContentHistory v-else-if="card && activeTab === 'history'" :key="card.updated_at" :card-id="card.id" />
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap items-center gap-3">
        <ButtonPrimary :label="t(access === 'read' || !onForm ? 'marketing.common.close' : 'marketing.common.cancel')" cancel data-cy="content-card-cancel" @click="onUpdateOpen(false)" />
        <ButtonPrimary v-if="onForm && access !== 'read'" :label="t('marketing.common.save')" :outline="!!footerStep" :loading="loading && !moving" :disabled="moving" data-cy="content-card-save" @click="submit()" />
        <ButtonPrimary v-if="footerStep" :label="t(`marketing.content.next.${footerStep}`)" :loading="loading && moving" :disabled="loading && !moving" data-cy="content-card-next" @click="onNextStep" />
        <UDropdownMenu v-if="moreItems.length" :items="moreItems" :content="{ align: 'start' }">
          <UButton color="neutral" variant="ghost" class="ml-auto" icon="material-symbols:more-horiz" :label="t('marketing.card.more')" data-cy="content-card-more" />
        </UDropdownMenu>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES, MARKETING_CONTENT_ROLES } from '~/constants/roles'

type CardTab = 'details' | 'script' | 'file' | 'posts' | 'history'

const props = defineProps<{
  open: boolean
  // An existing card; without one the dialog adds a card from `draft`.
  card?: ContentCard | null
  draft?: Partial<ContentCardCreate> | null
  // The tab to open on; by default the one the card's stage works on.
  tab?: CardTab
}>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: ContentCardCreate]
  update: [payload: ContentCardPatch]
  // Saved, now pick the times.
  schedule: [card: ContentCard]
  delete: [card: ContentCard]
  // Saved, now say why (an idea Sales sent in).
  drop: [card: ContentCard]
  // A new card starting from this one.
  again: [card: ContentCard]
}>()

const { t } = useI18n()
const { hasRole } = useRole()
const { dateFormat } = useFormatter()
const userStore = useUserStore()
const { formatOptions, sourceOptions, stageLabel } = useMarketingLabels()

const access = computed<ContentAccess>(() => (props.card ? contentCardAccess(props.card, userStore.id, userStore.effectiveRole) : 'full'))
const can = (field: keyof ContentCardPatch) =>
  access.value === 'full' || (access.value === 'limited' && (CONTENT_LIMITED_FIELDS as readonly string[]).includes(field))

const repeatOptions = computed<Select[]>(() => CONTENT_REPEATS.map(value => ({ value, label: t(`marketing.repeats.${value}`) })))

const stageLine = computed(() => {
  if (!props.card) return ''
  const stage = t('marketing.card.stageLine', { stage: stageLabel(props.card.stage) })
  return props.card.due_date ? `${stage} · ${t('marketing.card.dueLine', { date: dateFormat(props.card.due_date) })}` : stage
})

// ── Tabs ───────────────────────────────────────────────────────────────

const STAGE_TABS: Record<ContentStage, CardTab> = { idea: 'details', script: 'script', production: 'file', ready: 'details', scheduled: 'posts', posted: 'posts', dropped: 'details' }
const activeTab = ref<string | number>('details')
const tabItems = computed(() => (['details', 'script', 'file', 'posts', 'history'] as const).map(value => ({
  value,
  label: value === 'posts' && props.card && livePosts(props.card).length ? `${t('marketing.card.tabs.posts')} (${livePosts(props.card).length})` : t(`marketing.card.tabs.${value}`),
})))
const onForm = computed(() => !props.card || ['details', 'script', 'file'].includes(String(activeTab.value)))
// A new card has no tabs: its details, and the script when it starts there.
const shows = (tab: CardTab) => (props.card ? activeTab.value === tab : tab === 'details' || (tab === 'script' && props.draft?.stage === 'script'))

const FIELD_TABS: Record<string, CardTab> = { script: 'script', hook_options: 'script', selected_hook: 'script', file_url: 'file', file_public: 'file', length: 'file' }
// Opens the tab holding the first field with a problem.
const showTabOf = (fields: string[]) => {
  if (fields.length) activeTab.value = FIELD_TABS[fields[0]!.split('.')[0]!] ?? 'details'
}

// ── Form ───────────────────────────────────────────────────────────────

const emptyForm = () => {
  const from: Partial<ContentCard> = props.card ?? (props.draft as Partial<ContentCard> | null) ?? {}
  return {
    title: from.title ?? '',
    format: (from.format ?? 'reel') as string,
    source: (from.source ?? 'manual') as string,
    repeat: (from.repeat ?? 'none') as string,
    hot_reason: from.hot_reason ?? '',
    note: from.note ?? '',
    due_date: from.due_date ?? '',
    assignee_ids: [...(from.assignee_ids ?? [])] as number[],
    hook_options: (from.hook_options?.length ? [...from.hook_options] : ['']) as string[],
    selected_hook: from.selected_hook ?? 0,
    script: from.script ?? '',
    file_url: from.file_url ?? '',
    file_public: from.file_public ?? false,
    length: from.length ?? '',
  }
}
const { form, formRef, showApiFieldErrors, loading, guard, guardDismiss, isDirty } = useModalForm(() => props.open, emptyForm)
const askReplace = ref(false)
watch(() => props.open, (open) => {
  if (!open) return
  activeTab.value = props.tab ?? (props.card ? STAGE_TABS[props.card.stage] : 'details')
  askReplace.value = false
})
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const chosenHook = computed(() => (form.hook_options[form.selected_hook] ?? '').trim())
const removeHook = (index: number) => {
  form.hook_options.splice(index, 1)
  if (form.selected_hook >= index && form.selected_hook > 0) form.selected_hook--
}
const fillTemplate = (confirmed = false) => {
  const script = scriptFromHook(chosenHook.value, t)
  if (!confirmed && form.script.trim() && form.script !== script) {
    askReplace.value = true
    return
  }
  form.script = script
  askReplace.value = false
}

// ── Saving and moving ──────────────────────────────────────────────────

const onFailure = (err: unknown) => {
  showApiFieldErrors(err)
  showTabOf(Object.keys(getApiErrorFields(err) ?? {}))
}
const createAndClose = useAwaitableSubmit<[ContentCardCreate]>(() => emit('update:open', false), 'submit', onFailure)
const updateAndClose = useAwaitableSubmit<[ContentCardPatch]>(() => emit('update:open', false), 'update', onFailure)

const formPayload = (): ContentCardPatch => ({
  title: form.title.trim(),
  format: form.format as ContentFormat,
  source: form.source as ContentSource,
  repeat: form.repeat as ContentRepeat,
  hot_reason: form.hot_reason.trim(),
  note: form.note.trim(),
  due_date: form.due_date || null,
  assignee_ids: [...form.assignee_ids],
  ...hooksPayload(form.hook_options, form.selected_hook),
  script: form.script,
  file_url: form.file_url.trim(),
  // The API clears the tick with the link.
  file_public: form.file_public && !!form.file_url.trim(),
  length: form.length.trim(),
})

const moving = ref(false)
const save = guard(async (to?: ContentStage) => {
  // The slot of vee-validate's Form knows more than useModalForm's type.
  const result = await formRef.value?.validate() as { valid: boolean, errors?: Record<string, string> } | undefined
  if (!result?.valid) {
    showTabOf(Object.keys(result?.errors ?? {}))
    return
  }
  const payload = formPayload()
  const missing = to ? contentMoveNeeds({ script: payload.script!, file_url: payload.file_url!, file_public: payload.file_public! }, to) : null
  if (missing) {
    showTabOf([missing])
    formRef.value?.setErrors({ [missing]: t(`marketing.card.needs.${missing}`) })
    return
  }
  if (!props.card) {
    // Nobody picked = the person adding it (the API's default).
    const { assignee_ids, stage: _stage, due_date: _dueDate, file_url: _url, file_public: _public, length: _length, ...rest } = payload
    await createAndClose({
      ...rest,
      title: payload.title!,
      ...(assignee_ids?.length ? { assignee_ids } : {}),
      ...(props.draft?.stage ? { stage: props.draft.stage } : {}),
      ...(props.draft?.trend_id ? { trend_id: props.draft.trend_id } : {}),
    })
    return
  }
  const allowed = Object.fromEntries(Object.entries(payload).filter(([key]) => can(key as keyof ContentCardPatch))) as ContentCardPatch
  const start = to === 'script' && props.card.stage === 'idea' ? scriptStart({ ...props.card, ...allowed } as ContentCard, t) : {}
  await updateAndClose({ ...allowed, ...start, ...(to ? { stage: to } : {}) })
})
const submit = async (to?: ContentStage) => {
  moving.value = !!to
  try {
    await save(to)
  } finally {
    moving.value = false
  }
}

const nextStep = computed(() => (props.card ? contentNextStep(props.card) : null))
// Posting is marked, and results added, per channel on the Posts tab: no
// footer button for those.
const POSTS_TAB_STEPS: (ContentNextStepKey | null)[] = ['mark_posted', 'retry', 'add_results']
const footerStep = computed(() => {
  const step = nextStep.value
  if (!step || POSTS_TAB_STEPS.includes(step) || !onForm.value) return null
  return canTakeNextStep(access.value, step) ? step : null
})
const STEP_STAGES: Partial<Record<ContentNextStepKey, ContentStage>> = { approve: 'script', approve_script: 'production', add_file: 'ready', restore: 'idea' }
const onNextStep = async () => {
  const card = props.card
  const step = footerStep.value
  if (!card || !step) return
  if (step !== 'schedule') return submit(STEP_STAGES[step])
  if (await saveAndClose()) emit('schedule', card)
}
// For a step that goes on elsewhere: what was typed is saved first; false =
// it couldn't be, and the dialog is still open.
const saveAndClose = async () => {
  if (isDirty()) await submit()
  else emit('update:open', false)
  await nextTick()
  return !props.open
}

// Making another, the less common moves (a step back, dropping it) and
// deleting.
const moreItems = computed<DropdownMenuItem[]>(() => {
  const card = props.card
  if (!card || access.value !== 'full') return []
  const next = nextStep.value ? STEP_STAGES[nextStep.value] : undefined
  const moves = CONTENT_STAGE_MOVES[card.stage].filter(stage => stage !== next).map(stage => ({
    label: stage === 'dropped' ? t('marketing.card.drop') : t('marketing.card.moveBack', { stage: stageLabel(stage) }),
    icon: stage === 'dropped' ? 'material-symbols:archive-outline' : 'material-symbols:undo',
    onSelect: async () => {
      if (stage !== 'dropped' || !card.requested_by) return submit(stage)
      if (await saveAndClose()) emit('drop', card)
    },
  }))
  const canDelete = card.created_by === userStore.id || hasRole(...MANAGER_ROLES)
  const again = {
    label: t('marketing.card.again'),
    icon: 'material-symbols:content-copy-outline',
    onSelect: async () => { if (await saveAndClose()) emit('again', card) },
  }
  return [again, ...moves, ...(canDelete ? [{ label: t('marketing.common.delete'), icon: 'material-symbols:delete-outline', color: 'error' as const, onSelect: () => emit('delete', card) }] : [])]
})
</script>
