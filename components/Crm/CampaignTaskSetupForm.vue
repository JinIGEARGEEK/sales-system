<template>
  <div class="flex flex-col gap-4">
    <CardTitle v-if="setupHeading">{{ setupHeading }}</CardTitle>
    <Form ref="formRef">
      <div class="grid grid-cols-1 gap-3">
        <CrmStatusPill v-model="form.mode" :options="modeOptions" data-cy="campaign-mode-toggle" />
        <template v-if="form.mode === 'new'">
          <InputText
            v-model="form.name"
            :label="t('crm.components.createCampaignModal.campaignName')"
            :placeholder="t('crm.components.createCampaignModal.campaignNamePlaceholder')"
            name="name"
            rules="required"
            data-cy="campaign-name-input"
          />
          <InputSelect
            v-model="form.type"
            :options="typeSelectOptions"
            :label="t('crm.components.createCampaignModal.campaignType')"
            name="type"
            rules="required"
            data-cy="campaign-type-select"
          />
        </template>
        <InputSelect
          v-else
          v-model="form.campaignId"
          :options="existingCampaignOptions"
          :label="t('crm.components.createCampaignModal.existingCampaign')"
          :placeholder="t('crm.components.createCampaignModal.existingCampaignPlaceholder')"
          name="campaignId"
          rules="required"
          data-cy="campaign-existing-select"
        />
        <InputText
          v-model="form.title"
          :label="t('crm.components.createCampaignModal.message')"
          :placeholder="t('crm.components.createCampaignModal.messagePlaceholder')"
          name="title"
          rules="required"
          data-cy="campaign-message-input"
        />
        <InputDatePicker
          v-model="form.due_date"
          :label="t('crm.components.createCampaignModal.dueDate')"
          name="due_date"
          rules="required"
          data-cy="campaign-due-date-input"
        />
        <CrmTeamMemberSelect
          v-model="form.assigned_to"
          :label="t('crm.components.createCampaignModal.assignedTo')"
          name="assigned_to"
        />

        <UCollapsible v-model:open="moreOptionsOpen">
          <button
            type="button"
            class="flex items-center gap-1 text-sm font-medium text-(--color-primary)"
            data-cy="campaign-more-options-toggle"
          >
            <UIcon :name="moreOptionsOpen ? 'material-symbols:expand-less' : 'material-symbols:expand-more'" />
            {{ t('crm.components.createCampaignModal.moreOptions') }}
          </button>
          <template #content>
            <div class="grid grid-cols-1 gap-3 pt-3">
              <InputSelect
                v-model="form.priority"
                :options="TASK_PRIORITY_OPTIONS"
                :label="t('crm.components.addTaskModal.priority')"
                name="priority"
                rules="required"
                data-cy="campaign-priority-select"
              />
              <CrmRichTextEditor
                v-model="form.description"
                :label="t('crm.components.addTaskModal.description')"
                name="description"
                rows="3"
                :mentions="false"
                :hint="false"
                data-cy="campaign-description-input"
              />
            </div>
          </template>
        </UCollapsible>
      </div>
    </Form>

    <div>
      <CardTitle v-if="reviewHeading" class="mb-2">{{ reviewHeading }}</CardTitle>
      <!-- PDPA: people who opted out of marketing stay listed (struck
      through) but get no task; the API leaves them out as well. -->
      <UAlert
        v-if="optedOut.length > 0"
        class="mb-2"
        :color="sendable.length === 0 ? 'error' : 'warning'"
        variant="subtle"
        icon="material-symbols:unsubscribe-outline"
        :title="t(sendable.length === 0 ? 'crm.components.createCampaignModal.allOptedOutTitle' : 'crm.components.createCampaignModal.optedOutTitle', { count: optedOut.length })"
        :description="optedOut.map(target => target.name).join(', ')"
        data-cy="campaign-opted-out-alert"
      />
      <p class="text-sm text-(--color-black)">
        {{ t('crm.components.createCampaignModal.reviewSummary', { count: sendable.length, date: dueDateDisplay, name: assignedToName }) }}
      </p>
      <!-- While the host is still finding the first targets, hold the
      list's full height so the page below doesn't jump when they arrive. -->
      <div
        v-if="loading && targets.length === 0"
        class="mt-2 flex h-40 flex-wrap content-start gap-2 overflow-hidden rounded-lg border border-(--color-light-gray-2) p-3"
        role="status"
        aria-busy="true"
        :aria-label="t('global.loading')"
        data-cy="campaign-review-skeleton"
      >
        <USkeleton v-for="n in 12" :key="n" class="h-5 rounded-md" :class="n % 3 === 0 ? 'w-32' : n % 2 === 0 ? 'w-20' : 'w-24'" />
      </div>
      <!-- The first 20 names, the rest behind "Show N more": a badge per
      person for up to 200 people made the wizard janky. -->
      <div v-else class="mt-2 flex max-h-40 flex-wrap items-center gap-2 overflow-y-auto overscroll-contain rounded-lg border border-(--color-light-gray-2) p-3" data-cy="campaign-review-list">
        <UBadge
          v-for="target in visibleTargets"
          :key="`${target.type}-${target.id}`"
          color="neutral"
          variant="subtle"
          :class="target.opted_out ? 'text-(--color-gray) line-through' : ''"
          :icon="target.opted_out ? 'material-symbols:unsubscribe-outline' : undefined"
        >
          {{ target.name }}
        </UBadge>
        <UButton
          v-if="hiddenTargetCount > 0"
          size="xs"
          variant="link"
          class="p-0"
          :label="allTargetsShown ? t('crm.campaigns.new.step1.showFewer') : t('crm.campaigns.new.step1.showAllPicked', { count: hiddenTargetCount })"
          data-cy="campaign-review-more"
          @click="toggleTargetsShown"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TASK_PRIORITY_OPTIONS } from '~/constants/mockData'

const { t } = useI18n()
const { dateFormat } = useFormatter()
const teamMembersStore = useTeamMembersStore()
const campaignsStore = useCampaignsStore()
const { notifyApiError } = useApiErrorNotifier()

onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
  if (campaignsStore.items.length === 0) campaignsStore.fetchAll().catch(notifyApiError)
})

const props = withDefaults(defineProps<{
  // Every target this campaign's Tasks will be created against: the caller
  // (pages/crm/campaigns/new.vue's step 1 matches, or a list page's
  // bulk-selection / single-row action) owns resolving these; this
  // component only displays the count/names and builds the rest of the
  // submit payload around them.
  targets: CampaignTarget[]
  // The type a new campaign starts on: CAMPAIGN_DEFAULT_TYPE for the
  // caller's targets. Every type stays selectable. Marketing decides what a
  // campaign is for, not the kind of record it targets.
  defaultType: CampaignType
  // Start in "Add to existing campaign" with this campaign picked. The
  // Campaigns list's "Add people" action links here with it.
  campaignIdDefault?: number
  // The host is still loading `targets` for the first time: the review list
  // shows placeholders at full height instead of an empty box.
  loading?: boolean
  // Mirrors useModalForm's `isOpen` semantics: flipping this false→true
  // resets the form to its defaults. A modal host passes its own `open`
  // prop through; a full-page host (new.vue, mounted once) can leave the
  // default `true` since the initial defaults below already apply once.
  active?: boolean
  nameDefault?: string
  dueDateDefault?: string
  assignedToDefault?: string
  // Optional section headings; the Companies-list bulk-select modal
  // leaves these unset (a modal header already frames the whole form), the
  // guided new.vue page passes its own step 2/3 heading text so this one
  // component reads consistently in both hosts.
  setupHeading?: string
  reviewHeading?: string
}>(), {
  active: true,
  campaignIdDefault: undefined,
  loading: false,
  nameDefault: '',
  dueDateDefault: '',
  assignedToDefault: '',
  setupHeading: '',
  reviewHeading: '',
})

// The caller decides whether this creates a brand-new Campaign or appends
// Tasks to one that already exists: see CampaignTaskSetupSubmitPayload in
// interfaces/crm.d.ts: 'new' emits `name`, 'existing' emits `campaignId`,
// everything else is identical either way.
const emit = defineEmits<{
  submit: [payload: CampaignTaskSetupSubmitPayload]
}>()

const moreOptionsOpen = ref(false)

const modeOptions = computed<Select[]>(() => [
  { label: t('crm.components.createCampaignModal.modeNew'), value: 'new' },
  { label: t('crm.components.createCampaignModal.modeExisting'), value: 'existing' },
])
// Deliberately unfiltered; every campaign is selectable regardless of type
// or which team created it, since campaigns are shared across teams.
const existingCampaignOptions = computed<Select[]>(() =>
  campaignsStore.items.map(c => ({ label: c.name, value: String(c.id) })),
)
const typeSelectOptions = computed<Select[]>(() =>
  CAMPAIGN_TYPES.map(type => ({ label: t(`crm.campaigns.index.type.${type}`), value: type })),
)

const emptyForm = () => ({
  mode: (props.campaignIdDefault ? 'existing' : 'new') as 'new' | 'existing',
  name: props.nameDefault,
  type: props.defaultType,
  campaignId: props.campaignIdDefault ? String(props.campaignIdDefault) : '',
  title: '',
  description: '',
  priority: 'medium' as CrmTaskPriority,
  due_date: props.dueDateDefault,
  assigned_to: props.assignedToDefault,
})

const { form, formRef, validateThenSubmit } = useModalForm(() => props.active, emptyForm)

// useModalForm only re-runs emptyForm() on an isOpen false to true
// transition, but pages/crm/campaigns/new.vue mounts this once and changes
// defaultType live as the Who-to-contact target switches. Follow it, so the
// suggested type tracks the targets until the user picks one themselves.
watch(() => props.defaultType, (next, previous) => {
  if (form.type === previous) form.type = next
})

const dueDateDisplay = computed(() => (form.due_date ? dateFormat(form.due_date) : '-'))
const assignedToName = computed(() => teamMembersStore.nameById(form.assigned_to ? Number(form.assigned_to) : null))

const sendable = computed(() => campaignSendableTargets(props.targets))
const { visible: visibleTargets, hiddenCount: hiddenTargetCount, expanded: allTargetsShown, toggle: toggleTargetsShown } = useShowMore(() => props.targets, 20)
const optedOut = computed(() => props.targets.filter(target => target.opted_out))

const submit = () => {
  // Nobody left to contact: the alert above already says so.
  if (sendable.value.length === 0) return
  validateThenSubmit(() => {
    const common = {
      title: form.title,
      description: form.description,
      due_date: new Date(form.due_date),
      priority: form.priority as CrmTaskPriority,
      assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
    }
    emit('submit', form.mode === 'existing'
      ? { mode: 'existing', campaignId: Number(form.campaignId), ...common }
      : { mode: 'new', name: form.name, type: form.type, ...common })
  })
}

// `form` lets a full-page host (new.vue) include these fields in its unsaved-changes guard.
defineExpose({ submit, form })
</script>
