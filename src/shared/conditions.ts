import type { Complex } from './types.ts'

export type Condition = 'station' | 'school' | 'homes'

/** 자료가 없는 단지는 조건에 맞는지 알 수 없어서 뺀다. 버튼 문구는 index.html에 있다. */
const TESTS: Record<Condition, (c: Complex) => boolean> = {
  station: (c) => c.station !== undefined && c.station.m <= 500,
  school: (c) => c.school !== undefined && c.school.m <= 300,
  homes: (c) => c.homes !== undefined && c.homes >= 500,
}
export const CONDITIONS = Object.keys(TESTS) as Condition[]

export function applyConditions(complexes: Complex[], chosen: readonly Condition[]): Complex[] {
  return complexes.filter((c) => chosen.every((key) => TESTS[key](c)))
}

const distance = (m: number) => (m < 1000 ? `${m}m` : `${(m / 1000).toFixed(1)}km`)

export function placeText({ station, school, homes, year }: Complex): string {
  const parts = [
    station && `${station.name} ${distance(station.m)}`,
    school && `${school.name} ${distance(school.m)}`,
    homes && `${homes.toLocaleString('ko-KR')}세대`,
    year && `${year}년 준공`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : '위치·세대수 정보 없음'
}
