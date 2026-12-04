import { useI18n } from 'vue-i18n'
import { DEAL_STAGE_COLORS, PROSPECT_CONVERTED_STATUS } from '~/constants/mockData'
import { CHART_CATEGORICAL_COLOR_VARS } from '~/constants/ui'

// Stage column colors and short descriptions shared by every stage-lane
// board — CrmPipelineBoard (the Deals/Leads/Prospects Kanbans) and the
// Overview Pipeline (FR-CRM-123) — so a stage looks the same wherever it
// appears. Moved here from PipelineBoard.vue.
//
// Every function takes an optional `entity`. Stage names repeat across
// entities ("New" is a Prospect and a Lead status, "Qualified" a Lead
// status and a Deal stage), so a caller that knows whose lane it's drawing
// should pass it: the lookup then only consults that entity's own colors,
// descriptions and stage config, and a same-named stage elsewhere can't
// leak in. Without it, the original name-only lookup order applies.
export type StageEntity = 'deal' | 'lead' | 'prospect'

export const usePipelineStageColors = () => {
  const { t } = useI18n()
  const pipelineStagesStore = usePipelineStagesStore()
  const prospectStagesStore = useProspectStagesStore()
  const leadStagesStore = useLeadStagesStore()

  const FALLBACK_COLOR = 'var(--color-primary)'

  // Column titles (column.label) stay in English regardless of locale — they're the
  // DealStage display names. Only this short description underneath is translated.
  const STAGE_DESCRIPTION_KEYS: Record<DealStage, string> = {
    Lead: 'lead',
    Qualified: 'qualified',
    'Proposal Sent': 'proposalSent',
    Negotiation: 'negotiation',
    Won: 'won',
    Lost: 'lost',
  }

  // Built-in descriptions for Prospect's four seeded stage names + the
  // reserved "Converted" status, used when the stage has no `description`
  // of its own (an Admin-added stage without one gets no subtitle).
  const PROSPECT_STATUS_DESCRIPTION_KEYS: Record<string, string> = {
    New: 'prospectNew',
    Engaging: 'prospectEngaging',
    Nurturing: 'prospectNurturing',
    Disqualified: 'prospectDisqualified',
    Converted: 'prospectConverted',
  }

  // The seeded Lead statuses' built-in subtitles, plus the Overview's
  // derived "Converted" lane (an Admin-added status uses its own description).
  const LEAD_STATUS_DESCRIPTION_KEYS: Record<string, string> = {
    New: 'leadNew',
    Contacted: 'leadContacted',
    Qualified: 'leadQualified',
    Nurturing: 'leadNurturing',
    Disqualified: 'leadDisqualified',
    Converted: 'leadConverted',
  }

  const DESCRIPTION_KEYS_BY_ENTITY: Record<StageEntity, Record<string, string>> = {
    deal: STAGE_DESCRIPTION_KEYS,
    lead: LEAD_STATUS_DESCRIPTION_KEYS,
    prospect: PROSPECT_STATUS_DESCRIPTION_KEYS,
  }

  // The app's own subtitle for a seeded stage name ('' for any other).
  const builtInStageDescription = (value: string, entity?: StageEntity) => {
    const key = entity
      ? DESCRIPTION_KEYS_BY_ENTITY[entity][value]
      : STAGE_DESCRIPTION_KEYS[value as DealStage] || PROSPECT_STATUS_DESCRIPTION_KEYS[value]
    return key ? t(`crm.components.pipelineBoard.stageDescriptions.${key}`) : ''
  }

  // A lane's subtitle: the one an Admin set on the stage (Pipeline Config,
  // `description`), else the built-in text. Lead statuses aren't
  // configurable, so they always use the built-in one.
  const configuredDescription = (value: string, entity?: StageEntity) => {
    if (entity === 'lead') return leadStagesStore.byName(value)?.description
    if (entity === 'deal') return pipelineStagesStore.byName(value)?.description
    if (entity === 'prospect') return prospectStagesStore.byName(value)?.description
    return pipelineStagesStore.byName(value)?.description || prospectStagesStore.byName(value)?.description
  }
  const getStageDescription = (value: string, entity?: StageEntity) =>
    configuredDescription(value, entity)?.trim() || builtInStageDescription(value, entity)

  const WON_COLOR = '#00C875'
  const LOST_COLOR = '#E2445C'
  // Legacy default colors, kept as a fallback for Prospect's four seeded stage
  // names + the reserved "Converted" status (not a droppable column — see
  // pages/crm/prospects/index.vue — but still needs a color in case a
  // converted Prospect briefly renders before its card is removed from the
  // board). A custom Admin-added Prospect stage has no per-stage color field
  // (ProspectStage, unlike PipelineStage, has no won/lost-style flag to key
  // off either — Prospect stages are a straight funnel sequence), so it falls
  // through to FALLBACK_COLOR, same as an in-between (non-Won/Lost) custom
  // Deal stage already does below.
  const DEFAULT_PROSPECT_STAGE_COLORS: Record<string, string> = {
    New: '#5B5FE9',
    Engaging: '#4A9FE8',
    Nurturing: '#F5A623',
    Disqualified: '#E2445C',
    Converted: '#00C875',
  }

  // Admin-added custom stages have no color field of their own (neither
  // PipelineStage nor ProspectStage stores one — see stores/pipelineStages.ts/
  // prospectStages.ts), so without this every non-won/lost/disqualified custom
  // stage rendered as one flat FALLBACK_COLOR, indistinguishable from any other
  // custom stage on the same board. Hashing the stage's own `id` into the same
  // validated categorical palette used for chart bars/stat-icon chips
  // (`CHART_CATEGORICAL_COLOR_VARS`, `constants/ui.ts`) gives each one a
  // distinct, stable color (stable across reorders/renames, since `id` never
  // changes) without needing a backend schema change, an admin-facing color
  // picker, or a second hand-picked palette to keep in sync with the chart one.
  // Unlike that palette's own "never cycle past 4, 5th+ collapses to fallback"
  // rule (meant for a simultaneously-visible legend/chart), cycling here is
  // harmless — two custom stages sharing a color is a soft, rare degradation
  // (most pipelines have only a couple of custom stages), not a legend
  // ambiguity, so this indexes with modulo instead of falling back past 4.
  const colorForStageId = (id: number) => CHART_CATEGORICAL_COLOR_VARS[id % CHART_CATEGORICAL_COLOR_VARS.length]

  // Prefers the hardcoded DEAL_STAGE_COLORS/DEFAULT_PROSPECT_STAGE_COLORS maps
  // (kept for each board's default columns' exact existing look), then checks
  // prospectStagesStore *before* pipelineStagesStore — a Prospect lane's value
  // is never a Deal stage, but the two admin-configurable tables have no
  // shared namespace, so if a custom Prospect stage happened to share a name
  // with a custom Deal stage (e.g. both renamed to "Follow Up"), checking
  // prospectStagesStore first stops that collision from leaking a Deal's Won/
  // Lost color onto an unrelated Prospect column. Falls back to
  // pipelineStagesStore's is_won_stage/is_lost_stage flags so a custom
  // Admin-added Deal stage still renders won/lost sensibly, and any other
  // custom (in-between) stage gets its own distinct palette color instead of
  // the flat FALLBACK_COLOR.
  // Lead statuses: the same hues their names already got through the
  // name-only lookup below (New/Qualified/Disqualified), plus a distinct one
  // for Contacted, which had none and fell through to the flat
  // FALLBACK_COLOR, and won-green for the Overview's Converted lane.
  const LEAD_STATUS_COLORS: Record<string, string> = {
    New: '#5B5FE9',
    Contacted: '#00C2B8',
    Qualified: '#4A9FE8',
    // Prospect Nurturing's amber: the same "keep warm" meaning.
    Nurturing: '#F5A623',
    Disqualified: LOST_COLOR,
    Converted: WON_COLOR,
  }

  const prospectColor = (value: string): string | undefined => {
    if (DEFAULT_PROSPECT_STAGE_COLORS[value]) return DEFAULT_PROSPECT_STAGE_COLORS[value]
    if (value === PROSPECT_CONVERTED_STATUS) return WON_COLOR
    const prospectStage = prospectStagesStore.byName(value)
    if (prospectStage) return prospectStage.is_disqualified_stage ? LOST_COLOR : colorForStageId(prospectStage.id)
    return undefined
  }

  // Lead statuses are Admin-configurable (useLeadStagesStore): a status's
  // meaning flag wins, then the seeded names' hues, then a palette colour by id.
  const leadColor = (value: string): string | undefined => {
    const row = leadStagesStore.byName(value)
    if (row?.is_disqualified_stage) return LOST_COLOR
    if (row?.is_parked_stage) return LEAD_STATUS_COLORS.Nurturing
    if (row?.is_qualified_stage) return LEAD_STATUS_COLORS.Qualified
    if (LEAD_STATUS_COLORS[value]) return LEAD_STATUS_COLORS[value]
    if (row) return colorForStageId(row.id)
    return undefined
  }

  const dealColor = (value: string): string | undefined => {
    if (DEAL_STAGE_COLORS[value as DealStage]) return DEAL_STAGE_COLORS[value as DealStage]
    const dealStage = pipelineStagesStore.byName(value)
    if (dealStage?.is_won_stage) return WON_COLOR
    if (dealStage?.is_lost_stage) return LOST_COLOR
    if (dealStage) return colorForStageId(dealStage.id)
    return undefined
  }

  const getColumnColor = (value: string, entity?: StageEntity) => {
    if (entity === 'lead') return leadColor(value) ?? FALLBACK_COLOR
    if (entity === 'prospect') return prospectColor(value) ?? FALLBACK_COLOR
    if (entity === 'deal') return dealColor(value) ?? FALLBACK_COLOR
    // Name-only: default Deal stage colors first, then Prospect (hand-picked,
    // Converted, config), then Deal config — the original order.
    return DEAL_STAGE_COLORS[value as DealStage] ?? prospectColor(value) ?? dealColor(value) ?? FALLBACK_COLOR
  }

  // Tint recipes for a lane of a given base color — exposed so a lane with
  // no stage of its own (the Overview's "Other stage", drawn gray) matches
  // every stage lane's look without re-deriving these mixes.
  const headerTintOf = (color: string) => `color-mix(in srgb, ${color} 80%, transparent)`
  const borderTintOf = (color: string) => `color-mix(in srgb, ${color} 45%, transparent)`

  const getColumnHeaderTint = (value: string, entity?: StageEntity) => headerTintOf(getColumnColor(value, entity))

  // A strong, saturated glass tint (not the old barely-there 14% wash) — each
  // lane should read as its own colored panel at a glance, not a near-white
  // card with a faint hint of hue. Kept slightly translucent (88%) so the
  // backdrop-blur still shows some glass-through effect against the page.
  const bodyTintOf = (color: string) => {
    const solidTint = `color-mix(in srgb, ${color} 32%, white)`
    return `color-mix(in srgb, ${solidTint} 88%, transparent)`
  }

  const getColumnTint = (value: string, entity?: StageEntity) => bodyTintOf(getColumnColor(value, entity))

  const getColumnBorderTint = (value: string, entity?: StageEntity) => borderTintOf(getColumnColor(value, entity))

  return {
    getColumnColor,
    getColumnHeaderTint,
    getColumnTint,
    getColumnBorderTint,
    getStageDescription,
    builtInStageDescription,
    headerTintOf,
    bodyTintOf,
    borderTintOf,
  }
}
