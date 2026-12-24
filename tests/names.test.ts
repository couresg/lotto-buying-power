import { expect, test } from 'vitest'
import { fullName, parseNames, withFullNames } from '../scripts/lib/names.ts'
import type { Region } from '../src/shared/types.ts'

test('정식 이름이 원래 이름을 담고 더 자세하면 바꾼다', () => {
  expect(fullName('현대', ['신수현대아파트'])).toBe('신수현대아파트')
  expect(fullName('은마', ['은마아파트', '은마아파트(29동)'])).toBe('은마아파트')
  expect(fullName('포레나북수원', ['포레나  북수원'])).toBe('포레나 북수원')
})

test('차수와 단지 번호를 알아본다', () => {
  expect(fullName('우성3', ['호원3차우성아파트'])).toBe('호원3차우성아파트')
  expect(fullName('부영3', ['신기부영3단지'])).toBe('신기부영3단지')
  expect(fullName('주공1', ['주공12단지아파트'])).toBe('주공1')
  expect(fullName('주공1', ['주공11단지아파트'])).toBe('주공1')
  expect(fullName('한양2차', ['한양2단지'])).toBe('한양2차')
})

test('정보가 줄거나 다른 이름이면 그대로 둔다', () => {
  expect(fullName('타워팰리스3', ['타워팰리스'])).toBe('타워팰리스3')
  expect(fullName('한양4', ['한양아파트', ''])).toBe('한양4')
  expect(fullName('백설마을성지', ['화서역 더 센트럴'])).toBe('백설마을성지')
})

test('동 하나나 상가, 지번이 섞인 이름은 건너뛰고 다음 이름을 본다', () => {
  expect(fullName('대림아크로빌', ['대림아크로빌B동', '대림아크로빌아파트'])).toBe('대림아크로빌아파트')
  expect(fullName('미도', ['미도맨션101동', '한보미도맨션(210동)'])).toBe('미도')
  expect(fullName('한보', ['한보아파트상가'])).toBe('한보')
  expect(fullName('구산4주공', ['김해구산4주공아파트/김해구산5주공아파트'])).toBe('구산4주공')
  expect(fullName('극동', ['극동스타클래스(410호)'])).toBe('극동')
  expect(fullName('그린빌6단지', ['칠곡그린빌 5，6단지'])).toBe('그린빌6단지')
  expect(fullName('호반', ['송도동 312-1외1필-호반 써밋'])).toBe('호반')
})

const region = (id: string, codes: string[], legacyCodes: string[] = []): Region =>
  ({ id, sido: '', name: '', codes, legacyCodes, dongs: [] })
const HEAD = '단지고유번호,필지고유번호,주소,단지명_공시가격,단지명_건축물대장,단지명_도로명주소,단지종류,동수,세대수,사용승인일,도로명주소'
const row = (code: string, address: string, name: string, official: string, kind = '1') =>
  `1 ,${code}10100100010000 ,${address},${name},${official},,${kind},1,1,2000-01-01,"길 1, 2"`

test('지역, 동, 지번, 이름이 같은 아파트에만 정식 이름을 붙인다', () => {
  const csv = [HEAD,
    row('11440', '서울특별시 마포구 신수동 1', '현대', '신수현대아파트'),
    row('11440', '서울특별시 마포구 신수동 2', '연립', '신수연립', '2'),
    row('46110', '전라남도 목포시 산정읍 남리 3-1', '남해', '산정남해아파트'),
  ].join('\r\n')
  const names = parseNames(csv, [region('11440', ['11440']), region('12110', ['12110'], ['46110'])])
  expect(names).toEqual({ 11440: { '신수동|1|현대': '신수현대아파트' }, 12110: { '산정읍 남리|3-1|남해': '산정남해아파트' } })
  const complex = (name: string, jibun: string) => ({ name, dong: '신수동', jibun, units: [] })
  expect(withFullNames('11440', [complex('현대', '1'), complex('현대', '9')], names).map((c) => c.name)).toEqual(['신수현대아파트', '현대'])
  expect(withFullNames('99999', [complex('현대', '1')], names)[0]!.name).toBe('현대')
})

test('한 지번의 두 단지가 같은 이름이 되면 바꾸지 않는다', () => {
  const csv = [HEAD,
    row('11440', '서울 마포구 신수동 1', '국화', '국화동성아파트'),
    row('11440', '서울 마포구 신수동 1', '동성', '국화동성아파트'),
  ].join('\n')
  expect(parseNames(csv, [region('11440', ['11440'])])).toEqual({})
})

test('열 구성이 바뀌면 멈춘다', () => {
  expect(() => parseNames('a,b\n1,2', [])).toThrow('열')
})
