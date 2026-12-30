<template>
  <!-- Phone bottom bar (below md): the daily sales screens one tap away
  (Leads, Deals, Tasks, whichever the viewer's role sees in the sidebar,
  useNavMenu), Quick Add in the centre (the topbar "+"'s menu,
  useQuickAddMenu) and Menu, which opens the nav drawer for everything else.
  The default layout pads its content by --bottom-nav-height so nothing sits
  behind it; it hides while an input has focus so it never rides above the
  phone's keyboard. -->
  <nav
    v-show="!typing"
    class="dark-surface fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-(--color-sidebar-bg)/95 pb-[env(safe-area-inset-bottom)] text-white backdrop-blur-2xl md:hidden"
    :aria-label="t('layout.bottomNav.label')"
    data-cy="bottom-nav"
  >
    <ul class="mx-auto flex h-(--layout-bottom-nav-height) max-w-lg items-stretch">
      <li v-for="item in leftItems" :key="item.path" class="flex-1">
        <NuxtLink
          :to="item.path"
          :aria-current="isActive(item.path) ? 'page' : undefined"
          class="bottom-nav-link"
          :class="{ 'is-active': isActive(item.path) }"
          :data-cy="`bottom-nav-${item.key}`"
        >
          <UIcon :name="item.icon" class="size-6" aria-hidden="true" />
          <span class="max-w-full truncate">{{ item.label }}</span>
        </NuxtLink>
      </li>
      <li v-if="quickAddItems.length > 0" class="flex flex-1 items-center justify-center">
        <UDropdownMenu :items="quickAddItems" :content="{ side: 'top', align: 'center', sideOffset: 8 }" :ui="{ content: 'w-56' }">
          <UButton
            icon="material-symbols:add"
            color="primary"
            size="lg"
            class="size-11 justify-center rounded-full shadow-[0_4px_16px_rgba(0,0,0,0.3)] ring-2 ring-white/30"
            :aria-label="t('layout.quickAdd.trigger')"
            data-cy="bottom-nav-quick-add"
          />
        </UDropdownMenu>
      </li>
      <li v-for="item in rightItems" :key="item.path" class="flex-1">
        <NuxtLink
          :to="item.path"
          :aria-current="isActive(item.path) ? 'page' : undefined"
          class="bottom-nav-link"
          :class="{ 'is-active': isActive(item.path) }"
          :data-cy="`bottom-nav-${item.key}`"
        >
          <UIcon :name="item.icon" class="size-6" aria-hidden="true" />
          <span class="max-w-full truncate">{{ item.label }}</span>
        </NuxtLink>
      </li>
      <li class="flex-1">
        <button
          type="button"
          class="bottom-nav-link w-full cursor-pointer"
          :aria-label="t('layout.openMenu')"
          aria-haspopup="dialog"
          data-cy="bottom-nav-menu"
          @click="emit('openMenu')"
        >
          <UIcon name="material-symbols:menu" class="size-6" aria-hidden="true" />
          <span>{{ t('layout.bottomNav.menu') }}</span>
        </button>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { isNavMenuGroup } from '~/composables/utils/useNavMenu'

const emit = defineEmits<{ openMenu: [] }>()

const { t } = useI18n()
const { menuList, isActive } = useNavMenu()

// The sidebar entries the bar offers, in this order, when the viewer's role
// has them (the same gating as the sidebar: an entry the sidebar hides is
// never offered here).
// One set per workspace (useWorkspaceMode).
const BOTTOM_NAV_PATHS = {
  sales: [
    { key: 'leads', path: '/crm/leads' },
    { key: 'deals', path: '/crm/deals' },
    { key: 'tasks', path: '/crm/tasks' },
  ],
  marketing: [
    { key: 'marketing', path: '/marketing' },
    { key: 'marketing-content', path: '/marketing/content' },
    { key: 'marketing-calendar', path: '/marketing/calendar' },
  ],
} as const

const { mode } = useWorkspaceMode()
const items = computed(() => BOTTOM_NAV_PATHS[mode.value].flatMap(({ key, path }) => {
  const entry = menuList.value.find(e => !isNavMenuGroup(e) && e.path === path)
  return entry && !isNavMenuGroup(entry) ? [{ key, path, icon: entry.icon, label: entry.label }] : []
}))
// The "+" sits in the middle: links split around it, Menu always last.
const leftItems = computed(() => items.value.slice(0, Math.ceil(items.value.length / 2)))
const rightItems = computed(() => items.value.slice(Math.ceil(items.value.length / 2)))

// Same entries as the topbar "+"; the keyboard hints mean nothing on a phone.
const { items: quickAddMenu } = useQuickAddMenu()
const quickAddItems = computed(() => quickAddMenu.value.map(({ kbds: _kbds, ...item }) => item))

// Hidden while typing: a fixed bottom bar otherwise floats above the phone
// keyboard and covers the field being filled in.
const typing = ref(false)
const isTextEntry = (el: EventTarget | null) => el instanceof HTMLElement
  && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes((el as HTMLInputElement).type)))
const onFocusIn = (event: FocusEvent) => { typing.value = isTextEntry(event.target) }
const onFocusOut = () => { typing.value = false }
onMounted(() => {
  document.addEventListener('focusin', onFocusIn)
  document.addEventListener('focusout', onFocusOut)
})
onUnmounted(() => {
  document.removeEventListener('focusin', onFocusIn)
  document.removeEventListener('focusout', onFocusOut)
})
</script>

<style scoped>
.bottom-nav-link {
  display: flex;
  height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 0 4px;
  font-size: 11px;
  line-height: 1.2;
  color: rgb(255 255 255 / 0.7);
  transition: color 0.2s ease;
  position: relative;
}

.bottom-nav-link:hover {
  color: white;
}

.bottom-nav-link.is-active {
  color: var(--color-warning-toast);
}

.bottom-nav-link.is-active::before {
  content: '';
  position: absolute;
  top: 0;
  left: 25%;
  right: 25%;
  height: 2px;
  border-radius: 0 0 2px 2px;
  background: currentColor;
}

.bottom-nav-link:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: -4px;
  border-radius: 8px;
}
</style>
