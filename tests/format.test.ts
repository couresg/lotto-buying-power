import { expect, test } from 'vitest'
import { formatPrice, formatPyeong, formatWon } from '../src/shared/format.ts'

test('큰 금액은 억 단위 한 자리로 줄인다', () => {
  expect(formatWon(1_483_284_116)).toBe('14.8억')
  expect(formatWon(1_500_000_000)).toBe('15억')
  expect(formatWon(35_000_000)).toBe('3,500만')
})

test('목록 가격은 만 원까지 정확히 쓴다', () => {
  expect(formatPrice(1_450_000_000)).toBe('14억 5,000만')
  expect(formatPrice(1_500_000_000)).toBe('15억')
  expect(formatPrice(35_000_000)).toBe('3,500만')
})

test('전용면적을 평으로 바꾼다', () => {
  expect(formatPyeong(84)).toBe('25평')
})
