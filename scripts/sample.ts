// 인증키 없이 화면을 확인하기 위한 예시 데이터. check-release가 배포를 막는다.
import { mkdir, writeFile } from 'node:fs/promises'
import type { ApartmentFile } from '../src/shared/types.ts'

const REGIONS = [
  { id: '11680', dong: '역삼동', top: 98 },
  { id: '11500', dong: '마곡동', top: 24 },
  { id: '41150', dong: '의정부동', top: 9 },
]
const COUNT = 25
const dir = new URL('../public/data/apartments/', import.meta.url)
await mkdir(dir, { recursive: true })

for (const { id, dong, top } of REGIONS) {
  const file: ApartmentFile = {
    regionId: id,
    updatedAt: new Date().toISOString(),
    sample: true,
    complexes: Array.from({ length: COUNT }, (_, i) => {
      const price = Math.round(top * 10_000 * (1 - i / (COUNT + 2))) * 10_000
      return {
        name: `예시아파트 ${i + 1}`,
        dong,
        jibun: String(i + 1),
        units: [
          { area: 84, price, floor: 12, ym: '2026-11' },
          { area: 59, price: Math.round((price * 0.75) / 10_000) * 10_000, floor: 5, ym: '2026-10' },
        ],
      }
    }),
  }
  await writeFile(new URL(`${id}.json`, dir), JSON.stringify(file))
}
console.log('예시 데이터 3개 지역을 만들었습니다')
