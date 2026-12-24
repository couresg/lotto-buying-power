import type { Complex, Near, Region } from '../../src/shared/types.ts'
import { lotOf, regionsByCode, splitCsv } from './names.ts'

/** 미터 좌표(EPSG:5179) */
export type Point = readonly [number, number]
export interface Spot { name: string; at: Point }
export type Place = Pick<Complex, 'homes' | 'year' | 'station' | 'school'> & { name: string }
/** 지역 -> "동|지번" -> 그 땅에 있는 단지들 */
export type Places = Record<string, Record<string, Place[]>>

/** 이보다 멀면 가깝다고 말할 수 없어 보여주지 않는다. */
const FAR = 3000

/** 한국부동산원 지도와 같은 좌표계(GRS80, 중부원점 38N 127.5E)로 바꾼다. */
export function toMeters(lat: number, lon: number): Point {
  const a = 6_378_137
  const f = 1 / 298.257222101
  const k = 0.9996
  const e2 = f * (2 - f)
  const rad = Math.PI / 180
  const arc = (p: number) => a * (
    (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p
    - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p)
    - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p))
  const p = lat * rad
  const ep2 = e2 / (1 - e2)
  const n = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2)
  const t = Math.tan(p) ** 2
  const c = ep2 * Math.cos(p) ** 2
  const d = (lon - 127.5) * rad * Math.cos(p)
  const x = k * n * (d + ((1 - t + c) * d ** 3) / 6 + ((5 - 18 * t + t ** 2 + 72 * c - 58 * ep2) * d ** 5) / 120)
  const y = k * (arc(p) - arc(38 * rad) + n * Math.tan(p) * (
    d ** 2 / 2 + ((5 - t + 9 * c + 4 * c ** 2) * d ** 4) / 24
    + ((61 - 58 * t + t ** 2 + 600 * c - 330 * ep2) * d ** 6) / 720))
  return [1_000_000 + x, 2_000_000 + y]
}

/** 땅 모양의 무게중심. 구멍은 도는 방향이 반대라 저절로 빠진다. */
export function center(rings: Point[][]): Point {
  const [ox, oy] = rings[0]![0]!
  let area = 0
  let x = 0
  let y = 0
  for (const ring of rings) {
    for (let i = 0; i + 1 < ring.length; i++) {
      const [x1, y1] = [ring[i]![0] - ox, ring[i]![1] - oy]
      const [x2, y2] = [ring[i + 1]![0] - ox, ring[i + 1]![1] - oy]
      const cross = x1 * y2 - x2 * y1
      area += cross
      x += (x1 + x2) * cross
      y += (y1 + y2) * cross
    }
  }
  return area === 0 ? [ox, oy] : [ox + x / (3 * area), oy + y / (3 * area)]
}

export function nearest([x, y]: Point, spots: readonly Spot[]): Near | undefined {
  let best: Spot | undefined
  let distance = FAR
  for (const spot of spots) {
    const d = Math.hypot(spot.at[0] - x, spot.at[1] - y)
    if (d <= distance) [best, distance] = [spot, d]
  }
  return best && { name: best.name, m: Math.round(distance / 10) * 10 }
}

export const stationLabel = (name: string) => `${name.replace(/\(.*$/, '').trim().replace(/역$/, '')}역`
export const schoolLabel = (name: string) =>
  name.trim().replace(/초등학교\s*/, '초 ').replace(/분교장$/, '분교').trim()

/** 전국초중등학교위치표준데이터 CSV에서 운영 중인 초등학교를 읽는다. */
export function parseSchools(csv: string): Spot[] {
  const [head, ...lines] = csv.split(/\r?\n/)
  const names = splitCsv(head ?? '')
  const [name, kind, status, lat, lon] = ['학교명', '학교급구분', '운영상태', '위도', '경도'].map((n) => names.indexOf(n)) as [number, number, number, number, number]
  if ([name, kind, status, lat, lon].includes(-1)) throw new Error('학교 파일의 열 구성이 다릅니다')
  return lines.filter(Boolean).map(splitCsv)
    .filter((c) => c[kind] === '초등학교' && c[status] === '운영' && Number(c[lat]) > 0)
    .map((c) => ({ name: schoolLabel(c[name]!), at: toMeters(Number(c[lat]), Number(c[lon])) }))
}

const unescape = (text: string) =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

/** 전국도시철도역사정보표준데이터 XLSX를 읽는다. 공항 안을 도는 자기부상철도는 뺀다. */
export function parseStations(read: (name: string) => Buffer): Spot[] {
  const text = (xml: string) => unescape([...xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join(''))
  const shared = [...read('xl/sharedStrings.xml').toString().matchAll(/<si>(.*?)<\/si>/gs)].map((m) => text(m[1]!))
  const rows = [...read('xl/worksheets/sheet1.xml').toString().matchAll(/<row[^>]*>(.*?)<\/row>/gs)].map((row) => {
    const cells: Record<string, string> = {}
    for (const [, column, attributes, body = ''] of row[1]!.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const value = /<v>([^<]*)<\/v>/.exec(body)?.[1]
      cells[column!] = value === undefined ? text(body) : attributes!.includes('t="s"') ? shared[Number(value)]! : value
    }
    return cells
  })
  const column = (title: string) => {
    const found = Object.entries(rows[0] ?? {}).find(([, value]) => value === title)?.[0]
    if (!found) throw new Error(`역 파일에 ${title} 열이 없습니다`)
    return found
  }
  const [name, line, lat, lon] = [column('역사명'), column('노선명'), column('역위도'), column('역경도')]
  return rows.slice(1)
    .filter((r) => r[line] !== '자기부상철도' && Number(r[lat]) > 0)
    .map((r) => ({ name: stationLabel(r[name]!), at: toMeters(Number(r[lat]), Number(r[lon])) }))
}

/** 한국부동산원 공동주택 단지 연계정보(SHP)의 속성표와 땅 모양을 함께 읽는다. */
export function* readComplexes(dbf: Buffer, shp: Buffer): Generator<{ fields: Record<string, string>; at: Point }> {
  const columns: { name: string; from: number; size: number }[] = []
  let from = 1
  for (let at = 32; dbf[at] !== 13; at += 32) {
    const size = dbf[at + 16]!
    columns.push({ name: dbf.toString('latin1', at, at + 11).replace(/\0.*$/s, ''), from, size })
    from += size
  }
  const [count, head, width] = [dbf.readUInt32LE(4), dbf.readUInt16LE(8), dbf.readUInt16LE(10)]
  let at = 100
  for (let i = 0; i < count; i++) {
    const row = head + i * width
    const fields = Object.fromEntries(
      columns.map((c) => [c.name, dbf.toString('utf8', row + c.from, row + c.from + c.size).trim()]))
    const parts = shp.readInt32LE(at + 44)
    const points = shp.readInt32LE(at + 48)
    if (shp.readInt32LE(at + 8) !== 5) throw new Error('땅 모양이 다각형이 아닙니다')
    const starts = Array.from({ length: parts }, (_, p) => shp.readInt32LE(at + 52 + p * 4))
    const base = at + 52 + parts * 4
    const point = (p: number): Point => [shp.readDoubleLE(base + p * 16), shp.readDoubleLE(base + p * 16 + 8)]
    const rings = starts.map((start, p) => {
      const stop = starts[p + 1] ?? points
      return Array.from({ length: stop - start }, (_, j) => point(start + j))
    })
    yield { fields, at: center(rings) }
    at += 8 + shp.readInt32BE(at + 4) * 2
  }
}

export function buildPlaces(
  complexes: Iterable<{ fields: Record<string, string>; at: Point }>, regions: Region[], stations: Spot[], schools: Spot[],
): Places {
  const codes = regionsByCode(regions)
  const places: Places = {}
  for (const { fields, at } of complexes) {
    const ids = codes.get(fields.PNU!.slice(0, 5)) ?? []
    if (fields.HSMP_KN_CD !== '1' || ids.length === 0) continue
    const place: Place = { name: fields.POT_HSM_NM! }
    const homes = Number(fields.NMHSH)
    const year = Number(fields.USE_AP_YMD!.slice(0, 4))
    if (homes > 0) place.homes = homes
    if (year > 1900) place.year = year
    const station = nearest(at, stations)
    const school = nearest(at, schools)
    if (station) place.station = station
    if (school) place.school = school
    for (const { id } of ids) ((places[id] ??= {})[lotOf(fields.LNNO_ADRES!)] ??= []).push(place)
  }
  return places
}

/** 실거래가 자료의 원래 이름으로 찾는다. 정식 이름으로 바꾸기 전에 불러야 한다. */
export function withPlaces(regionId: string, complexes: Complex[], places: Places, rawNames = (c: Complex) => [c.name]): Complex[] {
  return complexes.map((complex) => {
    const here = places[regionId]?.[`${complex.dong}|${complex.jibun}`]
    if (!here) return complex
    const names = rawNames(complex)
    const known = here.length === 1 ? here[0] : here.find((p) => names.includes(p.name))
    if (known) {
      const { name: _, ...rest } = known
      return { ...complex, ...rest }
    }
    const { station, school } = here[0]!
    return { ...complex, ...(station && { station }), ...(school && { school }) }
  })
}
