import { expect, test } from 'vitest'
import { affordability, cheapest, listRows, paginate } from '../src/shared/apartments.ts'
import type { Complex } from '../src/shared/types.ts'

const complex = (name: string, ...prices: number[]): Complex => ({
  name, dong: '동', jibun: '1', units: prices.map((price, i) => ({ area: 100 - i, price, floor: 1, ym: '2026-11' })),
})
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

test('살 수 있는 곳: 단지마다 금액 이하에서 가장 비싼 면적 하나', () => {
  const rows = listRows([complex('가', 300, 100, 50), complex('나', 101), complex('다', 80)], 100, 1, 'buy')
  expect(rows.map((r) => [r.complex.name, r.unit.price])).toEqual([['가', 100], ['다', 80]])
})

test('지역 전체: 단지마다 가장 비싼 면적과 필요한 당첨 개수', () => {
  const rows = listRows([complex('가', 100), complex('나', 500), complex('다', 501), complex('라', 101)], 100, 2, 'all')
  expect(rows.map((r) => [r.unit.price, r.needed, r.affordable])).toEqual([
    [501, null, false], [500, 5, false], [101, 2, true], [100, 1, true],
  ])
})

test('몇 채 살 수 있는지 내림으로 센다', () => {
  expect(listRows([complex('가', 30)], 100, 2, 'buy')[0]!.count).toBe(6)
})

test('가격이 같으면 단지명, 동, 지번 순이다', () => {
  const list = [complex('나', 10), { ...complex('가', 10), dong: '하동' }, { ...complex('가', 10), dong: '상동' }]
  expect(listRows(list, 100, 1, 'all').map((r) => r.complex.dong + r.complex.name)).toEqual(['상동가', '하동가', '동나'])
})

test('구매 가능 비율은 100%와 0%를 과장하지 않는다', () => {
  const list = (ok: number, total: number) => range(total).map((i) => complex(String(i), i < ok ? 1 : 1000))
  expect(affordability(list(999, 1000), 100)).toEqual({ affordable: 999, total: 1000, label: '99%' })
  expect(affordability(list(1, 1000), 100).label).toBe('1% 미만')
  expect(affordability(list(10, 10), 100).label).toBe('100%')
  expect(affordability(list(0, 10), 100).label).toBe('0%')
  expect(affordability([], 100)).toEqual({ affordable: 0, total: 0, label: '0%' })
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
