import type { Car } from './types.ts'

export interface CarPick {
  car: Car
  count: number
}

export function pickCars(cars: Car[], budget: number): { top: CarPick[]; byCategory: CarPick[] } {
  const picks = cars.map((car) => ({ car, count: Math.floor(budget / car.price) }))
  return {
    top: picks.filter((p) => p.count > 0).sort((a, b) => b.car.price - a.car.price).slice(0, 3),
    byCategory: picks.filter((p) => p.car.representative),
  }
}
