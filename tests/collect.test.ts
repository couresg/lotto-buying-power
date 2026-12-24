import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { collect } from '../scripts/collect.ts'
import { summarize } from '../src/shared/prize.ts'
import type { ApartmentFile, Region } from '../src/shared/types.ts'
import fixture from './fixtures/draws-1206-1255.json'

const now = new Date('2026-12-20T00:00:00Z') // 일요일 09:00 KST, 기대 회차 1255
const region = (id: string): Region => ({ id, sido: '경기도', name: id, codes: [id], legacyCodes: [], dongs: [] })
const official = (extra: object[] = []) => ({
  data: {
    list: [
      ...fixture.map((d) => ({
        ltEpsd: d.no, ltRflYmd: d.date.replaceAll('-', ''), rnk1WnAmt: d.prize, rnk1WnNope: d.winners,
      })),
      ...extra,
    ],
  },
})
const xml = (names: string[], code = '000') =>
  `<response><header><resultCode>${code}</resultCode></header><body><items>${names
    .map((n) => `<item><aptNm>${n}</aptNm><umdNm>동</umdNm><jibun>1</jibun><excluUseAr>84.9</excluUseAr><dealAmount>50,000</dealAmount><floor>1</floor><dealYear>2026</dealYear><dealMonth>12</dealMonth><dealDay>1</dealDay></item>`)
    .join('')}</items><totalCount>${names.length}</totalCount></body></response>`

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'lotto-'))
  await mkdir(join(dir, 'apartments'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const setRegions = (...ids: string[]) => writeFile(join(dir, 'regions.json'), JSON.stringify(ids.map(region)))
const aptPath = (id: string) => join(dir, 'apartments', `${id}.json`)
const readApt = async (id: string): Promise<ApartmentFile> => JSON.parse(await readFile(aptPath(id), 'utf8'))
const writeApt = (id: string, updatedAt: string, extra: Partial<ApartmentFile> = {}) =>
  writeFile(aptPath(id), JSON.stringify({
    regionId: id, updatedAt, complexes: [{ name: '옛', dong: '동', jibun: '1', units: [{ area: 84, price: 1, floor: 1, ym: '2026-06' }] }], ...extra,
  }))

function web(opts: { lotto?: () => Response; apt?: (code: string, ym: string) => Response } = {}) {
  const aptCalls: string[] = []
  const fetcher = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    if (url.hostname !== 'apis.data.go.kr') return (opts.lotto ?? (() => Response.json(official())))()
    const code = url.searchParams.get('LAWD_CD')!
    const ym = url.searchParams.get('DEAL_YMD')!
    aptCalls.push(`${code}/${ym}`)
    return (opts.apt ?? (() => new Response(xml(['새']))))(code, ym)
  }) as typeof fetch
  return { fetcher, aptCalls }
}
const run = (fetcher: typeof fetch, key: string | undefined = 'k') => collect({ dataDir: dir, now, fetcher, key })

test('당첨금과 지역별 1년 거래를 저장한다', async () => {
  await setRegions('11111')
  const { fetcher, aptCalls } = web()
  expect(await run(fetcher)).toEqual({ lottoOk: true, failedRegions: [] })
  expect(JSON.parse(await readFile(join(dir, 'lotto.json'), 'utf8')).netAverage).toBe(1_483_284_116)
  expect(aptCalls).toHaveLength(13)
  expect(await readApt('11111')).toMatchObject({ regionId: '11111', updatedAt: now.toISOString() })
  expect((await readApt('11111')).complexes.map((c) => c.name)).toEqual(['새'])
  expect((await readdir(join(dir, 'apartments')))).toEqual(['11111.json'])
})

test('로또가 실패해도 아파트는 저장한다', async () => {
  await setRegions('11111')
  const { fetcher } = web({ lotto: () => new Response('', { status: 500 }) })
  expect(await run(fetcher)).toEqual({ lottoOk: false, failedRegions: [] })
  expect((await readApt('11111')).complexes).toHaveLength(1)
})

test('한 달이라도 실패한 지역은 이전 파일을 그대로 두고 로또는 저장한다', async () => {
  await setRegions('11111', '22222')
  await writeApt('11111', '2026-12-13T00:00:00Z')
  const before = await readFile(aptPath('11111'), 'utf8')
  const { fetcher } = web({
    apt: (code, ym) => new Response(xml(['새'], code === '11111' && ym === '202603' ? '99' : '000')),
  })
  expect(await run(fetcher)).toEqual({ lottoOk: true, failedRegions: ['11111'] })
  expect(await readFile(aptPath('11111'), 'utf8')).toBe(before)
  expect((await readApt('22222')).complexes).toHaveLength(1)
})

test('거래가 있던 지역이 갑자기 0건이면 실패로 본다', async () => {
  await setRegions('11111', '22222')
  await writeApt('11111', '2026-12-13T00:00:00Z')
  const { fetcher } = web({ apt: () => new Response(xml([])) })
  expect((await run(fetcher)).failedRegions).toEqual(['11111'])
  expect((await readApt('11111')).complexes[0]!.name).toBe('옛')
  expect((await readApt('22222')).complexes).toEqual([])
})

test('이번 주에 갱신한 지역은 건너뛰고 예시 데이터는 다시 받는다', async () => {
  await setRegions('11111', '22222')
  await writeApt('11111', '2026-12-19T23:00:00Z')
  await writeApt('22222', '2026-12-19T23:00:00Z', { sample: true })
  const { fetcher, aptCalls } = web()
  await run(fetcher)
  expect(new Set(aptCalls.map((c) => c.split('/')[0]))).toEqual(new Set(['22222']))
  expect(await readApt('22222')).not.toHaveProperty('sample')
})

test('새 회차가 아직 없으면 받은 값은 저장하고 미완료로 알린다', async () => {
  await setRegions()
  const { fetcher } = web()
  const result = await collect({ dataDir: dir, now: new Date('2026-12-27T00:00:00Z'), fetcher, key: 'k' })
  expect(result.lottoOk).toBe(false)
  expect(JSON.parse(await readFile(join(dir, 'lotto.json'), 'utf8')).toDraw).toBe(1255)
})

test('새 회차에 당첨자가 없어도 받은 것으로 본다', async () => {
  await setRegions()
  const { fetcher } = web({
    lotto: () => Response.json(official([{ ltEpsd: 1256, ltRflYmd: '20261226', rnk1WnAmt: 0, rnk1WnNope: 0 }])),
  })
  const result = await collect({ dataDir: dir, now: new Date('2026-12-27T00:00:00Z'), fetcher, key: 'k' })
  expect(result.lottoOk).toBe(true)
})

test('당첨금이 그대로면 파일을 바꾸지 않는다', async () => {
  await setRegions()
  const before = JSON.stringify(summarize(fixture, '2026-12-19T20:00:00Z'))
  await writeFile(join(dir, 'lotto.json'), before)
  expect((await run(web().fetcher)).lottoOk).toBe(true)
  expect(await readFile(join(dir, 'lotto.json'), 'utf8')).toBe(before)
})

test('한도를 넘으면 멈추고, 오래된 지역부터 조회한다', async () => {
  const ids = ['11111', '22222', '33333', '44444', '55555', '66666']
  await setRegions(...ids)
  for (const id of ids) await writeApt(id, id === '66666' ? '2026-12-01T00:00:00Z' : '2026-12-13T00:00:00Z')
  const { fetcher, aptCalls } = web({ apt: () => new Response(xml([], '22')) })
  expect((await run(fetcher)).failedRegions.sort()).toEqual(ids)
  expect(aptCalls[0]).toMatch(/^66666/)
  expect(aptCalls.length).toBeLessThanOrEqual(4)
})

test('인증키가 없으면 로또만 갱신한다', async () => {
  await setRegions('11111')
  const { fetcher, aptCalls } = web()
  expect(await collect({ dataDir: dir, now, fetcher })).toEqual({ lottoOk: true, failedRegions: ['11111'] })
  expect(aptCalls).toEqual([])
})

test('여러 지역이 함께 쓰는 옛 코드는 한 번만 조회한다', async () => {
  const shared = (id: string, dong: string) => ({ ...region(id), legacyCodes: ['99999'], dongs: [dong] })
  await writeFile(join(dir, 'regions.json'), JSON.stringify([shared('11111', '동'), shared('22222', '없는동')]))
  const { fetcher, aptCalls } = web({ apt: (code) => new Response(xml(code === '99999' ? ['옛코드'] : [])) })
  await run(fetcher)
  expect(aptCalls.filter((c) => c.startsWith('99999'))).toHaveLength(13)
  expect((await readApt('11111')).complexes).toHaveLength(1)
  expect((await readApt('22222')).complexes).toHaveLength(0)
})

test('1년이 지난 거래는 빼고, 1년이 안 된 거래는 첫 달까지 넣는다', async () => {
  await setRegions('11111')
  const on = (name: string, day: number) =>
    xml([name]).replace('<dealMonth>12</dealMonth><dealDay>1</dealDay>', `<dealMonth>12</dealMonth><dealDay>${day}</dealDay>`)
      .replace('<dealYear>2026</dealYear>', '<dealYear>2025</dealYear>')
  for (const [day, expected] of [[19, 0], [20, 1]] as const) {
    await rm(aptPath('11111'), { force: true })
    const { fetcher } = web({ apt: (_c, ym) => new Response(ym === '202512' ? on('작년', day) : xml([])) })
    await run(fetcher)
    expect((await readApt('11111')).complexes).toHaveLength(expected)
  }
})

test('이전 거래가 모두 1년을 넘긴 지역은 0건을 받아들인다', async () => {
  await setRegions('11111')
  await writeApt('11111', '2026-12-13T00:00:00Z', {
    complexes: [{ name: '옛', dong: '동', jibun: '1', units: [{ area: 84, price: 1, floor: 1, ym: '2025-11' }] }],
  })
  expect((await run(web({ apt: () => new Response(xml([])) }).fetcher)).failedRegions).toEqual([])
  expect((await readApt('11111')).complexes).toEqual([])
})

test('정식 이름을 알면 바꿔서 저장한다', async () => {
  await setRegions('11111')
  await collect({ dataDir: dir, now, fetcher: web().fetcher, key: 'k', names: { 11111: { '동|1|새': '새아파트' } } })
  expect((await readApt('11111')).complexes[0]!.name).toBe('새아파트')
})

test('원래 이름으로 단지 정보를 찾은 뒤 정식 이름으로 바꾼다', async () => {
  await setRegions('11111')
  const places = { 11111: { '동|1': [{ name: '새', homes: 500, year: 2001 }, { name: '다른', homes: 1, year: 1990 }] } }
  await collect({ dataDir: dir, now, fetcher: web().fetcher, key: 'k', names: { 11111: { '동|1|새': '새아파트' } }, places })
  expect((await readApt('11111')).complexes[0]).toMatchObject({ name: '새아파트', homes: 500, year: 2001 })
})
