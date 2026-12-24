import { expect, test } from 'vitest'
import { applyConditions, placeText } from '../src/shared/conditions.ts'
import type { Complex } from '../src/shared/types.ts'

const make = (extra: Partial<Complex>): Complex => ({ name: '가', dong: '동', jibun: '1', units: [], ...extra })
const near = (m: number) => ({ name: '가역', m })

test('고른 조건에 모두 맞는 단지만 남긴다', () => {
  const good = make({ station: near(500), school: near(300), homes: 500 })
  const far = make({ station: near(510), school: near(310), homes: 499 })
  const unknown = make({})
  const all = [good, far, unknown]
  expect(applyConditions(all, [])).toEqual(all)
  expect(applyConditions(all, ['station'])).toEqual([good])
  expect(applyConditions(all, ['school'])).toEqual([good])
  expect(applyConditions(all, ['homes'])).toEqual([good])
  expect(applyConditions([good, make({ station: near(100) })], ['station', 'homes'])).toEqual([good])
})

test('단지 정보를 한 줄로 쓰고 모르는 것은 뺀다', () => {
  expect(placeText(make({ station: { name: '대치역', m: 350 }, school: { name: '서울대곡초', m: 1240 }, homes: 4424, year: 1979 })))
    .toBe('대치역 350m, 서울대곡초 1.2km, 4,424세대, 1979년 준공')
  expect(placeText(make({ school: { name: '나초', m: 990 }, year: 2001 }))).toBe('나초 990m, 2001년 준공')
  expect(placeText(make({}))).toBe('위치·세대수 정보 없음')
})
