<template>
  <!-- A list or record page's header actions (right of its <h2>). From md up
  every action is a button in a row (except `overflow` ones, which sit in a
  ⋮ menu at every size); on a phone only the primary action
  (icon + a short label) stays visible and the rest move into a "more" (⋮)
  menu, so the row never runs off the screen. `#leading` (e.g. the
  Kanban/List switch) shows at every size, before the actions. -->
  <div class="flex items-center gap-2 md:flex-wrap md:gap-3" data-cy="header-actions">
    <slot name="leading" />

    <!-- md and up: every action inline. -->
    <div
      class="hidden items-center gap-2 md:flex md:flex-wrap"
      :class="{ 'border-l border-(--color-light-gray-2) pl-3': $slots.leading }"
    >
      <CrmFilterToggle
        v-if="filters"
        :open="filters.open"
        :count="filters.count ?? 0"
        :controls="filters.controls"
        @toggle="emit('toggleFilters')"
      />
      <template v-for="action in inlineActions" :key="action.key">
        <UDropdownMenu v-if="action.children" :items="action.children" :content="{ align: 'end' }">
          <ButtonPrimary
            v-bind="action.attrs"
            outline
            :label="action.label"
            :icon="action.icon"
            trailing-icon="material-symbols:keyboard-arrow-down"
            :disabled="action.disabled"
            :data-cy="action.dataCy"
          />
        </UDropdownMenu>
        <UButton
          v-else-if="action.variant === 'ghost'"
          v-bind="action.attrs"
          variant="ghost"
          color="neutral"
          :label="action.label"
          :icon="action.icon"
          :to="action.to"
          :disabled="action.disabled"
          :data-cy="action.dataCy"
          @click="() => { action.onSelect?.() }"
        />
        <ButtonPrimary
          v-else
          v-bind="action.attrs"
          :outline="!action.primary"
          :label="action.label"
          :icon="action.icon"
          :to="action.to"
          :disabled="action.disabled"
          :data-cy="action.dataCy"
          @click="action.onSelect?.()"
        />
      </template>
      <!-- `overflow` actions stay in ⋮ on desktop too. -->
      <UDropdownMenu v-if="desktopOverflowItems.length > 0" :items="desktopOverflowItems" :content="{ align: 'end' }" :ui="{ content: 'min-w-52' }">
        <UButton
          icon="material-symbols:more-vert"
          variant="ghost"
          color="neutral"
          size="lg"
          :aria-label="t('layout.headerActions.more')"
          data-cy="header-actions-more-desktop"
        />
      </UDropdownMenu>
    </div>

    <!-- Phones: the primary action, then everything else in ⋮. -->
    <div class="flex items-center gap-1 md:hidden">
      <ButtonPrimary
        v-if="primaryAction"
        class="px-4"
        fit-content
        :label="primaryAction.mobileLabel ?? primaryAction.label"
        :aria-label="primaryAction.label"
        :icon="primaryAction.icon"
        :to="primaryAction.to"
        :disabled="primaryAction.disabled"
        :data-cy="primaryAction.dataCy ? `${primaryAction.dataCy}-mobile` : undefined"
        @click="primaryAction.onSelect?.()"
      />
      <UDropdownMenu v-if="overflowItems.length > 0" :items="overflowItems" :content="{ align: 'end' }" :ui="{ content: 'min-w-52' }">
        <UButton
          icon="material-symbols:more-vert"
          variant="ghost"
          color="neutral"
          size="lg"
          :aria-label="t('layout.headerActions.more')"
          data-cy="header-actions-more"
        >
          <template v-if="filters && !filters.open && (filters.count ?? 0) > 0" #trailing>
            <UBadge :label="filters.count" size="xs" color="primary" variant="solid" />
          </template>
        </UButton>
      </UDropdownMenu>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  actions: CrmHeaderAction[]
  // The page's Show/Hide filters toggle (useFilterBarVisibility): CrmFilterToggle
  // on desktop, a ⋮ entry on a phone.
  filters?: { open: boolean, count?: number, controls?: string } | null
}>(), { filters: null })

const emit = defineEmits<{ toggleFilters: [] }>()

const { t } = useI18n()

const primaryAction = computed(() => props.actions.find(action => action.primary))
const inlineActions = computed(() => props.actions.filter(action => !action.overflow))

const menuItem = (action: CrmHeaderAction): DropdownMenuItem => ({
  label: action.label,
  icon: action.icon ?? action.menuIcon,
  disabled: action.disabled,
  to: action.to,
  children: action.children,
  color: action.color,
  onSelect: action.onSelect ? () => { action.onSelect?.() } : undefined,
  ...(action.dataCy ? { 'data-cy': action.dataCy } : {}),
})
const desktopOverflowItems = computed<DropdownMenuItem[]>(() => props.actions.filter(action => action.overflow).map(menuItem))

const overflowItems = computed<DropdownMenuItem[]>(() => {
  const items: DropdownMenuItem[] = []
  if (props.filters) {
    const { open, count = 0 } = props.filters
    const label = open ? t('global.hideFilters') : t('global.showFilters')
    items.push({
      label: !open && count > 0 ? `${label} (${count})` : label,
      icon: open ? 'material-symbols:filter-list-off' : 'material-symbols:filter-list',
      onSelect: () => emit('toggleFilters'),
    })
  }
  for (const action of props.actions) {
    if (action.primary) continue
    items.push(menuItem(action))
  }
  return items
})
</script>
