import { affordability, cheapest, listRows, MAX_WINS, paginate, type Row } from './shared/apartments.ts'
import { pickCars, type CarPick } from './shared/cars.ts'
import { formatPrice, formatPyeong, formatWon } from './shared/format.ts'
import type { ApartmentFile, Car, LottoFile } from './shared/types.ts'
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

export function message(text: string, retry?: () => void): HTMLElement {
  return h('div', { className: 'message' },
    h('p', null, text),
    retry ? h('button', { type: 'button', onclick: retry }, '다시 시도') : null)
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

function apartmentRow({ complex, unit, count, needed }: Row, view: State['view'], showCount: boolean): HTMLElement {
  const tag = h('span', { className: 'tag' })
  if (view === 'all') {
    if (needed === null) tag.append('5개로도 부족')
    else tag.append(ball(needed), `로또 1등 ${needed}개 필요`)
  } else if (showCount) tag.append(`${count.toLocaleString('ko-KR')}채 가능`)
  const [year, month] = unit.ym.split('-')
  return h('li', null,
    h('span', { className: 'name' }, complex.name),
    h('span', { className: 'price' }, formatPrice(unit.price)),
    h('span', { className: 'detail' },
      `${complex.dong}, ${unit.area}㎡(${formatPyeong(unit.area)}) ${unit.floor}층, ${year}년 ${Number(month)}월 거래`),
    tag)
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
  file: ApartmentFile, average: number, state: State, onPage: (page: number) => void,
): { nodes: HTMLElement[]; page: number } {
  const { complexes } = file
  const { n, view } = state
  const budget = average * n
  const nodes: HTMLElement[] = []
  if (file.sample) nodes.push(h('p', { className: 'sample' }, '예시 데이터입니다. 실제 아파트와 가격이 아닙니다.'))
  if (complexes.length === 0) return { nodes: [...nodes, message('최근 1년 거래 없음')], page: 1 }

  const { affordable, total, label } = affordability(complexes, budget)
  const everything = affordable === total
  const totals = `${total.toLocaleString('ko-KR')}개 단지 중 ${affordable.toLocaleString('ko-KR')}개`
  nodes.push(h('p', { className: 'lead' },
    everything ? `이 지역은 다 살 수 있어요 (${total.toLocaleString('ko-KR')}개 단지)` : `1등 ${n}개로 ${totals}, ${label}를 살 수 있어요`))

  const { items, page, pages } = paginate(listRows(complexes, average, n, view), state.page)
  if (items.length === 0) {
    const low = cheapest(complexes)!
    nodes.push(message(
      `가장 싼 곳은 ${low.complex.name} ${low.unit.area}㎡, ${formatPrice(low.unit.price)}입니다. ${formatWon(low.unit.price - budget)} 부족해요.`))
    return { nodes, page }
  }
  nodes.push(h('ol', { className: 'rows', start: (page - 1) * 10 + 1 }, ...items.map((r) => apartmentRow(r, view, everything))))
  const nav = renderPages(page, pages, onPage)
  if (nav) nodes.push(nav)
  return { nodes, page }
}

function carRow({ car, count }: CarPick): HTMLElement {
  return h('li', null,
    h('a', { className: 'name', href: car.source, target: '_blank', rel: 'noopener noreferrer' }, car.name),
    h('span', { className: 'count' }, count > 0 ? `${count.toLocaleString('ko-KR')}대` : '아직 부족'),
    h('span', { className: 'detail' }, `${car.category}, ${formatPrice(car.price)}${car.note ? ` (${car.note})` : ''}`))
}

export function renderCars(cars: Car[], budget: number): HTMLElement[] {
  const { top, byCategory } = pickCars(cars, budget)
  return [
    h('h3', null, '살 수 있는 가장 비싼 차'),
    h('ul', { className: 'rows' }, ...top.map(carRow)),
    h('h3', null, '종류별로 산다면'),
    h('ul', { className: 'rows' }, ...byCategory.map(carRow)),
  ]
}
