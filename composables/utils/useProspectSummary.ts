// GET /dashboard/prospect-summary for <DashboardProspectSummary>: on the
// Marketing overview, and on the Sales dashboard for a role that works
// Potential Customers but has no Marketing mode (Sales Rep). Loads once
// `enabled` is true, since the role can resolve after mount.
export const useProspectSummary = (enabled: MaybeRefOrGetter<boolean>) => {
  const { $api } = useNuxtApp()
  const { notifyApiError } = useApiErrorNotifier()

  const prospectSummary = ref<ProspectDashboardSummary | null>(null)
  const prospectSummaryLoading = ref(false)

  const load = async () => {
    prospectSummaryLoading.value = true
    try {
      prospectSummary.value = (await $api.get<ApiResponse<ProspectDashboardSummary>>('/dashboard/prospect-summary')).data.data
    } catch (err) {
      notifyApiError(err)
    } finally {
      prospectSummaryLoading.value = false
    }
  }
  watch(() => toValue(enabled), (on) => { if (on && !prospectSummary.value) load() }, { immediate: true })

  return { prospectSummary, prospectSummaryLoading }
}
