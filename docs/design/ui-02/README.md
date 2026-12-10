# UI-02 · 디자인 시안 비교

[프로토타입 열기](index.html). 파일 탐색기에서 HTML을 브라우저로 열면 서버 없이 작동한다. 상단 A/B/C를 누르면 같은 화면에서 시안이 바뀐다. 모바일은 Chrome의 기기 도구 모음에서 390px 또는 320px로 확인할 수 있다.

| 시안 | 시각 체계와 학습 흐름 | Home 화면 |
| --- | --- | --- |
| A · Orange Editorial | 크림 지면, 인쇄 주황, Georgia. Home은 큰 제목과 오늘의 표현을 두 열로 배치한다. Learn과 Speak는 목록 또는 상황을 왼쪽에, 현재 작업을 오른쪽에 배치한다. | [데스크톱](evidence/a-1440.png) · [모바일](evidence/a-390.png) |
| B · My English Notebook | 종이색, 짙은 녹색 잉크, Cambria. 데스크톱은 왼쪽 탐색 인덱스와 줄 노트를 쓴다. Learn은 낱말 색인 옆에 현재 표현을 펼치고 모바일은 표현을 먼저 보여 준다. | [데스크톱](evidence/b-1440.png) · [모바일](evidence/b-390.png) |
| C · Orange Daily Ritual | 남색 바탕, 살구색 무대, Segoe UI. Home에서 오늘의 학습을 시작하고, 아래에서 익히기→말하기→피드백 순서를 확인한다. 각 연습 화면은 중앙의 한 작업에 집중한다. | [데스크톱](evidence/c-1440.png) · [모바일](evidence/c-390.png) |

## 스킬 및 검증

- Impeccable 원문에서 새 화면 구성과 마감 기준을 적용했다. UI-01의 모바일 탐색, 학습 시작, 말하기 위계 문제만 이어받았다. CLI의 맥락 로딩을 호출했고 출력이 잘려 정상 완료 여부는 확인하지 못했다.
- UI/UX Pro Max 원문을 사용해 시안별 레이아웃, 색상, 타이포그래피를 설계했다. Python Launcher가 설치된 Python을 찾지 못해 검색 CLI는 실행하지 않았다.
- Web Design Guidelines의 로컬 배포 원문으로 의미 구조, 링크와 버튼, 폼 레이블, 키보드 포커스, 상태 안내, 긴 입력과 터치 높이를 검토했다. Superpowers의 brainstorming은 브리프와 선택 시점이 확정되어 있는지 확인하는 데만 참고했다.
- Node.js와 격리된 Chrome으로 1440·390·320px의 36개 화면 조합을 점검했다. 가로 넘침 없이 학습 탐색 및 작업 컨트롤 높이가 44 CSS px 이상이었다. 세 시안에서 키보드 이동, 학습 완료 토글, 말하기 방식 선택, 모의 녹음, 빈 입력과 녹음 중 제출 차단, 영어 피드백 및 한국어 설명 열기·닫기를 통과했다. 긴 입력과 HTML처럼 보이는 입력도 확인했다.
- 대표 텍스트와 배경 8쌍의 명암비는 4.87:1 이상이었다. 첫 검토에서 A의 주황 배경 보조 텍스트가 4.20:1이어서 배경을 조정했다. 데스크톱 캡처에서 A의 그래픽과 인용문 겹침 및 B의 브랜드와 탐색 경계 겹침도 수정했다.
- 테스트 중 외부 HTTP 요청, localStorage 및 sessionStorage 기록, JavaScript 예외는 관찰되지 않았다. 실기기, Safari, 화면 읽기 프로그램, 전체 접근성 적합성은 미검증이다.

기준선은 e6bb7e4534959ba8aa0e00e2195ac2facf73b207이다. 프로토타입은 합성 표현 3개와 모의 응답으로 동작하며 새로고침하면 세션이 초기화된다. Home, Learn, Speak, AI Feedback이 이번 비교 범위다. 실제 마이크, AI, 서비스 소스, 학습 데이터, IndexedDB 및 보상과 연결하지 않았다. Mandy의 선택이 서비스 디자인 적용에 선행한다.

검증 스크립트는 Windows에서 Node.js로 실행한다. Chrome의 위치가 다르면 환경 변수 ORANGE_TEST_CHROME으로 실행 파일을 지정한다.

```powershell
node .baseline-main/docs/design/ui-02/verify.mjs
```
