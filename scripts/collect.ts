import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ApartmentFile, LottoFile, Region } from '../src/shared/types.ts'
import { dealsForRegion, toComplexes } from './lib/aggregate.ts'
import { fetchDraws, nextLottoFile } from './lib/lotto-source.ts'
import { createMolit, QuotaError, type Deal } from './lib/molit.ts'
import { withFullNames, type Names } from './lib/names.ts'
import { withPlaces, type Places } from './lib/places.ts'
import { expectedLatestDraw, lastSundayStart, oneYearAgo, recentMonths } from './lib/time.ts'

/** 1년 전 날짜가 달 중간이어도 빠지지 않게 13개 달을 조회한다. */
const MONTHS = 13
const CONCURRENCY = 4

interface Options {
  dataDir: string
  now: Date
  fetcher: typeof fetch
  key?: string | undefined
  names?: Names
  places?: Places
}

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await writeFile(`${path}.tmp`, `${JSON.stringify(value)}\n`)
  await rename(`${path}.tmp`, path)
}

async function collectLotto({ dataDir, now, fetcher }: Options): Promise<boolean> {
  const path = join(dataDir, 'lotto.json')
  const prev = await readJson<LottoFile>(path)
  const draws = await fetchDraws(fetcher)
  const next = nextLottoFile(prev, draws, now)
  if (!prev || JSON.stringify(prev.draws) !== JSON.stringify(next.draws)) await writeJson(path, next)
  const latest = Math.max(...draws.map((d) => d.no))
  const expected = expectedLatestDraw(now)
  if (latest < expected) console.warn(`${expected}회 결과가 아직 없습니다(최신 ${latest}회)`)
  return latest >= expected
}

async function collectApartments({ dataDir, now, fetcher, key, names = {}, places = {} }: Options): Promise<string[]> {
  const regions = (await readJson<Region[]>(join(dataDir, 'regions.json'))) ?? []
  const path = (id: string) => join(dataDir, 'apartments', `${id}.json`)
  await mkdir(join(dataDir, 'apartments'), { recursive: true })

  const weekStart = lastSundayStart(now).getTime()
  const states = await Promise.all(
    regions.map(async (region) => {
      const prev = await readJson<ApartmentFile>(path(region.id))
      return { region, prev, updated: prev && !prev.sample ? Date.parse(prev.updatedAt) : 0 }
    }),
  )
  const queue = states.filter((s) => s.updated < weekStart).sort((a, b) => a.updated - b.updated)
  if (!key) {
    if (queue.length) console.warn('MOLIT_API_KEY가 없어 아파트를 갱신하지 않습니다')
    return queue.map((s) => s.region.id)
  }

  const getDeals = createMolit(key, fetcher)
  const cache = new Map<string, Promise<Deal[]>>()
  const months = recentMonths(now, MONTHS)
  const since = oneYearAgo(now)
  const load = async (codes: string[]): Promise<Deal[]> => {
    const deals: Deal[] = []
    for (const code of codes) {
      for (const ym of months) {
        const id = `${code}/${ym}`
        if (!cache.has(id)) cache.set(id, getDeals(code, ym))
        for (const deal of await cache.get(id)!) deals.push(deal)
      }
    }
    return deals
  }

  const failed: string[] = []
  let quotaExceeded = false
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { region, prev } = next
      if (quotaExceeded) {
        failed.push(region.id)
        continue
      }
      try {
        const deals = dealsForRegion(region, await load(region.codes), await load(region.legacyCodes))
        const found = toComplexes(deals.filter((d) => d.date >= since))
        const complexes = withFullNames(region.id, withPlaces(region.id, found, places), names)
        const hadRecent = prev?.complexes.some((c) => c.units.some((u) => u.ym > since.slice(0, 7)))
        if (complexes.length === 0 && hadRecent && !prev?.sample) {
          throw new Error('거래가 있던 지역인데 0건을 받았습니다')
        }
        const file: ApartmentFile = { regionId: region.id, updatedAt: now.toISOString(), complexes }
        await writeJson(path(region.id), file)
      } catch (error) {
        if (error instanceof QuotaError) quotaExceeded = true
        console.warn(`${region.sido} ${region.name}: ${(error as Error).message}`)
        failed.push(region.id)
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return failed
}

export async function collect(opts: Options): Promise<{ lottoOk: boolean; failedRegions: string[] }> {
  let lottoOk = false
  try {
    lottoOk = await collectLotto(opts)
  } catch (error) {
    console.warn(`당첨금 갱신 실패: ${(error as Error).message}`)
  }
  return { lottoOk, failedRegions: await collectApartments(opts) }
}

if (import.meta.main) {
  const { lottoOk, failedRegions } = await collect({
    dataDir: fileURLToPath(new URL('../public/data', import.meta.url)),
    now: new Date(),
    fetcher: fetch,
    key: process.env.MOLIT_API_KEY?.trim() || undefined,
    names: (await readJson<Names>(fileURLToPath(new URL('data/full-names.json', import.meta.url)))) ?? {},
    places: (await readJson<Places>(fileURLToPath(new URL('data/places.json', import.meta.url)))) ?? {},
  })
  console.log(`당첨금: ${lottoOk ? '최신' : '미완료'} / 갱신하지 못한 지역: ${failedRegions.length}곳`)
  if (!lottoOk || failedRegions.length) process.exitCode = 1
}
