import { expect, test } from 'vitest'
import { createMolit, parseDeals, QuotaError } from '../scripts/lib/molit.ts'

const item = (over: Record<string, string> = {}) => {
  const f: Record<string, string> = {
    aptNm: '은마', umdNm: '대치동', jibun: '10-10', excluUseAr: '84.97', dealAmount: '145,000',
    floor: '7', dealYear: '2026', dealMonth: '11', dealDay: '3', cdealType: ' ', dealingGbn: '중개거래', ...over,
  }
  return `<item>${Object.entries(f).map(([k, v]) => `<${k}>${v}</${k}>`).join('')}</item>`
}
const body = (items: string[], total = items.length, code = '000') =>
  `<?xml version="1.0" encoding="UTF-8"?><response><header><resultCode>${code}</resultCode><resultMsg>m</resultMsg></header><body><items>${items.join('')}</items><numOfRows>1000</numOfRows><pageNo>1</pageNo><totalCount>${total}</totalCount></body></response>`

const KEY = 'secret+key=='
const client = (responses: (() => Response | Promise<Response>)[]) => {
  const urls: URL[] = []
  const fetcher = (async (input: string | URL | Request) => {
    urls.push(new URL(String(input)))
    return responses[Math.min(urls.length, responses.length) - 1]!()
  }) as typeof fetch
  return { get: createMolit(KEY, fetcher, 0), urls }
}

test('거래 한 건을 원 단위와 날짜로 바꾼다', () => {
  expect(parseDeals(body([item()]))).toEqual({
    total: 1,
    deals: [{
      name: '은마', dong: '대치동', jibun: '10-10', area: 84.97, price: 1_450_000_000,
      floor: 7, date: '2026-11-03', cancelled: false, direct: false,
    }],
  })
})

test('해제와 직거래를 표시한다', () => {
  const { deals } = parseDeals(body([item({ cdealType: 'O' }), item({ dealingGbn: '직거래' })]))
  expect(deals.map((d) => [d.cancelled, d.direct])).toEqual([[true, false], [false, true]])
})

test('0건은 빈 목록이다', () => {
  expect(parseDeals(body([]))).toEqual({ total: 0, deals: [] })
})

test('숫자로 된 단지명과 특수문자를 그대로 둔다', () => {
  const { deals } = parseDeals(body([item({ aptNm: '0101', jibun: '10' }), item({ aptNm: 'A&amp;B' })]))
  expect(deals.map((d) => [d.name, d.jibun])).toEqual([['0101', '10'], ['A&B', '10-10']])
})

test('가격을 읽을 수 없으면 오류', () => {
  expect(() => parseDeals(body([item({ dealAmount: '' })]))).toThrow()
})

test('HTTP 200이어도 오류 코드나 모르는 본문이면 오류', () => {
  expect(() => parseDeals(body([], 0, '99'))).toThrow('99')
  expect(() => parseDeals('<html><body>점검 중</body></html>')).toThrow()
  expect(() => parseDeals(body([], 0, '22'))).toThrow(QuotaError)
  expect(() =>
    parseDeals('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>E</errMsg><returnReasonCode>22</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>'),
  ).toThrow(QuotaError)
})

test('1,000건이 넘으면 다음 쪽도 받는다', async () => {
  const { get, urls } = client([
    () => new Response(body(Array.from({ length: 1000 }, () => item()), 1001)),
    () => new Response(body([item()], 1001)),
  ])
  expect(await get('11680', '202611')).toHaveLength(1001)
  expect(urls.map((u) => u.searchParams.get('pageNo'))).toEqual(['1', '2'])
  expect(urls[0]!.searchParams.get('LAWD_CD')).toBe('11680')
  expect(urls[0]!.searchParams.get('serviceKey')).toBe(KEY)
})

test('받은 건수가 전체 건수보다 적으면 오류', async () => {
  const { get } = client([() => new Response(body([item()], 5)), () => new Response(body([], 5))])
  await expect(get('11680', '202611')).rejects.toThrow('건수')
})

test('일시적인 서버 오류는 다시 시도한다', async () => {
  const { get, urls } = client([
    () => new Response('', { status: 502 }),
    () => { throw new TypeError('fetch failed') },
    () => new Response(body([item()])),
  ])
  expect(await get('11680', '202611')).toHaveLength(1)
  expect(urls).toHaveLength(3)
})

test('세 번 실패하면 키 없는 메시지로 오류', async () => {
  const { get, urls } = client([() => { throw new Error(`bad url ?serviceKey=${KEY}`) }])
  const error: Error = await get('11680', '202611').then(() => { throw new Error('성공하면 안 됨') }, (e) => e)
  expect(urls).toHaveLength(3)
  expect(error.message).toContain('11680')
  expect(`${error.message}${error.stack}${String(error.cause)}`).not.toContain('secret')
})

test('잠깐의 호출 제한은 다시 시도하고, 계속되면 한도 초과로 본다', async () => {
  const once = client([() => new Response('', { status: 429 }), () => new Response(body([item()]))])
  expect(await once.get('11680', '202611')).toHaveLength(1)
  const always = client([() => new Response('', { status: 429 })])
  await expect(always.get('11680', '202611')).rejects.toThrow(QuotaError)
  expect(always.urls).toHaveLength(3)
})

test('HTTP 200으로 온 일시적인 오류 코드도 다시 시도한다', async () => {
  const { get, urls } = client([() => new Response(body([], 0, '04')), () => new Response(body([item()]))])
  expect(await get('11680', '202611')).toHaveLength(1)
  expect(urls).toHaveLength(2)
})

test('0원 이하 거래는 받지 않는다', () => {
  expect(() => parseDeals(body([item({ dealAmount: '0' })]))).toThrow('dealAmount')
})
