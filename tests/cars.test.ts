import { expect, test } from 'vitest'
import { pickCars } from '../src/shared/cars.ts'
import type { Car } from '../src/shared/types.ts'

const car = (name: string, price: number, representative = false): Car => ({
  name, category: name, price, representative, source: 'https://x', checkedAt: '2026-12-23',
})
const cars = [car('경차', 15, true), car('세단', 40), car('SUV', 60, true), car('슈퍼카', 90), car('더비싼차', 101, true)]

test('살 수 있는 가장 비싼 3종과 대수를 고른다', () => {
  expect(pickCars(cars, 100).top.map((p) => [p.car.name, p.count])).toEqual([['슈퍼카', 1], ['SUV', 1], ['세단', 2]])
})

test('분류별 대표 차는 원래 순서로, 못 사면 0대다', () => {
  expect(pickCars(cars, 100).byCategory.map((p) => [p.car.name, p.count])).toEqual([['경차', 6], ['SUV', 1], ['더비싼차', 0]])
})
