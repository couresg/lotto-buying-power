// 사용법: node scripts/build-regions.ts <법정동코드 전체자료.txt>
// 행정구역이 개편되었을 때만 직접 실행한다. 받는 방법은 README를 본다.
import { readFile, writeFile } from 'node:fs/promises'
import { parseRegions } from './lib/regions.ts'

const source = process.argv[2]
if (!source) throw new Error('법정동코드 파일 경로가 필요합니다')
const tsv = new TextDecoder('euc-kr').decode(await readFile(source))
const regions = parseRegions(tsv)
await writeFile(
  new URL('../public/data/regions.json', import.meta.url),
  `[\n${regions.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`,
)
console.log(`${regions.length}개 지역 저장`)
