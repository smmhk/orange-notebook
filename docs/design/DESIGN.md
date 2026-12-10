---
name: My English Notebook
description: Orange Note V2의 개인 영어 노트
colors:
  paper: "#F7F4E8"
  sheet: "#FFFCF0"
  ink: "#18372B"
  muted: "#4A5847"
  primary: "#245643"
  on-primary: "#FFFDF4"
  index: "#E6EBDD"
  selected: "#E4EAD9"
  divider: "#9AA893"
  ruled-line: "#DCE3D3"
  margin-line: "#B4634D"
  paper-edge: "#DEDFD1"
  orange: "#BA512D"
  focus: "#0069B5"
  control-border: "#62745E"
  error: "#8D321E"
typography:
  display:
    fontFamily: "Cambria, Georgia, Batang, serif"
    fontSize: "clamp(2.6rem, 6vw, 5.3rem)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "-0.035em"
  expression:
    fontFamily: "Cambria, Georgia, serif"
    fontSize: "clamp(2rem, 4.9vw, 4.7rem)"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Segoe UI, Malgun Gothic, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
rounded:
  control: "2px"
spacing:
  inline-gap: "8px"
  field-gap: "12px"
  mobile-gutter: "16px"
  section-gap: "24px"
  rule-interval: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
    padding: "9px 17px"
    height: "48px"
  notebook-nav:
    backgroundColor: "{colors.index}"
    textColor: "{colors.ink}"
    width: "252px"
---

## Overview

My English Notebook은 매일 영어를 말하고 기록하는 Mandy의 개인 노트다. 영어 표현을 먼저 읽고 한국어 뜻과 사용 상황을 곁에 둔다. 기존 Orange Note 이름과 오렌지 표식을 유지하고, 탐색은 종이 색인처럼 구성한다. 홈에서는 오늘 이어갈 학습을 먼저 보여 준다.

시각 기준은 [UI-02 B 프로토타입](ui-02/index.html#b/home)이다. [데스크톱](ui-02/evidence/b-1440.png)과 [모바일](ui-02/evidence/b-390.png) 캡처는 승인된 시안의 근거다. 현재 제품 기능 기준은 feature/orange-note-v2의 e6bb7e4534959ba8aa0e00e2195ac2facf73b207이다.

2026-12-10 Mandy의 디자인 사용자 인수 테스트가 **9/9 PASS**로 완료됐다. 승인 대상은 `d688cb7f859ad04fc4d95ac94743219219e21890`의 **B. My English Notebook**이며 추가 수정 요청은 없었다. [디자인 리뉴얼 완료 기록](UI_RENEWAL_COMPLETION.md)

## Colors

- 종이색은 화면 바탕, 밝은 종이는 현재 읽거나 쓰는 영역, 옅은 녹색은 왼쪽 인덱스와 선택 상태에 쓴다.
- 짙은 잉크는 영한 본문, muted는 설명과 출처, primary는 주요 동작과 활성 표시다. divider·ruled-line은 분리 및 지면 장식용이다.
- 주황은 브랜드 표식과 오렌지 보상에 쓴다. 보상 숫자와 사유는 짙은 잉크로 읽히게 한다. 오류는 error 색과 텍스트로 표시한다.
- control-border·error는 UI-03에서 추가한 기능 토큰이다. 입력 테두리와 오류를 충분히 구분하기 위해 사용한다. 기존 B 바탕과 강조색은 그대로 사용한다.

## Typography

- 홈 제목은 display, 독립 영어 문장은 expression을 적용한다. 한글 표시 제목은 바탕 계열 폴백을 명시하고 실제 운영체제별 결과를 UI-04에서 확인한다.
- 목록 제목은 1.125rem 이상, 본문과 한국어 뜻은 1rem 이상으로 둔다. 한국어 뜻의 행 높이는 1.55 이상, 영어 문장은 독립 행에 두고 영문 구간은 lang="en"으로 표시한다. 영어와 한국어 뜻에 같은 시각적 굵기를 강요하지 않는다.
- 메타데이터는 0.875rem부터 사용한다. 통계 수치·시간은 tabular-nums를 적용하고 긴 표현·출처·사용자 입력은 전체 내용을 줄바꿈한다.

## Layout

- 721px 이상에서 252px 색인과 유동 본문을 사용한다. 본문은 최대 1160px, 좌우 여백은 clamp(26px, 5vw, 70px)이다. Learn은 지면과 우측 표현 색인, Speak와 Feedback은 좌측 상황·응답과 우측 작업 지면을 사용한다.
- 720px 이하는 상단 브랜드와 네 개 학습 메뉴 아래 한 열 본문을 사용한다. 좌우 여백 16px, 주요 섹션 간격 24px를 기준으로 한다. 보조 열을 배치할 공간이 부족한 721–1023px 구간은 사이드바를 유지하고 본문만 한 열로 전환한다.
- 모바일에서는 읽고 답하는 순서에 맞춰 구성한다. Learn은 현재 표현이 먼저, Speak는 상황이 먼저, Feedback은 평가 내용이 먼저다. 모바일 표시 순서와 키보드·읽기 순서를 맞춘다.
- 노트 지면 내 여백은 clamp(19px, 4.5vw, 48px), 줄 간격은 32px, 홈 지면 세로 여백은 clamp(30px, 7vw, 90px)다. 작은 화면에서 동작 그룹은 줄을 바꾸고 긴 텍스트는 넘치지 않게 한다.

## Elevation & Depth

줄 노트의 종이 단면에만 B 시안의 5px 6px 오프셋을 사용한다. 인덱스와 목록 행, 평가 구획은 선과 바탕색으로 나눈다. 독립 문장·전사·기록 작성에 지면을 쓰고 설정 목록과 통계는 평평한 구획으로 구성한다.

## Shapes

입력과 버튼은 2px 모서리, 종이와 인덱스는 각진 모서리를 쓴다. 노트 왼쪽은 4px 이중 여백선이다. 오렌지 표식의 원형은 브랜드와 지급 기록에만 의미 있게 사용한다. 종이의 반복 줄은 연한 장식이며 기능 상태는 레이블과 선으로 표시한다.

## Components

- 현재 페이지는 잉크색 인덱스와 왼쪽 표시선, 상태 문구 및 접근성 속성으로 표시한다. 주요 버튼은 한 구획에 하나를 기준으로 한다.
- 조작 요소의 높이·너비는 최소 44 CSS px, 주요 버튼 높이는 48px이다. 키보드 포커스는 3px 파란 윤곽과 4px 오프셋으로 표시한다.
- 평가와 보상에는 텍스트를 붙인다. 한글 설명은 펼칠 수 있게 하고, 진행과 오류는 현재 작업 가까이에 둔다.
- 상태, 화면별 적용, UI-04 검증은 [UI-03 디자인 시스템](UI-03_DESIGN_SYSTEM.md)에 정의한다.

## Do's and Don'ts

영어 표현, 한국어 뜻, 사용 맥락, 원문 출처 순으로 읽을 수 있게 한다. 기존 탐색과 상태가 가리키는 실제 학습 대상을 보존한다. 유리 효과, 반복 카드 격자, 배경 그라데이션, 장식 목적의 움직임은 피한다. 줄 노트 패턴은 승인된 B 지면에 사용한다.
