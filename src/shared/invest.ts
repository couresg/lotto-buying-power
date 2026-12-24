const MAN = 10_000
/** 이자·배당 소득세 14%와 지방소득세 1.4% */
const TAX_RATE = 0.154
/** 1년 이자와 배당이 이 금액을 넘으면 다른 소득과 합쳐 세금을 더 낼 수 있다 */
export const TAXED_MORE_OVER = 20_000_000

/**
 * 처음 보여주는 연 금리(%). 자동으로 갱신되지 않는다.
 * 예금: 한국은행 2026년 10월 신규 저축성수신금리 3.62%
 * 적금: 평균을 찾지 못해 예금과 같게 둔다
 * ETF: 국내 고배당 ETF 3종의 분배율 5.1~5.6%를 낮춰 잡은 값
 */
export const RATES = { deposit: 3.6, etf: 5, saving: 3.6, checkedAt: '2026-12-24' }

const afterTax = (won: number) => Math.round(won * (1 - TAX_RATE))

/** 고른 돈(만 원)을 원으로 바꾼다. null이면 당첨금 전부다. */
export function investAmount(put: number | null, budget: number): number {
  return put === null ? budget : Math.min(put * MAN, budget)
}

/** 목돈을 1년 넣어 두었을 때 받는 이자나 분배금(원) */
export function lumpSum(amount: number, rate: number) {
  const gross = Math.round((amount * rate) / 100)
  const year = afterTax(gross)
  return { gross, year, month: Math.round(year / 12), taxedMore: gross > TAXED_MORE_OVER }
}

/** 매달 같은 돈을 1년 넣는 단리 적금. 첫 달은 12개월, 마지막 달은 1개월치 이자가 붙는다. */
export function savings(monthly: number, rate: number) {
  const months = (12 * 13) / 2
  return { paid: monthly * 12, year: afterTax((monthly * rate * months) / 100 / 12) }
}
