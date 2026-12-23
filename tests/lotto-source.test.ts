import { expect, test } from 'vitest'
import { fetchDraws, nextLottoFile } from '../scripts/lib/lotto-source.ts'
import { summarize } from '../src/shared/prize.ts'
import fixture from './fixtures/draws-1206-1255.json'

const official = {
  data: { list: [{ ltEpsd: 1255, ltRflYmd: '20261219', rnk1WnAmt: 2038660849, rnk1WnNope: 14 }] },
}
const backup = [
  { draw_no: 1255, date: '2026-12-19T00:00:00Z', divisions: [{ prize: 2038660849, winners: 14 }] },
]
const latest = [{ no: 1255, date: '2026-12-19', prize: 2038660849, winners: 14 }]

function fakeFetch(main: () => Response, spare: () => Response) {
  const urls: string[] = []
  const fetcher = (async (input: string | URL | Request) => {
    const url = String(input)
    urls.push(url)
    return url.includes('dhlottery.co.kr') ? main() : spare()
  }) as typeof fetch
  return { fetcher, urls }
}

test('동행복권 응답을 회차 정보로 바꾼다', async () => {
  const { fetcher, urls } = fakeFetch(() => Response.json(official), () => Response.json(backup))
  expect(await fetchDraws(fetcher)).toEqual(latest)
  expect(urls).toHaveLength(1)
})

test.each([
  ['HTTP 403', () => new Response('no', { status: 403 })],
  ['HTML 본문', () => new Response('<!DOCTYPE html>')],
  ['빈 목록', () => Response.json({ data: { list: [] } })],
])('동행복권이 %s이면 예비 출처를 쓴다', async (_name, main) => {
  const { fetcher, urls } = fakeFetch(main, () => Response.json(backup))
  expect(await fetchDraws(fetcher)).toEqual(latest)
  expect(urls[1]).toBe('https://smok95.github.io/lotto/results/all.json')
})

test('두 출처가 모두 실패하면 오류', async () => {
  const down = () => new Response('', { status: 500 })
  await expect(fetchDraws(fakeFetch(down, down).fetcher)).rejects.toThrow()
})

test('최신 회차가 이전 파일보다 뒤로 가면 오류', () => {
  const prev = { ...summarize(fixture, 'x'), toDraw: 1256 }
  expect(() => nextLottoFile(prev, fixture, new Date())).toThrow('1256')
  expect(nextLottoFile(null, fixture, new Date('2026-12-23T00:00:00Z')).updatedAt).toBe('2026-12-23T00:00:00.000Z')
})
