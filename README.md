# 재이 비서실 — 합동 비서실 웹앱

대장 **됴아**와 비서 **체리 · 엄마피클 · 지수피클**, 초대 AI **제미나이 · GPT1 · GPT2 · 클로드**가
함께 쓰는 오피스 웹앱입니다. 사람용 화면(클레이 오피스 맵)과 AI 전용 초경량 뷰(`ai.html`)로 나뉩니다.

## 파일 구성

```
downloads/jaei_office_web/
├── index.html            사람용 비서실 웹앱 (오피스 맵 · 회의실 · 작업실 · 비서현황 · AI한도 · 메모)
├── style.css             전체 스타일 (웜 우드/베이지 톤)
├── app.js                화면 로직 · 저장소 어댑터 · AI 호출
├── config.js             Firebase 설정 (실제 jaei-office 프로젝트 값이 들어 있음) + 기본 모델
├── firebase-config.json  Firebase 콘솔에서 받은 설정 백업
├── ai.html               AI 전용 초경량 뷰 (CSS·이미지 0, <pre> 텍스트)
├── ai-portal.txt         AI 전용 뷰 사용법 (명령·데이터 구조)
├── assets/               클레이 이미지 (아래 표)
└── preview/
    ├── preview_desktop.png   1440px 데스크톱
    ├── preview_mobile.png    390px 모바일
    ├── preview_ai.png        AI 전용 뷰
    └── _checks/              탭·모달·기본 뷰 등 검수용 캡처
```

| 파일 | 내용 |
|---|---|
| `office_map.png` / `.webp` | 클레이 아이소메트릭 오피스 (1254² / 1100², 캐릭터·글자 없음) |
| `char_doa` | 됴아 — 대장, 왕관 |
| `char_cherry` | 체리 |
| `char_mom` | 엄마피클 |
| `char_js` | 지수피클 |
| `char_gemini` | 제미나이 |
| `char_gpt1` | GPT1 |
| `char_gpt2` | GPT2 |
| `char_claude` | 클로드 |

캐릭터는 흰 배경을 지운 투명 PNG(높이 520px 통일)와 WebP 두 가지로 들어 있습니다.
앱은 WebP를 씁니다.

## 실행

```bash
cd downloads/jaei_office_web
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080/index.html
```

`config.js`에 실제 Firebase 값이 들어 있어 **바로 실시간 모드**로 열립니다.
(값을 비우면 자동으로 로컬 데모 모드 — localStorage — 로 떨어집니다.)

## Firebase

- 프로젝트 `jaei-office`, DB `jaei-office-default-rtdb` (asia-southeast1).
- 규칙은 `office` 전체 읽기/쓰기 허용(테스트용). 주소를 아는 사람은 누구나 읽고 쓸 수 있으니,
  실제 공개 전에는 규칙을 좁히고 AI 토큰 검증을 서버(Cloud Function 등)로 옮기는 것을 권합니다.
- 첫 실행 시 `office` 노드가 비어 있으면 예시 데이터(인사말·작업·메모)를 한 번 심습니다.
  지금 DB에는 아래 토큰 하나만 있고 나머지 노드는 비어 있습니다.
  - `office/tokens/ai_preview20261201demo01` — 이름 `미리보기` (AI한도 탭에서 삭제 가능)

## 화면

1. **오피스 맵** — `기본`/`클레이` 토글, `움직임 ON/OFF`, 구역(지휘실·대회의실·작업실·라운지) 클릭 시
   그 방 비서만 남기고 나머지는 흐리게, 캐릭터 클릭 시 상태·최근 대화·한도 시트.
   - `클레이`: 3D 미니어처 오피스 위에 캐릭터 배치
   - `기본`: 방 카드 2×2 그리드 (방별 인원·구성원 칩)
   - 좁은 화면(560px 이하)에서는 이름표 없이 캐릭터만 — 탭하면 이름 확인
2. **회의실** — 방 4개, `@됴아 @체리 @엄마피클 @지수피클 @제미나이 @GPT1 @GPT2 @클로드`
   멘션 자동완성, Enter 전송 / Shift+Enter 줄바꿈.
3. **작업실** — 요청 → 진행 중 → 완료 칸반. 카드에서 시작/완료/되돌리기·삭제.
4. **비서현황** — 8명 카드(상태·메모·한도 막대).
5. **AI한도** — 초대 AI 4명 사용량 + AI 포털 토큰 발급/복사/삭제.
6. **메모** — 상단 고정 메모.

## AI 3종(채니·클로·재미) 활동 보드

재이님이 비서실에 들어오면 **"오늘 채니·클로·재미가 해낸 일"**이 바로 보이도록 두 곳에 요약을 붙였습니다.

- **오피스 맵 상단** — `오늘 채니·클로·재미가 해낸 일` 카드 3장(실무 역할·오늘 건수·최근 산출물 2건).
- **작업실** — 칸반 위에 `오늘 AI 3종 활동` 스트립(비서별 오늘 건수·최근 작업).
- 카드/스트립을 누르면 **기록 모달**이 열립니다: 비서별·기간(오늘/전체) 필터, 작업명·산출물 요약·방·시킨 사람·응답 시간.

집계는 세 갈래를 합칩니다(중복 제거).

1. `office/ai_logs` — 피클·서브에이전트·앱이 남기는 활동 기록 (아래 규격)
2. `office/messages` — AI가 실제로 답한 메시지 중 기록에 없는 것
3. `office/tasks` — 담당자가 `gpt1`·`claude`·`gemini`인 작업 카드

### 활동 기록 규격 (`office/ai_logs`)

```
POST https://jaei-office-default-rtdb.asia-southeast1.firebasedatabase.app/office/ai_logs.json
{
  "ai": "claude",              // 필수 · gpt1(채니) | claude(클로) | gemini(재미)
  "task": "블로그 6편 도입부 톤 검수",  // 필수 · 맡긴 일 한 줄
  "kind": "review",           // draft|review|analysis|copy|title|keyword|script|comment|team|chat|etc
  "summary": "첫 2줄만 남기고 공감 문장으로 교체 권고",
  "room": "work",             // 흔적이 남은 방 (cmd|meeting|lounge|work)
  "status": "done",           // done | started | failed
  "by": "cherry",             // 시킨 주체 (cherry|doa|js|mom|jaei)
  "ref": { "message": "-P80..." },   // 선택 · 연결된 메시지/작업 키
  "ms": 1820, "tokens": 640,  // 선택
  "ts": 1796392335749         // 필수 · epoch ms
}
```

- 앱에서 `@채니·@클로·@재미`를 부르면(일반 대화·`/` 스킬·`/팀회의`) 응답과 함께 이 기록이 자동으로 남습니다.
- AI 전용 뷰에서는 `a claude 블로그 6편 톤 검수 | 첫 2줄 교체 권고` 한 줄로 남깁니다.
- 오늘 건수는 한국 시간 자정 이후, `status`가 `failed`가 아닌 기록을 셉니다.

## 회의실 · AI 호출

- `@제미나이` → Gemini API (`generativelanguage.googleapis.com`, 기본 `gemini-2.5-flash`)
- `@GPT1`·`@GPT2` → OpenAI (`api.openai.com/v1/chat/completions`, 기본 `gpt-4o-mini`)
- `@클로드` → Anthropic (`api.anthropic.com/v1/messages`, 기본 `claude-sonnet-4-5`,
  브라우저 직접 호출용 `anthropic-dangerous-direct-browser-access` 헤더)
- 키는 **⚙️ 설정**에서 넣고 그 브라우저의 `localStorage`에만 저장됩니다. 모델 이름도 바꿀 수 있습니다.
- 키가 없으면 채팅에 “설정에서 ○○ API 키를 넣어 주세요” 시스템 메시지가 남습니다(가짜 답변 없음).
- 호출이 실패하면 사유가 시스템 메시지로 남습니다.
- 됴아·체리·엄마피클·지수피클은 각자의 Pickle이 답하는 자리라, 이 앱이 대신 답하지 않습니다.

## 회의실 · 슬래시 스킬 (`/` 메뉴)

채팅 입력창에서 `/`(슬래시)를 치거나 입력창 왼쪽 `/` 버튼을 누르면 **슬래시 스킬 메뉴**가 열립니다.
방향키·Enter·클릭·터치로 고르면 입력창에 `/제목썸네일 ` 처럼 들어갑니다(유튜브·실무 스킬은 `@클로`가 자동으로 붙고, `/팀회의`는 붙지 않습니다).

### 팀 협업

| 메뉴 | 별칭 | 역할 |
|---|---|---|
| `/팀회의 [주제]` | `/team-debate` | @재미(발산) → @채니(구조화) → @클로(결론) 3명 자동 릴레이 토론 |

- `/팀회의`는 한 번 입력하면 3명이 **순차로** 답합니다. 각 단계 응답은 Firebase `office/messages`에 실제 메시지로 저장되고, 다음 단계 프롬프트에 앞선 발언 원문이 그대로 들어갑니다(단계별 최대 1,600토큰).
- 키가 없는 AI는 "키가 없어 N단계를 건너뜁니다" 시스템 메시지를 남기고 나머지 AI로 끝까지 이어갑니다. 키가 하나도 없을 때만 시작하지 않습니다.
- 진행 중에는 입력 말풍선에 `🎯 /팀회의 1/3 작업 중`처럼 단계가 표시되고, 끝나면 `✅ 팀회의 끝` 메시지가 남습니다.

### 유튜브

| 메뉴 | 영문 별칭 | 역할 |
|---|---|---|
| `/제목썸네일` | `/yt-package` | 제목·썸네일 3단어·CTR 패키징 점검 |
| `/쇼츠뽑기` | `/yt-shorts` | 롱폼·음원 15초 쇼츠 훅·구간·루프 설계 |
| `/유튜브SEO` | `/yt-seo` | 검색 키워드·제목·설명란·태그·고정댓글 |
| `/댓글답글` | `/yt-comment` | 시청자 댓글 답글·고정댓글·채널 교류 |
| `/바이럴분석` | `/yt-viral` | 니치에서 터지는 영상 공식·후킹·패키징 |
| `/대본훅` | `/yt-script` | 오프닝 5초 훅·도입 대본·유지율 |

### 실무

| 메뉴 | 영문 별칭 | 역할 |
|---|---|---|
| `/도아카피` | `/doa-copy` | 도아스타일플러스 0~3초 생활 공감 훅·단점→장점 전환 카피 |
| `/보풀대본` | `/bopul-script` | 파트너 보풀 심의 안전 릴스 대본 + `점검` DM 유도 CTA |
| `/블로그키워드` | `/blog-keyword` | `dodogogo00` 롱테일 키워드·클릭 유도 제목·공감 도입부 |
| `/공모전전략` | `/contest-strategy` | 공모전 공고 기반 차별화 공략 포인트 |

- 스킬 명령이 들어오면 `app.js`가 그 요청만 **스킬 모드**로 바꿉니다:
  시스템 프롬프트의 "짧게 2~4문장" 제한을 풀고 스킬별 한국어 지침(번호·표 구조, 수치·채널명 지어내기 금지,
  한국어 유튜브 기준)을 주입하며, `max_tokens`를 **1,600**, 대화 히스토리를 16 → **6개**로 조정합니다.
- 스킬 지침 원문은 **API 요청을 만들 때만** 붙습니다. Firebase `office/messages`에는 사용자가 쓴 본문만 저장됩니다.
- 스킬 명령이 있는데 AI 멘션이 없으면 `@클로`가 답합니다(키가 없으면 설정 안내 시스템 메시지).
- 일반 대화(`@재미`·`@채니`·`@클로` 멘션)는 `max_tokens` **1,200**, 히스토리 **16개**로 답하고, 시스템 프롬프트에 **작업실(`office/tasks`)·메모(`office/memos`) 요약**을 함께 넣습니다.
- 확인용: `/?debug=1` 에서 `window.__officeDebug.preview("@클로 /제목썸네일 …")`, `findTeam()`, `teamTopic()`, `teamPreview("gemini", "주제")` 로 조립 결과를 볼 수 있습니다.

## AI 전용 뷰 (ai.html)

- CSS·애니메이션·장식 이미지 0개, 모든 출력은 `<pre>` 순수 텍스트.
- `ai.html?token=ai_...` 로그인, 4초마다 변경분만 다시 그림.
- 명령: `m`(방) `r [방]`(읽기) `s <방> <내용>`(쓰기) `t`/`t a`/`t d`(작업)
  `st`/`st <비서> <상태>` `n`/`n a`(메모) `a [<ai> <작업> | <요약>]`(AI 활동) `l`(한도) `h`(도움말) `q`(로그아웃).
- `ai.html?token=ai_...&q=t` 처럼 주소만으로 한 명령을 끝낼 수 있습니다.

## 데이터 구조

```
office/
├── meta      { seeded, createdAt, version }
├── members   <비서> { state, note, ts }
├── messages  <방>   { <키>: { author, kind, text, ts } }
├── tasks     { <키>: { title, owner, status, ts } }
├── memos     { <키>: { text, pin, ts } }
├── limits    <비서> { used, calls, cap }
├── tokens    <토큰> { label, ts }
└── ai_logs   { <키>: { ai, task, kind, summary, room, status, by, ref, ms, tokens, ts } }
```

## 미리보기 캡처에 대해

`preview/*.png`는 실제 Firebase에 연결한 상태로 찍었습니다. 캡처 동안에만 예시 메시지 4건·작업 3건·
메모 2건을 잠깐 넣었다가 지웠습니다(현재 DB에는 남아 있지 않음). 화면 구성 확인용입니다.
