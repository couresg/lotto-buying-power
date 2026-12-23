import type { Region } from '../../src/shared/types.ts'

const SIDO_ORDER = [
  '서울특별시', '경기도', '인천광역시', '부산광역시', '대구광역시', '대전광역시', '울산광역시',
  '전남광주통합특별시', '세종특별자치시', '강원특별자치도', '충청북도', '충청남도',
  '전북특별자치도', '경상북도', '경상남도', '제주특별자치도',
]
const SEJONG = '36110'

/** 2026-07-01 개편으로 나뉘거나 합쳐진 인천 지역의 옛 코드 */
const INCHEON_LEGACY: Record<string, string[]> = {
  제물포구: ['28110', '28140'],
  영종구: ['28110'],
  서해구: ['28260'],
  검단구: ['28260'],
}

interface Row {
  code: string
  words: string[]
  live: boolean
}

function parseRows(tsv: string): Row[] {
  return tsv
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map((line) => {
      const [code = '', name = '', status = ''] = line.split('\t')
      return { code, words: name.split(' '), live: status.trim() === '존재' }
    })
}

export function parseRegions(tsv: string): Region[] {
  const rows = parseRows(tsv)
  const areas = rows.filter((r) => r.code.endsWith('00000') && r.code.slice(2, 5) !== '000')
  const byKey = new Map<string, Region>()

  for (const { code, words, live } of areas) {
    if (!live) continue
    const id = code.slice(0, 5)
    const sido = words[0]!
    const name = id === SEJONG ? '' : words[1]!
    const key = `${sido} ${name}`
    // 코드 순서상 상위 시가 구보다 먼저 나온다.
    const parent = byKey.get(key)
    if (parent) parent.codes.push(id)
    else byKey.set(key, { id, sido, name, codes: [id], legacyCodes: [], dongs: [] })
  }

  for (const region of byKey.values()) {
    if (region.sido === '인천광역시' && INCHEON_LEGACY[region.name]) {
      region.legacyCodes = INCHEON_LEGACY[region.name]!
      region.dongs = rows
        .filter((r) => r.live && r.code.startsWith(region.id) && r.words.length > 2)
        .map((r) => r.words.slice(2).join(' '))
    }
    if (region.sido === '전남광주통합특별시') {
      region.legacyCodes = areas
        .filter((r) => !r.live && ['광주광역시', '전라남도'].includes(r.words[0]!))
        .filter((r) => r.words.length === 2 && r.words[1] === region.name)
        .map((r) => r.code.slice(0, 5))
    }
  }

  const rank = (r: Region) => {
    const i = SIDO_ORDER.indexOf(r.sido)
    if (i < 0) throw new Error(`순서를 모르는 시·도입니다: ${r.sido}`)
    return i
  }
  return [...byKey.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ko'))
}
