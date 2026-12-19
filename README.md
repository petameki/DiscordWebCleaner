# Discord Web Cleaner · 내 메시지 정리

**한국어** | [English](./README.en.md)

<p align="left">
  <img src="icons/icon-128.png" width="72" height="72" alt="Discord Web Cleaner 아이콘">
</p>

Discord 웹 서버 채널에서 **내가 작성한 메시지**를 조회·필터링하고, 선택한 내용을 **백업하거나 삭제**할 수 있는 Chrome / Edge 확장 프로그램(Manifest V3)입니다.

> **주의 사항**
> - 이 프로젝트는 **비공식 도구**이며 Discord Inc.와 제휴·승인 관계가 없습니다.
> - 일반 계정 자동화는 Discord 정책상 금지되어 있으며 계정 해지 사유가 될 수 있습니다. ([Discord 안내 문서](https://support.discord.com/hc/en-us/articles/115002192352)) 사용에 따른 모든 책임은 사용자 본인에게 있습니다.
> - 삭제한 메시지는 복구할 수 없습니다. 필요한 글은 먼저 백업하고 저장된 파일을 직접 확인하세요.
> - Discord 내부 웹 코드에 의존하므로 사이트 업데이트에 따라 동작이 달라질 수 있습니다.
> - 이전 버전은 실제 서버 채널 대량 삭제에 사용했으며, 현재 `3.2.0` 변경 사항은 모의 응답 테스트로 검증했습니다.

---

## 지원 범위

- **지원**: `https://discord.com/channels/...` 서버 채널 (Chrome, Edge)
- **미지원**: DM, 데스크톱 앱, `ptb.discord.com` / `canary.discord.com` 등 다른 도메인

---

## 화면 미리보기

실제 확장 프로그램 UI에 더미 데이터를 넣어 캡처한 화면입니다.

| 조회 및 선택 | 삭제 확인창 | 삭제 진행 및 중지 |
| :---: | :---: | :---: |
| <img src="docs/screenshot-results.png" width="265" alt="조회 결과 및 선택 화면"> | <img src="docs/screenshot-confirm.png" width="265" alt="삭제 확인창 화면"> | <img src="docs/screenshot-progress.png" width="265" alt="삭제 진행 화면"> |

---

## 설치 및 사용 방법

### 설치
1. [Releases](https://github.com/petameki/DiscordWebCleaner/releases/latest)에서 최신 `DiscordWebCleaner-v*.zip` 파일을 내려받아 압축을 풉니다.
   - 개발자용으로 `git clone`을 사용해도 됩니다.
2. Chrome은 `chrome://extensions`, Edge는 `edge://extensions`로 이동합니다.
3. **개발자 모드**를 켠 뒤 **압축 해제된 확장 프로그램을 로드**에서 `manifest.json`이 들어 있는 폴더를 선택합니다.
   - 기존에 같은 폴더로 설치했다면 확장 카드의 새로고침 버튼을 누릅니다.
4. `3.2.0` 표시를 확인하고, 이미 열어 둔 Discord 웹 탭을 새로고침합니다.

### 사용
1. `discord.com` 서버 채널을 열고 확장 아이콘 → **현재 채널에서 열기**를 누릅니다.
2. **내 메시지 불러오기**를 눌러 현재 채널의 내 글을 가져옵니다. (조회 단계에서는 삭제되지 않습니다.)
3. 검색어·유형 탭·필터로 대상을 추리고 체크박스로 선택합니다. (`Shift + 클릭` 범위 선택, 모든 페이지에 적용되는 **전체 선택** 지원)
4. 필요한 글이 있으면 **백업**으로 먼저 저장한 뒤, **선택한 메시지 삭제** → **삭제 시작**으로 진행합니다.
   - 작업 중 언제든 **중지** 버튼으로 멈출 수 있으며, 오른쪽 위 설정에서 조회·삭제 간격(추천: **조회 3초 · 삭제 2초**)을 바꿀 수 있습니다.

자세한 내용은 [사용법.txt](./사용법.txt)에서 확인할 수 있습니다.

---

## 주요 기능

- **조회 및 필터**: 일반 메시지(`type: 0`)와 답글(`type: 19`)을 불러온 뒤, 본문·첨부파일 이름 검색(대소문자 무시, 한글 `NFC` 정규화), 제외어(쉼표 구분), 작성일 범위(PC 현지 날짜, 양쪽 포함), 최대 글자 수(유니코드 코드 포인트 기준), 유형 탭(`전체 / 일반 / 사진 / 영상 / 첨부 / 링크 / 답글 / 고정`), 최신순·오래된순 정렬을 지원합니다.
  - 필터는 이미 불러온 결과에만 적용되며 Discord 검색 요청 범위를 줄이지 않습니다.
- **백업**: `HTML`(오프라인 열람용, CSP 적용), `JSON`, `TXT`, `CSV`(UTF-8 BOM, 수식 인젝션 방어 및 긴 ID 텍스트 보존). 시각은 UTC 기준이며 **첨부파일은 이름만 저장**됩니다. (복원 불가)
- **삭제 및 안정성**:
  - 계정·채널·메시지 ID를 UI(`indexed-panel.js`), 서비스 워커(`worker.js`), 주입 스크립트(`discord-client.js`) 3계층에서 검증합니다.
  - HTTP `204`(삭제됨)와 `404` + 코드 `10008`(이미 삭제됨) 외의 모호한 응답(`0`, `200`, `408`, `5xx` 등)이 오면 **자동 재시도 없이 즉시 중단**합니다.
  - 반복 작업으로 요청 제한(`429`)이 걸리면 서버가 지정한 대기 시간(없으면 60초)만큼 대기한 뒤 자동으로 재개합니다. (대기 시간 2배 증가 및 간격 자동 변경 없음)
  - 조회 중이나 삭제 전 계정 확인 중 `중지`를 누르면 즉시 멈추며(삭제 전 계정 확인 중 중지 시 선택 유지), 이미 전송된 `DELETE` 요청은 실제 응답을 기다린 뒤 중단합니다.
  - 조회 간격(`1~30초`, 조회 중 실시간 변경 가능)과 삭제 간격(`2~10초`)을 조절할 수 있고, 작업 중 탭 자동 절전(`autoDiscardable`)을 잠시 끕니다.
  - 패널을 닫거나 다른 채널로 이동하면 메모리 내 목록과 선택을 비웁니다.

---

## 개인정보 및 권한

| 권한 | 용도 |
| --- | --- |
| `activeTab` | 사용자가 실행한 현재 Discord 탭 접근 |
| `scripting` | 패널 UI와 요청 코드 실행 |
| `storage` | 조회 간격·삭제 간격 2개 값만 브라우저 로컬 저장소에 보관 |

- 사용자 토큰을 별도로 추출·입력·저장하지 않고, 로그인된 `discord.com` 웹 세션 내부에서 동작합니다.
- 검색어, 메시지 내용, 선택 상태는 확장 저장소에 저장하지 않으며 외부 서버로 전송하지 않습니다.
- 내려받은 백업 파일(`discord-backup-*`)은 로컬에 평문으로 남으므로 공유 폴더나 공개 저장소에 올리지 마세요.

---

## 파일 구조

```text
manifest.json          확장 프로그램 설정 (MV3) 및 권한·아이콘
popup.html / popup.js  확장 팝업 및 채널 확인·패널 주입
indexed-panel.js       패널 상태 관리, 필터/선택/백업/삭제 흐름 (closed Shadow DOM)
panel-view.js          패널 HTML/CSS 템플릿
cleaner-core.js        날짜/필터/백업 포맷 생성 순수 함수
worker.js              작업 조율, 탭 간 429 쿨다운, 동시 삭제 방지, keepalive
discord-client.js      페이지 MAIN 월드 실행 요청·모듈 탐색 로직
icons/                 확장 아이콘 (16 / 32 / 48 / 128px)
docs/                  UI 스크린샷
tests/                 Node.js 내장 테스트 러너 기반 단위 테스트
사용법.txt              상세 사용 안내
```

---

## 테스트

외부 패키지 없이 Node.js만으로 실행할 수 있습니다. (GitHub Actions에서도 Node 22 기준으로 자동 실행됩니다.)

```bash
node --test tests/core.test.cjs tests/worker.test.cjs tests/client.test.cjs
```

JS 문법 검사:

```bash
for file in cleaner-core.js discord-client.js indexed-panel.js panel-view.js popup.js worker.js; do
  node --check "$file"
done
```

---

## 이슈 제보 시 주의

버그나 오류를 제보할 때는 개인정보 보호를 위해 **백업 파일(`discord-backup-*`), 실제 메시지 본문, 계정·채널·서버 ID가 포함된 화면 캡처**는 첨부하지 말아 주세요.

## 라이선스

[MIT License](./LICENSE) © 2026 petameki
