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

export function parseState(search: string, regionIds: Set<string>): State {
  const params = new URLSearchParams(search)
  const region = params.get('region') ?? ''
  return {
    n: integer(params.get('n'), MAX_WINS),
    region: regionIds.has(region) ? region : DEFAULT_REGION,
    view: params.get('view') === 'all' ? 'all' : 'buy',
    page: integer(params.get('page'), Number.MAX_SAFE_INTEGER),
  }
}

export function toSearch({ n, region, view, page }: State): string {
  return `?${new URLSearchParams({ n: String(n), region, view, page: String(page) })}`
}
