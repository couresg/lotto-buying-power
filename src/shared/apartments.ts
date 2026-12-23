import type { Complex, Unit } from './types.ts'

export type View = 'buy' | 'all'
export const MAX_WINS = 5

export interface Row {
  complex: Complex
  unit: Unit
  affordable: boolean
  /** 선택한 금액으로 살 수 있는 채 수 */
  count: number
  /** 필요한 1등 당첨 개수. 5개로도 부족하면 null */
  needed: number | null
}

export function listRows(complexes: Complex[], average: number, n: number, view: View): Row[] {
  const budget = average * n
  const rows: Row[] = []
  for (const complex of complexes) {
    const unit = view === 'buy' ? complex.units.find((u) => u.price <= budget) : complex.units[0]
    if (!unit) continue
    const needed = Math.ceil(unit.price / average)
    rows.push({
      complex,
      unit,
      affordable: unit.price <= budget,
      count: Math.floor(budget / unit.price),
      needed: needed > MAX_WINS ? null : needed,
    })
  }
  const address = (r: Row) => `${r.complex.dong}|${r.complex.jibun}`
  return rows.sort(
    (a, b) =>
      b.unit.price - a.unit.price ||
      a.complex.name.localeCompare(b.complex.name, 'ko') ||
      address(a).localeCompare(address(b), 'ko'),
  )
}

export function affordability(complexes: Complex[], budget: number) {
  const total = complexes.length
  const affordable = complexes.filter((c) => c.units.some((u) => u.price <= budget)).length
  const percent = total === 0 ? 0 : Math.floor((affordable * 100) / total)
  return { affordable, total, label: affordable > 0 && percent === 0 ? '1% 미만' : `${percent}%` }
}

export function cheapest(complexes: Complex[]): { complex: Complex; unit: Unit } | null {
  let best: { complex: Complex; unit: Unit } | null = null
  for (const complex of complexes) {
    const unit = complex.units.at(-1)
    if (unit && (!best || unit.price < best.unit.price)) best = { complex, unit }
  }
  return best
}

export function paginate<T>(items: T[], page: number, size = 10): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(Math.max(1, page), pages)
  return { items: items.slice((current - 1) * size, current * size), page: current, pages }
}
