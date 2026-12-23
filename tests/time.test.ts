import { expect, test } from 'vitest'
import { expectedLatestDraw, lastSundayStart, oneYearAgo, recentMonths } from '../scripts/lib/time.ts'

test('새 회차는 한국 시간 일요일 0시부터 기대한다', () => {
  expect(expectedLatestDraw(new Date('2026-12-26T14:59:00Z'))).toBe(1255)
  expect(expectedLatestDraw(new Date('2026-12-26T15:00:00Z'))).toBe(1256)
})

test('가장 최근 일요일 0시(한국 시간)를 구한다', () => {
  expect(lastSundayStart(new Date('2026-12-23T00:00:00Z')).toISOString()).toBe('2026-12-19T15:00:00.000Z')
  expect(lastSundayStart(new Date('2026-12-19T15:00:00Z')).toISOString()).toBe('2026-12-19T15:00:00.000Z')
})

test('한국 시간 기준으로 최근 달을 과거 순으로 만든다', () => {
  expect(recentMonths(new Date('2026-12-31T15:00:00Z'), 3)).toEqual(['202701', '202612', '202611'])
})

test('1년 전 날짜를 한국 시간으로 구한다', () => {
  expect(oneYearAgo(new Date('2027-01-02T15:00:00Z'))).toBe('2026-01-03')
})
