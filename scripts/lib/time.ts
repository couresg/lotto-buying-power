const HOUR = 3_600_000
const DAY = 24 * HOUR
const KST = 9 * HOUR
/** 1회 추첨일(2002-12-07) 다음 날인 일요일 0시, 한국 시간 */
const FIRST_RESULT = Date.UTC(2002, 11, 8) - KST

function weeksSinceFirst(now: Date): number {
  return Math.floor((now.getTime() - FIRST_RESULT) / (7 * DAY))
}

export function expectedLatestDraw(now: Date): number {
  return weeksSinceFirst(now) + 1
}

export function lastSundayStart(now: Date): Date {
  return new Date(FIRST_RESULT + weeksSinceFirst(now) * 7 * DAY)
}

export function recentMonths(now: Date, count: number): string[] {
  const kst = new Date(now.getTime() + KST)
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - i, 1)).toISOString().slice(0, 7).replace('-', ''),
  )
}

/** 1년 전 날짜(YYYY-MM-DD). 이 날부터의 거래를 최근 1년으로 본다. */
export function oneYearAgo(now: Date): string {
  const kst = new Date(now.getTime() + KST)
  kst.setUTCFullYear(kst.getUTCFullYear() - 1)
  return kst.toISOString().slice(0, 10)
}
