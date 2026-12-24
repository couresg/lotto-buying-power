import type { Complex, Region } from '../../src/shared/types.ts'

/** 지역 -> "동|지번|실거래가 자료의 이름" -> 정식 이름. 바뀌는 것만 담는다. */
export type Names = Record<string, Record<string, string>>

const HEADER = '단지고유번호,필지고유번호,주소,단지명_공시가격,단지명_건축물대장,단지명_도로명주소,단지종류'
const APARTMENT = '1'
/** 단지 전체가 아닌 동 하나, 상가, 지번 표기처럼 단지 이름으로 쓸 수 없는 것 */
const UNUSABLE = /[/，]| -|\d호|외\s*\d*\s*필|상가|복합시설|임대|(\d|[A-Za-z]|[가나다라마])\s*동\s*\)?$/
const MAX_LENGTH = 40

const plain = (name: string) => name.replace(/[\s.,\-]/g, '').replace(/아파트$/, '').toLowerCase()
const tidy = (name: string) => name.trim().replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')')

/** 공백과 "아파트"를 빼고 비교한다. 1이 12나 11에 들어 있다고 보지 않는다. */
function covers(official: string, name: string): boolean {
  if (!name) return false
  for (let at = official.indexOf(name); at >= 0; at = official.indexOf(name, at + 1)) {
    const before = /\d$/.test(official.slice(0, at)) && /^\d/.test(name)
    const after = /^\d/.test(official.slice(at + name.length)) && /\d$/.test(name)
    if (!before && !after) return true
  }
  // "우성3"과 "호원3차우성"처럼 번호 자리만 다른 경우
  const numbered = /^(.*\D)(\d+)(차|단지)?$/.exec(name)
  if (!numbered) return false
  const [, stem, number, unit] = numbered
  return official.includes(stem!) && new RegExp(`(?<!\\d)${number}${unit ?? '(차|단지)'}`).test(official)
}

/** 원래 이름을 담고 있으면서 더 자세한 첫 번째 정식 이름을 고른다. 없으면 원래 이름이다. */
export function fullName(name: string, officials: string[]): string {
  for (const official of officials.map(tidy)) {
    if (official.length <= name.length || official.length > MAX_LENGTH || UNUSABLE.test(official)) continue
    if (covers(plain(official), plain(name))) return official
  }
  return name
}

export function splitCsv(line: string): string[] {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (const char of line) {
    if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) {
      cells.push(cell)
      cell = ''
    } else cell += char
  }
  return [...cells, cell]
}

/** 새 행정구역 코드와 옛 코드 모두에서 지역을 찾는다. */
export const regionsByCode = (regions: Region[]) => Map.groupBy(
  regions.flatMap((r) => [...r.codes, ...r.legacyCodes].map((code) => ({ code, id: r.id }))), (r) => r.code)

/** "경기도 화성시 남양읍 신남리 1573" -> "남양읍 신남리|1573" */
export function lotOf(address: string): string {
  const words = address.trim().split(/\s+/)
  const jibun = words.pop()
  return `${/[읍면]$/.test(words.at(-2) ?? '') ? words.slice(-2).join(' ') : words.at(-1)}|${jibun}`
}

/** 한국부동산원 "공동주택 단지 식별정보_기본정보" CSV를 읽는다. */
export function parseNames(csv: string, regions: Region[]): Names {
  const [header, ...lines] = csv.split(/\r?\n/)
  if (!header?.replace(/^\uFEFF/, '').startsWith(HEADER)) throw new Error('단지 이름 파일의 열 구성이 다릅니다')
  const codes = regionsByCode(regions)

  const lots = new Map<string, { region: string; lot: string; name: string; full: string }[]>()
  for (const line of lines) {
    if (!line) continue
    const [, parcel, address, name, ledger, road, kind] = splitCsv(line) as [string, string, string, string, string, string, string]
    if (kind !== APARTMENT || !name) continue
    const lot = lotOf(address)
    for (const { id } of codes.get(parcel.slice(0, 5)) ?? []) {
      const key = `${id}|${lot}`
      if (!lots.has(key)) lots.set(key, [])
      lots.get(key)!.push({ region: id, lot, name: name.trim(), full: fullName(name.trim(), [ledger, road]) })
    }
  }

  const names: Names = {}
  for (const homes of lots.values()) {
    for (const { region, lot, name, full } of homes) {
      const taken = homes.some((h) => h.name !== name && (h.full === full || h.name === full))
      if (full !== name && !taken) (names[region] ??= {})[`${lot}|${name}`] = full
    }
  }
  return names
}

export function withFullNames(regionId: string, complexes: Complex[], names: Names): Complex[] {
  const known = names[regionId] ?? {}
  return complexes.map((c) => ({ ...c, name: known[`${c.dong}|${c.jibun}|${c.name}`] ?? c.name }))
}
