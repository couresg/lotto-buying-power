import { expect, test } from 'vitest'
import { investAmount, lumpSum, RATES, savings, TAXED_MORE_OVER } from '../src/shared/invest.ts'

test('예금과 ETF: 1년에 받는 돈에서 15.4%를 떼고 12로 나눈다', () => {
  expect(lumpSum(1_000_000_000, 3)).toEqual({ gross: 30_000_000, year: 25_380_000, month: 2_115_000, taxedMore: true })
  expect(lumpSum(1_000_000_000, 4)).toMatchObject({ year: 33_840_000, month: 2_820_000 })
  expect(lumpSum(0, 3)).toEqual({ gross: 0, year: 0, month: 0, taxedMore: false })
})

test('적금: 먼저 넣은 돈일수록 오래 이자가 붙는 단리로 1년을 계산한다', () => {
  expect(savings(1_000_000, 3)).toEqual({ paid: 12_000_000, year: 164_970 })
  expect(savings(0, 3)).toEqual({ paid: 0, year: 0 })
})

test('이자와 배당이 2,000만 원을 넘을 때만 세금이 더 붙을 수 있다', () => {
  expect(TAXED_MORE_OVER).toBe(20_000_000)
  expect(lumpSum(1_000_000_000, 2).taxedMore).toBe(false)
  expect(lumpSum(1_000_000_000, 2.01).taxedMore).toBe(true)
})

test('넣을 돈은 고르지 않으면 전부이고 당첨금을 넘지 못한다', () => {
  expect(investAmount(null, 1_483_284_116)).toBe(1_483_284_116)
  expect(investAmount(100_000, 1_483_284_116)).toBe(1_000_000_000)
  expect(investAmount(500_000, 1_483_284_116)).toBe(1_483_284_116)
  expect(investAmount(0, 1_483_284_116)).toBe(0)
})

test('기본 금리에는 확인일이 있다', () => {
  expect(RATES.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  for (const rate of [RATES.deposit, RATES.etf, RATES.saving]) expect(rate).toBeGreaterThan(0)
})
