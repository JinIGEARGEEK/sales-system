<template>
  <div class="p-5">
    <div class="mb-4">
      <h2 class="text-xl font-medium">{{ t('admin.guideline.title') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ t('admin.guideline.subtitle') }}</p>
    </div>

    <AdminGuidelineSearchBar v-model="searchQuery" :results="searchPreviewResults" @select="goToSearchResult" />

    <AdminGuidelineRoleTabs v-model="activeTab" />

    <AdminGuidelineRoleFocusBanner :active-tab="activeTab" />

    <div class="flex flex-col gap-4">
      <AdminGuidelineTopicCard
        v-for="topic in topics"
        :key="topic.key"
        :topic="topic"
        :active-tab="activeTab"
        :is-highlighted="topic.key === highlightedTopicKey"
      />
    </div>

    <p class="mt-5 flex items-center gap-1.5 text-xs text-(--color-gray)">
      <UIcon name="material-symbols:info-outline" class="size-3.5 shrink-0" />
      {{ t('admin.guideline.legendHint') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { GuidelineStep, GuidelineTopic, SearchPreviewResult } from '~/components/Admin/Guideline/types'

const { t, tm } = useI18n()

useHead({ title: t('admin.guideline.title') })

const { role } = storeToRefs(useUserStore())

const roleTabValueByRole: Record<Role, string> = {
  'Sales Rep': 'salesRep',
  'Sales Manager': 'salesManager',
  Admin: 'admin',
  Operation: 'operation',
  Marketing: 'marketing',
}

const activeTab = ref(roleTabValueByRole[role.value] ?? 'salesRep')

const searchQuery = ref('')
const normalizedQuery = computed(() => searchQuery.value.trim().toLowerCase())
const isSearching = computed(() => normalizedQuery.value !== '')
const matchesQuery = (text: string) => text.toLowerCase().includes(normalizedQuery.value)
const stepMatchesQuery = (step: GuidelineStep) =>
  matchesQuery(step.text) || matchesQuery(step.restriction ?? '') || matchesQuery(t(`layout.nav.${step.nav}`))

// Which guideline topics are relevant per role: Operation only touches
// project delivery milestones; every PROSPECT_ROLES role (Sales Rep/Sales
// Manager/Admin, and Marketing since its 2026-09-23 Lead/Deal access) sees
// both the full sales workflow and Prospect intake. Marketing's tab lists
// its content work and Prospect intake first since those are its main job.
// Operation makes the content files, so it reads the content topic too.
const ALL_TOPIC_KEYS = ['leadToDeal', 'subscriptionFollowup', 'projectMilestones', 'loyaltyUpsell']
const topicKeysByTab: Record<string, string[]> = {
  salesRep: [...ALL_TOPIC_KEYS, 'prospectIntake', 'contentForSales'],
  salesManager: [...ALL_TOPIC_KEYS, 'prospectIntake', 'contentForSales', 'contentWork'],
  admin: [...ALL_TOPIC_KEYS, 'prospectIntake', 'contentForSales', 'contentWork'],
  marketing: ['contentWork', 'prospectIntake', ...ALL_TOPIC_KEYS, 'contentForSales'],
  operation: ['projectMilestones', 'contentWork'],
}
// Superset of every topic key that exists anywhere, regardless of tab;
// search results should surface a match even if it lives on a tab the
// reader isn't currently viewing (goToSearchResult below already handles
// jumping to the right tab for a result outside the current one).
const EVERY_TOPIC_KEY = [...ALL_TOPIC_KEYS, 'prospectIntake', 'contentForSales', 'contentWork']

// One icon per flow step, keyed by topic: independent of locale text.
const flowIconsByTopic: Record<string, string[]> = {
  leadToDeal: ['material-symbols:person-search-outline', 'material-symbols:handshake-outline', 'material-symbols:trophy-outline'],
  subscriptionFollowup: ['material-symbols:autorenew', 'material-symbols:checklist', 'material-symbols:event-repeat-outline'],
  projectMilestones: ['material-symbols:engineering-outline', 'material-symbols:flag-outline', 'material-symbols:payments-outline'],
  loyaltyUpsell: ['material-symbols:apartment-outline', 'material-symbols:favorite-outline', 'material-symbols:trending-up'],
  prospectIntake: ['material-symbols:campaign-outline', 'material-symbols:person-search-outline', 'material-symbols:handshake-outline'],
  contentForSales: ['material-symbols:lightbulb-outline', 'material-symbols:share-outline', 'material-symbols:person-search-outline'],
  contentWork: ['material-symbols:lightbulb-outline', 'material-symbols:edit-note-outline', 'material-symbols:send-outline', 'material-symbols:query-stats'],
}

const buildTopic = (key: string): GuidelineTopic => {
  const base = `admin.guideline.topics.${key}`
  return {
    key,
    title: t(`${base}.title`),
    description: t(`${base}.description`),
    flow: tm(`${base}.flow`) as string[],
    flowIcons: flowIconsByTopic[key] ?? [],
    steps: tm(`${base}.steps`) as GuidelineStep[],
  }
}

const currentTopicKeys = computed(() => topicKeysByTab[activeTab.value] ?? [])

// The page below the search box always browses by role tab: search is a
// separate live-preview dropdown layered on top, not a page replacement.
const topics = computed<GuidelineTopic[]>(() => currentTopicKeys.value.map(buildTopic))

// Mirrors layouts/default.vue's nav icons/paths: used here only to resolve
// a search result's icon; AdminGuidelineTopicCard keeps its own copy for
// rendering the step chips themselves.
const NAV_META: Record<string, { path: string, icon: string }> = {
  leads: { path: '/crm/leads', icon: 'material-symbols:person-search-outline' },
  deals: { path: '/crm/deals', icon: 'material-symbols:handshake-outline' },
  tasks: { path: '/crm/tasks', icon: 'material-symbols:checklist' },
  projects: { path: '/crm/projects', icon: 'material-symbols:engineering-outline' },
  companies: { path: '/crm/companies', icon: 'material-symbols:apartment-outline' },
  contacts: { path: '/crm/contacts', icon: 'material-symbols:contacts-outline' },
  tags: { path: '/crm/tags', icon: 'material-symbols:sell-outline' },
  prospects: { path: '/crm/prospects', icon: 'material-symbols:contact-mail-outline' },
  sharedContent: { path: '/crm/shared-content', icon: 'material-symbols:share-outline' },
  marketingContent: { path: '/marketing/content', icon: 'material-symbols:view-kanban-outline' },
  marketingIdeas: { path: '/marketing/ideas', icon: 'material-symbols:lightbulb-outline' },
  marketingScheduler: { path: '/marketing/scheduler', icon: 'material-symbols:schedule-send-outline' },
  marketingToPost: { path: '/marketing/to-post', icon: 'material-symbols:send-outline' },
  marketingAnalytics: { path: '/marketing/analytics', icon: 'material-symbols:query-stats' },
}

// The default/unrestricted phrasing used across the locale files whenever a
// step has no special role limits: used here as the fallback role label for
// a search result. Every step authored so far (Sales and Marketing alike)
// always sets its own restriction text explicitly, so this fallback is a
// last resort, not something that needs a Marketing-specific variant too.
const OPEN_TO_ALL_SALES_ROLES = 'Sales Rep, Sales Manager, Admin'

const MAX_SEARCH_RESULTS = 8

// One pass over every topic (not per role tab) so a step shared by Sales
// Rep/Sales Manager/Admin shows up once, with its restriction text doing the
// "which roles" job instead of three near-identical rows.
const searchPreviewResults = computed<SearchPreviewResult[]>(() => {
  if (!isSearching.value) return []
  const results: SearchPreviewResult[] = []

  for (const key of EVERY_TOPIC_KEY) {
    const topic = buildTopic(key)
    const matchingSteps = topic.steps.filter(stepMatchesQuery)

    if (matchingSteps.length > 0) {
      matchingSteps.forEach((step, index) => {
        results.push({
          id: `${key}-step-${index}`,
          icon: NAV_META[step.nav]?.icon ?? 'material-symbols:menu-open-rounded',
          title: step.text,
          topicTitle: topic.title,
          roleLabel: step.restriction ?? OPEN_TO_ALL_SALES_ROLES,
          topicKey: key,
        })
      })
      continue
    }

    if (matchesQuery(topic.title) || matchesQuery(topic.description) || topic.flow.some(matchesQuery)) {
      results.push({
        id: `${key}-topic`,
        icon: topic.flowIcons[0] ?? 'material-symbols:info-outline',
        title: topic.title,
        topicTitle: topic.description,
        roleLabel: topic.steps[0]?.restriction ?? OPEN_TO_ALL_SALES_ROLES,
        topicKey: key,
      })
    }
  }

  return results.slice(0, MAX_SEARCH_RESULTS)
})

// Briefly rings the card a jump landed on so it's obvious at a glance which
// one matched, then fades back to normal on its own.
const highlightedTopicKey = ref<string | null>(null)
const HIGHLIGHT_DURATION_MS = 3000

const goToSearchResult = (result: SearchPreviewResult) => {
  if (!currentTopicKeys.value.includes(result.topicKey)) {
    const fallbackTab = Object.keys(topicKeysByTab).find(tab => (topicKeysByTab[tab] ?? []).includes(result.topicKey))
    if (fallbackTab) activeTab.value = fallbackTab
  }
  searchQuery.value = ''
  nextTick(() => {
    document.getElementById(`guideline-topic-${result.topicKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })

  highlightedTopicKey.value = result.topicKey
  setTimeout(() => {
    if (highlightedTopicKey.value === result.topicKey) highlightedTopicKey.value = null
  }, HIGHLIGHT_DURATION_MS)
}
</script>
