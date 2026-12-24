import { deflateRawSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { center, nearest, parseSchools, schoolLabel, stationLabel, toMeters, withPlaces, type Places } from '../scripts/lib/places.ts'
import { readZip } from '../scripts/lib/zip.ts'

test('위도와 경도를 미터 좌표(EPSG:5179)로 바꾼다', () => {
  expect(toMeters(38, 127.5).map(Math.round)).toEqual([1_000_000, 2_000_000])
  // 위도 1분은 약 1,850m, 북위 37.5도에서 경도 0.01도는 약 884m
  const [x, y] = toMeters(37.5, 127)
  const [x2, y2] = toMeters(37.5, 127.01)
  expect(Math.hypot(x2 - x, y2 - y)).toBeCloseTo(884, -1)
  const [x3, y3] = toMeters(37.51, 127)
  expect(Math.hypot(x3 - x, y3 - y)).toBeCloseTo(1110, -1)
})

test('땅 모양의 가운데를 구한다', () => {
  expect(center([[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]])).toEqual([5, 5])
  // 넓이에 따라 가운데가 움직인다
  const [x] = center([[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]], [[20, 0], [20, 10], [50, 10], [50, 0], [20, 0]]])
  expect(x).toBeCloseTo(27.5)
})

test('가장 가까운 곳을 10m 단위로 고르고 3km보다 멀면 없다고 본다', () => {
  const spots = [{ name: '가역', at: [0, 1000] }, { name: '나역', at: [304, 0] }] as const
  expect(nearest([0, 0], spots)).toEqual({ name: '나역', m: 300 })
  expect(nearest([0, 9000], spots)).toBeUndefined()
})

test('역과 학교 이름을 짧게 다듬는다', () => {
  expect(stationLabel('대치')).toBe('대치역')
  expect(stationLabel('천호(풍납토성)')).toBe('천호역')
  expect(stationLabel('서울역(경의선)')).toBe('서울역')
  expect(stationLabel('구리역')).toBe('구리역')
  expect(schoolLabel('서울대곡초등학교')).toBe('서울대곡초')
  expect(schoolLabel('산내초등학교남월분교장')).toBe('산내초 남월분교')
})

test('운영 중인 초등학교만 읽는다', () => {
  const csv = ['학교ID,학교명,학교급구분,운영상태,소재지지번주소,위도,경도', '1,가초등학교,초등학교,운영,"가, 나",37.5,127', '2,나중학교,중학교,운영,x,37.5,127', '3,다초등학교,초등학교,폐교,x,37.5,127'].join('\r\n')
  expect(parseSchools(csv).map((s) => s.name)).toEqual(['가초'])
  expect(() => parseSchools('a,b\n1,2')).toThrow('열')
})

const near = { station: { name: '대치역', m: 250 } }
const places: Places = { 11680: { '대치동|316': [{ name: '은마', homes: 4424, year: 1979, ...near }], '대치동|1': [{ name: '가1', homes: 10, year: 2000, ...near }, { name: '가2', homes: 20, year: 2001 }] } }
const complex = (name: string, jibun: string) => ({ name, dong: '대치동', jibun, units: [] })

test('지번과 이름으로 세대수, 연도, 가까운 곳을 붙인다', () => {
  const find = (name: string, jibun: string) => withPlaces('11680', [complex(name, jibun)], places)[0]
  expect(find('은마', '316')).toEqual({ ...complex('은마', '316'), homes: 4424, year: 1979, ...near })
  expect(find('이름이 달라도 한 곳뿐이면', '316')).toMatchObject({ homes: 4424 })
  expect(find('가2', '1')).toEqual({ ...complex('가2', '1'), homes: 20, year: 2001 })
  // 어느 단지인지 모르면 위치만 쓰고 세대수는 짐작하지 않는다
  expect(find('가3', '1')).toEqual({ ...complex('가3', '1'), ...near })
  expect(find('없음', '9')).toEqual(complex('없음', '9'))
})

test('압축 파일에서 원하는 파일을 읽는다', () => {
  const name = Buffer.from('a.txt')
  const body = deflateRawSync('안녕')
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26)
  const entry = Buffer.alloc(46)
  entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(body.length, 20); entry.writeUInt16LE(name.length, 28)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + body.length, 16)
  const read = readZip(Buffer.concat([local, name, body, entry, name, end]))
  expect(read('a.txt').toString()).toBe('안녕')
  expect(() => read('b.txt')).toThrow('b.txt')
})
