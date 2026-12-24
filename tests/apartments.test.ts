import { expect, test } from 'vitest'
import { affordability, cheapest, listGroups, mapUrl, paginate, unitLabel, type Group } from '../src/shared/apartments.ts'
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
  expect(groups[0]!.units.map((u) => [u.affordable, u.shortage])).toEqual([
    [false, 700], [false, 301], [true, 0], [true, 0],
  ])
})

test('단지는 보이는 평형 중 가장 비싼 값 순이다', () => {
  const list = [complex('가', 900, 50), complex('나', 90)]
  expect(prices(listGroups(list, 100, 1, 'buy'))).toEqual([['나', 90], ['가', 50]])
  expect(prices(listGroups(list, 100, 1, 'all'))).toEqual([['가', 900, 50], ['나', 90]])
})

test('평형 옆 문구: 못 사면 더 필요한 금액, 살 수 있으면 없음', () => {
  expect(unitLabel({ affordable: false, shortage: 14_383_579_420 })).toBe('143.8억 더 필요')
  expect(unitLabel({ affordable: false, shortage: 35_000_000 })).toBe('3,500만 더 필요')
  expect(unitLabel({ affordable: true, shortage: 0 })).toBeNull()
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

test('네이버 지도는 단지 이름이 아니라 지번 주소로 연다', () => {
  const at = (sido: string, name: string, dong: string, jibun: string) =>
    decodeURIComponent(mapUrl({ sido, name }, { ...complex('가', 1), dong, jibun }))
  expect(at('경기도', '의정부시', '신곡동', '669')).toBe('https://map.naver.com/p/search/경기도 의정부시 신곡동 669')
  expect(at('세종특별자치시', '', '조치원읍 남리', '456')).toBe('https://map.naver.com/p/search/세종특별자치시 조치원읍 남리 456')
  // 새 아파트는 정식 지번이 없어 이름으로 찾는다
  expect(at('서울특별시', '강동구', '고덕동', 'BL-3-1')).toMatch(/고덕동 가$/)
  expect(at('서울특별시', '강동구', '고덕동', '')).toMatch(/고덕동 가$/)
  expect(at('서울특별시', '강동구', '고덕동', '산 12-3')).toMatch(/고덕동 산 12-3$/)
  expect(mapUrl({ sido: '가', name: '' }, { ...complex('나', 1), dong: 'a/b?c', jibun: '1' })).not.toMatch(/a\/b\?/)
})
