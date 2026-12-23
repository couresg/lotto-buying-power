import { XMLParser } from 'fast-xml-parser'

const ENDPOINT = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev'
const PAGE_SIZE = 1000
const ATTEMPTS = 3
/** 제공 기관 쪽의 일시적인 오류: 애플리케이션, DB, HTTP, 시간 초과 */
const TEMPORARY_CODES = ['01', '02', '04', '05']

export interface Deal {
  name: string
  dong: string
  jibun: string
  /** 전용면적(㎡) */
  area: number
  price: number
  floor: number
  /** YYYY-MM-DD */
  date: string
  cancelled: boolean
  direct: boolean
}

/** 하루 조회 한도를 넘었을 때 */
export class QuotaError extends Error {}
/** 다시 시도하면 나아질 수 있는 오류 */
class TemporaryError extends Error {}
/** 짧은 시간의 호출 제한일 수 있어 다시 시도하고, 계속되면 한도 초과로 본다. */
class ThrottledError extends TemporaryError {}

const parser = new XMLParser({ parseTagValue: false, isArray: (name) => name === 'item' })

type Fields = Record<string, string | undefined>

function toDeal(f: Fields): Deal {
  const text = (key: string) => (f[key] ?? '').trim()
  const number = (key: string) => {
    const value = Number(text(key).replaceAll(',', ''))
    if (text(key) === '' || !Number.isFinite(value)) throw new Error(`실거래가 응답의 ${key} 값을 읽을 수 없습니다`)
    return value
  }
  const price = number('dealAmount') * 10_000
  if (price <= 0) throw new Error('실거래가 응답의 dealAmount 값이 0 이하입니다')
  const pad = (key: string) => String(number(key)).padStart(2, '0')
  if (!text('aptNm') || !text('umdNm')) throw new Error('실거래가 응답에 단지명이나 동 이름이 없습니다')
  return {
    name: text('aptNm'),
    dong: text('umdNm'),
    jibun: text('jibun'),
    area: number('excluUseAr'),
    price,
    floor: text('floor') === '' ? 0 : number('floor'),
    date: `${number('dealYear')}-${pad('dealMonth')}-${pad('dealDay')}`,
    cancelled: text('cdealType') === 'O',
    direct: text('dealingGbn') === '직거래',
  }
}

export function parseDeals(xml: string): { deals: Deal[]; total: number } {
  const doc = parser.parse(xml)
  const code: string | undefined =
    doc.response?.header?.resultCode ?? doc.OpenAPI_ServiceResponse?.cmmMsgHeader?.returnReasonCode
  if (code === '22') throw new QuotaError('실거래가 API 하루 한도를 넘었습니다')
  if (code && TEMPORARY_CODES.includes(code)) throw new TemporaryError(`실거래가 API 오류 코드: ${code}`)
  if (code !== '000' && code !== '00') throw new Error(`실거래가 API 오류 코드: ${code ?? '없음'}`)
  const total = Number(doc.response?.body?.totalCount ?? NaN)
  if (!Number.isInteger(total)) throw new Error('실거래가 응답에 전체 건수가 없습니다')
  const items: Fields[] = doc.response.body.items?.item ?? []
  return { deals: items.map(toDeal), total }
}

export function createMolit(key: string, fetcher: typeof fetch, retryDelay = 1000) {
  // 원래 오류에는 인증키가 든 주소가 있을 수 있어 종류만 남긴다.
  async function request(code: string, ym: string, page: number) {
    const url = new URL(ENDPOINT)
    url.search = new URLSearchParams({
      serviceKey: key, LAWD_CD: code, DEAL_YMD: ym, pageNo: String(page), numOfRows: String(PAGE_SIZE),
    }).toString()
    let res: Response
    let body: string
    try {
      res = await fetcher(url, { signal: AbortSignal.timeout(30_000) })
      body = await res.text()
    } catch {
      throw new TemporaryError('연결 실패')
    }
    if (res.status === 429) throw new ThrottledError('실거래가 API 호출 제한(HTTP 429)')
    if (res.status >= 500) throw new TemporaryError(`HTTP ${res.status}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return parseDeals(body)
  }

  async function requestWithRetry(code: string, ym: string, page: number) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await request(code, ym, page)
      } catch (error) {
        if (error instanceof QuotaError) throw error
        if (!(error instanceof TemporaryError) || attempt === ATTEMPTS) {
          if (error instanceof ThrottledError) throw new QuotaError(error.message)
          throw new Error(`실거래가 조회 실패(${code}, ${ym}): ${(error as Error).message}`)
        }
        await new Promise((resolve) => setTimeout(resolve, retryDelay * attempt))
      }
    }
  }

  return async function getDeals(code: string, ym: string): Promise<Deal[]> {
    const all: Deal[] = []
    for (let page = 1; ; page++) {
      const { deals, total } = await requestWithRetry(code, ym, page)
      all.push(...deals)
      if (all.length === total) return all
      if (deals.length === 0 || all.length > total) {
        throw new Error(`실거래가 건수가 맞지 않습니다(${code}, ${ym}): ${all.length}/${total}`)
      }
    }
  }
}
