<template>
  <!-- The campaign wizard's matches as a paged checkbox list (30 per page,
  up to 3 columns). It replaced a wall of up to 200 chip buttons, each with
  its own icon component, which made the page janky to scroll and click.
  Checked = gets a task (auto: not left out; manual: picked). -->
  <div>
    <ul class="grid grid-cols-1 gap-x-4 rounded-lg border border-(--color-light-gray-2) p-2 sm:grid-cols-2 lg:grid-cols-3" data-cy="campaign-audience-list">
      <li v-for="target in pageTargets" :key="campaignTargetKey(target)" class="min-w-0">
        <label
          class="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm"
          :class="[
            isDisabled(target) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-(--color-light-gray-1)',
            !isChosen(target) && mode === 'auto' ? 'text-(--color-gray) line-through' : 'text-(--color-black)',
          ]"
          :title="target.name"
          :data-cy="`campaign-target-${campaignTargetKey(target)}`"
        >
          <input
            type="checkbox"
            class="size-4 shrink-0 cursor-[inherit] accent-(--color-primary)"
            :checked="isChosen(target)"
            :disabled="isDisabled(target)"
            @change="emit('toggle', target)"
          >
          <span class="truncate">{{ target.name }}</span>
        </label>
      </li>
    </ul>

    <div v-if="pageCount > 1" class="mt-2 flex items-center justify-end gap-2 text-xs text-(--color-gray)" data-cy="campaign-audience-pager">
      <span>{{ t('crm.campaigns.new.step1.pageRange', { from: from + 1, to: Math.min(from + PAGE_SIZE, targets.length), total: targets.length }) }}</span>
      <UButton
        size="xs"
        variant="ghost"
        color="neutral"
        icon="material-symbols:chevron-left"
        :aria-label="t('crm.campaigns.new.step1.prevPage')"
        :disabled="page === 1"
        data-cy="campaign-audience-prev"
        @click="goTo(page - 1)"
      />
      <UButton
        size="xs"
        variant="ghost"
        color="neutral"
        icon="material-symbols:chevron-right"
        :aria-label="t('crm.campaigns.new.step1.nextPage')"
        :disabled="page === pageCount"
        data-cy="campaign-audience-next"
        @click="goTo(page + 1)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  targets: CampaignTarget[]
  mode: CampaignAudienceMode
  isChosen: (target: CampaignTarget) => boolean
  // Manual mode at the pick limit: unpicked names can't be added.
  limitReached?: boolean
}>()

const emit = defineEmits<{ toggle: [target: CampaignTarget] }>()

const { t } = useI18n()

const PAGE_SIZE = 30
const page = ref(1)
const pageCount = computed(() => Math.max(1, Math.ceil(props.targets.length / PAGE_SIZE)))
const from = computed(() => (page.value - 1) * PAGE_SIZE)
const goTo = (next: number) => { page.value = Math.min(Math.max(1, next), pageCount.value) }
const pageTargets = computed(() => props.targets.slice(from.value, from.value + PAGE_SIZE))
// New matches (a search or filter change) start again from the first page.
watch(() => props.targets, () => { page.value = 1 })

const isDisabled = (target: CampaignTarget) => props.mode === 'manual' && !!props.limitReached && !props.isChosen(target)
</script>
