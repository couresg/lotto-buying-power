import { expect, test } from 'vitest'
import { createLatest } from '../src/latest.ts'

test('나중에 시작한 작업만 반영한다', async () => {
  const latest = createLatest()
  const applied: string[] = []
  const slow = Promise.withResolvers<string>()
  const first = latest(slow.promise, (v) => applied.push(v))
  await latest(Promise.resolve('강서구'), (v) => applied.push(v))
  slow.resolve('강남구')
  await first
  expect(applied).toEqual(['강서구'])
})

test('이전 작업의 늦은 실패는 무시하고 마지막 작업의 실패는 알린다', async () => {
  const latest = createLatest()
  const slow = Promise.withResolvers<string>()
  const first = latest(slow.promise, () => {})
  const last = latest(Promise.reject(new Error('마지막')), () => {})
  await expect(last).rejects.toThrow('마지막')
  slow.reject(new Error('이전'))
  await expect(first).resolves.toBeUndefined()
})
