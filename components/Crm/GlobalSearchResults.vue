<template>
  <!-- The global search's grouped results (useGlobalSearch), shared by the
  desktop dropdown panel and the phone's full-screen search. -->
  <div>
    <div v-if="total === 0" class="px-4 py-6 text-center text-sm text-(--color-gray)" data-cy="global-search-no-results">
      {{ t('crm.components.globalSearch.noResults') }}
    </div>
    <template v-else>
      <div
        v-for="group in groups"
        v-show="group.items.length > 0"
        :key="group.key"
        class="border-b last:border-none"
        :class="large ? 'border-(--color-light-gray-2)' : 'border-white/50'"
      >
        <p class="px-4 pt-3 pb-1 text-xs font-medium text-(--color-gray)">{{ group.label }}</p>
        <NuxtLink
          v-for="item in group.items"
          :key="item.path"
          :to="item.path"
          class="global-search-result flex items-center justify-between gap-3 px-4 text-sm"
          :class="large ? 'min-h-11 py-2.5' : 'py-2'"
          data-cy="global-search-result"
          @click="emit('select')"
        >
          <span class="truncate">{{ item.label }}</span>
          <span class="shrink-0 text-xs text-(--color-gray)">{{ item.sublabel }}</span>
        </NuxtLink>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { GlobalSearchResultGroup } from '~/composables/utils/useGlobalSearch'

withDefaults(defineProps<{
  groups: GlobalSearchResultGroup[]
  total: number
  // Taller rows (44px touch targets) for the phone overlay.
  large?: boolean
}>(), { large: false })

const emit = defineEmits<{ select: [] }>()

const { t } = useI18n()
</script>

<style scoped>
.global-search-result {
  position: relative;
  color: var(--color-black);
  transition: color 0.2s ease, background-color 0.2s ease;
}

.global-search-result:hover,
.global-search-result:focus-visible {
  background: linear-gradient(135deg, rgba(250, 204, 21, 0.14), rgba(96, 165, 250, 0.14));
}

.global-search-result:focus-visible {
  outline: none;
}
</style>
