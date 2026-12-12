<template>
  <!-- The phone's global search (below md): a search icon in the topbar opens
  a full-screen search, instead of squeezing the desktop bar into a box too
  narrow to type in. Same searches and results as CrmGlobalSearch
  (useGlobalSearch + CrmGlobalSearchResults). -->
  <UButton
    icon="material-symbols:search"
    variant="ghost"
    color="neutral"
    size="md"
    class="shrink-0 rounded-full border border-white/20 bg-white/10 text-yellow-400 hover:bg-white/20"
    :aria-label="t('crm.components.globalSearch.ariaLabel')"
    aria-haspopup="dialog"
    data-cy="global-search-mobile-trigger"
    @click="() => { open = true }"
  />

  <UModal
    v-model:open="open"
    fullscreen
    :title="t('crm.components.globalSearch.overlayTitle')"
    :close="false"
    :content="{ onOpenAutoFocus: focusInput }"
    :ui="{ content: 'bg-white', header: 'hidden', body: 'p-0 sm:p-0 flex flex-col' }"
    data-cy="global-search-overlay"
  >
    <template #body>
      <div class="sticky top-0 z-10 flex items-center gap-1 border-b border-(--color-light-gray-2) bg-white px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <UButton
          icon="material-symbols:arrow-back"
          variant="ghost"
          color="neutral"
          size="md"
          :aria-label="t('crm.components.globalSearch.closeOverlay')"
          data-cy="global-search-overlay-close"
          @click="() => { open = false }"
        />
        <UInput
          ref="inputRef"
          v-model="query"
          size="lg"
          icon="material-symbols:search"
          inputmode="search"
          enterkeyhint="search"
          autocomplete="off"
          variant="none"
          class="min-w-0 flex-1"
          :placeholder="t('crm.components.globalSearch.placeholder')"
          :aria-label="t('crm.components.globalSearch.ariaLabel')"
          :ui="{ leadingIcon: 'text-(--color-gray)' }"
          data-cy="global-search-mobile-input"
        />
        <UButton
          v-if="query"
          icon="material-symbols:close"
          variant="ghost"
          color="neutral"
          size="md"
          :aria-label="t('crm.components.globalSearch.clear')"
          @click="clearQuery"
        />
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        <CrmGlobalSearchResults
          v-if="query.trim().length >= MIN_QUERY_LENGTH"
          large
          :groups="resultGroups"
          :total="totalResults"
          @select="onSelect"
        />
        <p v-else class="px-4 py-6 text-center text-sm text-(--color-gray)">
          {{ t('crm.components.globalSearch.overlayHint') }}
        </p>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { query, resultGroups, totalResults, MIN_QUERY_LENGTH } = useGlobalSearch()

const open = ref(false)
// UInput exposes its <input> as `inputRef` (unwrapped on the instance).
const inputRef = useTemplateRef<{ inputRef: HTMLInputElement | null }>('inputRef')

// The dialog would otherwise focus its first button (Back); the point of
// opening it is to type, so the input gets focus and the phone's keyboard.
const focusInput = (event: Event) => {
  event.preventDefault()
  nextTick(() => inputRef.value?.inputRef?.focus())
}

const clearQuery = () => {
  query.value = ''
  inputRef.value?.inputRef?.focus()
}

// Opening a result closes the search; the next open starts empty.
const onSelect = () => {
  open.value = false
  query.value = ''
}

// Leaving the page any other way (a link elsewhere, the back button) closes
// it too, so it never sits over the next page.
const route = useRoute()
watch(() => route.fullPath, () => { open.value = false })
</script>
