import { useI18n } from 'vue-i18n'

// Copies text to the clipboard and says so. The browser refuses outside
// https or without a click; then the toast asks to copy it by hand.
export const useCopyText = () => {
  const { t } = useI18n()
  const { success, error } = useNotify()

  const copyText = async (text: string, copied = t('global.copied'), failed = t('global.copyFailed')): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text)
      success(copied)
      return true
    } catch {
      error(failed)
      return false
    }
  }
  return { copyText }
}
