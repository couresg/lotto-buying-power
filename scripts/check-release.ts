import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DRAW_COUNT } from '../src/shared/prize.ts'
import type { ApartmentFile, Car, LottoFile, Region } from '../src/shared/types.ts'

/** 배포하면 안 되는 이유를 모은다. 비어 있으면 통과다. */
export function checkRelease(dataDir: string): string[] {
  const problems: string[] = []
  const read = <T>(name: string): T | null => {
    const path = join(dataDir, name)
    if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8')) as T
    problems.push(`${name} 파일이 없습니다`)
    return null
  }

  const lotto = read<LottoFile>('lotto.json')
  if (lotto && (lotto.draws.length !== DRAW_COUNT || !(lotto.netAverage > 0))) {
    problems.push(`lotto.json이 ${DRAW_COUNT}회 자료가 아닙니다`)
  }
  const cars = read<Car[]>('cars.json')
  if (cars?.length === 0) problems.push('cars.json이 비어 있습니다')
  const regions = read<Region[]>('regions.json')
  if (regions?.length === 0) problems.push('regions.json이 비어 있습니다')
  for (const { id } of regions ?? []) {
    if (read<ApartmentFile>(`apartments/${id}.json`)?.sample) problems.push(`apartments/${id}.json은 예시 데이터입니다`)
  }
  return problems
}

if (import.meta.main) {
  const problems = checkRelease(fileURLToPath(new URL('../public/data', import.meta.url)))
  if (problems.length) {
    console.error(`배포할 수 없습니다(${problems.length}건):`)
    for (const p of problems.slice(0, 10)) console.error(`- ${p}`)
    process.exitCode = 1
  }
}
