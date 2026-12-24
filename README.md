# 로또 1등 되면 뭘 살 수 있을까?

최근 50회 로또 1등 당첨금의 세후 평균으로, 1등 1개~5개 금액에 살 수 있는 아파트와 예금·ETF·적금에 넣었을 때 받는 돈을 보여주는 사이트입니다.

## 공개하기 (처음 한 번)

1. **실거래가 인증키 받기**: [공공데이터포털](https://www.data.go.kr/data/15126468/openapi.do)에서 "국토교통부_아파트 매매 실거래가 상세 자료" 활용을 신청합니다. 하루 조회 한도가 5,000건 이상인지 확인합니다.
2. **GitHub에 올리기**: 저장소를 만들고 `main` 브랜치에 코드를 올립니다.
3. **인증키 등록**: 저장소의 Settings > Secrets and variables > Actions에서 이름을 `MOLIT_API_KEY`로 하고 **디코딩된(Decoding) 인증키**를 넣습니다. 키는 코드나 문서에 적지 않습니다.
4. **첫 수집**: 저장소의 Actions > "매주 데이터 갱신" > Run workflow를 누릅니다. 모든 지역을 처음 받을 때는 시간이 걸립니다.
5. **Cloudflare Pages 연결**: Workers & Pages에서 Pages 프로젝트를 만들고 저장소를 연결합니다.
   - 빌드 명령: `npm run build`
   - 출력 폴더: `dist`
   - 환경 변수: `NODE_VERSION` = `24`, `VITE_SITE_URL` = `https://프로젝트이름.pages.dev`

그다음부터는 매주 일요일(한국 시간 08:17, 실패하면 12:17과 18:17)에 자동으로 갱신되고 배포됩니다. 지역 자료가 하나라도 없거나 예시 데이터가 섞여 있으면 빌드가 실패하고 이전 사이트가 유지됩니다.

## 내 컴퓨터에서 보기

Node.js 24.2 이상이 필요합니다.

```bash
npm install
npm run sample   # 강남구, 강서구, 의정부시의 예시 아파트 자료 생성
npm run dev
```

실제 자료를 받으려면 환경 변수 `MOLIT_API_KEY`를 넣고 `npm run collect`를 실행합니다. 예시 자료는 실제 자료로 바뀝니다. 예시 자료(`public/data/apartments`)를 커밋하지 않도록 주의하세요.

## 직접 고쳐야 하는 자료

- **기본 금리**: `src/shared/invest.ts`의 `RATES`. 자동으로 갱신되지 않습니다. 바꾸면 확인일(`checkedAt`)과 `index.html` 아래쪽의 출처 설명도 바꿉니다.
- **아파트 정식 이름**: 실거래가 자료의 짧은 이름(예: 현대)을 정식 이름(예: 신수현대아파트)으로 바꾸는 `scripts/data/full-names.json`. 1년에 한 번 [한국부동산원 공동주택 단지 식별정보_기본정보](https://www.data.go.kr/data/15106861/fileData.do)의 CSV를 받아 `node scripts/build-names.ts <파일 경로>`를 실행합니다. 새로 지은 아파트는 그때까지 실거래가 자료의 이름으로 나옵니다.
- **역, 초등학교, 세대수, 지은 연도**: `scripts/data/places.json`. 1년에 한 번 아래 세 파일을 받아 `node scripts/build-places.ts <단지.zip> <역.xlsx> <학교.csv>`를 실행하고, `index.html` 아래쪽의 자료 시기도 바꿉니다.
  - 단지: [한국부동산원 공동주택 단지 연계정보](https://www.bigdata-realestate.kr/rebpp/usr/prd/prdInfoDetail.do?req_productId=1)의 최신 연도 SHP (로그인 필요, 압축은 풀지 않음)
  - 역: [도시철도역사정보](https://data.kric.go.kr/rips/M_01_01/detail.do?id=32) XLSX. 빠져 있는 GTX-A 역은 `scripts/build-places.ts`에 직접 넣었습니다. 새 노선이 열리면 빠진 역이 있는지 확인합니다.
  - 학교: [전국초중등학교위치표준데이터](https://www.data.go.kr/data/15021148/standard.do) CSV
- **지역 목록**: 행정구역이 바뀌면 [행정표준코드관리시스템](https://www.code.go.kr/)에서 법정동코드 전체자료를 받아 압축을 풀고 `node scripts/build-regions.ts <파일 경로>`를 실행합니다. 나뉘거나 합쳐진 지역의 옛 코드는 `scripts/lib/regions.ts`에 있습니다.

## 검사

```bash
npm test
npm run typecheck
```
