# UI-04 · My English Notebook 구현 보고서

기준선은 feature/orange-note-v2의 `e6bb7e4534959ba8aa0e00e2195ac2facf73b207`이다. [승인된 디자인 토큰](DESIGN.md)과 [전체 화면 명세](UI-03_DESIGN_SYSTEM.md)를 적용했다.

## 반영 범위

- 홈, Learn, Done, Speak/Quiz, AI 피드백, 복습, 학습 통계, 오렌지 보상, 실생활 기록, 녹음 이력, 설정, 백업·복원에 B의 색인, 녹색 잉크 및 줄 노트 스타일을 적용했다. 화면 폭에 따라 지면과 표현 색인을 나란히 배치하거나 읽는 순서대로 쌓는다.
- 현재 카드, 상황, 확인한 전사, 평가를 구분하고 키보드 초점을 다음 화면과 새 피드백으로 이동시킨다. 로딩과 결과는 작업 가까이에 표시한다. 녹음과 실생활 기록 삭제에는 취소할 수 있는 인라인 확인을 추가했다.
- V2 스타일을 전용 번들로 분리했다. 영어 데이터 파일과 기존 복습·보상·백업·파일 검증·API·IndexedDB 모듈은 변경 대상에서 제외했다.

## 화면 캡처

격리된 Chrome에서 기준선과 구현본의 데스크톱 1440px 및 모바일 390px을 촬영했다. 캡처의 일정·기록·답변·녹음은 테스트용으로 주입했다. 12개 화면 범위 중 Speak/Quiz는 진입 목록과 세션을 별도 촬영했다.

| 화면 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 홈 | [데스크톱](ui-04/before/home-1440.png) · [모바일](ui-04/before/home-390.png) | [데스크톱](ui-04/after/home-1440.png) · [모바일](ui-04/after/home-390.png) |
| Learn | [데스크톱](ui-04/before/learn-1440.png) · [모바일](ui-04/before/learn-390.png) | [데스크톱](ui-04/after/learn-1440.png) · [모바일](ui-04/after/learn-390.png) |
| Done | [데스크톱](ui-04/before/done-1440.png) · [모바일](ui-04/before/done-390.png) | [데스크톱](ui-04/after/done-1440.png) · [모바일](ui-04/after/done-390.png) |
| 말하기 | [데스크톱](ui-04/before/speak-1440.png) · [모바일](ui-04/before/speak-390.png) | [데스크톱](ui-04/after/speak-1440.png) · [모바일](ui-04/after/speak-390.png) |
| 퀴즈 | [데스크톱](ui-04/before/quiz-1440.png) · [모바일](ui-04/before/quiz-390.png) | [데스크톱](ui-04/after/quiz-1440.png) · [모바일](ui-04/after/quiz-390.png) |
| AI 피드백 | [데스크톱](ui-04/before/feedback-1440.png) · [모바일](ui-04/before/feedback-390.png) | [데스크톱](ui-04/after/feedback-1440.png) · [모바일](ui-04/after/feedback-390.png) |
| 복습 | [데스크톱](ui-04/before/review-1440.png) · [모바일](ui-04/before/review-390.png) | [데스크톱](ui-04/after/review-1440.png) · [모바일](ui-04/after/review-390.png) |
| 학습 통계 | [데스크톱](ui-04/before/progress-1440.png) · [모바일](ui-04/before/progress-390.png) | [데스크톱](ui-04/after/progress-1440.png) · [모바일](ui-04/after/progress-390.png) |
| 오렌지 보상 | [데스크톱](ui-04/before/rewards-1440.png) · [모바일](ui-04/before/rewards-390.png) | [데스크톱](ui-04/after/rewards-1440.png) · [모바일](ui-04/after/rewards-390.png) |
| 실생활 기록 | [데스크톱](ui-04/before/real-life-1440.png) · [모바일](ui-04/before/real-life-390.png) | [데스크톱](ui-04/after/real-life-1440.png) · [모바일](ui-04/after/real-life-390.png) |
| 녹음 이력 | [데스크톱](ui-04/before/recordings-1440.png) · [모바일](ui-04/before/recordings-390.png) | [데스크톱](ui-04/after/recordings-1440.png) · [모바일](ui-04/after/recordings-390.png) |
| 설정 | [데스크톱](ui-04/before/settings-1440.png) · [모바일](ui-04/before/settings-390.png) | [데스크톱](ui-04/after/settings-1440.png) · [모바일](ui-04/after/settings-390.png) |
| 백업·복원 | [데스크톱](ui-04/before/backup-1440.png) · [모바일](ui-04/before/backup-390.png) | [데스크톱](ui-04/after/backup-1440.png) · [모바일](ui-04/after/backup-390.png) |

## 적용한 스킬

- Impeccable의 context를 실행하고 승인된 프로토타입과 색인·지면·타이포그래피를 대조했다. craft-floor를 적용해 폭, 대비, 포커스와 상태 화면을 확인했다.
- UI/UX Pro Max 검색을 지정된 Python 3.13.17에서 실행해 터치 영역과 키보드 포커스 기준을 반영했다. Web Design Guidelines는 로컬 원문을 읽고 동일 기준을 테스트에 연결했다.
- Superpowers의 executing-plans, test-driven-development, verification-before-completion 지침을 읽고 승인된 명세, 기준선 실패 재현, 실제 최종 결과를 근거로 검증했다. Ponytail은 설치 원문을 읽어 기존 셸과 데이터 기능 재사용에 적용했다. 등록된 별도 Ponytail 호출은 확인되지 않았다.

## Mandy 로컬 미리보기

저장소 루트의 PowerShell에서 실행한다. 의존성이 없는 새 체크아웃에서는 먼저 `npm ci`를 실행한다.

```powershell
$env:VITE_ORANGE_V2_RC = '1'
npm run build
npm run preview -- --host 127.0.0.1
```

새 브라우저 프로필에서 [V2 미리보기](http://127.0.0.1:4173/?v2=1)를 연다. [같은 포트의 루트](http://127.0.0.1:4173/)에서 V1을 확인할 수 있다. 서버에 실제 AI 설정이 없으면 로컬에서 평가 API의 오류 흐름이 표시된다. 운영 데이터가 없는 새 브라우저 프로필을 사용한다.


## 사용자 인수 결과

2026-12-10 Mandy의 디자인 사용자 인수 테스트가 **9/9 PASS**로 완료됐다. 승인 대상은 `d688cb7f859ad04fc4d95ac94743219219e21890`의 **B. My English Notebook**이며 추가 수정 요청은 없었다. 아래 자동 검증은 UI-04 실행 기록이다. [디자인 리뉴얼 완료 기록](UI_RENEWAL_COMPLETION.md)

## 실제 검증 결과

| 검사 | 결과 |
| --- | --- |
| TypeScript 및 프로덕션 빌드 | `tsc --noEmit`, 기본 빌드, V2 출시 후보 빌드 통과. 기본 빌드에 V2 출시 청크가 없고 출시 후보에는 포함됐다. Vite의 기존 500kB 초과 청크 경고는 남아 있다. |
| 기존 단위·API 테스트 | `learning.test.cjs`와 `coaching-api.test.mjs` 총 16개 통과. 승인 카드 제한, 말하기·단계 복습, 중복·힌트·불확실 처리 및 API 검증을 재실행했다. |
| 기존 출시 후보 브라우저 테스트 | V1 4,976장 탐색, V2 승인 퀴즈 65장, Learn/Done, 단계별 V1 가져오기, 607·오디오 Blob 보존, V1/V2 합산, 재가져오기 no-op, 충돌 롤백, 승인 API 제한 및 미승인 fixture 차단 통과. |
| 새 Notebook 브라우저 테스트 | 320·390·768·1024·1440px에서 65개 화면·폭 조합 통과. 가로 넘침, 화면 H1, 표시된 조작 요소의 높이 44px, 건너뛰기와 키보드 초점을 확인했다. 색 대비 12쌍, 검색 복구, 녹음 재생, 삭제 취소·확인 및 불확실 모의 피드백도 통과했다. |
| 변경 범위 | 기준 커밋에서 V2 표시 계층, 회귀 테스트와 디자인 문서만 변경됐음을 diff로 확인했다. 영어 원문·한국어 뜻·카탈로그, 복습·보상 도메인, 백업·IndexedDB, API 모듈에는 변경이 없다. |

브라우저 확인은 격리된 데스크톱 Chrome과 모바일 에뮬레이션에서 수행했다. 실제 마이크, 실제 AI 공급자 호출, Safari/Firefox, 실기기, 보조기기와 브라우저 확대의 별도 검증은 남아 있다. 실제 사용자 데이터 이전 및 운영 배포는 실행하지 않았다.
