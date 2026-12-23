import { expect, test } from 'vitest'
import { netPrize, summarize } from '../src/shared/prize.ts'
import type { Draw } from '../src/shared/types.ts'
import fixture from './fixtures/draws-1206-1255.json'

const draws: Draw[] = fixture

test('3억 원까지 22%, 초과분은 33%를 뗀다', () => {
  expect(netPrize(300_000_000)).toBe(234_000_000)
  expect(netPrize(400_000_000)).toBe(301_000_000)
})

test('1206~1255회 평균이 기준값과 같다', () => {
  const r = summarize(draws, '2026-12-23T00:00:00Z')
  expect([r.fromDraw, r.toDraw, r.draws.length]).toEqual([1206, 1255, 50])
  expect(r.grossAverage).toBe(2_164_603_158)
  expect(r.netAverage).toBe(1_483_284_116)
})

test('당첨자 없는 회차는 건너뛰고 최근 50회를 고른다', () => {
  const extra = [
    { no: 1256, date: '2026-12-26', prize: 0, winners: 0 },
    ...draws,
    { ...draws[0]!, no: 1205 },
  ]
  expect(summarize(extra, 'x').draws.map((d) => d.no)).toEqual(draws.map((d) => d.no))
})

test('50회 미만이면 오류', () => {
  expect(() => summarize(draws.slice(1), 'x')).toThrow('50')
})

test('회차가 중복되면 오류', () => {
  expect(() => summarize([...draws, draws[0]!], 'x')).toThrow('중복')
})
