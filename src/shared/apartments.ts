import { formatWon } from './format.ts'
import type { Complex, Region, Unit } from './types.ts'

export type View = 'buy' | 'all'
export const MAX_WINS = 5

export interface UnitRow {
  unit: Unit
  affordable: boolean
  /** 선택한 금액에서 더 필요한 돈(원). 살 수 있으면 0 */
  shortage: number
}

export interface Group {
  complex: Complex
  /** 가격 내림차순. 항상 하나 이상이다 */
  units: UnitRow[]
}

export function listGroups(complexes: Complex[], average: number, n: number, view: View): Group[] {
  const budget = average * n
  const groups: Group[] = []
  for (const complex of complexes) {
    const units = complex.units
      .filter((u) => view === 'all' || u.price <= budget)
      .map((unit) => ({
        unit,
        affordable: unit.price <= budget,
        shortage: Math.max(0, unit.price - budget),
      }))
    if (units.length > 0) groups.push({ complex, units })
  }
  const address = (g: Group) => `${g.complex.dong}|${g.complex.jibun}`
  return groups.sort(
    (a, b) =>
      b.units[0]!.unit.price - a.units[0]!.unit.price ||
      a.complex.name.localeCompare(b.complex.name, 'ko') ||
      address(a).localeCompare(address(b), 'ko'),
  )
}

/** 못 사는 평형에만 문구가 있다. */
export function unitLabel({ affordable, shortage }: Omit<UnitRow, 'unit'>): string | null {
  return affordable ? null : `${formatWon(shortage)} 더 필요`
}

/** 단지가 아니라 평형으로 센다. 목록의 표시와 같은 기준이다. */
export function affordability(complexes: Complex[], budget: number) {
  const units = complexes.flatMap((c) => c.units)
  const total = units.length
  const affordable = units.filter((u) => u.price <= budget).length
  const percent = total === 0 ? 0 : Math.floor((affordable * 100) / total)
  return {
    complexes: complexes.length,
    affordable,
    total,
    label: affordable > 0 && percent === 0 ? '1% 미만' : `${percent}%`,
  }
}

export function cheapest(complexes: Complex[]): { complex: Complex; unit: Unit } | null {
  let best: { complex: Complex; unit: Unit } | null = null
  for (const complex of complexes) {
    const unit = complex.units.at(-1)
    if (unit && (!best || unit.price < best.unit.price)) best = { complex, unit }
  }
  return best
}

/** 이름으로 찾으면 관리사무소나 상가가 섞여 나와서 지번 주소로 연다. */
export function mapUrl(region: Pick<Region, 'sido' | 'name'>, complex: Complex): string {
  // 새로 지은 곳은 지번이 비었거나 "BL-3-1" 같은 임시 번호라 이름으로 찾는다.
  const place = /^(산\s*)?\d+(-\d+)?$/.test(complex.jibun) ? complex.jibun : complex.name
  const address = [region.sido, region.name, complex.dong, place].filter(Boolean).join(' ')
  return `https://map.naver.com/p/search/${encodeURIComponent(address)}`
}

export function paginate<T>(items: T[], page: number, size = 10): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(Math.max(1, page), pages)
  return { items: items.slice((current - 1) * size, current * size), page: current, pages }
}
