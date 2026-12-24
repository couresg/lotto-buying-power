// 사용법: node scripts/build-names.ts <공동주택 단지 식별정보_기본정보.csv>
// 1년에 한 번 새 파일이 나오면 직접 실행한다. 받는 방법은 README를 본다.
// 이미 받아 둔 아파트 자료의 이름도 함께 바꾼다.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import type { ApartmentFile, Region } from '../src/shared/types.ts'
import { parseNames, withFullNames } from './lib/names.ts'

const source = process.argv[2]
if (!source) throw new Error('단지 이름 파일 경로가 필요합니다')
const data = new URL('../public/data/', import.meta.url)
const regions = JSON.parse(await readFile(new URL('regions.json', data), 'utf8')) as Region[]
const names = parseNames(new TextDecoder('euc-kr').decode(await readFile(source)), regions)
const lines = Object.keys(names).sort().map((id) => `${JSON.stringify(id)}:${JSON.stringify(names[id])}`)
await mkdir(new URL('data/', import.meta.url), { recursive: true })
await writeFile(new URL('data/full-names.json', import.meta.url), `{\n${lines.join(',\n')}\n}\n`)

let changed = 0
const folder = new URL('apartments/', data)
for (const name of await readdir(folder)) {
  const path = new URL(name, folder)
  const file = JSON.parse(await readFile(path, 'utf8')) as ApartmentFile
  const complexes = withFullNames(file.regionId, file.complexes, names)
  changed += complexes.filter((c, i) => c.name !== file.complexes[i]!.name).length
  await writeFile(path, `${JSON.stringify({ ...file, complexes })}\n`)
}
const total = Object.values(names).reduce((sum, region) => sum + Object.keys(region).length, 0)
console.log(`정식 이름 ${total}개 저장, 현재 자료에서 ${changed}개 단지 이름 변경`)
