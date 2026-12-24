import { expect, test } from 'vitest'
import { searchComplexes } from '../src/shared/search.ts'

const list = [
  ['압구정동', '한양4'], ['압구정동', '현대7차(73~77,82,85동)'], ['이의동', '래미안 광교'], ['신곡동', '신곡대우아파트'],
  ['호원동', '신도7'], ['호원동', '신동아'], ['신곡동', 'e편한세상 신곡 파크비스타'], ['가능동', '의정부 SK VIEW'], ['금오동', '가나맨션'],
].map(([dong, name]) => ({ dong: dong!, name: name!, jibun: '1', units: [] }))
const find = (q: string) => searchComplexes(list, q).map((c) => c.name)

test('띄어쓰기와 대소문자, 기호를 가리지 않는다', () => {
  expect(find('래미안광교')).toEqual(['래미안 광교'])
  expect(find('sk view')).toEqual(['의정부 SK VIEW'])
  expect(find('현대7차')).toHaveLength(1)
  expect(find('이편한세상')).toEqual(['e편한세상 신곡 파크비스타'])
  expect(find('E-편한세상')).toHaveLength(1)
})

test('동 이름과 함께 찾을 수 있고 낱말을 모두 담아야 한다', () => {
  expect(find('압구정 한양')).toEqual(['한양4'])
  expect(find('압구정')).toHaveLength(2)
  expect(find('압구정 래미안')).toEqual([])
})

test('빈 검색어는 모두, 특수문자는 글자 그대로 다룬다', () => {
  expect(find('  ')).toHaveLength(list.length)
  expect(find('.*')).toHaveLength(list.length)
  expect(find('(73~77')).toHaveLength(1)
})

test('한글을 치는 도중에도 결과가 끊기지 않는다', () => {
  for (const q of ['ㅎ', '하', '한', '한ㅇ', '한야', '한양']) expect(find(q), q).toContain('한양4')
  for (const q of ['가', '간', '가나']) expect(find(q), q).toContain('가나맨션')
})

test('맞는 것이 있으면 치는 도중으로 보지 않는다', () => {
  expect(find('신도')).toEqual(['신도7'])
})
