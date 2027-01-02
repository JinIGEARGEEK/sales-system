import { useI18n } from 'vue-i18n'

// The scoping lists in the UI language, for chips, badges and the quote's
// scope of work.
export const useScopingLabels = () => {
  const { t } = useI18n()
  const { currency } = useFormatter()

  const workTypeLabel = (type: WorkType) => t(`scoping.workTypes.${type}`)
  const platformLabel = (platform: BriefPlatform) => t(`scoping.platforms.${platform}`)
  const workTypeOptions = computed(() => WORK_TYPES.map(value => ({ value, label: workTypeLabel(value) })))
  const platformOptions = computed(() => BRIEF_PLATFORMS.map(value => ({ value, label: platformLabel(value) })))

  const scopeLabels = (): ScopeLabels => ({
    goal: t('scoping.estimate.scope.goal'),
    modules: t('scoping.estimate.scope.modules'),
    features: t('scoping.estimate.scope.features'),
    platforms: t('scoping.estimate.scope.platforms'),
    integrations: t('scoping.estimate.scope.integrations'),
    platformOf: platformLabel,
  })

  const changeRequestName = (request: Pick<ChangeRequest, 'number' | 'title'>) =>
    `${t('scoping.changeRequests.number', { number: request.number })}: ${request.title}`

  // A change request as a chat message the customer can say yes to.
  const changeRequestMessage = (request: ChangeRequest) => {
    const total = currency(request.total_amount)
    const price = request.total_amount <= 0
      ? t('scoping.changeRequests.message.free')
      : t(request.vat_enabled ? 'scoping.changeRequests.message.priceVat' : 'scoping.changeRequests.message.price', { total })
    return [changeRequestName(request), request.description, price, t('scoping.changeRequests.message.ask')].filter(Boolean).join('\n\n')
  }

  return { workTypeLabel, platformLabel, workTypeOptions, platformOptions, scopeLabels, changeRequestName, changeRequestMessage }
}
