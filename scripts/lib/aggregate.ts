import type { Complex, Region, Unit } from '../../src/shared/types.ts'
import type { Deal } from './molit.ts'

const dealKey = (d: Deal) => [d.name, d.dong, d.jibun, d.area, d.price, d.floor, d.date].join('|')

export function dealsForRegion(region: Region, current: Deal[], legacy: Deal[]): Deal[] {
  const seen = new Set(current.map(dealKey))
  const dongs = new Set(region.dongs)
  const past = legacy.filter((d) => (dongs.size === 0 || dongs.has(d.dong)) && !seen.has(dealKey(d)))
  return [...current, ...past]
}

export function toComplexes(deals: Deal[]): Complex[] {
  const complexes = new Map<string, { base: Deal; latest: Map<number, Deal> }>()
  for (const deal of deals) {
    if (deal.cancelled || deal.direct) continue
    const key = `${deal.dong}|${deal.jibun}|${deal.name}`
    let entry = complexes.get(key)
    if (!entry) complexes.set(key, (entry = { base: deal, latest: new Map() }))
    const area = Math.floor(deal.area)
    const prev = entry.latest.get(area)
    const newer = !prev || deal.date > prev.date || (deal.date === prev.date && deal.price > prev.price)
    if (newer) entry.latest.set(area, deal)
  }
  return [...complexes.values()].map(({ base, latest }) => ({
    name: base.name,
    dong: base.dong,
    jibun: base.jibun,
    units: [...latest]
      .map(([area, d]): Unit => ({ area, price: d.price, floor: d.floor, ym: d.date.slice(0, 7) }))
      .sort((a, b) => b.price - a.price || b.area - a.area),
  }))
}
