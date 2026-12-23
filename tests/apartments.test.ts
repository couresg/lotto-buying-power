import { expect, test } from 'vitest'
import { affordability, cheapest, listGroups, paginate, unitLabel, type Group } from '../src/shared/apartments.ts'
import type { Complex } from '../src/shared/types.ts'

const complex = (name: string, ...prices: number[]): Complex => ({
  name, dong: '동', jibun: '1', units: prices.map((price, i) => ({ area: 100 - i, price, floor: 1, ym: '2026-11' })),
})
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

const prices = (groups: Group[]) => groups.map((g) => [g.complex.name, ...g.units.map((u) => u.unit.price)])

test('살 수 있는 곳: 금액 이하인 평형만 단지별로 묶고, 하나도 없으면 단지를 뺀다', () => {
  const groups = listGroups([complex('가', 300, 100, 50), complex('나', 101), complex('다', 80)], 100, 1, 'buy')
  expect(prices(groups)).toEqual([['가', 100, 50], ['다', 80]])
})

test('지역 전체: 모든 평형을 보여주고 살 수 있는지 평형마다 판단한다', () => {
  const groups = listGroups([complex('가', 100), complex('나', 900, 501, 200, 60)], 100, 2, 'all')
  expect(prices(groups)).toEqual([['나', 900, 501, 200, 60], ['가', 100]])
  expect(groups[0]!.units.map((u) => [u.affordable, u.shortage, u.count])).toEqual([
    [false, 700, 0], [false, 301, 0], [true, 0, 1], [true, 0, 3],
  ])
})

test('단지는 보이는 평형 중 가장 비싼 값 순이다', () => {
  const list = [complex('가', 900, 50), complex('나', 90)]
  expect(prices(listGroups(list, 100, 1, 'buy'))).toEqual([['나', 90], ['가', 50]])
  expect(prices(listGroups(list, 100, 1, 'all'))).toEqual([['가', 900, 50], ['나', 90]])
})

test('평형 옆 문구: 못 사면 더 필요한 금액, 사면 채 수', () => {
  expect(unitLabel({ affordable: false, shortage: 14_383_579_420, count: 0 })).toBe('143.8억 더 필요')
  expect(unitLabel({ affordable: false, shortage: 35_000_000, count: 0 })).toBe('3,500만 더 필요')
  expect(unitLabel({ affordable: true, shortage: 0, count: 1 })).toBe('살 수 있음')
  expect(unitLabel({ affordable: true, shortage: 0, count: 3 })).toBe('3채 살 수 있음')
})

test('가격이 같으면 단지명, 동, 지번 순이다', () => {
  const list = [complex('나', 10), { ...complex('가', 10), dong: '하동' }, { ...complex('가', 10), dong: '상동' }]
  expect(listGroups(list, 100, 1, 'all').map((r) => r.complex.dong + r.complex.name)).toEqual(['상동가', '하동가', '동나'])
})

test('구매 가능 비율은 100%와 0%를 과장하지 않는다', () => {
  const list = (ok: number, total: number) => range(total).map((i) => complex(String(i), i < ok ? 1 : 1000))
  expect(affordability(list(999, 1000), 100)).toEqual({ complexes: 1000, affordable: 999, total: 1000, label: '99%' })
  expect(affordability(list(1, 1000), 100).label).toBe('1% 미만')
  expect(affordability(list(10, 10), 100).label).toBe('100%')
  expect(affordability(list(0, 10), 100).label).toBe('0%')
  expect(affordability([], 100)).toEqual({ complexes: 0, affordable: 0, total: 0, label: '0%' })
})

test('구매 가능 개수는 단지가 아니라 평형으로 센다', () => {
  expect(affordability([complex('가', 300, 100, 50), complex('나', 500)], 100)).toEqual({ complexes: 2, affordable: 2, total: 4, label: '50%' })
})

test('가장 싼 곳을 찾는다', () => {
  expect(cheapest([complex('가', 300, 100), complex('나', 120)])).toMatchObject({ complex: { name: '가' }, unit: { price: 100 } })
  expect(cheapest([])).toBeNull()
})

test('10개씩 나누고 범위를 벗어난 쪽은 끝으로 맞춘다', () => {
  expect(paginate(range(23), 1).items).toHaveLength(10)
  expect(paginate(range(23), 999)).toEqual({ page: 3, pages: 3, items: [20, 21, 22] })
  expect(paginate(range(20), 2)).toMatchObject({ page: 2, pages: 2 })
  expect(paginate([], 1)).toEqual({ items: [], page: 1, pages: 1 })
})
