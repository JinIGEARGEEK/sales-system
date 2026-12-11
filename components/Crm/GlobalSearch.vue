<template>
  <div ref="rootRef" class="relative">
    <div class="global-search-glow relative overflow-hidden rounded-full">
      <div class="pointer-events-none absolute inset-0 bg-linear-to-br from-white/20 via-white/5 to-transparent" />
      <UInput
        ref="inputRef"
        v-model="query"
        size="md"
        icon="material-symbols:search"
        :placeholder="t('crm.components.globalSearch.placeholder')"
        :aria-label="t('crm.components.globalSearch.ariaLabel')"
        class="w-full"
        :ui="{
          base: 'rounded-full bg-white/10 backdrop-blur-md text-white shadow-[0_4px_16px_rgba(0,0,0,0.15)] transition-all placeholder:text-white/55 hover:bg-white/15 focus-visible:bg-white/15 py-1.5',
          leadingIcon: 'text-yellow-400',
        }"
        @focus="open = true"
        @keydown.escape="open = false"
      >
        <template v-if="!query" #trailing>
          <kbd class="hidden rounded border border-white/25 bg-white/10 px-1.5 py-0.5 text-[10px] text-white/60 sm:inline-block">{{ shortcutHint }}</kbd>
        </template>
      </UInput>
    </div>

    <!--
      Teleported to <body> rather than left as an absolutely-positioned
      descendant of rootRef: the header bar this component sits in
      (layouts/default.vue's `headerRef`) has `overflow-hidden` for its own
      decorative corner-gradient overlay, which was clipping this panel
      whenever it extended past the header's bottom edge (i.e. always, since
      it opens right below the input). Positioned via `dropdownStyle`
      instead of Tailwind's `absolute`/`mt-1` now that it's no longer a
      normal-flow descendant of the input.
    -->
    <Teleport to="body">
      <div
        v-if="open && query.trim().length >= MIN_QUERY_LENGTH"
        ref="panelRef"
        class="fixed z-30 max-h-96 overflow-y-auto rounded-lg border border-white/60 bg-white/95 shadow-xl backdrop-blur-2xl"
        :style="dropdownStyle"
      >
        <CrmGlobalSearchResults :groups="resultGroups" :total="totalResults" @select="onSelect" />
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
// Search state and the per-type server searches: useGlobalSearch (shared
// with the phone's full-screen search, CrmGlobalSearchMobile).
const { query, resultGroups, totalResults, MIN_QUERY_LENGTH } = useGlobalSearch()
const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)
// The results panel below is Teleported to <body> (see template comment), so
// it's no longer a DOM descendant of rootRef: onClickOutside's containment
// check needs this second ref too, or a mousedown on a result reads as
// "outside," closes the panel, and the NuxtLink's click (which fires after
// mousedown) never lands since the panel's already gone from the DOM.
const panelRef = ref<HTMLElement | null>(null)
// UInput exposes its <input> as `inputRef`; Vue unwraps exposed refs on
// the component instance, so this is the element itself, not a Ref (reading
// `.value` off it was undefined, which silently broke ⌘K / Ctrl+K).
const inputRef = useTemplateRef<{ inputRef: HTMLInputElement | null }>('inputRef')

// Tracks rootRef's viewport position so the teleported (see template)
// results panel can be pinned under the input via `position: fixed`; it's
// no longer a normal-flow descendant once teleported to <body>, so it can't
// rely on the input's own layout for placement.
const dropdownStyle = ref<{ top: string, left: string, width: string }>({ top: '0px', left: '0px', width: '0px' })
const updateDropdownPosition = () => {
  const rect = rootRef.value?.getBoundingClientRect()
  if (!rect) return
  dropdownStyle.value = {
    top: `${rect.bottom + 4}px`,
    left: `${rect.left}px`,
    width: `${rect.width}px`,
  }
}
watch(open, (isOpen) => {
  if (isOpen) nextTick(updateDropdownPosition)
})

// Mouse-only otherwise (the survey that flagged this found zero keyboard
// entry point at all): Cmd+K on Mac, Ctrl+K elsewhere, mirroring the
// near-universal "focus search" convention rather than inventing our own key.
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? navigator.userAgent)
const shortcutHint = isMac ? '⌘K' : 'Ctrl+K'

const onGlobalKeydown = (event: KeyboardEvent) => {
  // Excludes Shift/Alt so this doesn't also swallow unrelated combinations
  // that happen to include Ctrl/Cmd+K, e.g. Ctrl+Shift+K (DevTools console
  // in Firefox/Chrome).
  if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open.value = true
    const input = inputRef.value?.inputRef
    input?.focus()
    input?.select()
  }
}

const onSelect = () => {
  query.value = ''
  open.value = false
}

const onClickOutside = (event: MouseEvent) => {
  const target = event.target as Node
  const insideRoot = rootRef.value?.contains(target)
  const insidePanel = panelRef.value?.contains(target)
  if (!insideRoot && !insidePanel) open.value = false
}

onMounted(() => {
  document.addEventListener('mousedown', onClickOutside)
  document.addEventListener('keydown', onGlobalKeydown)
  // `main`'s own scroll (the sticky header stays put, but the page below it
  // scrolls independently) as well as window resize can both move/resize
  // rootRef relative to the viewport while the teleported panel is open.
  window.addEventListener('resize', updateDropdownPosition)
  window.addEventListener('scroll', updateDropdownPosition, true)
})
onUnmounted(() => {
  document.removeEventListener('mousedown', onClickOutside)
  document.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('resize', updateDropdownPosition)
  window.removeEventListener('scroll', updateDropdownPosition, true)
})
</script>

<style scoped>
/*
 * Same yellow-to-blue gradient ring as pages/admin/guideline.vue's search
 * bar (.guideline-search-card) and the sidebar nav-link treatment in
 * layouts/default.vue: drawn via a mask-clipped ::before since border-color
 * can't take a gradient. Always on here (this bar has no "stuck"/floating
 * state to gate it behind, unlike guideline's), with the glow intensifying
 * on focus to match guideline's own focus/stuck emphasis.
 *
 * `overflow-hidden` on this element (for the corner-highlight overlay div
 * right below it in the template) doesn't clip this ::before; it's inset:0
 * with a 1px padding, entirely within bounds already.
 */
.global-search-glow::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(135deg, rgba(250, 204, 21, 0.9), rgba(96, 165, 250, 0.9));
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.global-search-glow:has(input:focus-visible) {
  box-shadow: 0 0 12px rgba(250, 204, 21, 0.25), 0 0 18px rgba(96, 165, 250, 0.25);
}
</style>
