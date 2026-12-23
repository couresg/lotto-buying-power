/** 여러 작업이 겹치면 마지막에 시작한 작업의 결과만 반영한다. */
export function createLatest() {
  let current = 0
  return async function latest<T>(work: Promise<T>, apply: (value: T) => void): Promise<void> {
    const id = ++current
    try {
      const value = await work
      if (id === current) apply(value)
    } catch (error) {
      if (id === current) throw error
    }
  }
}
