<template>
  <!-- One fact in a record's summary strip (CrmRecordDetailLayout): a compact
       tile, a coloured icon badge beside a small label over the value. Each
       kind of fact keeps one colour on every page (picked from its icon, or
       `accent`), so the strip reads at a glance; `tone` overrides it where it
       matters: amber for a warning (e.g. "No close date"), red for overdue or
       stale, gray for an empty value. -->
  <div
    class="flex min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5"
    :class="[palette.tile, folded ? 'max-md:hidden' : '']"
    :data-cy="dataCy"
    :data-phone-secondary="phoneSecondary || undefined"
  >
    <!-- From sm up: on a phone's two narrow columns the value needs the room. -->
    <span v-if="icon" class="hidden size-7 shrink-0 items-center justify-center rounded-md sm:flex" :class="palette.badge" aria-hidden="true">
      <UIcon :name="icon" class="size-4" />
    </span>
    <!-- A gap between label and value, wider when the label carries a pill
         so its outline doesn't touch a chip or button in the value row. -->
    <div class="flex min-w-0 flex-col" :class="$slots['label-suffix'] ? 'gap-1' : 'gap-0.5'">
      <span class="flex min-w-0 items-center gap-1.5 text-xs leading-4 text-(--color-gray)">
        <span class="truncate">{{ label }}</span>
        <!-- A small extra beside the label (e.g. the Lead's "+4 fit facts"),
             so it doesn't take a line of its own under the value. -->
        <span v-if="$slots['label-suffix']" class="flex shrink-0 items-center whitespace-nowrap"><slot name="label-suffix" /></span>
      </span>
      <span class="flex min-w-0 flex-wrap items-center gap-1.5 text-sm leading-5" :class="TONE_CLASS[tone]" data-cy="summary-item-value">
        <!-- A plain value stays on one line (full text in its tooltip), so
             a long name doesn't make the whole row taller. -->
        <slot><span class="min-w-0 truncate" :title="value">{{ value }}</span></slot>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
type SummaryAccent = 'blue' | 'violet' | 'amber' | 'sky' | 'teal' | 'indigo' | 'cyan' | 'green' | 'emerald' | 'pink' | 'slate'

const props = withDefaults(defineProps<{
  label: string
  value?: string
  icon?: string
  tone?: 'default' | 'muted' | 'warning' | 'error'
  // The tile's colour; by default the one its icon's kind of fact uses.
  accent?: SummaryAccent
  dataCy?: string
  // On a phone, folded behind the strip's "More" until opened (a less
  // urgent fact; useSummaryCollapse).
  phoneSecondary?: boolean
}>(), {
  value: '',
  icon: undefined,
  tone: 'default',
  accent: undefined,
  dataCy: undefined,
  phoneSecondary: false,
})

const folded = useSummaryTileCollapse(() => props.phoneSecondary)

const TONE_CLASS = {
  default: 'font-medium text-(--color-dark-gray)',
  muted: 'text-(--color-gray)',
  warning: 'font-medium text-amber-700',
  error: 'font-medium text-(--color-danger-text)',
} as const

// One colour per kind of fact, the same on every detail page.
const ACCENT_BY_ICON: Record<string, SummaryAccent> = {
  'material-symbols:flag-outline': 'violet', // status
  'material-symbols:speed-outline': 'amber', // lead score
  'material-symbols:star-outline': 'amber', // Sales Ready
  'material-symbols:person-outline': 'sky', // owner, contacts
  'material-symbols:contact-page-outline': 'sky', // a Lead's Contact
  'material-symbols:call-received': 'teal', // source
  'material-symbols:hourglass-top': 'indigo', // lead age
  'material-symbols:schedule-outline': 'indigo', // days in stage
  'material-symbols:task-alt': 'blue', // next task
  'material-symbols:history': 'cyan', // last activity / contact
  'material-symbols:swap-horiz': 'green', // converted to
  'material-symbols:domain': 'slate', // company
  'material-symbols:work-outline': 'emerald', // open deals
  'material-symbols:event-outline': 'pink', // expected close
  'material-symbols:request-quote-outline': 'amber', // outstanding
}

// Static strings so Tailwind generates them.
const PALETTE: Record<SummaryAccent | 'warning' | 'error' | 'muted', { tile: string, badge: string }> = {
  blue: { tile: 'bg-blue-50', badge: 'bg-blue-100 text-blue-600' },
  violet: { tile: 'bg-violet-50', badge: 'bg-violet-100 text-violet-600' },
  amber: { tile: 'bg-amber-50', badge: 'bg-amber-100 text-amber-600' },
  sky: { tile: 'bg-sky-50', badge: 'bg-sky-100 text-sky-600' },
  teal: { tile: 'bg-teal-50', badge: 'bg-teal-100 text-teal-600' },
  indigo: { tile: 'bg-indigo-50', badge: 'bg-indigo-100 text-indigo-600' },
  cyan: { tile: 'bg-cyan-50', badge: 'bg-cyan-100 text-cyan-700' },
  green: { tile: 'bg-green-50', badge: 'bg-green-100 text-green-600' },
  emerald: { tile: 'bg-emerald-50', badge: 'bg-emerald-100 text-emerald-600' },
  pink: { tile: 'bg-pink-50', badge: 'bg-pink-100 text-pink-600' },
  slate: { tile: 'bg-slate-50', badge: 'bg-slate-100 text-slate-600' },
  warning: { tile: 'bg-amber-50', badge: 'bg-amber-200 text-amber-700' },
  error: { tile: 'bg-red-50', badge: 'bg-red-100 text-red-600' },
  muted: { tile: 'bg-(--color-light-gray-1)', badge: 'bg-white text-(--color-gray)' },
}

const palette = computed(() => {
  if (props.tone !== 'default') return PALETTE[props.tone]
  return PALETTE[props.accent ?? (props.icon ? ACCENT_BY_ICON[props.icon] : undefined) ?? 'blue']
})
</script>
