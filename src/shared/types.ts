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

export interface Complex {
  name: string
  dong: string
  jibun: string
  /** 가격 내림차순 */
  units: Unit[]
}

export interface ApartmentFile {
  regionId: string
  updatedAt: string
  sample?: true
  complexes: Complex[]
}

export interface Car {
  name: string
  category: string
  price: number
  representative: boolean
  /** 가격 기준이 특별할 때만 쓴다(예: 해외 가격 환산) */
  note?: string
  source: string
  /** YYYY-MM-DD */
  checkedAt: string
}
