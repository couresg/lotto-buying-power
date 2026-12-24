// 사용법: node scripts/build-places.ts <단지 연계정보.zip> <도시철도역사정보.xlsx> <초중등학교위치.csv>
// 1년에 한 번 새 파일이 나오면 직접 실행한다. 받는 방법은 README를 본다.
// 이미 받아 둔 아파트 자료에도 바로 반영한다.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import type { ApartmentFile, Region } from '../src/shared/types.ts'
import type { Names } from './lib/names.ts'
import { buildPlaces, parseSchools, parseStations, readComplexes, toMeters, withPlaces, type Spot } from './lib/places.ts'
import { readZip } from './lib/zip.ts'

/** 역 자료(2026년 6월)에 없는 GTX-A 역. 위키백과와 OpenStreetMap의 위치가 서로 맞는지 확인했다. */
const MISSING: Spot[] = [
  { name: '운정중앙역', at: toMeters(37.71615, 126.72829) },
  { name: '킨텍스역', at: toMeters(37.665, 126.7478) },
  { name: '동탄역', at: toMeters(37.20036, 127.09558) },
]

const [homes, trains, schoolFile] = process.argv.slice(2)
if (!homes || !trains || !schoolFile) throw new Error('파일 세 개의 경로가 필요합니다')
const data = new URL('../public/data/', import.meta.url)
const json = async <T>(url: URL) => JSON.parse(await readFile(url, 'utf8')) as T
const regions = await json<Region[]>(new URL('regions.json', data))
const names = await json<Names>(new URL('data/full-names.json', import.meta.url))

const stations = parseStations(readZip(await readFile(trains)))
for (const spot of MISSING) if (!stations.some((s) => s.name === spot.name)) stations.push(spot)
const schools = parseSchools(new TextDecoder('euc-kr').decode(await readFile(schoolFile)))
const zip = readZip(await readFile(homes))
const places = buildPlaces(
  readComplexes(zip('APHUS_HSMP_CNTC_INFO.dbf'), zip('APHUS_HSMP_CNTC_INFO.shp')), regions, stations, schools)
const lines = Object.keys(places).sort().map((id) => `${JSON.stringify(id)}:${JSON.stringify(places[id])}`)
await writeFile(new URL('data/places.json', import.meta.url), `{\n${lines.join(',\n')}\n}\n`)

const count = { all: 0, located: 0, known: 0 }
const folder = new URL('apartments/', data)
for (const name of await readdir(folder)) {
  const path = new URL(name, folder)
  const file = await json<ApartmentFile>(path)
  // 저장된 이름은 이미 정식 이름이라, 원래 이름을 거꾸로 찾는다.
  const raw = new Map<string, string[]>()
  for (const [key, full] of Object.entries(names[file.regionId] ?? {})) {
    const [dong, jibun, original] = key.split('|') as [string, string, string]
    const id = `${dong}|${jibun}|${full}`
    raw.set(id, [...(raw.get(id) ?? []), original])
  }
  const complexes = withPlaces(
    file.regionId,
    file.complexes.map(({ name, dong, jibun, units }) => ({ name, dong, jibun, units })),
    places,
    (c) => raw.get(`${c.dong}|${c.jibun}|${c.name}`) ?? [c.name])
  count.all += complexes.length
  count.located += complexes.filter((c) => c.school ?? c.station).length
  count.known += complexes.filter((c) => c.homes).length
  await writeFile(path, `${JSON.stringify({ ...file, complexes })}\n`)
}
console.log(`역 ${stations.length}, 초등학교 ${schools.length}, 단지 ${count.all}곳 중 가까운 역·학교 ${count.located}곳, 세대수 ${count.known}곳`)
