import { MAX_WINS, type View } from './shared/apartments.ts'

export const DEFAULT_REGION = '11680'

export interface State {
  n: number
  region: string
  view: View
  page: number
}

function integer(value: string | null, max: number): number {
  const number = Number(value)
  return Number.isInteger(number) && number >= 1 && number <= max ? number : 1
}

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
  }
}

export function toSearch({ n, region, view, page }: State): string {
  return `?${new URLSearchParams({ n: String(n), region, view, page: String(page) })}`
}
