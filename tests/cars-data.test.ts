import { expect, test } from 'vitest'
import cars from '../public/data/cars.json'

const CATEGORIES = ['경차', '준중형', '중형', '대형', 'SUV·RV', '전기차', '수입', '스포츠카', '슈퍼카', '하이퍼카']

test('20종 이상이고 이름이 겹치지 않는다', () => {
  expect(cars.length).toBeGreaterThanOrEqual(20)
  expect(new Set(cars.map((c) => c.name)).size).toBe(cars.length)
})

test('가격, 출처, 확인일 형식이 맞다', () => {
  for (const c of cars) {
    expect(Number.isInteger(c.price) && c.price >= 10_000_000, c.name).toBe(true)
    expect(c.source, c.name).toMatch(/^https:\/\//)
    expect(c.checkedAt, c.name).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  }
})

test('분류마다 대표 차가 하나다', () => {
  expect([...new Set(cars.map((c) => c.category))]).toEqual(CATEGORIES)
  expect(cars.filter((c) => c.representative).map((c) => c.category)).toEqual(CATEGORIES)
})
