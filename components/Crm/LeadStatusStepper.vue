<template>
  <!-- The Lead header's clickable status strip, the Lead's counterpart of
       CrmDealStageStepper: one button per active status in the Admin's
       order (Pipeline Config → Leads). Picking one emits `select`; the page
       moves the Lead through useLeadStatusMove (Disqualified asks why, a
       parked status offers a revisit task). Scrolls sideways on a narrow
       screen with the current status kept in view. -->
  <nav
    ref="stripRef"
    class="mb-4 overflow-x-auto scrollbar-hide"
    :aria-label="t('crm.leads.detail.statusStepper.label')"
    data-cy="lead-status-stepper"
  >
    <ol class="flex w-max min-w-full items-stretch gap-1">
      <li v-for="(stage, index) in stages" :key="stage.name" class="flex">
        <button
          type="button"
          :aria-current="stage.name === current ? 'step' : undefined"
          :disabled="disabled || stage.name === current"
          :title="buttonTitle(stage)"
          :data-cy="`lead-status-step-${stage.name}`"
          :class="[
            'flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-(--color-primary) md:text-sm',
            stepClass(stage, index),
            stage.name === current ? 'cursor-default' : 'cursor-pointer disabled:cursor-not-allowed disabled:opacity-60',
          ]"
          @click="emit('select', stage.name)"
        >
          <UIcon v-if="stepIcon(stage, index)" :name="stepIcon(stage, index)!" class="size-4 shrink-0" aria-hidden="true" />
          {{ stage.name }}
        </button>
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  stages: LeadStage[]
  current: string
  // Read-only viewer, a converted Lead, or a move in flight.
  disabled?: boolean
  // Why it's disabled, as the buttons' tooltip (e.g. "Converted to a Deal").
  disabledReason?: string
}>()

const emit = defineEmits<{ select: [status: string] }>()

const { t } = useI18n()

const currentIndex = computed(() => props.stages.findIndex(s => s.name === props.current))
const currentMeaning = computed(() => leadStageMeaning(props.stages[currentIndex.value]))

// Working statuses before the current one read as "done" while the Lead is
// still moving forward (or Qualified); a Disqualified or parked Lead leaves
// them neutral, since it didn't necessarily pass through each.
const isPassed = (stage: LeadStage, index: number) =>
  leadStageMeaning(stage) === 'normal'
  && (currentMeaning.value === 'normal' || currentMeaning.value === 'qualified')
  && index < currentIndex.value

const stepClass = (stage: LeadStage, index: number) => {
  const isCurrent = stage.name === props.current
  const meaning = leadStageMeaning(stage)
  if (meaning === 'qualified') return isCurrent ? 'border-green-600 bg-green-600 text-white' : 'border-green-300 bg-white text-green-700 hover:bg-green-50'
  if (meaning === 'disqualified') return isCurrent ? 'border-red-600 bg-red-600 text-white' : 'border-red-300 bg-white text-red-700 hover:bg-red-50'
  if (meaning === 'parked') return isCurrent ? 'border-amber-600 bg-amber-600 text-white' : 'border-amber-300 bg-white text-amber-800 hover:bg-amber-50'
  if (isCurrent) return 'border-(--color-primary) bg-(--color-primary) text-white'
  if (isPassed(stage, index)) return 'border-(--color-primary) bg-(--color-primary-bg) text-(--color-primary) hover:bg-white'
  return 'border-(--color-light-gray-2) bg-white text-(--color-dark-gray) hover:border-(--color-primary) hover:text-(--color-primary)'
}

const stepIcon = (stage: LeadStage, index: number) => {
  const meaning = leadStageMeaning(stage)
  if (meaning === 'qualified') return 'material-symbols:check-circle-outline'
  if (meaning === 'disqualified') return 'material-symbols:cancel-outline'
  if (meaning === 'parked') return 'material-symbols:schedule-outline'
  if (isPassed(stage, index)) return 'material-symbols:check'
  return undefined
}

const buttonTitle = (stage: LeadStage) => {
  if (stage.name === props.current) return undefined
  if (props.disabled) return props.disabledReason
  return t('crm.leads.detail.statusStepper.moveTo', { status: stage.name })
}

const stripRef = useTemplateRef<HTMLElement>('stripRef')
useScrollActiveTabIntoView(stripRef, () => props.current)
</script>
