import { defineConfig } from 'vitest/config'

// 공유 미리보기 이미지는 절대 주소가 필요하다. 배포할 때 VITE_SITE_URL을 넣는다.
process.env.VITE_SITE_URL ??= 'http://localhost:5173'

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
})
