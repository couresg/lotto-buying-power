import { expect, test } from 'vitest'
import { parseState, toSearch } from '../src/state.ts'

const ids = new Set(['11680', '41150'])
const base = { n: 1, region: '11680', view: 'buy', page: 1 }

test('값이 없거나 잘못되면 기본값을 쓴다', () => {
  expect(parseState('', ids)).toEqual(base)
  expect(parseState('?n=9&region=00000&view=x&page=-2', ids)).toEqual(base)
  expect(parseState('?n=1.5&page=abc', ids)).toEqual(base)
})

test('주소로 바꿨다가 되돌리면 같다', () => {
  const state = { n: 3, region: '41150', view: 'all', page: 4 } as const
  expect(parseState(toSearch(state), ids)).toEqual(state)
})

test('지역 목록을 받기 전에는 공유받은 지역을 그대로 지킨다', () => {
  expect(parseState('?n=2&region=41150', null).region).toBe('41150')
  expect(parseState('?region=<b>', null).region).toBe('11680')
})
