// A person/record name has to say something: "-", "." or "  " got saved as
// Potential Customer names and showed up as cards nobody could identify on
// the Overview Pipeline. A name counts its letters and digits (Thai vowel
// and tone marks included), not punctuation, symbols or spaces.
export const MIN_NAME_CHARACTERS = 2

export const nameCharacterCount = (value: unknown): number =>
  (String(value ?? '').match(/[\p{L}\p{M}\p{N}]/gu) ?? []).length

// The `record_name` vee-validate rule (plugins/vee-validate.ts): empty is
// left to `required`.
export const isMeaningfulName = (value: unknown, min = MIN_NAME_CHARACTERS): boolean => {
  const text = String(value ?? '').trim()
  return !text || nameCharacterCount(text) >= min
}

// A record's name for display: trimmed, or "Unnamed" when it has no letters
// or digits at all (an empty name, "-", "...").
export const useRecordName = () => {
  const { t } = useI18n()
  const isUnnamedRecord = (name?: string | null) => nameCharacterCount(name) === 0
  const recordName = (name?: string | null) => (isUnnamedRecord(name) ? t('global.unnamedRecord') : name!.trim())
  return { recordName, isUnnamedRecord }
}
