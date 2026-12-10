# ONV2-09D · Vercel Preview 및 AI 검증

## 연결 및 배포

- 프로젝트는 Vercel의 `smmhk/orange-notebook`이다. Git 연결은 `smmhk/orange-notebook`, 운영 브랜치는 `main`으로 확인했다. 프로젝트는 Vite, 루트 `.`, Node.js 26.x를 사용한다. 저장소의 Vercel 설정은 `npm run build:client`, 출력 `dist`, API 함수 최대 실행 시간 60초를 지정한다.
- **PC·모바일 테스트**는 [V2 브랜치 Preview](https://orange-notebook-git-feature-orange-note-v2-smmhk.vercel.app/?v2=1)에서 Vercel 로그인 후 진행한다. AI의 정확한 origin 검사 때문에 PC와 모바일 모두 같은 브랜치 URL을 사용한다. [Vercel Preview 환경](https://vercel.com/docs/deployments/environments)
- 기능·디자인 기준 커밋은 `20ae68b3c9ef128424c14b1aebf8353e8403bdb4`다. V2 전용 공급자 키를 분리하는 최소 변경을 `6a317b742bf987e6b8ada333dc01f8f2423c025c`에 반영했다. 디자인, 카탈로그, 보상과 백업 정책은 기존 기준을 유지했다.

- **최종 Preview**는 배포 ID `dpl_HPvHJoPwaoZjzGGk8ujT5gjnLDp7`, Git SHA `6a317b742bf987e6b8ada333dc01f8f2423c025c`, 브랜치 `feature/orange-note-v2`, 상태 Ready로 조회됐다. GitHub Vercel 체크도 성공했다. [배포 상세](https://vercel.com/smmhk/orange-notebook/HPvHJoPwaoZjzGGk8ujT5gjnLDp7) · [고정 배포 URL](https://orange-notebook-1g2o619vx-smmhk.vercel.app/?v2=1)

## Mandy의 Preview 인수

Mandy는 이번 최종 인계에서 검증 기준 커밋 `6a317b742bf987e6b8ada333dc01f8f2423c025c`의 Vercel Preview 사용자 테스트 **9/9 PASS**를 보고했다. 개별 항목과 기기별 세부 결과는 제공되지 않았다. 이번에는 모의 AI 검증까지만 완료하기로 Mandy가 결정했다. 최종 점검에서 브랜치 Preview의 관련 설정은 `VITE_ORANGE_V2_RC`와 `ORANGE_V2_ORIGIN`이었다. V2 전용 키, 이용 코드와 비용 게이트는 미설정 상태로 확인했다.

## Preview 환경변수

Vercel **Settings → Environment Variables**에서 대상 환경을 **Preview**, 브랜치를 **feature/orange-note-v2**로 지정한다. 값이 바뀌면 같은 브랜치로 새 Preview 배포가 필요하다. Production 범위는 별도로 관리한다. [브랜치별 환경변수](https://vercel.com/docs/environment-variables) · [변경 후 재배포](https://vercel.com/docs/environment-variables/managing-environment-variables)

| 이름 | 용도 | 확인한 상태 또는 입력 기준 |
| --- | --- | --- |
| `VITE_ORANGE_V2_RC` | 클라이언트 빌드 플래그 | Preview 브랜치에 값 `1` 설정. 클라이언트에 공개되는 플래그다. |
| `ORANGE_V2_ORIGIN` | V2 API 요청의 정확한 origin | 위 브랜치 URL의 HTTPS origin을 설정했다. 경로·쿼리·마지막 슬래시 없이 입력한다. |
| `ORANGE_V2_ACCESS_TOKEN` | 앱 설정에 입력하는 AI 이용 코드 | 설정 대기. 24–128자의 고유 코드를 Secret으로 저장한다. |
| `ORANGE_V2_OPENAI_API_KEY` | V2 전사용 OpenAI 키 | 설정 대기. 승인된 Preview 전용 공급자 프로젝트의 Secret을 사용한다. |
| `ORANGE_V2_GEMINI_API_KEY` | V2 코칭·상황 생성용 Gemini 키 | 설정 대기. 승인된 Preview 전용 공급자 프로젝트의 Secret을 사용한다. |
| `ORANGE_V2_PROVIDER_BUDGET_CONFIRMED` | V2 AI 활성화 게이트 | 설정 대기. 공급자 프로젝트의 모델 권한·실제 한도와 Mandy의 호출 비용 승인을 확인한 후에만 `1`로 설정한다. |

Vercel V1 API는 기존 `OPENAI_API_KEY`와 `GEMINI_API_KEY`를 읽는다. 확인 당시 두 변수는 Production 전용이었다. V2 어댑터는 위의 전용 변수만 읽으므로 V2 키를 추가해도 기존 Preview의 V1 직접 API 경로에 키가 공급되지 않는다. 로컬 Vite 모의 테스트는 기존 변수 인터페이스를 사용한다. 비밀값은 Vercel Secret에 입력하고 저장소, 공개 환경변수, 로그에 넣지 않는다.

## 비용과 한도

- 공개 가격표에서 `gpt-4o-mini-transcribe`의 추정 단가가 분당 **US$0.003**, `gemini-3.5-flash-lite`의 Standard 유료 텍스트 단가가 100만 토큰당 입력 **US$0.30**·출력 **US$2.50**임을 확인했다. 실제 청구액은 계정과 사용량에 따라 달라진다. [OpenAI 가격](https://developers.openai.com/api/docs/pricing) · [Gemini 가격](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)
- Preview 공급자 프로젝트의 실측 잔액, 모델 권한, RPM/TPM/RPD와 지출 제한은 미확인이다. OpenAI의 Limits에서 모델 한도와 실제 강제 중단 설정을, AI Studio에서 선택한 Gemini 프로젝트의 활성 한도와 결제 설정을 확인한다. 게이트는 승인 기록이며, 앱 제한은 서버리스 인스턴스별 경로당 분당 8회, 시간당 상황 24회·코칭과 전사 각 60회다. 공급자 호출 타임아웃은 40초다. [OpenAI 프로젝트 Limits](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform) · [Gemini 활성 한도](https://aistudio.google.com/docs/rate-limits) · [Gemini 결제](https://aistudio.google.com/docs/billing)
- OpenAI가 현재 STT 모델의 **2027-02-26 종료**를 공지했다. 운영 전 대체 모델의 파일 전사 계약·녹음 형식·단가를 검증해야 한다. 이 작업은 공급자 모델을 유지했다. [OpenAI 전사 모델 종료 안내](https://developers.openai.com/api/docs/guides/transcription)

## 실제 실행한 검증

| 범위 | 결과 |
| --- | --- |
| Vercel 기준 Preview (20ae68b) | 인증된 HTTP 확인에서 브랜치의 V2 진입점 200, 출시 카탈로그 청크 존재 및 fixture 제외를 확인했다. 공급자 설정 없는 V2 coach·scenario·transcribe는 모두 503, 개발 전용 API는 404였다. 브랜치의 비인증 진입은 Vercel 로그인으로 302였다. CLI가 자동 추가한 진단용 우회 키를 즉시 폐기하고 로그인 보호를 재확인했다. |
| Vercel 최종 Preview (6a317b7) | Git SHA·브랜치 별칭·Ready 및 GitHub 성공 상태 확인. 고정 URL과 브랜치 URL 모두 비인증 요청에서 Vercel 로그인 302를 반환했다. 프로젝트에 진단용 우회 키가 남아 있지 않으며, Preview와 Production 변수의 적용 범위를 재확인했다. 최종 배포의 인증 후 앱 조작은 Mandy의 기기 검증 범위다. |
| 단위·API·빌드 | 카탈로그 재생성 결과 확인, 단위·API **18개 통과**, TypeScript와 V2 클라이언트 빌드 통과. 토큰·origin·미승인 ID 차단, V1/V2 키 분리, 정상·오류 응답, 429·타임아웃 처리는 모의 공급자로 검증했다. |
| 격리 Chrome 녹음 | 가상 마이크에서 MediaRecorder로 녹음하고 재생 컨트롤 및 녹음 저장을 확인했다. 모의 상황 토큰 재사용, STT 오류 후 재시도, 전사 수정, 코칭 429 후 재시도, 영어·한국어·대체 표현 표시와 불확실 응답의 평가·보상 미생성을 확인했다. |
| 격리 Chrome 데이터 | 기존 V1, 학습 4,511장·평가 65장 제한, 학습 전용 데이터의 자동 평가·복습·보상 미생성을 재검증했다. 합성 V1/V2 DB에서 607·오디오 Blob 보존, 구·신 백업, 반복 가져오기 no-op, 충돌 롤백을 확인했다. |

## Mandy PC·모바일 체크리스트

1. 별도 브라우저 프로필에서 브랜치 Preview에 Vercel 로그인한다. 홈의 4,511장과 Speak의 승인 65장을 확인한다.
2. 학습 전용 카드를 찾아 완료·Undo·새로고침을 확인한다. 해당 카드에 자동 코칭 진입, 복습, 오렌지 지급이 생기지 않는지 확인한다. 합성 기록만 백업하고 같은 파일을 다시 불러와 동일 레코드가 건너뛰어지는지 본다.
3. Preview 전용 프로젝트의 호출 한도와 예산 승인 후 위 변수로 재배포한다. 설정에서 AI 이용 코드를 입력하고 승인 카드 하나에서 짧은 합성 문장을 직접 말한다. 마이크 허용·녹음·재생, 전사와 수정 후 영어 평가, 한국어 설명 열기 및 북미식 대체 표현을 확인한다.
4. 같은 승인 카드의 AI 상황을 만든 뒤 동일 상황으로 평가한다. 잘못된 이용 코드나 접근 오류에서 녹음과 전사가 유지되는지 확인한다. PC·모바일의 기기·브라우저 및 테스트 결과를 기록한다.

## 미검증 및 출시 전 해결 사항

Mandy 결정에 따라 실제 공급자 테스트는 이번 인계에서 보류했다. 추후 실행 전 Preview 전용 키·이용 코드 설정과 계정별 실제 한도·비용 승인이 필요하다. 실제 OpenAI·Gemini 호출 및 과금, 실물 마이크·모바일 기기·Safari/Firefox·스크린리더는 미검증이다. 합성 DB의 복원 결과는 로컬 격리 실행 범위다. 기존 Production 배포와 환경변수 및 실제 사용자 DB는 그대로다. main 병합과 운영 배포는 별도 승인 사항이다. [최종 회귀와 운영 인계](ONV2-09E_RELEASE_REPORT.md)

Ponytail 설치 원문의 재사용 원칙과 Superpowers의 test-driven-development·verification-before-completion을 적용했다. 사용 도구는 Vercel CLI, GitHub 상태 조회, Node.js, TypeScript, Vite, 격리 Chrome이다.
