import { expect, test } from 'vitest'
import { RATES } from '../src/shared/invest.ts'
import { parseState, toSearch } from '../src/state.ts'

const ids = new Set(['11680', '41150'])
const money = { put: null, deposit: RATES.deposit, etf: RATES.etf, saving: RATES.saving, monthly: 100 }
const base = { n: 1, region: '11680', view: 'buy', page: 1, q: '', near: [], ...money }

test('값이 없거나 잘못되면 기본값을 쓴다', () => {
  expect(parseState('', ids)).toEqual(base)
  expect(parseState('?n=9&region=00000&view=x&page=-2', ids)).toEqual(base)
  expect(parseState('?n=1.5&page=abc', ids)).toEqual(base)
})

test('주소로 바꿨다가 되돌리면 같다', () => {
  const state = { n: 3, region: '41150', view: 'all', page: 4, q: '한양 4', near: ['station', 'homes'], ...money } as const
  expect(parseState(toSearch(state), ids)).toEqual(state)
  const changed = { ...state, put: 100_000, deposit: 2.75, etf: 0, saving: 4, monthly: 50 }
  expect(parseState(toSearch(changed), ids)).toEqual(changed)
})

test('지역 목록을 받기 전에는 공유받은 지역을 그대로 지킨다', () => {
  expect(parseState('?n=2&region=41150', null).region).toBe('41150')
  expect(parseState('?region=<b>', null).region).toBe('11680')
})

test('돈 굴리기 값은 바꾼 것만 주소에 넣고, 잘못된 값은 기본값으로 둔다', () => {
  expect(toSearch(parseState('', ids))).toBe('?n=1&region=11680&view=buy&page=1')
  expect(toSearch({ ...parseState('', ids), put: 0 })).toContain('put=0')
  expect(parseState('?put=-1&deposit=99&etf=abc&saving=&monthly=1.5', ids)).toEqual(base)
})

test('검색어는 앞뒤 빈칸을 빼고 30자까지만 받는다', () => {
  expect(parseState(`?q=${encodeURIComponent('  한양  ')}`, ids).q).toBe('한양')
  expect(parseState(`?q=${'a'.repeat(99)}`, ids).q).toHaveLength(30)
})

test('조건은 아는 것만 정해진 순서로 받고, 고른 것이 없으면 주소에 넣지 않는다', () => {
  expect(parseState('?near=homes,x,station,homes', ids).near).toEqual(['station', 'homes'])
  expect(toSearch(parseState('?near=x', ids))).not.toContain('near')
})
