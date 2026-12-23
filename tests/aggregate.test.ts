import { expect, test } from 'vitest'
import { dealsForRegion, toComplexes } from '../scripts/lib/aggregate.ts'
import type { Deal } from '../scripts/lib/molit.ts'
import type { Region } from '../src/shared/types.ts'

const deal = (over: Partial<Deal> = {}): Deal => ({
  name: '은마', dong: '대치동', jibun: '316', area: 84.97, price: 100, floor: 7,
  date: '2026-11-03', cancelled: false, direct: false, ...over,
})
const region = (over: Partial<Region> = {}): Region => ({
  id: '28155', sido: '인천광역시', name: '영종구', codes: ['28155'], legacyCodes: ['28110'], dongs: ['운서동'], ...over,
})

test('해제 거래와 직거래를 뺀다', () => {
  expect(toComplexes([deal({ cancelled: true }), deal({ direct: true })])).toEqual([])
})

test('면적은 정수로 버려 묶고 가장 최근 거래가를 쓴다', () => {
  const [c] = toComplexes([
    deal({ area: 84.12, price: 200, date: '2026-10-01' }),
    deal({ area: 84.97, price: 150, date: '2026-11-03', floor: 3 }),
  ])
  expect(c!.units).toEqual([{ area: 84, price: 150, floor: 3, ym: '2026-11' }])
})

test('같은 날이면 높은 가격을 쓴다', () => {
  expect(toComplexes([deal({ price: 300 }), deal({ price: 100 })])[0]!.units[0]!.price).toBe(300)
  expect(toComplexes([deal({ price: 100 }), deal({ price: 300 })])[0]!.units[0]!.price).toBe(300)
})

test('이름이 같아도 동이나 지번이 다르면 다른 단지다', () => {
  expect(toComplexes([deal(), deal({ jibun: '317' }), deal({ dong: '역삼동' })])).toHaveLength(3)
})

test('면적은 가격 내림차순이다', () => {
  const [c] = toComplexes([deal({ area: 59, price: 100 }), deal({ area: 114, price: 300 }), deal({ price: 200 })])
  expect(c!.units.map((u) => u.price)).toEqual([300, 200, 100])
})

test('현재 코드와 옛 코드에 모두 있는 거래는 한 번만 센다', () => {
  const d = deal({ dong: '운서동' })
  expect(dealsForRegion(region(), [d], [{ ...d }])).toEqual([d])
})

test('인천의 옛 거래는 그 지역 법정동만 받는다', () => {
  const legacy = [deal({ dong: '운서동' }), deal({ dong: '신흥동3가' })]
  expect(dealsForRegion(region(), [], legacy).map((d) => d.dong)).toEqual(['운서동'])
})

test('법정동 목록이 없으면 옛 거래를 모두 받는다', () => {
  const legacy = [deal({ dong: '상동' }), deal({ dong: '용해동' })]
  expect(dealsForRegion(region({ dongs: [] }), [], legacy)).toHaveLength(2)
})
