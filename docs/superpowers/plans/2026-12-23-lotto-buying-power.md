# 로또 1등이면 뭘 살 수 있을까 Implementation Plan (1단계)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 최근 50회 로또 1등 세후 평균의 1~5배 금액으로 살 수 있는 지역별 아파트와 차량을 보여주고 매주 자동 갱신되는 정적 사이트를 만든다.

**Architecture:** Node 스크립트가 당첨금과 실거래가를 모아 `public/data/`에 JSON으로 저장한다. 화면은 이 파일만 읽는다. 계산은 `src/shared/`의 순수 함수에 두고 수집기와 화면이 함께 쓴다. GitHub Actions가 데이터를 커밋하면 Cloudflare Pages가 배포한다.

**Tech Stack:** TypeScript, Node.js 24(타입 제거 기능으로 `.ts` 직접 실행), Vite, Vitest, fast-xml-parser

**Spec:** `docs/superpowers/specs/2026-12-23-lotto-buying-power-design.md`

## Global Constraints

- Node.js 24 이상. 화면 프레임워크와 데이터베이스는 쓰지 않는다. 런타임 의존성은 `fast-xml-parser`(수집기 전용)뿐이다.
- TypeScript는 `erasableSyntaxOnly`, `allowImportingTsExtensions`, `noEmit`, `strict`를 켠다. 상대 import는 `.ts` 확장자를 쓴다.
- 금액은 모두 원 단위 숫자로 저장한다. 세금: 3억 원까지 22%, 초과분 33%.
- 인증키는 환경 변수 `MOLIT_API_KEY`(디코딩된 키)로만 받는다. 키와 키가 든 URL을 로그, 오류, 파일에 남기지 않는다.
- 테스트는 외부 네트워크를 호출하지 않는다.
- 날짜 판단은 모두 한국 시간(UTC+9) 기준이다.
- 예시 데이터는 `sample: true`로 표시하고 배포 빌드에서 차단한다.
- 지도는 만들지 않는다. 단, 단지 데이터에 `dong`과 `jibun`을 남긴다.
- 외부에서 온 문자열은 `textContent`로만 화면에 넣는다.

## Review Focus

1. 실거래가 API가 HTTP 200으로 오류 본문을 보냄 -> 거래 0건으로 저장하지 말고 실패 처리한다. (Task 4)
2. 개편 전후 코드에서 같은 거래가 두 번 나옴 -> 한 번만 센다. (Task 4)
3. 공유 주소의 값이 잘못됨(`n=9`, 없는 지역, `page=999`) -> 오류 없이 기본값이나 마지막 쪽을 보여준다. (Task 6)
4. 지역을 빠르게 바꿔 이전 응답이 늦게 도착함 -> 마지막에 고른 지역만 표시한다. (Task 6)
5. 살 수 있는 비율이 99.9%임 -> 반올림해 100%로 표시하지 않는다. (Task 6)

## File Structure

| 파일 | 책임 |
|---|---|
| `src/shared/types.ts` | 저장 파일의 타입 |
| `src/shared/prize.ts` | 세금, 50회 평균 |
| `src/shared/apartments.ts` | 목록 선택, 비율, 쪽 나누기 |
| `src/shared/cars.ts` | 금액별 차량 선택 |
| `src/shared/format.ts` | 억/만 원, 평 표시 |
| `src/state.ts` | 주소 <-> 화면 상태 |
| `src/latest.ts` | 늦게 온 응답 무시 |
| `src/main.ts`, `src/render.ts`, `src/style.css`, `index.html` | 화면 |
| `scripts/lib/time.ts` | 한국 시간, 예상 회차 |
| `scripts/lib/lotto-source.ts` | 당첨금 조회와 예비 출처 |
| `scripts/lib/regions.ts` | 지역 코드 해석 |
| `scripts/lib/molit.ts` | 실거래가 조회와 XML 해석 |
| `scripts/lib/aggregate.ts` | 거래 -> 단지 묶음 |
| `scripts/build-regions.ts`, `scripts/collect.ts`, `scripts/sample.ts`, `scripts/check-release.ts` | 실행 명령 |
| `public/data/` | `lotto.json`, `regions.json`, `cars.json`, `apartments/<id>.json` |
| `.github/workflows/update-data.yml` | 매주 실행 |

---

### Task 1: 프로젝트 준비와 당첨금 계산

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `src/shared/types.ts`, `src/shared/prize.ts`
- Test: `tests/prize.test.ts`, `tests/fixtures/draws-1206-1255.json`

**Interfaces:**
- Produces (`types.ts`):

```ts
export interface Draw { no: number; date: string; prize: number; winners: number } // date: YYYY-MM-DD
export interface LottoFile { fromDraw: number; toDraw: number; grossAverage: number; netAverage: number; updatedAt: string; draws: Draw[] }
export interface Region { id: string; sido: string; name: string; codes: string[]; legacyCodes: string[]; dongs: string[] }
export interface Unit { area: number; price: number; floor: number; ym: string } // ym: YYYY-MM
export interface Complex { name: string; dong: string; jibun: string; units: Unit[] } // units: price 내림차순
export interface ApartmentFile { regionId: string; updatedAt: string; sample?: true; complexes: Complex[] }
export interface Car { name: string; category: string; price: number; representative: boolean; source: string; checkedAt: string }
```

- Produces (`prize.ts`): `netPrize(gross: number): number`, `summarize(draws: Draw[], updatedAt: string): LottoFile`

- [ ] **Step 1:** `git init -b main`을 실행한다. `package.json`(`"type": "module"`)에 `dev`(vite), `test`(vitest run), `typecheck`(tsc) 스크립트를 넣고 `vite typescript vitest @types/node`를 dev 의존성, `fast-xml-parser`를 의존성으로 설치한다. `.gitignore`: `node_modules`, `dist`, `.env*`.
- [ ] **Step 2:** 동행복권 `https://www.dhlottery.co.kr/lt645/selectPstLt645Info.do?srchLtEpsd=all`에서 1206~1255회를 받아 `Draw[]` 형태로 fixture에 저장한다.
- [ ] **Step 3: 실패하는 테스트 작성**

```ts
test('세금 경계', () => {
  expect(netPrize(300_000_000)).toBe(234_000_000)
  expect(netPrize(400_000_000)).toBe(301_000_000)
})
test('1206~1255회 기준값', () => {
  const r = summarize(draws, '2026-12-23T00:00:00Z')
  expect([r.fromDraw, r.toDraw, r.draws.length]).toEqual([1206, 1255, 50])
  expect(r.grossAverage).toBe(2_164_603_158)
  expect(r.netAverage).toBe(1_483_284_116)
})
test('당첨자 없는 회차는 건너뛰고 최근 50회를 고른다', () => {
  const extra = [{ ...draws[0], no: 1205 }, ...draws, { no: 1256, date: '2026-12-26', prize: 0, winners: 0 }]
  expect(summarize(extra, 'x').draws.map(d => d.no)).toEqual(draws.map((d: Draw) => d.no))
})
test('50회 미만이거나 회차가 중복되면 오류', () => {
  expect(() => summarize(draws.slice(1), 'x')).toThrow()
  expect(() => summarize([...draws, draws[0]], 'x')).toThrow()
})
```

- [ ] **Step 4:** `npm test` -> 모듈이 없어 FAIL 확인
- [ ] **Step 5:** `types.ts`와 `prize.ts`를 구현한다. 회차별로 세금을 뺀 뒤 단순 평균하고, 마지막에 한 번만 원 단위로 반올림한다.
- [ ] **Step 6:** `npm test && npm run typecheck` -> PASS
- [ ] **Step 7:** `git add -A && git commit -m "feat: 당첨금 세후 평균 계산"`

---

### Task 2: 당첨금 수집

**Files:**
- Create: `scripts/lib/time.ts`, `scripts/lib/lotto-source.ts`
- Test: `tests/time.test.ts`, `tests/lotto-source.test.ts`

**Interfaces:**
- Consumes: `Draw`, `LottoFile`, `summarize`
- Produces:
  - `expectedLatestDraw(now: Date): number`: 1회 추첨일은 2002-12-07, 새 회차는 일요일 00:00 KST부터 기대한다.
  - `lastSundayStart(now: Date): Date`: 가장 최근 일요일 00:00 KST
  - `recentMonths(now: Date, count: number): string[]`: `YYYYMM`, 이번 달부터 과거 순
  - `fetchDraws(fetcher: typeof fetch): Promise<Draw[]>`: 동행복권 우선, 실패 시 예비 출처
  - `nextLottoFile(prev: LottoFile | null, draws: Draw[], now: Date): LottoFile`: 이전 `toDraw`보다 뒤로 가면 오류

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
expect(expectedLatestDraw(new Date('2026-12-26T14:59:00Z'))).toBe(1255) // 토 23:59 KST
expect(expectedLatestDraw(new Date('2026-12-26T15:00:00Z'))).toBe(1256) // 일 00:00 KST
expect(lastSundayStart(new Date('2026-12-23T00:00:00Z')).toISOString()).toBe('2026-12-19T15:00:00.000Z')
expect(recentMonths(new Date('2026-12-31T15:00:00Z'), 3)).toEqual(['202701', '202612', '202611'])
```

`lotto-source.test.ts`는 가짜 fetcher로 다음을 검증한다.
  - 동행복권 응답의 `ltEpsd`, `ltRflYmd`("20261219"), `rnk1WnAmt`, `rnk1WnNope`가 `{ no: 1255, date: '2026-12-19', prize: 2038660849, winners: 14 }`가 된다.
  - 동행복권이 HTTP 403, HTML 본문, 빈 목록을 줄 때 각각 `https://smok95.github.io/lotto/results/all.json`(`draw_no`, `date`, `divisions[0].prize/winners`)을 쓴다.
  - 두 출처 모두 실패하면 reject한다.
  - 새 데이터의 최신 회차가 이전보다 작으면 `nextLottoFile`이 throw한다.

- [ ] **Step 2:** `npm test` -> FAIL
- [ ] **Step 3:** 구현한다. 요청 제한 시간은 30초, User-Agent는 `Mozilla/5.0`이다. 개인 정보는 넣지 않는다.
- [ ] **Step 4:** `npm test` -> PASS
- [ ] **Step 5:** `git add -A && git commit -m "feat: 로또 당첨금 수집"`

---

### Task 3: 지역 목록

**Files:**
- Create: `scripts/lib/regions.ts`, `scripts/build-regions.ts`, `public/data/regions.json`(생성물)
- Test: `tests/regions.test.ts`

**Interfaces:**
- Produces: `parseRegions(tsv: string): Region[]`

**출처:** `POST https://www.code.go.kr/etc/codeFullDown.do`. 본문은 `cPage=1&regionCd_pk=&chkWantCnt=0&reqSggCd=*&reqUmdCd=*&reqRiCd=*&searchOk=0&codeseId=00002&pageSize=10&regionCd=&locataddNm=&sidoCd=*&sggCd=*&umdCd=*&riCd=*&disuseAt=0&stdate=&enddate=`이다. 응답은 CP949 탭 구분 텍스트 1개가 든 ZIP이고, 열은 `법정동코드`, `법정동명`, `폐지여부`(`존재`/`폐지`)다. 2026-12-23에 조회를 확인했다.

**규칙:**
- 시·군·구는 끝 5자리가 `00000`이고 앞 5자리가 `xx000`이 아닌 `존재` 행이다. 세종(`36110`)은 `{ sido: '세종특별자치시', name: '' }`이다.
- `경기도 수원시 장안구`처럼 상위 시가 있으면 상위 시로 합친다. `id`는 상위 시 코드, `codes`는 상위 코드와 구 코드 전부다(화성시처럼 최근 구가 생긴 시의 과거 거래 포함).
- `dongs`는 해당 지역의 존재하는 법정동·읍·면·리 이름이며, 시·군·구 이름을 뺀 부분이다.
- `legacyCodes`: 인천 제물포구 `28110,28140`, 영종구 `28110`, 서해구·검단구 `28260`. 전남광주는 폐지된 `광주광역시`(29) 구와 `전라남도`(46) 시·군 중 이름이 같은 코드.
- 순서는 서울, 경기, 인천, 나머지 광역시, 세종, 도이며 시·도 안에서는 이름순이다.

- [ ] **Step 1: 실패하는 테스트 작성** (필요한 행만 담은 짧은 TSV 사용)

```ts
expect(find('경기도', '의정부시').codes).toEqual(['41150'])
expect(find('경기도', '수원시')).toMatchObject({ id: '41110', codes: ['41110', '41111', '41113', '41115', '41117'] })
expect(regions.some(r => r.name.includes('장안구'))).toBe(false)
expect(find('세종특별자치시', '').id).toBe('36110')
expect(find('인천광역시', '영종구').legacyCodes).toEqual(['28110'])
expect(find('인천광역시', '중구')).toBeUndefined()
expect(find('전남광주통합특별시', '목포시').legacyCodes).toEqual(['46110'])
expect(find('전남광주통합특별시', '동구').legacyCodes).toEqual(['29110'])
```

- [ ] **Step 2:** `npm test` -> FAIL
- [ ] **Step 3:** `parseRegions`와 `build-regions.ts`를 구현한다. 이 명령은 `node scripts/build-regions.ts <txt 경로>`로 압축을 푼 파일을 받는다. 행정구역 개편 때만 수동 실행하며 매주 작업에는 넣지 않는다.
- [ ] **Step 4:** 실제 파일로 실행해 서울 25개, 경기 31개 지역인지 확인하고 `npm test` -> PASS
- [ ] **Step 5:** `git add -A && git commit -m "feat: 지역 목록 생성"`

---

### Task 4: 실거래가 조회와 단지 묶음

**Files:**
- Create: `scripts/lib/molit.ts`, `scripts/lib/aggregate.ts`
- Test: `tests/molit.test.ts`, `tests/aggregate.test.ts`

**Interfaces:**
- Consumes: `Region`, `Complex`
- Produces:

```ts
export interface Deal { name: string; dong: string; jibun: string; area: number; price: number; floor: number; date: string; cancelled: boolean; direct: boolean }
export class QuotaError extends Error {}
export function parseDeals(xml: string): { deals: Deal[]; total: number }
export function createMolit(key: string, fetcher: typeof fetch): (code: string, ym: string) => Promise<Deal[]>
export function dealsForRegion(region: Region, current: Deal[], legacy: Deal[]): Deal[]
export function toComplexes(deals: Deal[]): Complex[]
```

**API:** `https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev`, 변수 `serviceKey, LAWD_CD, DEAL_YMD, pageNo, numOfRows=1000`. 필드는 `aptNm, umdNm, jibun, excluUseAr, dealAmount`("145,000", 만 원), `floor, dealYear, dealMonth, dealDay, cdealType`("O"이면 해제), `dealingGbn`("직거래")이다. 필드 이름은 키를 받은 뒤 실제 응답으로 다시 확인한다.

- [ ] **Step 1: 실패하는 테스트 작성**

`molit.test.ts`:
  - `dealAmount` "145,000" -> `1_450_000_000`, 전용면적 84.97 -> `area: 84.97`, 날짜는 0을 채워 `2026-11-03`
  - 거래 1건(배열이 아닌 item)과 0건을 모두 해석한다.
  - 숫자로만 된 단지명과 `jibun` "10-10"을 문자열 그대로 보존한다.
  - HTTP 200이어도 `resultCode`가 `000`/`00`이 아니거나 없으면 throw한다. 코드 22는 `QuotaError`다.
  - `total`이 1,000을 넘으면 다음 쪽도 받는다. 받은 건수가 `total`과 다르면 throw한다.
  - 5xx와 시간 초과는 최대 3회 시도한다. 최종 오류 메시지에 키 문자열이 없다.

`aggregate.test.ts`:
  - 해제 거래와 직거래를 제외한다.
  - 같은 단지의 84.97과 84.12는 `area: 84` 한 묶음이며 가장 최근 거래가를 쓴다. 같은 날이면 높은 가격을 쓴다.
  - 단지 구분은 `dong|jibun|name`이고 `units`는 가격 내림차순이다.
  - 현재 코드와 옛 코드에 같은 거래가 있으면 `dealsForRegion` 결과는 1건이다.
  - 옛 코드가 여러 지역에 걸친 인천은 `region.dongs`에 있는 법정동만 받는다. 전남광주의 옛 거래는 모두 받는다.

- [ ] **Step 2:** `npm test` -> FAIL
- [ ] **Step 3:** 구현한다. XML 값은 자동 숫자 변환을 끄고(`parseTagValue: false`) 직접 변환한다.
- [ ] **Step 4:** `npm test && npm run typecheck` -> PASS
- [ ] **Step 5:** `git add -A && git commit -m "feat: 아파트 실거래가 해석과 묶음"`

---

### Task 5: 수집 명령과 배포 차단 검사

**Files:**
- Create: `scripts/collect.ts`, `scripts/sample.ts`, `scripts/check-release.ts`, `public/data/lotto.json`(생성물)
- Modify: `package.json`
- Test: `tests/collect.test.ts`, `tests/check-release.test.ts`

**Interfaces:**
- Consumes: Task 1~4의 함수
- Produces:
  - `collect(opts: { dataDir: string; now: Date; fetcher: typeof fetch; key?: string }): Promise<{ lottoOk: boolean; failedRegions: string[] }>`
  - `checkRelease(dataDir: string): string[]`: 문제 목록, 비어 있으면 통과
  - npm 스크립트 `collect`, `sample`, `build`(`npm run typecheck && node scripts/check-release.ts && vite build`)

- [ ] **Step 1: 실패하는 테스트 작성** (임시 폴더와 가짜 fetcher 사용)
  - 로또가 실패해도 아파트를 저장하고, 반대도 성립한다.
  - 한 달이라도 실패한 지역은 이전 파일을 바이트 단위로 유지하고 `failedRegions`에 넣는다.
  - 이전에 단지가 있던 지역의 새 결과가 0건이면 실패로 보고 이전 파일을 유지한다.
  - `updatedAt`이 `lastSundayStart(now)` 이후인 지역은 다시 조회하지 않는다. `sample: true` 파일은 항상 다시 조회한다.
  - `toDraw`가 `expectedLatestDraw(now)`보다 작으면 `lottoOk`는 false다. 받은 유효 데이터는 저장한다. 기대 회차에 당첨자가 없으면 원본 회차 기준으로 성공 처리한다.
  - `QuotaError`가 나면 남은 지역을 조회하지 않고 실패 목록에 넣는다. 조회 순서는 `updatedAt`이 오래된 지역부터다.
  - `checkRelease`는 `sample: true`, 빠진 지역 파일, 50회가 아닌 로또 파일, 비어 있는 차량 목록을 각각 보고한다.
- [ ] **Step 2:** `npm test` -> FAIL
- [ ] **Step 3:** 구현한다. 지역은 4개씩 동시에 처리하고 `(code, ym)` 응답은 실행 중 재사용한다. 파일은 임시 이름으로 쓴 뒤 교체한다. 실패가 있으면 CLI는 종료 코드 1을 낸다. 키가 없으면 로또만 갱신하고 아파트는 전부 실패로 보고한다. `sample.ts`는 강남구, 강서구, 의정부시에 단지 25개씩 만들며 단지명은 `예시아파트 1`처럼 짓는다.
- [ ] **Step 4:** `npm test` -> PASS. `npm run collect`로 실제 `lotto.json`이 생기는지, `npm run sample && npm run build`가 예시 데이터 때문에 실패하는지 확인한다.
- [ ] **Step 5:** 예시 파일을 뺀 채 `git commit -m "feat: 데이터 수집 명령과 배포 검사"`

---

### Task 6: 화면용 계산과 상태

**Files:**
- Create: `src/shared/apartments.ts`, `src/shared/cars.ts`, `src/shared/format.ts`, `src/state.ts`, `src/latest.ts`
- Test: `tests/apartments.test.ts`, `tests/cars.test.ts`, `tests/format.test.ts`, `tests/state.test.ts`, `tests/latest.test.ts`

**Interfaces:**
- Consumes: Task 1의 타입
- Produces:

```ts
export type View = 'buy' | 'all'
export interface Row { complex: Complex; unit: Unit; affordable: boolean; count: number; needed: number | null } // needed: 1~5, 초과하면 null
export function listRows(complexes: Complex[], average: number, n: number, view: View): Row[]
export function affordability(complexes: Complex[], budget: number): { affordable: number; total: number; label: string }
export function cheapest(complexes: Complex[]): { complex: Complex; unit: Unit } | null
export function paginate<T>(items: T[], page: number, size?: number): { items: T[]; page: number; pages: number } // size 기본 10
export function pickCars(cars: Car[], budget: number): { top: { car: Car; count: number }[]; byCategory: { car: Car; count: number }[] }
export function formatWon(won: number): string
export function formatPyeong(area: number): string
export interface State { n: number; region: string; view: View; page: number }
export function parseState(search: string, regionIds: Set<string>): State
export function toSearch(state: State): string
export function createLatest(): <T>(work: Promise<T>, apply: (value: T) => void) => Promise<void>
```

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
expect(formatWon(1_483_284_116)).toBe('14.8억')
expect(formatWon(35_000_000)).toBe('3,500만')
expect(formatPyeong(84)).toBe('25평') // 전용면적 / 3.3058, 반올림
expect(parseState('', ids)).toEqual({ n: 1, region: '11680', view: 'buy', page: 1 })
expect(parseState('?n=9&region=00000&view=x&page=-2', ids)).toEqual({ n: 1, region: '11680', view: 'buy', page: 1 })
expect(paginate(range(23), 999)).toMatchObject({ page: 3, pages: 3, items: [20, 21, 22] })
expect(paginate([], 1)).toEqual({ items: [], page: 1, pages: 1 })
```

  - `listRows('buy')`: 단지마다 금액 이하 면적 중 가장 비싼 하나, 금액과 같은 가격은 포함한다.
  - `listRows('all')`: 단지마다 가장 비싼 면적. `needed`는 평균의 1배 이하면 1, 5배 초과면 null이다.
  - 정렬은 가격 내림차순, 같으면 단지명, 그다음 `dong|jibun` 순이다.
  - `affordability.label`: 1000개 중 999개 -> `99%`, 1000개 중 1개 -> `1% 미만`, 전부 -> `100%`, 0개 -> `0%`
  - `pickCars`: `top`은 살 수 있는 가장 비싼 3종, `byCategory`는 `representative`인 차, 각 `count`는 내림이다.
  - `toSearch` 결과를 `parseState`에 넣으면 같은 상태가 된다.
  - `createLatest`: 먼저 시작한 작업이 나중에 끝나면 `apply`가 호출되지 않는다. 늦게 실패한 이전 작업도 무시한다.

- [ ] **Step 2:** `npm test` -> FAIL
- [ ] **Step 3:** 구현한다.
- [ ] **Step 4:** `npm test && npm run typecheck` -> PASS
- [ ] **Step 5:** `git add -A && git commit -m "feat: 아파트와 차량 선택 계산"`

---

### Task 7: 차량 목록

**Files:**
- Create: `public/data/cars.json`
- Test: `tests/cars-data.test.ts`

**Interfaces:**
- Consumes: `Car`
- Produces: 분류 `경차, 준중형, 중형, 대형, SUV, 전기차, 수입, 스포츠카, 슈퍼카`의 `Car[]`

- [ ] **Step 1: 실패하는 테스트 작성:** 20종 이상, 이름 중복 없음, 가격은 1,000만 원 이상 정수, `source`는 `https://`, `checkedAt`은 `YYYY-MM-DD`, 분류마다 `representative: true`가 정확히 1개.
- [ ] **Step 2:** 한국 제조사 공식 페이지에서 시작 가격을 확인해 약 25종을 작성한다. 공식 가격이 없으면 가격이 명시된 언론 보도를 쓰고, 그것도 없으면 그 모델을 뺀다. 기억에 의존한 가격은 넣지 않는다.
- [ ] **Step 3:** `npm test` -> PASS
- [ ] **Step 4:** `git add -A && git commit -m "feat: 차량 가격 목록"`

---

### Task 8: 화면

**Files:**
- Create: `index.html`, `src/main.ts`, `src/render.ts`, `src/style.css`, `public/og.png`(1200x630), `public/favicon.svg`

**Interfaces:**
- Consumes: Task 6의 함수, `/data/*.json`

- [ ] **Step 1:** frontend-design 스킬로 시각 방향을 정한다. 설계안 3장의 배치와 순서를 따르고 휴대폰 폭(360px)부터 만든다.
- [ ] **Step 2:** 화면을 구현한다. 정해진 동작은 다음과 같다.
  - 당첨 개수는 버튼 5개, 지역은 `select` 두 개다. 세종은 두 번째 `select`를 숨긴다. 시·도를 바꾸면 첫 하위 지역을 고른다.
  - 개수, 지역, 보기를 바꾸면 `page`는 1이다. 상태 변경은 `history.pushState`로 남기고 뒤로 가기를 지원한다. 범위를 넘은 쪽 번호는 `paginate`가 돌려준 값으로 주소를 고친다.
  - 쪽 번호는 처음, 마지막, 현재 앞뒤 1쪽을 보여주고 나머지는 `...`로 줄인다.
  - 문구: 전부 구매 가능 `이 지역은 다 살 수 있어요`(각 줄에 `N채 가능`), 필요 개수 `로또 1등 N개 필요`, 초과 `5개로도 부족`, 거래 없음 `최근 1년 거래 없음`, 구매 불가 시 가장 싼 단지와 `X억 부족`.
  - 예시 데이터이면 `예시 데이터` 띠를 보여준다. 파일을 못 받으면 해당 영역에 오류 문구와 다시 시도 버튼을 보여주고 나머지 영역은 유지한다.
  - 하단: 계산 방법, 데이터 출처, 기준 회차, 아파트 갱신일, 차량 가격 확인일, 설계안 8장의 안내 문구 3개와 `최근 1년간 거래가 없는 단지는 나오지 않습니다`.
  - 공유용 `og:title`, `og:description`, `og:image`를 넣는다. 절대 주소는 `%VITE_SITE_URL%`를 쓴다.
- [ ] **Step 3:** `npm run sample && npm run dev`로 열어 360px와 1280px에서 확인한다: 개수 5개, 두 보기, 1/2/3쪽, 의정부시, 파일 없는 지역, 새로고침, 뒤로 가기, 링크 복사, 키보드 조작. 콘솔 오류가 없어야 한다.
- [ ] **Step 4:** `npm test && npm run typecheck && npx vite build` -> 성공
- [ ] **Step 5:** 예시 파일을 뺀 채 `git commit -m "feat: 구매력 화면"`

---

### Task 9: 자동 갱신과 공개

**Files:**
- Create: `.github/workflows/update-data.yml`, `README.md`

**Interfaces:**
- Consumes: `npm run collect`, `npm test`, `npm run build`

- [ ] **Step 1:** 워크플로를 작성한다.
  - UTC cron `17 23 * * 6`, `17 3 * * 0`, `17 9 * * 0`(한국 시간 일요일 08:17, 12:17, 18:17)과 수동 실행
  - `permissions: contents: write`, 동시 실행 방지 `concurrency`, Node 24, `npm ci`
  - `npm run collect`가 실패해도 `public/data`에 변경이 있으면 커밋하고 push한다. 수집 실패는 마지막 예약(`17 9 * * 0`)과 수동 실행에서만 작업 실패로 처리한다.
  - 인증키는 수집 단계의 `env`에만 `${{ secrets.MOLIT_API_KEY }}`로 전달한다.
- [ ] **Step 2:** `README.md`에 사용자용 안내를 쓴다: 인증키 신청, GitHub 저장소와 Secret 등록, Cloudflare Pages 연결(빌드 `npm run build`, 출력 `dist`, 변수 `NODE_VERSION=24`, `VITE_SITE_URL`), 차량 가격 수정법, 지역 코드 갱신법.
- [ ] **Step 3:** `git add -A && git commit -m "feat: 매주 자동 갱신"`
- [ ] **Step 4 (사용자와 함께):** 사용자가 인증키, GitHub, Cloudflare를 준비하고 사이트 이름을 정한다. GitHub 업로드는 사용자 확인 후에 한다.
- [ ] **Step 5 (키 준비 후):** 수동 실행으로 확인한다: API 필드 이름, 하루 한도, 해외 서버에서의 동행복권 접속, 영종구·검단구·목포시·화성시 거래가 비어 있지 않은지, 로그에 키가 없는지.
- [ ] **Step 6:** 데이터 커밋으로 Cloudflare 배포가 시작되는지, 공개 주소와 링크 미리보기가 정상인지 확인한다.
