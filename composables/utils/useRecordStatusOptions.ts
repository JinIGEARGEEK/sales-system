// Active/Archived status choices for Companies and Contacts, in the current
// language (global.status.record). Replaces a hardcoded English list that
// showed "All Status / Active / Archived" on the Thai UI.
// - filterOptions: the list pages' status pills, led by "All Status" ('all').
// - formOptions: a record's own Status select (no "all").
export const useRecordStatusOptions = () => {
  const formOptions = computed<Select[]>(() => [
    { label: statusLabelFromGroup('record', 'active'), value: 'active' },
    { label: statusLabelFromGroup('record', 'archived'), value: 'archived' },
  ])
  const filterOptions = computed<Select[]>(() => [
    { label: statusLabelFromGroup('record', 'all'), value: 'all' },
    ...formOptions.value,
  ])
  return { filterOptions, formOptions }
}
