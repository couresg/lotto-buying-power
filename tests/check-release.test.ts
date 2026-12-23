import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { checkRelease, checkSiteUrl } from '../scripts/check-release.ts'
import { summarize } from '../src/shared/prize.ts'
import fixture from './fixtures/draws-1206-1255.json'

let dir: string
const put = (name: string, value: unknown) => writeFile(join(dir, name), JSON.stringify(value))
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'lotto-'))
  await mkdir(join(dir, 'apartments'))
  await put('lotto.json', summarize(fixture, 'x'))
  await put('regions.json', [{ id: '11680', sido: '서울특별시', name: '강남구' }])
  await put('cars.json', [{ name: '차' }])
  await put('apartments/11680.json', { regionId: '11680', updatedAt: 'x', complexes: [] })
})
afterEach(() => rm(dir, { recursive: true, force: true }))

test('모두 갖춰지면 통과한다', () => {
  expect(checkRelease(dir)).toEqual([])
})

test('예시 데이터를 막는다', async () => {
  await put('apartments/11680.json', { regionId: '11680', updatedAt: 'x', sample: true, complexes: [] })
  expect(checkRelease(dir)).toEqual([expect.stringContaining('예시 데이터')])
})

test('빠진 지역 파일을 알린다', async () => {
  await rm(join(dir, 'apartments/11680.json'))
  expect(checkRelease(dir)).toEqual([expect.stringContaining('11680')])
})

test('50회가 아닌 당첨금과 빈 차량 목록을 알린다', async () => {
  await put('lotto.json', { ...summarize(fixture, 'x'), draws: [] })
  await put('cars.json', [])
  expect(checkRelease(dir)).toEqual([expect.stringContaining('lotto.json'), expect.stringContaining('cars.json')])
})

test('공유 이미지에 쓸 사이트 주소가 없으면 막는다', () => {
  expect(checkSiteUrl(undefined)).toEqual([expect.stringContaining('VITE_SITE_URL')])
  expect(checkSiteUrl('http://localhost:5173')).toHaveLength(1)
  expect(checkSiteUrl('https://a.pages.dev/')).toHaveLength(1)
  expect(checkSiteUrl('https://a.pages.dev')).toEqual([])
})
