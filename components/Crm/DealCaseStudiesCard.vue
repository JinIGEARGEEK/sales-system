<template>
  <!-- Finished work to show this customer: the case studies sharing the
  company's industry or a kind of work in the brief, ready to copy. -->
  <ContainerTemplate data-cy="deal-case-studies">
    <div class="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <CardTitle>{{ t('scoping.caseStudies.forDeal') }}</CardTitle>
        <p class="text-xs text-(--color-gray)">{{ t('scoping.caseStudies.forDealHint') }}</p>
      </div>
      <UButton
        size="sm"
        variant="ghost"
        :label="t(showingAll ? 'scoping.caseStudies.showMatching' : 'scoping.caseStudies.showAll')"
        data-cy="case-studies-toggle"
        @click="toggleAll"
      />
    </div>
    <div v-if="loading" class="flex flex-col gap-2"><USkeleton v-for="n in 2" :key="n" class="h-20 w-full rounded-lg" /></div>
    <p v-else-if="shown.length === 0" class="text-sm text-(--color-gray)" data-cy="case-studies-empty">{{ t(showingAll ? 'scoping.caseStudies.none' : 'scoping.caseStudies.forDealEmpty') }}</p>
    <ul v-else class="divide-y divide-(--color-light-gray-2)">
      <li v-for="study in visible" :key="study.id" class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between" :data-cy="`case-study-${study.id}`">
        <div class="min-w-0">
          <p class="text-sm font-medium break-words">{{ study.title }}<span v-if="study.client_name" class="text-(--color-gray)"> · {{ study.client_name }}</span></p>
          <p v-if="study.summary" class="line-clamp-2 text-sm break-words">{{ study.summary }}</p>
          <p v-if="study.result" class="text-sm break-words text-(--color-dark-gray)">{{ study.result }}</p>
          <div v-if="reasonsOf(study).length" class="mt-1 flex flex-wrap gap-1.5">
            <UBadge v-for="reason in reasonsOf(study)" :key="reason" size="sm" color="success" variant="subtle">{{ reason }}</UBadge>
          </div>
        </div>
        <div class="flex shrink-0 gap-1">
          <UButton size="sm" variant="outline" class="rounded-full" icon="material-symbols:content-copy-outline" :label="t('scoping.caseStudies.copy')" :data-cy="`case-study-copy-${study.id}`" @click="() => { copyText(caseStudyMessage(study), t('scoping.caseStudies.copied')) }" />
          <UButton v-if="study.url" size="sm" variant="ghost" color="neutral" icon="material-symbols:open-in-new" :to="study.url" target="_blank" rel="noopener" :aria-label="t('scoping.caseStudies.open')" />
        </div>
      </li>
    </ul>
    <UButton v-if="hiddenCount > 0" class="mt-2" size="sm" color="neutral" variant="ghost" block :label="t('marketing.common.showMore', { count: hiddenCount })" @click="() => { limit += PAGE }" />
  </ContainerTemplate>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const PAGE = 10

// `briefSavedAt` changes when the brief is saved: the match follows it.
const props = defineProps<{ dealId: number, briefSavedAt: string }>()

const { t } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const { copyText } = useCopyText()
const { workTypeLabel } = useScopingLabels()
const scopingStore = useScopingStore()

const matches = ref<CaseStudyMatch[]>([])
const showingAll = ref(false)
const limit = ref(PAGE)
const loading = ref(true)
const loadMatches = async () => {
  try {
    matches.value = await scopingStore.fetchCaseStudiesForDeal(props.dealId)
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}
onMounted(loadMatches)
watch(() => props.briefSavedAt, loadMatches)

const toggleAll = async () => {
  showingAll.value = !showingAll.value
  limit.value = PAGE
  if (!showingAll.value) return
  loading.value = true
  await scopingStore.fetchCaseStudies().catch(notifyApiError)
  loading.value = false
}
const shown = computed<(CaseStudy | CaseStudyMatch)[]>(() => (showingAll.value ? scopingStore.caseStudies.filter(study => study.is_active) : matches.value))
const visible = computed(() => shown.value.slice(0, limit.value))
const hiddenCount = computed(() => (loading.value ? 0 : shown.value.length - visible.value.length))

const reasonsOf = (study: CaseStudy | CaseStudyMatch) => ('matched_work_types' in study
  ? [...(study.matches_industry ? [t('scoping.caseStudies.sameIndustry')] : []), ...study.matched_work_types.map(workTypeLabel)]
  : [])
</script>
