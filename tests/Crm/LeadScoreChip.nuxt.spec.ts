import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import LeadScoreChip from '~/components/Crm/LeadScoreChip.vue'

const t = (key: string) => useNuxtApp().$i18n.t(key)
// The template opens with a comment, so the wrapper's root is a fragment:
// the badge is its one titled span.
const badgeOf = (chip: Awaited<ReturnType<typeof mountSuspended>>) => chip.find('span[title]')
type ChipLead = Pick<Lead, 'score' | 'classification'> & Partial<Pick<Lead, 'score_band' | 'sales_ready'>>
const lead = (score: number, score_band?: LeadScoreBand, extra: Partial<ChipLead> = {}): ChipLead =>
  ({ score, classification: 'none', score_band, ...extra })
const icon = (name: string) => `[class*="i-material-symbols:${name}"]`

describe('CrmLeadScoreChip', () => {
  it('shows the band icon and name in its colour, then the score', async () => {
    const chip = await mountSuspended(LeadScoreChip, { props: { lead: lead(88, 'hot') } })

    expect(chip.find(icon('local-fire-department-outline')).exists()).toBe(true)
    expect(badgeOf(chip).classes()).toContain('text-error')
    const [name, score] = badgeOf(chip).findAll('span:not(.iconify)')
    expect(name!.text()).toBe(t('leadScoring.bands.hot.name'))
    expect(score!.text()).toBe('88')
    expect(score!.classes()).toContain('opacity-70')
  })

  it('uses each band\'s own icon (cold snowflake, warm sun)', async () => {
    const cold = await mountSuspended(LeadScoreChip, { props: { lead: lead(10, 'cold') } })
    const warm = await mountSuspended(LeadScoreChip, { props: { lead: lead(35, 'warm') } })

    expect(cold.find(icon('ac-unit')).exists()).toBe(true)
    expect(warm.find(icon('wb-sunny-outline')).exists()).toBe(true)
  })

  it('hide-score shows the band only', async () => {
    const chip = await mountSuspended(LeadScoreChip, { props: { lead: lead(72, 'sql'), hideScore: true } })

    expect(chip.text()).toBe(t('leadScoring.bands.sql.name'))
    expect(chip.text()).not.toContain('72')
  })

  it('adds a star for a Sales Ready lead only when asked', async () => {
    const ready = lead(60, 'mql', { sales_ready: true })
    const withStar = await mountSuspended(LeadScoreChip, { props: { lead: ready, salesReadyStar: true } })
    const without = await mountSuspended(LeadScoreChip, { props: { lead: ready } })
    const notReady = await mountSuspended(LeadScoreChip, { props: { lead: { ...ready, sales_ready: false }, salesReadyStar: true } })

    expect(withStar.text()).toContain('60 ★')
    expect(without.text()).not.toContain('★')
    expect(notReady.text()).not.toContain('★')
  })

  it('without a band shows the gauge and the number, neutral', async () => {
    const chip = await mountSuspended(LeadScoreChip, { props: { lead: lead(41) } })

    expect(chip.find(icon('speed-outline')).exists()).toBe(true)
    expect(badgeOf(chip).classes().filter((c: string) => /^text-(error|success|info|warning|primary)$/.test(c))).toEqual([])
    expect(chip.text()).toBe('41')
    // A lone number isn't dimmed: there's no band name for it to follow.
    expect(chip.find('.opacity-70').exists()).toBe(false)
  })

  it('carries the score out of 100 as its hover title', async () => {
    const chip = await mountSuspended(LeadScoreChip, { props: { lead: lead(88, 'hot') } })
    expect(badgeOf(chip).attributes('title')).toBe(useNuxtApp().$i18n.t('leadScoring.scoreOutOf', { score: 88 }))
  })
})
