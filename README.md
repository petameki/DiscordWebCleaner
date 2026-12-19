<div align="center">

<img src="icons/icon-128.png" width="76" height="76" alt="Discord Web Cleaner 아이콘">

# Discord Web Cleaner

**토큰 입력 없이, Discord 서버 채널의 내 메시지를 미리 보고 백업·삭제하는 Chrome / Edge 확장 프로그램**

<p>
  <a href="https://github.com/petameki/DiscordWebCleaner/releases/latest"><img src="https://img.shields.io/github/v/release/petameki/DiscordWebCleaner?style=flat-square&color=6555e6" alt="Latest Release"></a>
  <a href="https://github.com/petameki/DiscordWebCleaner/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/petameki/DiscordWebCleaner/test.yml?branch=main&style=flat-square&label=tests" alt="Tests"></a>
  <img src="https://img.shields.io/badge/Chrome%20%7C%20Edge-Manifest%20V3-4c8bf5?style=flat-square" alt="Chrome and Edge Manifest V3">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-555?style=flat-square" alt="MIT License"></a>
</p>

<p>
  <strong>한국어</strong> · <a href="./README.en.md">English</a> · <a href="https://github.com/petameki/DiscordWebCleaner/releases/latest">최신 버전 다운로드</a> · <a href="./사용법.txt">상세 사용법</a>
</p>

</div>

<br>

| 조회 및 선택 | 삭제 확인 | 진행률 및 중지 |
| :---: | :---: | :---: |
| <img src="docs/screenshot-results.png" width="270" alt="조회 결과 및 선택 화면"> | <img src="docs/screenshot-confirm.png" width="270" alt="삭제 확인창 화면"> | <img src="docs/screenshot-progress.png" width="270" alt="삭제 진행 및 중지 화면"> |

<p align="center"><sub>더미 데이터를 적용한 실제 확장 프로그램 화면입니다.</sub></p>

## 주요 기능

- **토큰 입력 없음** — 로그인된 `discord.com` 웹 세션 안에서만 동작하며 외부 서버로 데이터를 보내지 않습니다.
- **미리보기 및 필터링** — 현재 채널의 내 메시지와 답글을 불러와 검색어·제외어·기간·글자 수·유형 탭으로 원하는 글만 추려냅니다.
- **다중 선택 및 로컬 백업** — `Shift + 클릭` 범위 선택과 전체 선택을 지원하며, 삭제 전 `HTML` · `JSON` · `TXT` · `CSV`로 저장할 수 있습니다.
- **안전한 삭제 및 속도 제어** — 계정·채널·메시지 ID를 재확인해 처리하며, 조회·삭제 간격 조절·요청 제한(429) 자동 대기·즉시 중지를 지원합니다.

## 설치 및 사용

Chrome · Edge의 `https://discord.com/channels/...` 서버 채널만 지원합니다. *(DM, 데스크톱 앱, `ptb` / `canary` 도메인 미지원)*

### 설치

1. [Releases](https://github.com/petameki/DiscordWebCleaner/releases/latest)에서 최신 `DiscordWebCleaner-v*.zip`을 내려받아 압축을 풉니다.
2. `chrome://extensions` 또는 `edge://extensions`에서 **개발자 모드**를 켜고, **압축해제된 확장 프로그램을 로드**로 `manifest.json` 폴더를 선택합니다. *(업데이트 시 기존 확장 카드 새로고침)*
3. 이미 열어 둔 Discord 웹 탭을 새로고침합니다.

### 사용

1. `discord.com` 서버 채널에서 확장 아이콘 → **현재 채널에서 열기** → **내 메시지 불러오기**를 클릭합니다.
2. 검색·필터로 대상을 추리고 체크박스로 선택한 뒤, 필요하면 먼저 **백업**합니다.
3. **선택한 메시지 삭제** → **삭제 시작**으로 진행합니다. *(추천 간격: 조회 3초 · 삭제 2초)*

세부 필터 기준, 백업 형식, 오류 처리 등 자세한 내용은 [사용법.txt](./사용법.txt)를 참고하세요.

## 주의 사항

> [!WARNING]
> - 이 프로젝트는 **비공식 도구**이며 Discord Inc.와 제휴·승인 관계가 없습니다.
> - 일반 계정 자동화는 Discord 정책상 금지되어 있으며 계정 해지 사유가 될 수 있습니다. ([Discord 공식 안내](https://support.discord.com/hc/en-us/articles/115002192352)) 사용에 따른 책임은 사용자 본인에게 있습니다.
> - **삭제한 메시지는 복구할 수 없습니다.** 필요한 글은 먼저 백업해 직접 확인하세요. 백업 시, 첨부파일의 경우 이름만 저장됩니다.
> - Discord 내부 웹 코드에 의존하므로 사이트 업데이트에 따라 동작이 달라질 수 있습니다.

## 권한 및 개인정보

| 권한 | 용도 |
| :--- | :--- |
| `activeTab` | 사용자가 실행한 현재 Discord 탭 접근 |
| `scripting` | 패널 UI와 요청 스크립트 실행 |
| `storage` | 조회·삭제 간격 설정 2개만 로컬 저장소에 보관 |

- 검색어·메시지·선택 상태는 확장 저장소에 남기지 않으며, 패널을 닫거나 채널을 이동하면 불러온 목록을 비웁니다.
- 백업 파일(`discord-backup-*`)은 로컬에 평문으로 남으므로 공유 폴더나 공개 저장소에 올리지 마세요. 버그 제보 시에도 메시지 본문이나 계정·채널·서버 ID가 포함된 캡처는 첨부하지 말아 주세요.

<br>

<details>
<summary><strong>개발자 안내 (파일 구조 · 테스트)</strong></summary>

외부 패키지 없이 Node.js 내장 테스트 러너로 실행합니다. (CI: Node 22)

```bash
node --test tests/core.test.cjs tests/worker.test.cjs tests/client.test.cjs

for file in cleaner-core.js discord-client.js indexed-panel.js panel-view.js popup.js worker.js; do
  node --check "$file"
done
```

```text
manifest.json          확장 프로그램 설정 (MV3), 권한 및 아이콘
popup.html / popup.js  확장 팝업, 채널 URL 확인 및 패널 주입
indexed-panel.js       패널 상태 관리, 필터/선택/백업/삭제 흐름 (closed Shadow DOM)
panel-view.js          패널 HTML/CSS 템플릿
cleaner-core.js        날짜·필터·백업 포맷 생성 순수 함수
worker.js              작업 조율, 탭 간 429 쿨다운, 동시 삭제 방지, keepalive
discord-client.js      페이지 MAIN 월드 모듈 탐색 및 요청 실행 로직
icons/                 확장 아이콘 (16 / 32 / 48 / 128px)
docs/                  UI 스크린샷
tests/                 Node.js 내장 테스트 러너 기반 단위 테스트
사용법.txt              상세 사용 안내
```

</details>

## 라이선스

[MIT License](./LICENSE) © 2026 petameki
