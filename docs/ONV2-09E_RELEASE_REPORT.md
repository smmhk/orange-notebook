# ONV2-09E · 운영 출시 준비 및 복구

## 현재 상태

Mandy의 최종 승인 후 실제 V1 사전 백업을 검증하고, 2026-12-10에 기존 운영 주소로 V2를 출시했다. 아래 **운영 배포 결과**에 실제 운영 확인 범위를 기록했다. Mandy는 이번 인계에서 **Preview 9/9 PASS**를 보고했고, 실제 공급자 테스트는 모의 검증까지만 진행하기로 결정했다. [Preview 검증 보고서](ONV2-09D_PREVIEW_VALIDATION_REPORT.md)

| 대상 | 확인 결과 |
| --- | --- |
| 코드 기준 | feature/orange-note-v2의 `6a317b742bf987e6b8ada333dc01f8f2423c025c`. 승인 디자인 B. My English Notebook |
| 롤백 기준 | Vercel의 Production 브랜치 `main`. V2 출시 직전 V1 배포 `dpl_Tb5FMtemo8f7kq1EoZDAYPTdwosJ`, 커밋 `24366cf3042fd637960b4ce51df917b2728f99ed` |
| V1 저장 구조 | 운영 커밋 소스에서 IndexedDB `orange-notebook` v1을 확인했다. `recordings`는 녹음 ID 키, 오디오 Blob, 전사 및 평가를 저장한다. `progress`는 카드 키별 복습 일정·단계·earned를 저장한다. 607은 IndexedDB 행 우선이며 없으면 같은 origin의 localStorage `orange-notebook:v1:607`을 사용한다. |
| V2 보호 | V1 키 4,976개 유지, 이전 승인 매핑 0개. 앱의 가져오기는 파일 검증 후 명시 적용이며 V1 원본은 그대로 둔다. V1·V2 보상은 기존 보상과 신규 지급을 구분해 합산한다. |

## 실제 출시 전 검증

- 카탈로그 재생성 검사, 단위·API **18개**, TypeScript 검사, 기본·V2 프로덕션 빌드 통과. 기본 빌드에는 V2 출시 청크가 없다. Vite의 기존 청크 크기 경고는 남아 있다.
- 격리 Chrome 출시 후보 회귀 통과. V1 탐색, V2 Learn/Done·영한 검색·Undo, 학습 4,511장·평가 65장, 학습 전용 카드의 평가·복습·보상 차단을 확인했다. Notebook 화면·폭 조합 65개, 키보드, 대비 12쌍, 녹음 재생 UI를 재검증했다.
- 합성 DB에서 V1 파일 검증 전 적용 차단, 607 우선, 오디오 Blob·V1 보상과 V2 보상 합산, 기존·신규 백업 복원, 반복 no-op, 충돌 롤백을 확인했다. [사용자 가이드](ORANGE_NOTE_V2_USER_GUIDE.md)의 V1 안전 보관본 생성·검증도 격리 Chrome에서 합성 오디오와 진도, 607로 시험했다. 레코드 수와 오디오를 변조한 파일은 거부했다.
- 실제 화면 인수 **디자인 9/9, Preview 9/9**는 Mandy 보고 결과다. 실물 마이크, 실제 OpenAI STT·Gemini 코칭·과금, 모바일 실기기의 상세 검증, Safari·Firefox와 스크린리더는 독립 실행 결과가 없다. 운영 사이트의 사용자 DB는 조회하지 않았다.

## 승인 후 출시 순서

1. Mandy가 검증 커밋, 운영 도메인, 변경 시간과 승인 범위를 확정한다. 실제 AI를 켜려면 전용 키와 접근 코드, 모델 권한·공급자 한도·비용 승인을 별도로 확인하고 보호된 Preview에서 합성 발화로 최소 실호출을 완료한다.
2. 승인된 기존 브라우저 프로필마다 **V1 안전 보관본 다운로드 → 파일 SHA-256 및 레코드 수 검증**을 마친다. 파일과 검증 수치 및 Vercel의 기존 V1 배포 ID를 보관한다. 다른 origin이나 Preview에 실제 백업을 올리지 않는다. [V1 백업 절차](ORANGE_NOTE_V2_USER_GUIDE.md#승인-후-출시-전-v1-안전-백업)
3. 승인된 변경을 main과 Production에 적용할 때 운영 **origin**을 유지한다. Production에만 V2 활성화 플래그와 정확한 origin을 설정하고, AI를 승인한 경우에만 Production 전용 키·이용 코드와 비용 게이트를 설정한다. Preview 설정과 Production 설정은 별도다. Vercel의 Git 연동이 main 병합에 따라 Production 배포를 시작할 수 있으므로 병합과 배포의 순서를 함께 승인한다. [Vercel 환경](https://vercel.com/docs/deployments/environments) · [환경변수 변경 적용](https://vercel.com/docs/environment-variables/managing-environment-variables)
4. 원래 운영 주소의 V2에서 기존 기록 확인과 앱 내 V1 백업 생성·검증을 먼저 수행한다. Mandy가 데이터 이전을 승인한 경우에만 명시적으로 가져온다. 진도, 녹음, 607, V1·V2 보상 소계와 누적을 대조하고 V2 백업을 별도 보관한다. 다대일·분리·후보 매핑에는 자동 이전을 적용하지 않는다.
5. 운영 사이트 접속, 4,511장 Learn/Done 및 검색, 승인 65장, 기존 학습·오렌지, 백업·복원, PC·모바일을 확인한다. 실물 녹음·전사·영어 및 한국어 피드백은 AI 승인 범위에서 별도 기록한다. 운영 검증 결과가 다르면 추가 학습과 가져오기를 중지한다.

## 장애 발생 시 복구

1. V2 학습 및 추가 가져오기를 멈춘다. 충돌 메시지와 확인 가능한 레코드 수를 기록한다. 안전하게 다운로드할 수 있으면 V2 백업을 별도 파일로 저장한다. 브라우저 사이트 데이터, V1 원본 및 V2 DB를 그대로 보존한다.
2. 운영 장애 시 승인된 복구 담당자가 Vercel의 **Instant Rollback**에서 직전 V1 운영 배포와 대상 도메인을 대조해 복귀한다. 이 보고서 작성 시 복귀 기준은 `dpl_Tb5FMtemo8f7kq1EoZDAYPTdwosJ`다. 중간에 새 운영 배포가 생겼다면 즉시 이전 버전과 가용한 롤백 대상을 다시 확인한다. 롤백은 백업 파일을 쓰거나 IndexedDB를 교체하지 않는다. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)
3. 기존 origin과 학습 프로필의 V1 홈에서 진도·녹음 재생·오렌지를 확인한다. V1 기록 부재나 음성·보상 불일치가 있으면 실제 데이터에 덮어쓰기 전에 승인받고, 격리된 프로필에서 보관본을 대조해 복구를 검증한다. V2 백업과 V1 안전 보관본을 구분해서 사용한다.
4. 공급자 비용 또는 키 문제면 해당 전용 키의 비활성화와 비용 확인을 승인받아 진행한다. Vercel 설정 변경은 새 배포에 반영되며, 앞선 배포를 가리키는 롤백이 DB나 공급자 상태까지 되돌리지는 않는다. 원인을 해결하고 재승인한 뒤에만 정상 운영 배포 흐름을 복구한다. [배포 롤백의 환경 설정 동작](https://vercel.com/docs/instant-rollback)

## 운영 배포 결과

| 대상 | 결과 |
| --- | --- |
| 사전 V1 백업 | Chrome 기본 프로필의 운영 origin IndexedDB 데이터 파일 5개를 복제 전후 바이트 대조했다. 격리 Chrome에서 동일 origin의 복제본을 읽기 전용으로 조회해 진도 0건과 녹음 0건을 직접 내보냈다. 기존 프로필의 운영 Local Storage에는 레코드가 없었고 607 보조 기록도 없었다. |
| 무결성 | `orange-notebook-v1-safety-archive-direct-2026-12-10.json`의 원본 origin, 스키마, payload SHA-256, 스토어 수량과 키 유일성 검사 통과. 파일 SHA-256은 `c156dd05833d89854e746000920547013750c13d0c2b2fb4cea1c00216d97fc0`이다. |
| Git 및 Production | `main`을 승인 커밋 `5881eb64ca86be0f42668fb4ae192f4894f52720`으로 fast-forward했다. Vercel Production 배포 `dpl_FBGmjZjBDdBVdSHBPitKE6nwick3`에서 같은 SHA, `main`, Ready 및 기존 도메인 연결을 확인했다. [배포 상세](https://vercel.com/smmhk/orange-notebook/FBGmjZjBDdBVdSHBPitKE6nwick3) |
| 출시 후 확인 | 같은 Chrome 프로필에서 운영 V2 홈, 4,511장, Learn 영어 검색, Done, 승인 퀴즈 65장을 확인했다. Chrome 390px 에뮬레이션에서 홈이 표시됐다. V1 경로와 오렌지 0개·녹음 0건, V2 설정에서 진도 0건·607 없음과 백업 검증 전 가져오기 잠금을 확인했다. |
| 운영 UI 백업 | 운영 V2의 V1 백업 버튼으로 생성한 별도 JSON을 내려받았다. 앱 내부 검증과 파일 SHA-256·수량 재검증이 통과했다. 원본 기록이 비어 있어 실제 가져오기와 복원은 실행하지 않았다. |
| AI와 후속 확인 | Production의 V2 화면 활성화 플래그와 기존 도메인 origin만 등록했다. V2 전용 키·비용 게이트가 없음을 확인했고, 전사·상황·코칭 경로는 공급자 요청 전 503을 반환했다. 실제 AI 호출·실물 마이크·모바일 실기기는 이번 출시 검증 범위 밖이다. |

[운영 V2](https://orange-notebook.vercel.app/?v2=1) · [기존 V1](https://orange-notebook.vercel.app/)
