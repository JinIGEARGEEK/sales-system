// Shared test-data builders for `tests/stores/*` and `tests/utils/*` specs.
// Extracted 2026-09-14: `makeDeal`, `makeContract`, and the paginated-envelope
// `apiResponse` helper were each hand-copied into 4-5 separate spec files with
// identical shapes (only the per-test `overrides` differed); import from
// here instead of re-declaring a local copy. Add a new shared builder here
// only once a shape is actually reused by a second spec file; a one-off
// factory used by a single spec should stay local to it (e.g. `makePayment`,
// `makeEntry` in their respective spec files today).

import { AxiosError } from 'axios'
import type { AxiosResponse } from 'axios'

export const makeDeal = (overrides: Partial<Deal> = {}): Deal => ({
  id: 1,
  company_id: 1,
  contact_id: 1,
  title: 'Deal',
  value: 100,
  stage: 'Lead',
  status: 'open',
  expected_close_date: null,
  assigned_to: null,
  channel: 'Referral',
  business_unit: null,
  business_unit_item: null,
  lead_id: null,
  probability: null,
  lost_reason: null,
  forecast_category: null,
  created_at: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
} as Deal)

export const makeContract = (overrides: Partial<Contract> = {}): Contract => ({
  id: 1,
  deal_id: 1,
  quote_id: null,
  status: 'draft',
  signed_file_url: null,
  signed_date: null,
  end_date: null,
  created_at: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
} as Contract)

export const makeQuote = (overrides: Partial<Quote> = {}): Quote => ({
  id: 1,
  deal_id: 1,
  items: [{ description: 'Item', qty: 1, price: 100 }],
  scope_of_work: '',
  validity_date: null,
  status: 'draft',
  reference_number: null,
  issue_date: null,
  credit_days: 0,
  price_type: 'excl_tax',
  vat_enabled: false,
  wht_enabled: false,
  wht_rate: 0,
  discount_total: 0,
  notes: null,
  internal_notes: null,
  ...overrides,
} as Quote)

export const makeTeamBoardCard = (overrides: Partial<TeamBoardCard> = {}): TeamBoardCard => ({
  id: 1,
  title: 'Order new name cards',
  description: '',
  status: 'todo',
  priority: 'medium',
  assignee_ids: [],
  due_date: null,
  position: 1,
  labels: [],
  checklist: [],
  recurrence: 'none',
  comment_count: 0,
  attachment_count: 0,
  created_by: 1,
  created_at: new Date('2026-12-01T03:00:00Z'),
  updated_at: new Date('2026-12-01T03:00:00Z'),
  completed_at: null,
  ...overrides,
})

export const makeTeamBoardLane = (overrides: Partial<TeamBoardLane> = {}): TeamBoardLane => ({
  id: 1,
  key: 'todo',
  name: 'To do',
  description: '',
  color: '#5B5FE9',
  sort_order: 1,
  is_done: false,
  is_active: true,
  created_at: new Date('2026-12-01T03:00:00Z'),
  updated_at: new Date('2026-12-01T03:00:00Z'),
  ...overrides,
})

// Wraps `data` in the API's standard paginated envelope, as an Axios-shaped
// `{ data }` response: pass `extra` to override any envelope field (e.g. a
// non-default `total`/`page`) for a test that cares about pagination itself.
export const apiResponse = <T>(data: T, extra: Partial<ApiResponse<T>> = {}): { data: ApiResponse<T> } => ({
  data: {
    data,
    page: 1,
    per_page: 200,
    total: Array.isArray(data) ? data.length : 1,
    total_page: 1,
    next: 0,
    prev: 0,
    ...extra,
  },
})

// A rejected API call as axios raises it: `status` plus the backend's
// `{ error: { code, message, fields } }` envelope; what getApiErrorCode /
// getApiErrorFields / isAxiosError read.
export const apiError = (status: number, error: { code?: string, message?: string, fields?: Record<string, string[]> }): AxiosError =>
  new AxiosError(error.message ?? 'Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: {} as AxiosResponse['config'],
    data: { error: { code: 'ERROR', message: '', ...error } },
  } as AxiosResponse)

// A Company's official-registry (DBD) snapshot: PTT's real entry, trimmed.
export const makeRegistry = (overrides: Partial<CompanyRegistry> = {}): CompanyRegistry => ({
  source: 'dbd',
  juristic_id: '0107544000108',
  name_th: 'บริษัท ปตท. จำกัด (มหาชน)',
  name_en: 'PTT PUBLIC COMPANY LIMITED',
  juristic_type: 'บริษัทมหาชนจำกัด',
  status: 'ยังดำเนินกิจการอยู่',
  operating: true,
  registered_on: '2001-10-01',
  registered_capital: 28572457250,
  paid_up_capital: null,
  branch_name: '',
  head_office: true,
  objective_code: '06100',
  objective_th: 'การผลิตน้ำมันดิบ',
  objective_en: '',
  address: '555 ถนนวิภาวดีรังสิต แขวงจตุจักร เขตจตุจักร กรุงเทพมหานคร',
  sub_district: 'จตุจักร',
  district: 'จตุจักร',
  province: 'กรุงเทพมหานคร',
  checked_at: '2026-12-03T03:00:00Z',
  ...overrides,
})

export const makeContentPost = (overrides: Partial<ContentPost> = {}): ContentPost => ({
  id: 1,
  card_id: 1,
  channel: 'instagram',
  post_date: '2026-12-31',
  post_time: '07:30',
  status: 'scheduled',
  failure_reason: '',
  post_url: '',
  posted_at: null,
  results: null,
  results_due: false,
  ...overrides,
})

export const makeContentCard = (overrides: Partial<ContentCard> = {}): ContentCard => ({
  id: 1,
  title: 'Three mistakes on a quote',
  format: 'reel',
  source: 'manual',
  stage: 'idea',
  idea_status: 'new',
  drop_reason: '',
  repeat: 'none',
  hot_reason: '',
  note: '',
  hook_options: [],
  selected_hook: 0,
  script: '',
  file_url: '',
  file_public: false,
  length: '',
  captions: {},
  due_date: null,
  stage_entered_at: '2026-12-01T03:00:00Z',
  approved_at: null,
  assignee_ids: [],
  posts: [],
  created_by: 1,
  requested_by: null,
  related_type: '',
  related_id: null,
  related_name: '',
  created_at: '2026-12-01T03:00:00Z',
  updated_at: '2026-12-01T03:00:00Z',
  ...overrides,
})
