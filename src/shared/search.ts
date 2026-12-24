import type { Complex } from './types.ts'

const FIRST = 0xac00
const LAST = 0xd7a3
const FINALS = 28
const VOWELS = 21
/** 받침 번호 -> 다음 글자의 첫소리 번호. 겹받침은 다루지 않는다. */
const FINAL_TO_INITIAL: Record<number, number> = {
  1: 0, 2: 1, 4: 2, 7: 3, 8: 5, 16: 6, 17: 7, 19: 9, 20: 10, 21: 11, 22: 12, 23: 14, 24: 15, 25: 16, 26: 17, 27: 18,
}

const plain = (text: string) =>
  text.toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '').replaceAll('이편한', 'e편한')

const range = (from: number, count: number) => `[${String.fromCharCode(from)}-${String.fromCharCode(from + count - 1)}]`

/** 마지막 글자가 아직 완성되지 않았다고 보고 찾는 식. "야"는 "양"과, "간"은 "가나"와도 맞는다. */
function unfinished(word: string): RegExp {
  const typed = word.replace(/[ㄱ-ㅎㅏ-ㅣ]+$/, '')
  const code = typed.charCodeAt(typed.length - 1)
  if (typed !== word || !(code >= FIRST && code <= LAST)) return new RegExp(typed)
  const head = typed.slice(0, -1)
  const final = (code - FIRST) % FINALS
  if (final === 0) return new RegExp(head + range(code, FINALS))
  const initial = FINAL_TO_INITIAL[final]
  if (initial === undefined) return new RegExp(typed)
  const next = range(FIRST + initial * VOWELS * FINALS, VOWELS * FINALS)
  return new RegExp(`${head}(${typed.at(-1)}|${String.fromCharCode(code - final)}${next})`)
}

/** 동 이름과 단지 이름에서 낱말을 모두 담은 단지를 찾는다. */
export function searchComplexes(complexes: Complex[], query: string): Complex[] {
  const words = query.split(/\s+/).map(plain).filter(Boolean)
  if (words.length === 0) return complexes
  const texts = complexes.map((c) => `${plain(c.dong)} ${plain(c.name)}`)
  const exact = complexes.filter((_, i) => words.every((w) => texts[i]!.includes(w)))
  if (exact.length > 0) return exact
  const last = unfinished(words.at(-1)!)
  return complexes.filter((_, i) => words.slice(0, -1).every((w) => texts[i]!.includes(w)) && last.test(texts[i]!))
}
