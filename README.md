# 충청남도교육청 계약 업무 도우미

나라장터(조달청) OpenAPI 3종과 법제처 조달청 법령해석 API를 한 화면에서 쓰는 업무용 웹사이트입니다.
Cloudflare Pages(무료)에서 동작하며, 인증키는 Cloudflare 환경변수에만 저장되어 브라우저에 노출되지 않습니다.

## 메뉴

| 메뉴 | 내용 | 사용하는 API |
|---|---|---|
| 계약 관리 | 업무별(물품·공사·용역·외자) 계약 조회, 계약 상세·업체, 공고→계약 흐름, 계약 변경이력, 우리 기관 최근 계약 | 계약정보서비스, 입찰공고정보서비스 |
| 업체 확인 | 사업자번호로 업체 기본정보·등록업종(근거법규 포함)·공급물품·**부정당제재** 확인 | 사용자정보서비스, 업종 및 근거법규서비스 |
| 유사사업 찾기 | 공고명 키워드로 전국 유사 공고 검색, 제안요청서·과업지시서 등 첨부문서, 추정가격 통계, 계약 결과 | 입찰공고정보서비스, 계약정보서비스 |
| 공고 준비 · 확인 | 우리 기관 공고 현황, 면허제한·참가지역·기초금액·정정이력·e발주 문서 | 입찰공고정보서비스 |
| 법령 · 해석 찾기 | ① 조달청 법령해석 검색·본문 ② 업종별 근거법령·관련규정·포함면허 (업체 확인·면허제한과 연결) | 법제처 ppsCgmExpc, 업종 및 근거법규서비스 |
| 내 보관함 | 계약·공고·업체·해석 저장, 메모, CSV 내보내기 (브라우저별 저장) | - |
| 설정 | 기관명·기관 기준·주요 업무, 인증키 연결 상태와 연결 테스트 | - |

화면 상태(메뉴·업무 탭·열어 본 상세)는 주소(`#...`)에 기록되어 브라우저 **뒤로 가기/앞으로 가기**로 이전 화면에 돌아갈 수 있습니다.
연결 상태 점검 화면은 메뉴에 보이지 않으며 `#settings/check` 주소로만 열립니다.

## 구조

```
public/            화면 (index.html, style.css, app.js)
functions/api/     Cloudflare Pages Functions (서버)
  g2b.js           나라장터 API 프록시 – 허용된 오퍼레이션만 호출, 10분 캐시(업종 6시간, 결과 없음도 캐시)
  law.js           법제처 API 프록시 – OC 값 숨김, 30분 캐시
  health.js        인증키 설정 여부 확인 (값은 내보내지 않음)
test/              로컬 테스트
```

## Cloudflare Pages 배포

1. Cloudflare 대시보드 → **Workers & Pages** → **Create** → **Pages** 탭 → **Connect to Git**
2. 저장소 `cne-contract-helper` 선택 → **Begin setup**
3. 빌드 설정
   - Framework preset: **None**
   - Build command: *(비워 둠)*
   - Build output directory: **public**
4. **Environment variables (advanced)** 에 아래 두 개를 추가하고 **Encrypt**(암호화)를 켭니다.

   | 이름 | 값 |
   |---|---|
   | `G2B_SERVICE_KEY` | 공공데이터포털 인증키 (Decoding 키 권장, Encoding 키도 동작) |
   | `LAW_OC` | 법제처 Open API OC 값 (아이디) |

5. **Save and Deploy** → 배포가 끝나면 `https://<프로젝트명>.pages.dev` 주소가 생깁니다. (현재 운영 주소: https://cnecontract.pages.dev)
6. 사이트의 **설정 → 실제 조회로 연결 테스트**로 4개 API가 모두 '정상'인지 확인합니다.

> 배포 후 환경변수를 바꿨다면 **Deployments → 최신 배포 → Retry deployment** 를 눌러야 반영됩니다.

## 문제 해결

- **"등록되지 않은 인증키"** – 공공데이터포털 승인 직후에는 1~2시간 반영이 늦을 수 있습니다. 키 앞뒤 공백도 확인하세요.
- **"활용신청이 승인되지 않았습니다"** – 입찰공고·계약·사용자정보·업종 및 근거법규 4개 서비스를 각각 활용신청했는지 확인하세요.
- **법제처 "인증에 실패"** – 법제처 OPEN API 신청서에 등록한 도메인/IP를 확인하세요. Cloudflare는 고정 IP가 아니므로 도메인(`<프로젝트명>.pages.dev`)으로 등록하거나 법제처에 문의가 필요할 수 있습니다.
- **"입력값 범위를 초과"** – 나라장터 계약·입찰공고 검색은 개발계정에서 한 번에 7일까지만 허용됐습니다(2026년 11월 확인). 사이트는 먼저 31일 단위로 조회하고, 거절되면 그 브라우저에서 하루 동안 7일 단위로 나눠 조회합니다(6개 구간씩 동시 호출). 화면별 최대 기간은 계약 관리·공고 준비·유사사업 찾기 모두 1년입니다.
- **호출 최소화** – 지난 기간 결과는 서버에 1~7일 보관(오늘 포함 기간만 10분), 하루 이상 보관되는 결과는 브라우저 IndexedDB에도 저장, 화면을 안 볼 때는 뒤에서 다시 받지 않음, 업체 정보는 3일 보관.
- **관리자 호출 통계** – `#settings/check` 화면 아래 'API 호출 통계'. Cloudflare 환경변수 `ADMIN_TOKEN`(직접 정한 긴 문자열, Encrypt)을 넣고 다시 배포한 뒤, 같은 값을 화면에 입력해야 열립니다.
- 운영계정은 개발계정(서비스별 하루 1,000건)보다 호출 한도가 큽니다. 같은 조회는 서버에서 10분간 캐시되어 호출 수를 줄입니다.

## 로컬 테스트

```
node test/run.mjs
```

## Vercel에도 배포 (기관 PC 필터가 *.pages.dev 를 막을 때)

같은 코드를 Vercel에서도 돌립니다. `api/*.js` 가 `functions/api/*` 를 그대로 감싸 실행합니다.

1. vercel.com → Add New → Project → GitHub 저장소 `cne-contract-helper` 선택
2. Project Name: `cnecontract` (→ 주소 https://cnecontract.vercel.app), Framework Preset: Other (나머지는 `vercel.json` 설정을 따름)
3. Environment Variables: `G2B_SERVICE_KEY`, `LAW_OC`, `ADMIN_TOKEN`
4. Deploy

- 서버 위치: 서울(icn1). 캐시는 Vercel CDN(s-maxage + stale-while-revalidate).
- github.io 화면은 조회를 https://cnecontract.vercel.app 로 보냅니다(`public/app.js` 의 `API`).
- 호출 통계: Vercel 프로젝트 → Storage에서 Upstash Redis(무료)를 연결하면 `KV_REST_API_URL` · `KV_REST_API_TOKEN` 이 자동으로 들어가고, Vercel 호출도 API별로 기록됩니다(ADMIN_TOKEN 필요). Cloudflare에도 같은 두 값을 넣으면 두 서버 기록이 Redis 한곳에 합쳐집니다.
