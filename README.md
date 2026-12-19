<p align="center">
  <img src="extension/assets/store-icon-128.png" width="88" height="88" alt="">
</p>

<h1 align="center">갈수있談 (갈수있담)</h1>

<p align="center">
  <strong>시각장애인이 공연을 예매하기 전에 필요한 관람 조건을 직접 확인할 수 있도록,<br>
  NOL 공연 페이지의 글과 이미지 속 안내를 한곳에 모아 주는 Chrome 확장 프로그램입니다.</strong>
</p>

<p align="center">
  <strong><a href="https://naver.me/FDcPTaEM">배포 파일 다운로드</a> &nbsp;·&nbsp; <a href="https://youtu.be/8OFs43ZUOJ4">서비스 소개 영상</a> &nbsp;·&nbsp; <a href="docs/테크포임팩트_많이다른대학생들_갈수있담.pdf">발표자료 원본</a></strong><br>
  <a href="#기술-스택">기술 스택</a> &nbsp;·&nbsp; <a href="#프로젝트-구조">프로젝트 구조</a> &nbsp;·&nbsp; <a href="#예시-화면">예시 화면</a> &nbsp;·&nbsp; <a href="http://127.0.0.1:8799/">로컬 데모</a> &nbsp;·&nbsp; <a href="#설치-및-실행-방법">설치와 실행</a> &nbsp;·&nbsp; <a href="docs/testing.md">개발 및 검증 가이드</a>
</p>

## 프로젝트 개요

### 문제 상황

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

시각장애인 관람객이 문화예술 콘텐츠를 관람하려고 할 때, 정보를 찾는 단계에서부터 벽을 마주합니다.

1. 접근성 정보를 확인하는 곳과 예매하는 곳이 달라 사이트 이동 필요
2. 사이트마다 안내 위치와 표현이 달라 페이지 전체를 훑어야 함
3. 대체 텍스트가 없는 이미지 속 정보 확인 어려움

이러한 장벽으로 시각장애인 관람객은 **접근성 지원이 없는 건지, 내가 못 찾는 건지** 스스로 판단하기가 어렵습니다.<br>
이로 인해 결국 공연 예매를 포기하기도 합니다.

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

### 서비스 목표

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

> **갈수있담**은 **공연정보 페이지 옆에서 바로 확인하는 접근성 정보 정리 요약 사이드패널**입니다.

갈수있담은 접근성 정보를 찾는 과정에서

1. 필요한 정보를 확인하지 못하는 상황
2. 정보 확인에 오랜 시간이 걸리는 상황

을 해결하고자 합니다.

이를 위해, 다음 세 가지 가치를 지향합니다.

<table>
  <tr>
    <th scope="row" align="left">독립적으로 정보 탐색</th>
    <td>타인의 도움 없이 스스로 탐색을 마친다</td>
  </tr>
  <tr>
    <th scope="row" align="left">효율적으로 정보 확인</th>
    <td>정보를 한 곳에서 빠르게 이해한다</td>
  </tr>
  <tr>
    <th scope="row" align="left">정확하게 정보 전달</th>
    <td>오류 없이 검증 가능한 정보를 전달받는다</td>
  </tr>
</table>

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

### 기대 효과

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

1. 필요 정보 탐색 시간 단축
2. 혼자 훑어볼 때 놓친 정보까지 확인 가능

> **갈수있담**은 모든 관람 장벽을 한 번에 없애기보다, '갈 수 있는 공연일까'를 판단하는 정보 탐색 단계부터 개선하여 문화예술 관람에서의 배리어컨셔스를 지향합니다.

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

<a name="예시-화면"></a>

## 주요 기능

### 1. 공연 페이지에서 실행 & 개인 맞춤 설정


- 단축키(사용자 설정 가능)로 확장 프로그램 실행
- 스크린리더 기능으로 확장 프로그램 사용 가능
- 자신에게 필요한 접근성 정보 항목 선택
- 선택한 접근성 정보 항목의 우선 순위 설정

<p align="center">
  <a href="docs/images/preferences.jpg"><img src="docs/images/preferences.jpg" width="42%" alt="맞춤 설정에서 필요한 접근성 항목을 검색하고 선택하는 화면"></a>
  <a href="docs/images/priorities.jpg"><img src="docs/images/priorities.jpg" width="42%" alt="안내 보행 지원을 1순위로 지정하고 위아래 버튼으로 순서를 조절하는 화면"></a>
</p>

### 2. 정보 수집·분석


- 공연 상세 페이지의 글과 이미지 정보를 자동으로 수집·분석
- 선택한 접근성 정보 항목의 순서대로 요약된 정보 제공
- 공연 상세정보(시놉시스, 출연진 등), 이미지 속 텍스트 원문도 확인 가능

<p align="center">
  <a href="docs/images/accessibility.jpg"><img src="docs/images/accessibility.jpg" width="32%" alt="접근성 정보 탭에서 안내 보행 지원과 음성해설 등 확인된 항목을 탐색하는 화면"></a>
  <a href="docs/images/performance.jpg"><img src="docs/images/performance.jpg" width="32%" alt="공연 상세정보 탭에서 가격, 관람 연령, 오시는 길 등 항목을 선택하는 화면"></a>
  <a href="docs/images/image-text.jpg"><img src="docs/images/image-text.jpg" width="32%" alt="이미지 속 텍스트 탭에서 공연 안내 이미지의 제목과 기간, 장소를 읽는 화면"></a>
</p>

### 3. 필요 시 원문 확인


- '원문 보기/듣기' 버튼을 눌러 원문으로 이동
- 원문 근거가 강조되고, 스크린리더로 청취 가능

<p align="center">
  <a href="docs/images/source-highlight.jpg"><img src="docs/images/source-highlight.jpg" width="100%" alt="오른쪽 패널에서 음성해설의 원문 보기·듣기를 선택하자 왼쪽 NOL 공지의 해당 문장이 강조된 화면"></a>
</p>

### 4. 고대비, 글자 크기 조절 모드


- 고대비 on/off 가능
- 글자 크기 맞춤 조절 가능

<p align="center">
  <a href="docs/images/high-contrast.png"><img src="docs/images/high-contrast.png" width="78%" alt="NOL 공연 페이지 옆에서 고대비를 켜고 글자 크기를 150%로 확대한 화면"></a>
</p>

## 기술 스택

| 구분 | 사용 기술 | 역할 |
| --- | --- | --- |
| **Frontend** | JavaScript · HTML · CSS · Chrome Extensions Manifest V3 · Side Panel API | 공연 페이지의 안내를 수집하고, 키보드와 스크린리더로 탐색할 수 있는 사이드패널을 표시합니다. |
| **Backend** | Node.js · TypeScript · Fastify · Zod | 이미지 인식과 요약 요청을 처리하고, 요청 형식과 분석 결과를 검증합니다. |
| **Database** | SQLite · 브라우저 localStorage | 공용 서버는 SQLite로 외부 API 호출량을 관리하고, 브라우저는 사용자가 선택한 항목과 우선순위를 저장합니다. |
| **AI** | NAVER CLOVA OCR · OpenAI API | 이미지에서 글자를 읽고, 공연 안내를 항목별로 요약한 뒤 원문 근거와 누락 여부를 검토합니다. |
| **Infra** | Render · Fastify Rate Limit | 공용 분석 서버를 운영하고 요청 빈도를 제한합니다. |
| **Test** | Node.js Test Runner · Vitest · Playwright | 확장 프로그램과 서버의 동작, 브라우저 화면과 키보드 탐색을 검사합니다. |

## 프로젝트 구조

공연 페이지에서 수집한 글은 요약 단계로 바로 전달합니다. 안내 이미지는 먼저 글자를 추출한 뒤 본문과 함께 분석합니다. 사이드패널에서는 요약과 근거 문구를 함께 확인할 수 있습니다.

```mermaid
flowchart TD
    A["NOL 공연 상세페이지"] --> B["Chrome 확장 프로그램"]
    B -->|안내 글| C["분석 서버에서 본문과 인식 결과 정리"]
    B -->|안내 이미지| D["분석 서버에서 이미지 전처리"]
    D --> E["NAVER CLOVA OCR"]
    E -->|인식한 텍스트| C
    C --> F["OpenAI API로 요약 생성 및 근거 검토"]
    F --> G["서버에서 원문 근거 검증"]
    G --> H["사이드패널에서 요약과 원문 확인"]
```

<details>
<summary><strong>저장소 폴더와 주요 파일 보기</strong></summary>

```text
galsuitdam/
├── extension/                  Chrome 확장 프로그램
│   ├── manifest.json           실행 조건, 권한, 단축키
│   ├── worker.js               사이드패널 열기와 닫기
│   ├── collector.js            공연 페이지의 글과 이미지 수집
│   ├── panel.js                정보 분석 요청과 결과 표시
│   ├── preferences.js          맞춤 항목과 우선순위 관리
│   ├── assets/                 로고와 접근성 픽토그램
│   └── test/                   확장 프로그램 테스트
├── server/                     분석 서버
│   ├── src/
│   │   ├── ocr/                이미지 전처리와 글자 인식
│   │   ├── summary/            요약 생성과 근거 검증
│   │   └── durable-quota.ts    외부 API 호출량 관리
│   ├── prompts/                요약·검토·보완 지침
│   ├── bench/cases/            가상 공연 평가 사례
│   └── test/                   서버 테스트
├── docs/                       발표자료, 예시 화면, 검증 가이드
└── THIRD_PARTY_NOTICES.md      외부 리소스 출처와 라이선스
```

</details>

## 설치 및 실행 방법

**[네이버 MYBOX에서 갈수있담 다운로드 (ZIP)](https://naver.me/FDcPTaEM)**

PC 또는 Mac의 **Chrome 142 이상**에서 사용할 수 있습니다. 배포본은 공용 분석 서버에 연결되므로 인터넷 연결이 필요합니다. 서버를 따로 설치하거나 API 키를 입력할 필요는 없습니다.

### 1. 배포 파일 다운로드 및 압축 해제

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

1. 위 링크에서 `galsuitdam-1.0.zip`을 다운로드합니다.
2. 계속 사용할 폴더에 압축을 풉니다. 예를 들어 문서 폴더 안에 `galsuitdam` 폴더를 만들어 사용할 수 있습니다.
3. 압축을 푼 폴더를 열어 `manifest.json`과 `panel.html`이 보이는지 확인합니다.

### 2. Chrome에 확장 프로그램 추가

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

1. Chrome 주소창에 `chrome://extensions/`를 입력하고 Enter를 누릅니다.
2. **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램을 로드합니다**를 누릅니다.
4. 앞에서 `manifest.json`을 확인한 **폴더**를 선택합니다. ZIP 파일이나 `manifest.json` 파일 자체를 선택하면 설치되지 않습니다.
5. 확장 프로그램 목록에서 **갈수있談**이 켜져 있는지 확인합니다. 배포 파일명은 `1.0`이며 Chrome에는 확장 프로그램 버전 `0.7.23`이 표시됩니다.

> 이 방식은 개발자 모드에서 배포본을 직접 불러옵니다. 설치 후에도 압축을 푼 폴더를 이동하거나 삭제하지 마세요.

### 3. 공연 페이지에서 실행

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

1. NOL에서 확인하고 싶은 공연의 **상세페이지**를 엽니다. 설치 전에 열어 둔 페이지라면 새로고침합니다.
2. Chrome 툴바의 **확장 프로그램** 메뉴에서 **갈수있談**을 선택합니다. Windows에서는 기본 단축키 `Ctrl + Shift + Y`로도 열 수 있습니다.
3. 처음 실행할 때 필요한 접근성 항목을 고르고 우선순위를 정한 뒤 **선택 완료**를 누릅니다.
4. 분석이 끝나면 **접근성 정보**, **공연 상세정보**, **이미지 속 텍스트** 탭에서 결과를 확인합니다. `Tab`으로 이동하고, 탭과 필터에서는 좌우 방향키로 항목을 고른 뒤 Enter 또는 스페이스로 선택합니다.

단축키를 확인하거나 바꾸려면 Chrome 주소창에 `chrome://extensions/shortcuts`를 입력하세요.

> **데이터 처리 안내** · 실제 분석 시 공연 페이지 주소와 안내 자료가 분석 서버에 전달됩니다. 이미지 인식에는 NAVER CLOVA OCR을, 안내 글과 인식된 텍스트의 요약에는 OpenAI API를 사용합니다. 예매 전에는 회차와 신청 조건을 원문에서도 확인해 주세요.

소스코드로 직접 실행하거나 테스트하려면 [개발 및 검증 가이드](docs/testing.md)를 참고하세요.

## 함께 만든 사람들

### 많이다른 대학생들

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

| 이름 | 역할 |
| :---: | :--- |
| 김예지 | 기획/디자인 |
| 신승주 | 프론트엔드/백엔드 개발 |
| 이시흥 | 기획/디자인 |
| 이지민 | 프론트엔드/백엔드 개발 |
| 이해창 | 프론트엔드/백엔드 개발 |

### Fellow

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

- 조금다른 주식회사 이충현 대표님

### Mentor

<img src="docs/images/divider.svg" width="100%" height="1" alt="">

- 카카오 이재욱 멘토님 (카카오모빌리티 택시개발팀 / 백엔드 개발자)
- 카카오 염수연 멘토님 (카카오 AI서비스디자인팀 / 프로덕트 디자이너)

## 저작권 및 라이선스

접근성 픽토그램은 한국장애인문화예술원의 [문화시설 접근성 픽토그램 그래픽 심볼 가이드](https://kdac.or.kr/board/read?boardManagementNo=23&boardNo=4312)에서 가져왔습니다.<br>
외부 리소스 출처와 패키지별 라이선스는 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)에 정리했습니다.
