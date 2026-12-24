import { createLatest } from './latest.ts'
import { investTexts, message, renderApartments, renderPicker, renderSummary } from './render.ts'
import { CONDITIONS, type Condition } from './shared/conditions.ts'
import { investAmount, RATES } from './shared/invest.ts'
import type { ApartmentFile, LottoFile, Region } from './shared/types.ts'
import { cleanQuery, MONEY_MAX, parseState, toSearch, type MoneyKey, type State } from './state.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const picker = $('picker')
const sido = $<HTMLSelectElement>('sido')
const sigungu = $<HTMLSelectElement>('sigungu')
const search = $<HTMLInputElement>('search')
const views = document.querySelectorAll<HTMLButtonElement>('[data-view]')
const conditions = document.querySelectorAll<HTMLButtonElement>('[data-near]')
const moneyInputs = document.querySelectorAll<HTMLInputElement>('[data-money]')

async function load<T>(path: string): Promise<T> {
  const res = await fetch(`/data/${path}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

let lotto: LottoFile
let regions: Region[] = []
let state: State
let shown: ApartmentFile | null = null
const latest = createLatest()
const files = new Map<string, ApartmentFile>()

const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long' })

function option(value: string, text: string): HTMLOptionElement {
  return new Option(text, value)
}

function drawFreshness() {
  const parts = [`당첨금 ${lotto.fromDraw}~${lotto.toDraw}회`]
  if (shown) parts.push(`아파트 ${day(shown.updatedAt)} 갱신`)
  parts.push(`기본 금리 ${day(RATES.checkedAt)} 확인`)
  $('freshness').textContent = `기준: ${parts.join(', ')}`
}

function drawPicker() {
  const focused = [...picker.children].indexOf(document.activeElement as Element)
  document.body.dataset.n = String(state.n)
  $('summary').replaceChildren(...renderSummary(lotto, state.n).filter((c) => c !== null))
  picker.replaceChildren(...renderPicker(lotto.netAverage, state.n, (n) => update({ n, page: 1 })))
  if (focused >= 0) (picker.children[focused] as HTMLElement).focus()
}

/** 입력 칸에는 억 원으로 보여주고 주소에는 만 원으로 저장한다. */
const PER_EOK = 10_000

function drawMoneyInputs() {
  const budget = lotto.netAverage * state.n
  for (const input of moneyInputs) {
    const key = input.dataset.money as MoneyKey
    if (key !== 'put') input.value = String(state[key])
    else {
      const amount = investAmount(state.put, budget)
      input.value = String(Number((amount / 100_000_000).toFixed(amount === budget ? 1 : 4)))
    }
  }
}

function drawInvest() {
  for (const [id, text] of Object.entries(investTexts(state, lotto.netAverage * state.n))) $(id).textContent = text
}

/** 입력 중에는 칸을 다시 쓰지 않고 결과만 바꾼다. 뒤로 가기 기록도 늘리지 않는다. */
function setMoney(change: Partial<Pick<State, MoneyKey>>) {
  if (!state) return
  state = { ...state, ...change }
  history.replaceState(null, '', toSearch(state))
  drawInvest()
}

function readMoney(input: HTMLInputElement) {
  const key = input.dataset.money as MoneyKey
  const value = Math.min(Math.max(0, Number(input.value) || 0) * (key === 'put' ? PER_EOK : 1), MONEY_MAX[key])
  const whole = key === 'put' || key === 'monthly'
  setMoney({ [key]: whole ? Math.round(value) : Math.round(value * 100) / 100 })
}

function drawRegionPicker() {
  const region = regions.find((r) => r.id === state.region)!
  sido.value = region.sido
  const siblings = regions.filter((r) => r.sido === region.sido)
  sigungu.replaceChildren(...siblings.map((r) => option(r.id, r.name)))
  sigungu.value = region.id
  $('sigungu-label').hidden = siblings.length === 1
}

function drawApartments() {
  const region = regions.find((r) => r.id === shown?.regionId)
  if (!shown || !region) return
  const { nodes, page } = renderApartments(shown, region, lotto.netAverage, state, (to) => {
    update({ page: to })
    $('apt-title').focus({ preventScroll: true })
    $('apt-title').scrollIntoView({ block: 'start' })
  }, () => update({ view: 'all', page: 1 }), () => update({ near: [], page: 1 }))
  $('apartments').replaceChildren(...nodes)
  if (page !== state.page) {
    state = { ...state, page }
    history.replaceState(null, '', toSearch(state))
  }
}

async function loadApartments() {
  const id = state.region
  shown = files.get(id) ?? null
  if (!shown) $('apartments').replaceChildren(message('아파트 거래를 불러오는 중입니다.'))
  try {
    await latest(shown ? Promise.resolve(shown) : load<ApartmentFile>(`apartments/${id}.json`), (file) => {
      files.set(id, file)
      shown = file
      drawApartments()
    })
  } catch {
    $('apartments').replaceChildren(message('이 지역의 아파트 거래를 불러오지 못했습니다.', loadApartments))
  }
  drawFreshness()
}

function draw(regionChanged: boolean) {
  drawPicker()
  drawMoneyInputs()
  drawInvest()
  if (cleanQuery(search.value) !== state.q) search.value = state.q
  for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === state.view))
  for (const button of conditions) button.setAttribute('aria-pressed', String(state.near.includes(button.dataset.near as Condition)))
  if (regions.length === 0) return
  if (regionChanged) {
    drawRegionPicker()
    void loadApartments()
  } else drawApartments()
}

function update(change: Partial<State>) {
  if (!state) return
  const next = { ...state, ...change }
  if (toSearch(next) === toSearch(state)) return
  const regionChanged = next.region !== state.region
  state = next
  history.pushState(null, '', toSearch(state))
  draw(regionChanged)
}

async function loadRegions() {
  try {
    regions = await load<Region[]>('regions.json')
  } catch {
    draw(false)
    $('apartments').replaceChildren(message('지역 목록을 불러오지 못했습니다.', loadRegions))
    return
  }
  sido.replaceChildren(...[...new Set(regions.map((r) => r.sido))].map((name) => option(name, name)))
  // 지역 목록이 있어야 주소의 지역 코드를 확인할 수 있다.
  state = parseState(location.search, new Set(regions.map((r) => r.id)))
  if (location.search && location.search !== toSearch(state)) history.replaceState(null, '', toSearch(state))
  draw(true)
}

async function start() {
  try {
    lotto = await load<LottoFile>('lotto.json')
  } catch {
    $('summary').replaceChildren(message('당첨금을 불러오지 못했습니다.', start))
    return
  }
  state = parseState(location.search, null)
  drawFreshness()
  await loadRegions()
}

sido.addEventListener('change', () => update({ region: regions.find((r) => r.sido === sido.value)!.id, page: 1, q: '' }))
sigungu.addEventListener('change', () => update({ region: sigungu.value, page: 1, q: '' }))
for (const button of views) {
  button.addEventListener('click', () => update({ view: button.dataset.view as State['view'], page: 1 }))
}
for (const button of conditions) {
  button.addEventListener('click', () => {
    if (!state) return
    const near = CONDITIONS.filter((key) => (key === button.dataset.near) !== state.near.includes(key))
    update({ near, page: 1 })
  })
}
search.addEventListener('input', () => {
  const q = cleanQuery(search.value)
  if (!state || q === state.q) return
  state = { ...state, q, page: 1 }
  history.replaceState(null, '', toSearch(state))
  drawApartments()
})
for (const input of moneyInputs) {
  input.addEventListener('input', () => readMoney(input))
  input.addEventListener('change', () => { if (state) drawMoneyInputs() })
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-share]')) {
  button.addEventListener('click', () => {
    if (!state) return
    const share = Number(button.dataset.share)
    // 천만 원 단위로 맞춰 칸에 깔끔한 숫자가 나오게 한다.
    setMoney({ put: share === 1 ? null : Math.round((lotto.netAverage * state.n * share) / 10_000_000) * 1000 })
    drawMoneyInputs()
  })
}
window.addEventListener('popstate', () => {
  if (!state) return
  const before = state.region
  state = parseState(location.search, regions.length ? new Set(regions.map((r) => r.id)) : null)
  draw(state.region !== before)
})
$('share').addEventListener('click', async () => {
  if (!state) return
  const status = $('share-status')
  try {
    await navigator.clipboard.writeText(new URL(toSearch(state), location.href).href)
    status.textContent = '링크를 복사했습니다'
  } catch {
    status.textContent = '복사하지 못했습니다. 주소창의 주소를 복사해 주세요.'
  }
})

void start()
