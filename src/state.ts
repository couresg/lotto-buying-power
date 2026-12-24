import { MAX_WINS, type View } from './shared/apartments.ts'
import { CONDITIONS, type Condition } from './shared/conditions.ts'
import { RATES } from './shared/invest.ts'

export const DEFAULT_REGION = '11680'

export interface State {
  n: number
  region: string
  view: View
  page: number
  /** 아파트 이름 검색어 */
  q: string
  /** 고른 조건. 항상 CONDITIONS 순서다 */
  near: readonly Condition[]
  /** 넣을 돈(만 원). null이면 당첨금 전부 */
  put: number | null
  /** 연 금리와 분배율(%) */
  deposit: number
  etf: number
  saving: number
  /** 적금에 매달 넣을 돈(만 원) */
  monthly: number
}

export type MoneyKey = 'put' | 'deposit' | 'etf' | 'saving' | 'monthly'

export const MONEY_DEFAULTS: Pick<State, MoneyKey> = {
  put: null, deposit: RATES.deposit, etf: RATES.etf, saving: RATES.saving, monthly: 100,
}
export const MONEY_MAX: Record<MoneyKey, number> = { put: 10_000_000, deposit: 20, etf: 30, saving: 20, monthly: 1000 }
const MONEY_KEYS = Object.keys(MONEY_MAX) as MoneyKey[]

/** 돈은 만 원, 금리는 0.01% 단위만 받는다. 0은 되고 빈 값은 안 된다. */
function money(params: URLSearchParams, key: MoneyKey): number | null {
  const text = params.get(key)
  const value = Number(text)
  const whole = key === 'put' || key === 'monthly'
  if (!text || !(value >= 0 && value <= MONEY_MAX[key]) || (whole && !Number.isInteger(value))) return MONEY_DEFAULTS[key]
  return Math.round(value * 100) / 100
}

function integer(value: string | null, max: number): number {
  const number = Number(value)
  return Number.isInteger(number) && number >= 1 && number <= max ? number : 1
}

export const cleanQuery = (text: string) => text.trim().slice(0, 30).trim()

/** 지역 목록을 아직 못 받았으면 regionIds에 null을 넣는다. 형식만 맞으면 지역을 그대로 둔다. */
export function parseState(search: string, regionIds: Set<string> | null): State {
  const params = new URLSearchParams(search)
  const region = params.get('region') ?? ''
  const known = regionIds ? regionIds.has(region) : /^\d{5}$/.test(region)
  return {
    n: integer(params.get('n'), MAX_WINS),
    region: known ? region : DEFAULT_REGION,
    view: params.get('view') === 'all' ? 'all' : 'buy',
    page: integer(params.get('page'), Number.MAX_SAFE_INTEGER),
    q: cleanQuery(params.get('q') ?? ''),
    near: CONDITIONS.filter((key) => params.get('near')?.split(',').includes(key)),
    put: money(params, 'put'),
    deposit: money(params, 'deposit')!,
    etf: money(params, 'etf')!,
    saving: money(params, 'saving')!,
    monthly: money(params, 'monthly')!,
  }
}

export function toSearch(state: State): string {
  const { n, region, view, page, q, near } = state
  const params = new URLSearchParams({ n: String(n), region, view, page: String(page) })
  if (q) params.set('q', q)
  if (near.length > 0) params.set('near', near.join(','))
  for (const key of MONEY_KEYS) if (state[key] !== MONEY_DEFAULTS[key]) params.set(key, String(state[key]))
  return `?${params}`
}
