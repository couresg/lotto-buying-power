export interface Draw {
  no: number
  /** YYYY-MM-DD */
  date: string
  prize: number
  winners: number
}

export interface LottoFile {
  fromDraw: number
  toDraw: number
  grossAverage: number
  netAverage: number
  updatedAt: string
  draws: Draw[]
}

export interface Region {
  id: string
  sido: string
  name: string
  codes: string[]
  /** 행정구역 개편 전 코드. 과거 거래를 찾을 때만 쓴다. */
  legacyCodes: string[]
  dongs: string[]
}

export interface Unit {
  area: number
  price: number
  floor: number
  /** YYYY-MM */
  ym: string
}

/** 직선 거리로 가장 가까운 곳 */
export interface Near {
  name: string
  m: number
}

export interface Complex {
  name: string
  dong: string
  jibun: string
  /** 가격 내림차순 */
  units: Unit[]
  /** 아래 값은 한국부동산원 자료에 없는 단지면 비어 있다 */
  homes?: number
  year?: number
  station?: Near
  school?: Near
}

export interface ApartmentFile {
  regionId: string
  updatedAt: string
  sample?: true
  complexes: Complex[]
}
