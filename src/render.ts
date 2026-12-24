import { affordability, cheapest, listGroups, mapUrl, MAX_WINS, paginate, unitLabel, type Group, type UnitRow } from './shared/apartments.ts'
import { applyConditions, placeText } from './shared/conditions.ts'
import { formatPrice, formatPyeong, formatWon } from './shared/format.ts'
import { investAmount, lumpSum, savings } from './shared/invest.ts'
import { searchComplexes } from './shared/search.ts'
import type { ApartmentFile, LottoFile, Region } from './shared/types.ts'
import type { State } from './state.ts'

type Child = Node | string | null

/** 문자열은 항상 텍스트로 들어가므로 외부 데이터가 HTML로 해석되지 않는다. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  Object.assign(el, props)
  el.append(...children.filter((c) => c !== null))
  return el
}

const ball = (n: number, on = true) => h('span', { className: `ball t${n}${on ? ' on' : ''}` }, String(n))

export function message(text: string, retry?: () => void, label = '다시 시도'): HTMLElement {
  return h('div', { className: 'message' },
    h('p', null, text),
    retry ? h('button', { type: 'button', onclick: retry }, label) : null)
}

export function renderPicker(average: number, selected: number, onPick: (n: number) => void): HTMLElement[] {
  return Array.from({ length: MAX_WINS }, (_, i) => {
    const n = i + 1
    const button = h('button', { type: 'button', className: 'win', onclick: () => onPick(n) },
      ball(n, n <= selected), h('span', null, formatWon(average * n)))
    button.setAttribute('aria-pressed', String(n === selected))
    button.setAttribute('aria-label', `1등 ${n}개, ${formatWon(average * n)}`)
    return button
  })
}

export function renderSummary(lotto: LottoFile, n: number): Child[] {
  return [
    h('strong', null, `1등 ${n}개면 세금 떼고 ${formatWon(lotto.netAverage * n)}`),
    `${lotto.fromDraw}~${lotto.toDraw}회 평균 기준이고, 1개당 세금을 떼기 전에는 ${formatWon(lotto.grossAverage)}입니다.`,
  ]
}

/** 한 단지에서 처음부터 보여주는 평형 수 */
const UNITS_SHOWN = 6

function unitRow(row: UnitRow): HTMLElement {
  const { unit, affordable } = row
  const label = unitLabel(row)
  const [year, month] = unit.ym.split('-')
  return h('li', { className: affordable ? '' : 'short' },
    h('span', { className: 'size' }, `${formatPyeong(unit.area)} (${unit.area}㎡)`),
    h('span', { className: 'price' }, formatPrice(unit.price)),
    h('span', { className: 'detail' }, `${unit.floor}층, ${year}년 ${Number(month)}월 거래`),
    label ? h('span', { className: 'tag' }, label) : null)
}

function complexRow({ complex, units }: Group, region: Region): HTMLElement {
  const rest = units.slice(UNITS_SHOWN)
  return h('li', { className: 'complex' },
    h('div', { className: 'title' },
      h('a', {
        className: 'name', href: mapUrl(region, complex), target: '_blank', rel: 'noopener noreferrer', title: '네이버 지도에서 보기',
      }, complex.name),
      h('span', { className: 'detail' }, complex.dong)),
    h('p', { className: 'place' }, placeText(complex)),
    h('ul', { className: 'units' }, ...units.slice(0, UNITS_SHOWN).map(unitRow)),
    rest.length > 0
      ? h('details', null,
          h('summary', null, `평형 ${rest.length}개 더 보기`),
          h('ul', { className: 'units' }, ...rest.map(unitRow)))
      : null)
}

function pageNumbers(page: number, pages: number): (number | '...')[] {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b)
  return shown.flatMap((p, i) => (i > 0 && p - shown[i - 1]! > 1 ? ['...' as const, p] : [p]))
}

function renderPages(page: number, pages: number, onPage: (page: number) => void): HTMLElement | null {
  if (pages <= 1) return null
  const move = (label: string, name: string, to: number) => {
    const button = h('button', { type: 'button', disabled: to < 1 || to > pages, onclick: () => onPage(to) }, label)
    button.setAttribute('aria-label', name)
    return button
  }
  const nav = h('nav', { className: 'pages' },
    move('<', '이전 쪽', page - 1),
    ...pageNumbers(page, pages).map((p) => {
      if (p === '...') return h('span', null, '...')
      const button = h('button', { type: 'button', onclick: () => onPage(p) }, String(p))
      button.setAttribute('aria-label', `${p}쪽`)
      if (p === page) {
        button.className = 'current'
        button.setAttribute('aria-current', 'page')
      }
      return button
    }),
    move('>', '다음 쪽', page + 1))
  nav.setAttribute('aria-label', '아파트 목록 쪽')
  return nav
}

/** 목록을 그리고, 범위를 바로잡은 쪽 번호를 돌려준다. */
export function renderApartments(
  file: ApartmentFile, region: Region, average: number, state: State, onPage: (page: number) => void,
  onShowAll: () => void, onClear: () => void,
): { nodes: HTMLElement[]; page: number } {
  const complexes = applyConditions(file.complexes, state.near)
  const { n, view } = state
  const budget = average * n
  const nodes: HTMLElement[] = []
  if (file.sample) nodes.push(h('p', { className: 'sample' }, '예시 데이터입니다. 실제 아파트와 가격이 아닙니다.'))
  if (file.complexes.length === 0) return { nodes: [...nodes, message('최근 1년 거래 없음')], page: 1 }
  if (complexes.length === 0) {
    return { nodes: [...nodes, message('고른 조건에 모두 맞는 아파트가 이 지역에 없어요.', onClear, '조건 빼기')], page: 1 }
  }

  if (state.q) {
    const found = searchComplexes(complexes, state.q)
    const groups = listGroups(found, average, n, view)
    if (found.length === 0) {
      const hidden = searchComplexes(file.complexes, state.q).length
      const nothing = hidden > 0
        ? message(`"${state.q}"에 맞는 아파트가 ${hidden.toLocaleString('ko-KR')}곳 있지만 고른 조건에는 맞지 않아요.`, onClear, '조건 빼기')
        : message(`"${state.q}"에 맞는 아파트가 이 지역에 없어요. 최근 1년 안에 거래된 곳만 나옵니다.`)
      return { nodes: [...nodes, nothing], page: 1 }
    }
    if (groups.length === 0) {
      const text = `"${state.q}"에 맞는 아파트가 ${found.length.toLocaleString('ko-KR')}곳 있지만 ${formatWon(budget)}으로 살 수 있는 곳은 없어요.`
      return { nodes: [...nodes, message(text, onShowAll, '얼마가 더 필요한지 보기')], page: 1 }
    }
    nodes.push(h('p', { className: 'lead' }, `"${state.q}" 검색 결과 ${groups.length.toLocaleString('ko-KR')}곳`))
    return renderGroups(nodes, groups, region, state.page, onPage)
  }

  const chosen = state.near.length > 0
  const count = affordability(complexes, budget)
  const [homes, total, affordable] = [count.complexes, count.total, count.affordable].map((v) => v.toLocaleString('ko-KR'))
  nodes.push(h('p', { className: 'lead' },
    count.affordable === count.total
      ? `${chosen ? '조건에 맞는 곳은' : '이 지역은'} 다 살 수 있어요 (${homes}개 단지, ${total}개 평형)`
      : `${chosen ? '조건에 맞는 ' : ''}${homes}개 단지, ${total}개 평형 중 ${affordable}개(${count.label})를 살 수 있어요`))

  const groups = listGroups(complexes, average, n, view)
  if (groups.length === 0) {
    const low = cheapest(complexes)!
    nodes.push(message(
      `${chosen ? '조건에 맞는 곳 중 ' : ''}가장 싼 곳은 ${low.complex.name} ${low.unit.area}㎡, ${formatPrice(low.unit.price)}입니다. ${formatWon(low.unit.price - budget)} 부족해요.`))
    return { nodes, page: 1 }
  }
  return renderGroups(nodes, groups, region, state.page, onPage)
}

function renderGroups(
  nodes: HTMLElement[], groups: Group[], region: Region, wanted: number, onPage: (page: number) => void,
) {
  const { items, page, pages } = paginate(groups, wanted)
  nodes.push(h('ol', { className: 'rows', start: (page - 1) * 10 + 1 }, ...items.map((group) => complexRow(group, region))))
  const nav = renderPages(page, pages, onPage)
  if (nav) nodes.push(nav)
  return { nodes, page }
}

const won = (value: number) => (value === 0 ? '0원' : formatWon(value))

/** 돈 굴리기 결과. 입력 칸은 index.html에 있고, 여기서는 자리마다 넣을 글만 만든다. */
export function investTexts(state: State, budget: number) {
  const amount = investAmount(state.put, budget)
  const deposit = lumpSum(amount, state.deposit)
  const etf = lumpSum(amount, state.etf)
  const saving = savings(state.monthly * 10_000, state.saving)
  return {
    'rest': amount === budget ? '당첨금을 전부 넣어요' : `당첨금에서 ${won(budget - amount)}이 남아요`,
    'deposit-year': `1년 이자 ${won(deposit.year)}`,
    'deposit-month': `한 달 ${won(deposit.month)}`,
    'etf-year': `1년 분배금 ${won(etf.year)}`,
    'etf-month': `한 달 ${won(etf.month)}`,
    'saving-paid': `1년 동안 넣는 돈 ${won(saving.paid)}`,
    'saving-year': `이자 ${won(saving.year)}`,
    'more-tax': deposit.taxedMore || etf.taxedMore
      ? '이자나 분배금이 1년에 2,000만 원을 넘으면 세금이 더 붙어 실제로 받는 돈은 줄 수 있어요.' : '',
  }
}
