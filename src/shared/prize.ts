import type { Draw, LottoFile } from './types.ts'

export const DRAW_COUNT = 50
const TAX_THRESHOLD = 300_000_000

/** 세율이 22%/33%라 정수 연산으로 계산해 소수 오차를 피한다. */
export function netPrize(gross: number): number {
  const low = Math.min(gross, TAX_THRESHOLD)
  const high = Math.max(0, gross - TAX_THRESHOLD)
  return (low * 78 + high * 67) / 100
}

function average(values: number[]): number {
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length)
}

export function summarize(draws: Draw[], updatedAt: string): LottoFile {
  if (new Set(draws.map((d) => d.no)).size !== draws.length) {
    throw new Error('회차가 중복되었습니다')
  }
  const recent = draws
    .filter((d) => d.winners > 0 && d.prize > 0)
    .sort((a, b) => a.no - b.no)
    .slice(-DRAW_COUNT)
  if (recent.length !== DRAW_COUNT) {
    throw new Error(`당첨 회차가 ${DRAW_COUNT}개보다 적습니다: ${recent.length}`)
  }
  return {
    fromDraw: recent[0]!.no,
    toDraw: recent[DRAW_COUNT - 1]!.no,
    grossAverage: average(recent.map((d) => d.prize)),
    netAverage: average(recent.map((d) => netPrize(d.prize))),
    updatedAt,
    draws: recent,
  }
}
