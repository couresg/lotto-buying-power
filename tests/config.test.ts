import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('수집이 오래 걸려 멈춰도 저장 단계가 실행될 시간이 남는다', () => {
  const [job, collect] = [...read('.github/workflows/update-data.yml').matchAll(/timeout-minutes: (\d+)/g)].map((m) => Number(m[1]))
  expect(collect).toBeLessThanOrEqual(job! - 15)
})

test('import.meta.main을 지원하는 Node.js를 요구한다', () => {
  expect(JSON.parse(read('package.json')).engines.node).toBe('>=24.2')
})
