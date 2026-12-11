# pilam-web — PI-LAM 공정 관제 (Next.js 판)

사출 10호기 · 7호기의 냉각 상태를 냉각 PINN(물리 기반 신경망)으로 추정하고, 다음 Shot 조건 권고 · 승인 · 알림 조치까지 한 화면에서 보는 공정 관제 웹 화면입니다. 현장 공정 담당자와 관리자가 같은 화면을 씁니다.

전달 자료 v0.1의 관제 화면(정적 HTML)을 **Next.js + styled-components(TypeScript)** 로 새로 만든 운영 화면의 출발점입니다. 기능은 원본과 같게 두고 3D 공장 화면과 현장 영상은 자리만 남겼습니다. 로그인 · 권한, 어두운 화면, 백엔드 수정은 넣지 않았습니다.

## 화면 구성

| 화면 | 주소 | 내용 |
|---|---|---|
| 개요 | `/` | KPI 카드, 설비 현황 표, 냉각 현황 추이, 열린 알림, 승인 대기, 에이전트 활동 |
| 승인 · 조치 | `/approval` | 허용 범위 밖 조건 변경 요청의 승인 · 현장 확인 · 반려, 에이전트 의견, 적용 후 확인 |
| 설비 작업 | `/work?m=M20` | Shot별 냉각 PINN 온도 곡선(P5~P95), 두께 × 시간 온도장, O1~O7 판정, 센서 · 품질, 다음 Shot 권고 |
| 흐름 | `/flow` | 수집 → 냉각 PINN → 품질 → WM → LAM → 사람 확인 단계, 에이전트 실행 10단계, 최근 16 Shot |
| 모델 | `/models` | 모델 목록 · 학습 진행 · 배포 · 되돌리기 |
| 에이전트 | `/agent` | 통합 에이전트 대화(연결 서버가 꺼져 있으면 화면 규칙으로 답함) |
| 알림 | `/alerts` | 알림 목록, 조치 시작 · 해결, 원인 후보와 조치 순서 |
| 제품 검색 | `/products?id=…` | 제품 ID로 Shot 기록과 이력 찾기 |
| 3D 공장 · 현장 영상 | `/factory` · `/video` | 연결 예정(자리표시) |

기술: Next.js 16(App Router, Turbopack) · React 19 · styled-components 6 · TypeScript 5 · Pretendard 글꼴(npm `pretendard`, OFL-1.1, 이 서버가 직접 내려줌).

## 받아서 설치하고 화면 열어 보기

### 1. 준비물

- [Node.js](https://nodejs.org/) 20 이상(LTS 권장, 확인한 판: 24.14). 설치 뒤 터미널에서 `node -v` 로 확인합니다.
- [Git](https://git-scm.com/)

### 2. 받기 · 설치

```powershell
git clone https://github.com/choidy180/pilam-web.git
cd pilam-web
npm install
```

### 3. 재생 자료 연결

이 저장소에는 데이터 파일이 들어 있지 않습니다. 플랫폼 서버 없이 화면을 보려면 전달 자료 묶음의 재생 자료 `01_화면/replay_l0.js` 가 필요합니다. 둘 중 하나로 연결합니다.

- **방법 A — 폴더 위치로:** 받은 `pilam-web` 폴더를 전달 자료 폴더 안(`01_화면` 과 같은 위치)에 둡니다. 따로 설정할 것이 없습니다.
- **방법 B — 경로 지정:** `.env.example` 을 `.env.local` 로 복사하고 파일 경로를 적습니다.

  ```powershell
  cp .env.example .env.local
  ```

  `.env.local` 에서 `# PILAM_REPLAY_FILE=` 줄의 `#` 을 지우고 경로를 적습니다(예: `PILAM_REPLAY_FILE=C:/자료/PI-LAM/01_화면/replay_l0.js`).

### 4. 실행 · 열기

```powershell
npm run dev
```

브라우저에서 **http://localhost:3000** 을 엽니다.

- 위쪽 막대에 `재생 · 10호기 30/436` 처럼 보이면 성공입니다. 6초마다 Shot이 하나씩 들어오고, `1×` / `3×` 로 빠르기를 바꿉니다.
- 가운데에 ‘재생 자료를 읽지 못함’이 보이면 3단계 경로를 확인하고 개발 서버를 다시 켭니다(`Ctrl + C` 뒤 `npm run dev`).
- 끌 때는 터미널에서 `Ctrl + C` 를 누릅니다.

### 5. 실제 플랫폼에 연결(선택)

플랫폼 FastAPI(`03_코드/pilam-platform`, 기본 `:8730`)와 에이전트 연결 서버(`04_에이전트/agent_bridge`, 기본 `:8740`)가 켜져 있으면 자동으로 실시간 모드로 열립니다. 다른 주소면 `.env.local` 의 `PILAM_API_BASE` · `PILAM_AGENT_BASE` 를 고칩니다.

### 6. 빌드한 판으로 실행(선택)

```powershell
npm run build
npm run start      # http://localhost:3000
```

## 데이터 모드

| 모드 | 언제 | 데이터 |
|---|---|---|
| 실시간 | 플랫폼 FastAPI(`:8730`)가 살아 있을 때 | `GET /api/pinn/synth/control-feed?last=30` 을 3초마다 |
| 재생 | 플랫폼 서버가 없을 때(기본) | 재생 자료의 Shot 을 6초마다 하나씩(끝나면 처음부터) |

- 처음 열 때 `/api/status` 로 플랫폼 상태를 보고 고릅니다. 주소에 `?mode=live` 또는 `?mode=replay` 를 붙이면 강제합니다.
- 재생 중 플랫폼이 켜지면 위쪽 막대에 ‘실시간으로 전환’ 버튼이 나옵니다(30초마다 확인).
- 실시간 중 플랫폼이 꺼지면 위쪽 막대에 ‘플랫폼 API 꺼짐’을 보이고 상태만 다시 확인합니다.
- 브라우저는 플랫폼에 직접 붙지 않고 이 Next 서버의 경로 처리기를 거칩니다(CORS 없음).

| 화면 쪽 경로 | 넘겨주는 곳 |
|---|---|
| `/api/pinn/*` (GET · POST) | `${PILAM_API_BASE}/api/pinn/*` |
| `/api/agent/ask` (POST) | `${PILAM_AGENT_BASE}/ask` |
| `/api/status` | 플랫폼 · 에이전트 상태 확인(항상 200) |
| `/api/replay` | 재생 자료 파일을 JSON 으로 |

승인 흐름은 실시간 모드에서 실제로 플랫폼을 부릅니다: 채택 `POST /api/pinn/candidates/{uid}/adopt`, 승인 요청 `POST /api/pinn/candidates/{uid}/request`, 결정 `POST /api/pinn/requests/{approval_id}/decision`(현장 확인은 `site_check`). 재생 모드에서는 화면 기록에만 남습니다.

## 환경 변수(`.env.example` 참고)

| 이름 | 기본값 |
|---|---|
| `PILAM_API_BASE` | `http://127.0.0.1:8730` |
| `PILAM_AGENT_BASE` | `http://127.0.0.1:8740` |
| `PILAM_REPLAY_FILE` | `../01_화면/replay_l0.js` |
| `PILAM_SAMPLE_FILE` (표본 서버용) | `../05_API표본/control-feed_표본_20261126.json` |

## 플랫폼 없이 실시간 모드 확인

```powershell
npm run mock:feed
```

`scripts/mock-feed.mjs` 가 `:8730` 에서 전달 자료의 `05_API표본/control-feed_표본_20261126.json` 을 그대로 돌려주고 채택 · 승인 요청 · 결정 POST 를 메모리에 기록합니다(파일 위치가 다르면 `PILAM_SAMPLE_FILE` 로 지정). `$env:MOCK_AGENT='1'` 을 먼저 설정하면 `:8740` 에 에이전트 서버 흉내도 띄웁니다. 진짜 플랫폼이 아니라 Shot 이 늘지 않고 화면 왼쪽 아래에 ‘표본 JSON(mock-feed)’로 표시됩니다.

## 구조

```
src/
  app/                  화면 경로(page.tsx)와 경로 처리기(api/*)
  views/                화면 7종 + 알림 · 제품 검색 · 자리표시
  components/
    shell/              사이드바 · 위쪽 막대 · 앱 틀(에이전트 서랍)
    ui/                 카드 · 표 · 배지 · KPI 카드 등 공통 부품
    charts/             냉각 PINN 곡선 · 온도장 · 허용 범위 막대 · 추이선
    agent/              에이전트 대화
  lib/
    feed/               control-feed 타입 · 화면 쪽 요청 함수
    domain/             화면 상태 엔진(engine.ts), Shot 기록 정리(records.ts), 흐름 · 모델 · 조치 순서 · 에이전트 규칙
    server/             서버 쪽 설정(플랫폼 주소 · 재생 파일)
  theme/                디자인 토큰(밝은 화면 한 벌, 글자 대비 6:1 이상)
scripts/mock-feed.mjs   개발용 표본 서버
```

- 화면은 `lib/domain/records.ts` 가 만든 `ShotRecord` 만 봅니다. 냉각 PINN 정식판이 들어와도 `thp` 형식이 같으면 여기만 맞추면 됩니다.
- 호기가 늘면 `lib/domain/machines.ts` 만 고치면 설비 목록 · 설비 작업 · 모델 화면이 따라갑니다.
- 상태는 엔진 하나(`PilamEngine`)에 있고 레이아웃에서 만들어 화면을 옮겨도 기록 · 알림 · 승인이 이어집니다. 새로 고치면 처음부터 다시 받습니다(저장하지 않음).

## 확인한 것과 못 한 것(2026-12-11)

- 확인: `npm run build` 통과, `tsc --noEmit` 통과. 플랫폼 없이 재생 모드로 모든 화면이 값과 함께 열리고 브라우저 콘솔 오류 없음.
- 확인(표본 서버): 실시간 모드 전환, `/api/pinn/*` 프록시(GET 쿼리 · POST 본문 · 404 그대로 전달), 채택 · 승인 요청 · 결정 POST 가 서버에 도착하고 다음 수신에서 상태가 맞춰짐, `/api/agent/ask` 프록시.
- 못 함: 실제 FastAPI + Postgres와 실제 Ollama/agent_bridge 연결. 실제 플랫폼의 후보 상태 규칙(예: 이미 처리한 후보 거절)과 오류 응답은 화면에서 메시지로만 보이게 해 두었고 실물로 확인하지 않았습니다.
- 냉각 PINN v0 은 시험판이라 화면의 값은 참고용이며 성과 근거가 아닙니다.
