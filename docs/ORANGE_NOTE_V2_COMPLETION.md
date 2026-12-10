# Orange Note V2 · 개발 완료 및 운영 인계

Orange Note V2의 구현과 운영 인계 준비가 완료됐다. Mandy의 디자인 인수 **9/9 PASS**와 Vercel Preview 인수 **9/9 PASS**를 기록했다. 승인된 V2를 기존 운영 주소에 출시했다. [My English Notebook 열기](https://orange-notebook.vercel.app/?v2=1)

| 항목 | 상태 |
| --- | --- |
| 개인 학습 서비스 | My English Notebook 디자인, 학습 4,511장, 승인 자동 채점 65장, 학습 전용 4,446장 |
| 개발과 데이터 | ONV2-01~09C 개발 및 격리 검증 기록, UI-00~06 디자인 인수 기록 유지. V1 원본과 녹음·오렌지·607 보존 경계, 승인된 이전 매핑 0개 유지. |
| ONV2-09D | Preview 사용자 인수 완료. Mandy 결정에 따라 모의 AI 검증으로 이번 범위 완료. 실제 공급자 호출, 과금 및 실물 마이크는 미검증. |
| ONV2-09E | 운영 V1 사전 백업 검증 후 `main`과 Vercel Production 반영 완료. 기존 주소에서 V2 학습 기능과 V1 원본 상태를 검증했다. |

검증 기준은 `6a317b742bf987e6b8ada333dc01f8f2423c025c`이다. 단위·API 18개, TypeScript·기본/V2 빌드, 격리 Chrome 출시 회귀와 화면·폭 조합 65개, 합성 DB 백업·복원 및 V1 안전 보관본 검증을 재실행했다.

2026-12-10 Production 배포 `dpl_FBGmjZjBDdBVdSHBPitKE6nwick3`은 승인 커밋 `5881eb64ca86be0f42668fb4ae192f4894f52720`에서 Ready를 확인했다. Mandy의 Chrome 프로필에서 운영 V1 진도 0건, 녹음 0건, 607 보조 기록 없음의 사전 백업 SHA-256과 수량 검증을 통과했다. 출시 후 같은 프로필에서 V1 수량과 오렌지 0개, V2 학습 4,511장·승인 65장, Learn/Done·검색, V1 백업 다운로드·검증을 확인했다. 운영 V2는 AI 비활성 상태다. 실제 AI 활성화 전에는 전용 계정의 한도·비용 승인과 최소 실호출이 필요하다. [Production 배포 상세](https://vercel.com/smmhk/orange-notebook/FBGmjZjBDdBVdSHBPitKE6nwick3) 운영 뒤에는 Mandy의 학습 흐름과 백업·복구를 우선한다. 유지보수 항목은 STT 모델 종료 전 전사 호환 확인, 공급자 비용·한도 확인, 실제 기기·브라우저·보조기기에서 발견되는 문제 대응이다.

- [디자인 완료 기록](design/UI_RENEWAL_COMPLETION.md) · [카탈로그 통합](ONV2-09C_CATALOG_INTEGRATION_REPORT.md)
- [Preview 및 AI 검증](ONV2-09D_PREVIEW_VALIDATION_REPORT.md) · [운영 출시·복구](ONV2-09E_RELEASE_REPORT.md) · [Mandy 사용자 가이드](ORANGE_NOTE_V2_USER_GUIDE.md)
