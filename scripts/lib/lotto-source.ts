import { summarize } from '../../src/shared/prize.ts'
import type { Draw, LottoFile } from '../../src/shared/types.ts'

const OFFICIAL = 'https://www.dhlottery.co.kr/lt645/selectPstLt645Info.do?srchLtEpsd=all'
const BACKUP = 'https://smok95.github.io/lotto/results/all.json'

interface OfficialRow {
  ltEpsd: number
  ltRflYmd: string
  rnk1WnAmt: number
  rnk1WnNope: number
}

interface BackupRow {
  draw_no: number
  date: string
  divisions?: { prize: number; winners: number }[]
}

async function getJson(fetcher: typeof fetch, url: string): Promise<unknown> {
  const res = await fetcher(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

function checked(draws: Draw[]): Draw[] {
  if (draws.length === 0) throw new Error('당첨 정보가 비어 있습니다')
  for (const d of draws) {
    const numbers = [d.no, d.prize, d.winners]
    if (!numbers.every((v) => Number.isFinite(v) && v >= 0) || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
      throw new Error('당첨 정보 형식이 다릅니다')
    }
  }
  return draws
}

async function fromOfficial(fetcher: typeof fetch): Promise<Draw[]> {
  const body = (await getJson(fetcher, OFFICIAL)) as { data: { list: OfficialRow[] } }
  return checked(
    body.data.list.map((r) => ({
      no: r.ltEpsd,
      date: r.ltRflYmd.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'),
      prize: r.rnk1WnAmt,
      winners: r.rnk1WnNope,
    })),
  )
}

async function fromBackup(fetcher: typeof fetch): Promise<Draw[]> {
  const body = (await getJson(fetcher, BACKUP)) as BackupRow[]
  return checked(
    body.map((r) => ({
      no: r.draw_no,
      date: r.date.slice(0, 10),
      prize: r.divisions?.[0]?.prize ?? 0,
      winners: r.divisions?.[0]?.winners ?? 0,
    })),
  )
}

export async function fetchDraws(fetcher: typeof fetch): Promise<Draw[]> {
  try {
    return await fromOfficial(fetcher)
  } catch (error) {
    console.warn(`동행복권 조회 실패, 예비 출처를 사용합니다: ${(error as Error).message}`)
    return fromBackup(fetcher)
  }
}

export function nextLottoFile(prev: LottoFile | null, draws: Draw[], now: Date): LottoFile {
  const next = summarize(draws, now.toISOString())
  if (prev && next.toDraw < prev.toDraw) {
    throw new Error(`최신 회차가 뒤로 갔습니다: ${prev.toDraw} -> ${next.toDraw}`)
  }
  return next
}
