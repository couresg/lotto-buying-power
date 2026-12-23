const EOK = 100_000_000
const MAN = 10_000
const PYEONG = 3.3058

const man = (won: number) => `${Math.round(won / MAN).toLocaleString('ko-KR')}만`

export function formatWon(won: number): string {
  if (won < EOK) return man(won)
  return `${(Math.round((won / EOK) * 10) / 10).toLocaleString('ko-KR')}억`
}

export function formatPrice(won: number): string {
  if (won < EOK) return man(won)
  const rest = won % EOK
  const eok = `${Math.floor(won / EOK).toLocaleString('ko-KR')}억`
  return rest < MAN ? eok : `${eok} ${man(rest)}`
}

export function formatPyeong(area: number): string {
  return `${Math.round(area / PYEONG)}평`
}
