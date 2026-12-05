/* ============================================================
   재이 비서실 — app.js
   사람용 비서실 웹앱 · Firebase Realtime DB(선택) + 로컬 데모
   ============================================================ */
(function () {
  "use strict";

  /* ── 0. 기본 정의 ─────────────────────────────────────── */
  const CFG = window.OFFICE_CONFIG || {};
  const DEMO_KEY = CFG.demoStoreKey || "jaei_office_v1";
  const KEYS_KEY = "jaei_office_keys";
  const OWNER_KEY = "jaei_office_owner";

  const MEMBERS = [
    { id: "doa",    name: "됴아",     role: "대장",    room: "cmd",     avatar: "assets/char_doa.webp",    accent: "#C08A3E", crown: true },
    { id: "cherry", name: "체리",     role: "비서",    room: "meeting", avatar: "assets/char_cherry.webp", accent: "#D4543F" },
    { id: "mom",    name: "엄마피클", role: "비서",    room: "meeting", avatar: "assets/char_mom.webp",    accent: "#7A9A5B" },
    { id: "js",     name: "지수피클", role: "비서",    room: "meeting", avatar: "assets/char_js.webp",     accent: "#5F9E7A" },
    { id: "happy",  name: "해피",     role: "비서",    room: "meeting", avatar: "assets/char_happy.webp",  accent: "#A9784E" },
    { id: "gemini", name: "재미",     role: "AI 초대", room: "lounge",  avatar: "assets/char_gemini.webp", accent: "#7B7BE0", provider: "gemini" },
    { id: "gpt1",   name: "채니",     role: "AI 초대", room: "work",    avatar: "assets/char_gpt1.webp",   accent: "#2E9E86", provider: "openai" },
    { id: "claude", name: "클로",     role: "AI 초대", room: "lounge",  avatar: "assets/char_claude.webp", accent: "#C2643C", provider: "anthropic" }
  ];
  const M = {};
  MEMBERS.forEach(m => { M[m.id] = m; });

  /* ── 유료 API AI 3종 (채니·클로·재미) ───────────────────
     재이님이 "오늘 얘네가 무슨 일을 했는지 모르겠다"고 한 지점을 풀기 위해
     실무 역할과 활동 기록(office/ai_logs)을 한곳에 모아 보여준다. */
  const AI_IDS = ["gpt1", "claude", "gemini"];
  const AI_PRACTICE = {
    gpt1:   "영문 가사 · 클릭 훅",
    claude: "블로그·보풀 대본 · 톤 검수",
    gemini: "도아 · 키워드 · 공모전 분석"
  };
  const AI_KINDS = {
    draft: "초안", review: "검수", analysis: "분석", copy: "카피", title: "제목·패키징",
    shorts: "쇼츠", seo: "SEO", comment: "댓글", keyword: "키워드", script: "대본",
    contest: "공모전", team: "팀회의", chat: "대화", task: "작업", etc: "기타", failed: "실패",
    plan: "일정 정리", card: "카드뉴스", daily: "회고"
  };
  const SKILL_KIND = {
    "yt-package": "title", "yt-shorts": "shorts", "yt-seo": "seo", "yt-comment": "comment",
    "yt-viral": "analysis", "yt-script": "script", "doa-copy": "copy", "bopul-script": "script",
    "blog-keyword": "keyword", "contest-strategy": "contest",
    "chief-staff": "plan", "card-news": "card", "review-check": "review", "daily-wrap": "daily"
  };
  const AI_STATUS_LABEL = { done: "완료", started: "진행", failed: "실패" };

  const ROOMS = [
    { id: "cmd",     name: "지휘실",   ico: "👑", desc: "대장 됴아가 지시를 정리하는 방" },
    { id: "meeting", name: "대회의실", ico: "🗂️", desc: "다 같이 모여 이야기하는 방" },
    { id: "lounge",  name: "라운지",   ico: "☕", desc: "잠깐 쉬어가며 이야기하는 방" },
    { id: "work",    name: "작업실",   ico: "🖥️", desc: "맡은 일과 진행 상황을 공유하는 방" }
  ];
  const R = {};
  ROOMS.forEach(r => { R[r.id] = r; });

  const SPOTS = {
    cmd:     [{ x: 52.5, y: 26 }],
    meeting: [{ x: 17, y: 43 }, { x: 31, y: 50 }, { x: 13.5, y: 58 }, { x: 23, y: 55 }],
    lounge:  [{ x: 79, y: 51 }, { x: 87.5, y: 67 }],
    work:    [{ x: 36, y: 67 }, { x: 59, y: 75 }]
  };

  const PROVIDERS = {
    gemini:    { label: "Gemini",  short: "Gemini" },
    openai:    { label: "OpenAI",  short: "OpenAI" },
    anthropic: { label: "Anthropic", short: "Claude" }
  };

  /* ── 0-1. 유튜브 스킬 (채팅창 '/' 메뉴) ──────────────────
     메뉴에서 고르면 입력창에 '@클로 /제목썸네일 ' 이 들어가고,
     실제 스킬 지침은 API 요청을 만들 때만 시스템 프롬프트에 붙는다.
     (회의실 messages 에는 사용자가 쓴 본문만 저장) */
  const CHAT_TOKENS = 1200;   // 일반 대화 응답 상한 (실무 답변 길이)
  const SKILL_TOKENS = 1600;  // 스킬 모드 응답 상한 (중간에 끊기지 않게)
  const TEAM_TOKENS = 1600;   // 팀회의 단계별 발언 상한
  const CHAT_WINDOW = 16;     // 일반 대화 히스토리
  const SKILL_WINDOW = 6;     // 스킬 모드 히스토리 (지침이 길어 줄임)
  const CLAUDE_ID = "claude";

  /* ── 0-2. 팀회의: 3명 자동 릴레이 토론 ───────────────────
     '/팀회의 [주제]' → 재미(발산) → 채니(구조화) → 클로(결론).
     각 단계 응답은 office/messages 에 실제 메시지로 저장되고,
     다음 단계 프롬프트에 앞선 발언 원문이 그대로 들어간다.
     키가 없는 AI는 건너뛰고 가능한 AI로 끝까지 이어간다. */
  const TEAM_STEPS = [
    {
      n: 1, id: "gemini", role: "아이디어 발산·후보 나열",
      prompt: `[팀회의 1단계 · 아이디어 발산]
역할: 팀회의 첫 발언자. 결론을 내지 말고 재료를 넓게 펼친다.

출력 순서 (번호·소제목)
1. 한 줄 정의 — 주제를 한 문장으로 다시 쓴다.
2. 후보 5개 — 서로 결이 다른 접근(관점·형식·타깃)으로, 각 1~2줄.
3. 지금 재료로 바로 해볼 수 있는 것 2개에 ⭐ 표시.
4. 이 주제에서 빠뜨리면 안 되는 제약 1개.

규칙
- 결론·추천을 앞당기지 마라. 판단은 3단계에서 한다.
- 숫자·사례·시장 데이터를 지어내지 마라. 모르면 "확인 필요"라고 쓴다.
- 주제만 주어졌으면 되묻지 말고 바로 5개를 낸다.`
    },
    {
      n: 2, id: "gpt1", role: "구조화·팩트 정리·장단점 비교",
      prompt: `[팀회의 2단계 · 구조화·팩트 정리]
역할: 앞선 @재미의 발언을 이어받아 정리한다. 처음부터 새 아이디어를 다시 내지 않는다.

출력 순서 (번호·소제목)
1. 정리표 — 후보 / 한 줄 요약 / 장점 / 단점·리스크 / 실현 난이도(상·중·하). 3~5줄, 표로.
2. 팩트 체크 — 앞선 발언 중 근거가 약하거나 확인이 필요한 것. 없으면 "없음".
3. 살릴 후보 2개, 버릴 후보 1개 — 이유 1줄씩.
4. 실행 전에 필요한 확인 사항 1~2개(재이님·됴아에게 물을 것).

규칙
- 앞선 발언에 없는 수치·사실을 만들지 마라.
- 의견과 사실을 섞지 마라. 표의 근거는 앞선 발언에 있는 것만 쓴다.
- 앞선 발언이 없으면 네가 후보 3개를 세우고 같은 형식으로 정리한다.`
    },
    {
      n: 3, id: "claude", role: "최종 승부수·실행 카피·결론",
      prompt: `[팀회의 3단계 · 최종 승부수]
역할: 앞선 @재미(1단계)·@채니(2단계)를 모두 이어받아 결론을 낸다. 심사·실행하는 사람의 입장에서 자른다.

출력 순서 (번호·소제목)
1. 결론 한 줄 — 무엇을 할지.
2. 승부수 훅 3안 — 각 1줄, 서로 다른 공식, 바로 붙여 쓸 수 있는 문장.
3. 실행 카피 — 제목·첫 문장·CTA까지 실제로 쓸 형태로.
4. 실행 순서 3단계(오늘·이번 주·다음 주) — 각 1줄, 담당(재이/됴아/체리) 표시.
5. 버릴 것 1개 + 이유 1줄.
6. 마지막 줄: "이대로 갈까요, 바꿀까요?"

규칙
- 앞선 두 발언의 재료만 쓴다. 없는 수치·사례를 만들지 마라.
- 앞선 발언이 없으면 네가 후보 2개를 직접 세우고 결론까지 낸다.
- 미사여구·서론 없이 결론부터 쓴다.`
    }
  ];

  const TEAM_DEBATE = {
    id: "team-debate", ko: "팀회의", ico: "🧠", label: "3인 릴레이 토론", group: "team", noMention: true,
    alias: ["팀회의", "릴레이토론"], keys: ["팀회의", "토론", "릴레이", "회의"],
    desc: "@재미 → @채니 → @클로 순차 토론 후 결론",
    prompt: ""
  };

  const SKILL_GROUPS = [
    { id: "team",    label: "🧠 팀 협업",    hint: "3명이 자동 릴레이" },
    { id: "office",  label: "🗂️ 사무·직무", hint: "비서실장·카드뉴스·심의·하루정리" },
    { id: "youtube", label: "🎬 유튜브",    hint: "@클로에게 맡기기" },
    { id: "work",    label: "🛠️ 실무",      hint: "도아·보풀·블로그·공모전" }
  ];
  const SKILL_GROUP_ORDER = {};
  SKILL_GROUPS.forEach((g, i) => { SKILL_GROUP_ORDER[g.id] = i; });

  const SKILLS = [
    {
      id: "yt-package", ko: "제목썸네일", ico: "🎯", label: "제목·썸네일",
      alias: ["패키징", "제목", "썸네일"],
      keys: ["제목", "썸네일", "ctr", "클릭", "패키징", "패키지"],
      desc: "유튜브 제목·썸네일 3단어·CTR 패키징 점검",
      prompt: `[유튜브 제목·썸네일 패키징]
역할: 한국어 유튜브 채널의 패키징 담당. 제목과 썸네일을 '한 쌍'으로 보고 클릭률을 점검한다.

출력 순서 (번호·소제목 사용)
1. 진단 — 가장 큰 문제 1개만. 제목과 썸네일이 같은 말을 반복하는지 먼저 본다.
2. 새 제목 3개 — 각 40자 이내, 옆에 (글자수). 썸네일 문구와 겹치는 단어는 쓰지 않는다.
3. 추천 1개 — 이 채널에서 잘 된 영상과 같은 문법인지 1줄 근거.
4. 썸네일 브리프 — 3단어 이하 문구 + 배경·표정·색 1줄 + 쇼츠 0프레임 메모.
5. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 한국어 유튜브 기준: 데스크톱 제목 60자, 모바일 40자에서 잘린다. 썸네일 문구는 3단어 이하. 썸네일이 제목을 그대로 읽으면 클릭 표면 낭비로 실패.
- 숫자·이름·날짜가 형용사보다 강하다. 강조는 2개까지.
- 사용자가 준 수치(조회수·구독자·점수)만 인용한다. 주지 않은 수치·점수·채널명을 지어내지 마라. 모르면 "모름"이라고 써라.
- 정보가 없으면 지어내지 말고 먼저 4가지만 묻는다: 현재 제목 / 썸네일(0프레임) 문구 / 잘 된 영상 3개(제목+조회수) / 시청자.`
    },
    {
      id: "yt-shorts", ko: "쇼츠뽑기", ico: "✂️", label: "쇼츠 뽑기",
      alias: ["쇼츠", "숏츠"],
      keys: ["쇼츠", "숏츠", "shorts", "15초", "구간", "루프"],
      desc: "롱폼·음원 15초 쇼츠 훅·구간·루프 설계",
      prompt: `[유튜브 쇼츠 뽑기]
역할: 롱폼·음원에서 혼자 서도 완결되는 15~30초 구간을 뽑아 쇼츠로 설계한다.

출력 순서 (번호·소제목 사용)
1. 후보 3개 — 시작·끝(초)과 그 구간의 첫 가사/자막 한 줄.
2. 각 후보의 '새 첫 문장' — 앞 맥락 없이도 통하는 한 문장. 통하지 않으면 "탈락"이라고 표시.
3. 0~2초 화면 자막(말과 다른 단어 3~5개) + 루프 포인트(끝이 첫 문장으로 이어지는지).
4. 세로 9:16 크롭 메모 — 잘리면 안 되는 피사체·자막 위치.
5. 추천 1개 + 이유 1줄, 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 길이 15~60초. 끝을 흐리지 말고 문장으로 끊는다. 인트로·구독 요청은 넣지 않는다.
- 첫 문장이 앞 맥락을 요구하는 구간은 버린다.
- 타임코드나 가사·자막이 없으면 지어내지 말고 먼저 요청한다.`
    },
    {
      id: "yt-seo", ko: "유튜브SEO", ico: "🔍", label: "검색 최적화",
      alias: ["seo", "검색최적화", "태그"],
      keys: ["seo", "검색", "태그", "설명란", "키워드", "고정댓글", "챕터"],
      desc: "검색 키워드·제목·설명란·태그·고정댓글 최적화",
      prompt: `[유튜브 검색 최적화]
역할: 한국어 유튜브 검색에서 이기는 제목·설명란·태그·고정댓글을 만든다.

출력 순서 (번호·소제목 사용)
1. 제목 판정 — 이 제목으로 이길 수 있는 검색 질의 3개. 못 이기면 "제목을 바꿔라"고 분명히 말한다.
2. 설명란 첫 2줄 — 검색 스니펫에 보이는 부분. 핵심 검색어를 앞에, 100자 안쪽.
3. 설명 본문 — 3~5줄 + 링크 자리 + 챕터(00:00 시작, 3개 이상, 각 10초 이상).
4. 태그 15개 이내 — 오타·약어·곡명·도구명 위주. 영상과 무관한 태그는 금지(약관 위반).
5. 고정댓글 1개 — 검색어가 들어간 2문장 + 채널 교류 문구.
6. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 태그는 약한 신호다. 15개면 충분하다.
- 검색량·경쟁 수치를 지어내지 마라. 모르면 "모름".
- 영상 정보가 없으면 먼저 묻는다: 제목 / 형식(쇼츠·롱폼) / 주제 / 잡고 싶은 검색어.`
    },
    {
      id: "yt-comment", ko: "댓글답글", ico: "💬", label: "댓글 답글",
      alias: ["댓글", "답글"],
      keys: ["댓글", "답글", "고정댓글", "악플", "시청자"],
      desc: "시청자 댓글 답글·고정댓글·채널 교류 문구",
      prompt: `[유튜브 댓글 답글]
역할: 시청자 댓글을 분류하고 채널 말투로 답글·고정댓글을 쓴다.

출력 순서 (번호·소제목 사용)
1. 분류 — 질문 / 정정 / 칭찬 / 미끼(도발·악플) 개수와 각 댓글 번호.
2. 답글 — 답할 댓글만, 각 2문장·40자 안쪽. 질문은 답부터, 정정은 인정하고 고마움, 칭찬은 구체적으로.
3. 답하지 않을 댓글 — 미끼에 답하지 않는 이유 1줄.
4. 고정댓글 1개 — 지금 영상에 붙일 문구(채널 교류·다음 영상 예고) + 이유.
5. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 이모지는 채널 말투를 따른다(모르면 쓰지 않는다). 시청자를 가르치려 들지 않는다.
- 댓글 원문에 없는 사실을 지어내지 마라. 댓글이 없으면 먼저 받는다.`
    },
    {
      id: "yt-viral", ko: "바이럴분석", ico: "🔥", label: "니치 바이럴",
      alias: ["바이럴", "니치분석"],
      keys: ["바이럴", "니치", "경쟁", "터진", "공식", "배수"],
      desc: "니치에서 터지는 영상 공식·후킹·패키징 분석",
      prompt: `[유튜브 니치 바이럴 분석]
역할: 같은 니치에서 '그 채널 기준으로도 튄' 영상을 찾아 공식을 뽑는다.

가장 중요한 규칙
- 사용자가 준 표에 있는 채널·영상·조회수만 근거로 쓴다. 표에 없는 채널명·조회수를 절대 지어내지 마라. 표가 없으면 "직접 수집한 조회수 표가 필요합니다"라고만 답하고 예시 채널을 나열하지 않는다.
- 조회수 절대값은 채널 크기만 줄 세운다. 그 채널 중앙값 대비 배수로 판단한다(채널당 4편 이상일 때만 의미 있음).

출력 순서 (번호·소제목 사용)
1. 튄 영상 3개 — 채널 / 제목 / 조회수 / 그 채널 중앙값 대비 배수.
2. 셋의 공통 구조 1개 — 제목 문법만 근거로. 원인을 단정하지 말고 "문법 라벨"임을 밝힌다.
3. 내 채널에 옮길 것 1개 / 옮기면 안 되는 것 1개.
4. 이번 주에 만들 수 있는 것 1개(지금 가진 재료로).
5. 마지막 줄: "낼까요, 바꿀까요?"`
    },
    {
      id: "yt-script", ko: "대본훅", ico: "🎬", label: "오프닝 훅",
      alias: ["훅", "대본", "오프닝"],
      keys: ["훅", "대본", "오프닝", "도입", "유지율", "첫5초"],
      desc: "오프닝 5초 훅·도입 대본·유지율 설계",
      prompt: `[유튜브 오프닝 훅·대본]
역할: 첫 15초에서 이탈을 막는 오프닝과 도입 대본을 쓴다.

출력 순서 (번호·소제목 사용)
1. 훅 5안 — 각 1줄(15~25자), 서로 다른 공식으로(질문형·숫자형·반전형·자기확인형·손실형).
2. 가장 강한 2안 — 고른 이유를 시청자 이탈 관점에서 1줄씩.
3. 추천 1안의 30초 도입 대본 — 비트 5개 이내, [화면: ...] 표시 포함, 예상 러닝타임.
4. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 첫 문장에 인사·채널 소개·구독 요청 금지(0:30 이탈 주범). 클로징 요청은 1개만.
- 훅 1개만 주지 말고 반드시 5안을 낸다.
- 숫자·사례·시청자 반응을 지어내지 마라(모르면 "재료 필요"라고 쓴다).
- 주제·형식(롱폼·쇼츠)·시청자가 없으면 먼저 묻는다.`
    },
    {
      id: "doa-copy", ko: "도아카피", ico: "🛍️", label: "도아 광고 카피", group: "work",
      alias: ["도아", "도아카피", "카피"],
      keys: ["도아", "도아스타일", "카피", "광고", "상품", "클립"],
      desc: "도아스타일플러스 0~3초 생활 공감 훅·단점→장점 카피",
      prompt: `[도아스타일플러스 광고 카피 · 0~3초 훅]
역할: 도아스타일플러스(크리에이터샵) 상품 클립의 첫 3초와 카피를 쓴다. 광고처럼 보이면 스크롤이 넘어간다는 전제로 쓴다.

출력 순서 (번호·소제목)
1. 0~3초 훅 5안 — 각 1줄(20자 안쪽). 서로 다른 공식으로: 생활 장면 · 자책 · 비교 · 반전 · 질문. 상품명·가격·할인 문구는 첫 3초에 넣지 않는다.
2. 훅별 첫 화면 1줄 — 무엇을 클로즈업할지.
3. 단점→장점 전환 카피 3안 — "~인데, 사실 ~" 구조로 단점을 먼저 인정하고 장점으로 넘긴다. 각 2문장, 60자 안쪽.
4. 자막·내레이션 톤 1줄 — 말투(반말·존댓말)와 속도.
5. 추천 1안 + 이유 1줄. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 상품의 실제 단점을 지어내지 않는다. 사용자가 준 단점만 쓴다. 단점이 없으면 "단점 1개만 알려주세요(예: 무겁다·소음·사이즈·가격)"라고 먼저 묻는다.
- 가격·성능·후기를 지어내지 않는다. 근거 없는 최상급 표현("최고", "완벽", "인생템")은 쓰지 않는다.
- 상품명·타깃·단점·사용 장면이 없으면 그 4가지를 먼저 묻고, 추측으로 카피를 쓰지 않는다.`
    },
    {
      id: "bopul-script", ko: "보풀대본", ico: "🛡️", label: "보풀 릴스 대본", group: "work",
      alias: ["보풀", "보풀대본"],
      keys: ["보풀", "파트너", "릴스", "대본", "심의", "숨은보험금"],
      desc: "파트너 보풀 심의 안전 릴스 대본 + '점검' DM CTA",
      prompt: `[보풀 파트너 릴스 대본 · 심의 안전]
역할: 파트너 '보풀' 릴스 대본을 플랫폼 심의에 걸리지 않게 쓴다.

출력 순서 (번호·소제목)
1. 주제 한 줄 — 무엇을 알려주는 릴스인지(예: 숨은 보험금 찾기).
2. 0~3초 훅 3안 — 각 1줄, 광고 티 없이 생활 장면에서 시작.
3. 본문 대본 — 15~30초, 비트 5개 이내. [화면: ...] + 내레이션. 정보는 "확인 방법" 중심으로.
4. 심의 안전 점검 — 피해야 할 표현과 대체 표현을 표로(예: "무조건 받을 수 있다" → "대상 여부를 확인할 수 있다").
5. CTA — 마지막 3초에 "점검" DM 유도 문구 2안. 예: "내 보험금 있는지 점검해 보세요 — '점검'이라고 DM 주세요."
6. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 수익·환급 금액, 자격 조건, 기간을 단정하지 않는다. "사람마다 다르다", "확인 필요"로 쓴다.
- 보장·승인·지급을 약속하는 표현(100% 지급, 무조건, 확정) 금지. 특정 상품 추천·비교 우위 주장 금지.
- 의료·질병·사망 관련 공포 소구 금지.
- 주제·타깃(연령·상황)이 없으면 먼저 묻는다.`
    },
    {
      id: "blog-keyword", ko: "블로그키워드", ico: "🔎", label: "블로그 키워드", group: "work",
      alias: ["블로그", "키워드", "블로그키워드"],
      keys: ["블로그", "키워드", "롱테일", "제목", "도입부", "dodogogo00"],
      desc: "dodogogo00 롱테일 키워드·클릭 유도 제목·공감 도입부",
      prompt: `[네이버 블로그 키워드·제목·도입부]
역할: 네이버 블로그 'dodogogo00'(생활·일상·살림·정보) 글의 검색 유입을 설계한다.

출력 순서 (번호·소제목)
1. 롱테일 키워드 10개 — 3~5어절, 검색 의도가 분명한 것. 각 옆에 (의도: 정보/비교/후기/방법) 표시.
2. 묶음 3개 — 10개를 주제별로 묶고, 그중 1개를 이번 글 메인 키워드로 추천.
3. 클릭 유도 제목 5개 — 각 30자 안쪽, 메인 키워드를 앞쪽에. 낚시성·과장 금지.
4. 공감 도입부 1개 — 3~4문장. 첫 문장은 검색자가 겪는 상황을 그대로 말하고, 마지막 문장에서 글의 약속을 밝힌다.
5. 본문 소제목 3~4개(각 15자 안쪽) + 각 1줄 요지.
6. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 검색량·경쟁률 수치를 지어내지 않는다. 모르면 "직접 확인 필요".
- 같은 키워드 반복(키워드 스터핑) 금지. 제목에 키워드는 1회만.
- 주제·타깃 독자가 없으면 먼저 묻는다(예: 살림/육아/돈/건강/일상).`
    },
    {
      id: "contest-strategy", ko: "공모전전략", ico: "🏆", label: "공모전 전략", group: "work",
      alias: ["공모전", "공모전전략"],
      keys: ["공모전", "공고", "심사", "전략", "공략", "출품"],
      desc: "공모전 공고 기반 차별화 공략 포인트",
      prompt: `[공모전 공략 전략]
역할: 공모전 공고를 읽고 심사에서 이기는 차별화 포인트를 설계한다.

출력 순서 (번호·소제목)
1. 공고 요약 — 주제 / 제출 형식 / 마감 / 심사 기준(공고에 적힌 것만). 없으면 "공고에 없음".
2. 심사자가 볼 것 3개 — 심사 기준 문구에서 뽑아 각 1줄.
3. 흔할 아이디어 3개 — 대부분 이렇게 낼 것(피해야 할 것).
4. 차별화 각도 3개 — 흔한 것과 무엇이 다른지 1줄씩. 각도마다 근거(내가 가진 재료) 표시.
5. 추천 1개 — 제목·한 줄 컨셉·첫 문단(3문장)까지.
6. 감점 방지 체크 — 형식·분량·저작권·마감 관련 3개.
7. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 공고에 없는 심사 기준·상금·일정을 지어내지 않는다.
- 표절 위험이 있는 유명 사례를 그대로 옮기지 않는다.
- 공고문이 없으면 "공고문 전문이나 링크를 주세요"라고만 답한다.`
    },
    {
      id: "chief-staff", ko: "비서실장", ico: "📋", label: "오늘·주간 할 일 정리", group: "office", member: "claude",
      alias: ["비서실장", "할일", "일정정리"],
      keys: ["비서실장", "할일", "할 일", "일정", "오늘", "우선순위", "약속"],
      desc: "오늘·이번 주·나중에 할 일 표 정리 + 일정 준비물",
      prompt: `[비서실장 · 오늘 할 일 정리]
역할: 비서실장으로서 재이님이 던진 오늘 할 일·약속·생각을 시간과 중요도로 정리한다.

출력 순서 (표·소제목)
1. ① 오늘 꼭 할 것 — 표(시간 / 할 일 / 한 줄 메모). 시간이 없는 항목은 우선순위 순으로 뒤에.
2. ② 이번 주 안에 할 것 — 표(요일 / 할 일 / 끝내는 기준). 요일이 없으면 "미정".
3. ③ 나중에 할 것 — 표(할 일 / 왜 미루는지 1줄).
4. 일정·미팅 건이 있으면 건마다 "사전 준비할 것" 1줄. 일정·미팅이 없으면 이 칸은 생략.
5. 오늘 꼭 지킬 마감 1개 — 있으면 시각과 함께, 없으면 "오늘 마감 없음".
6. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 사용자가 준 것만 정리한다. 없는 일·약속·마감을 만들지 않는다.
- 시간이 없으면 지어내지 말고 "시간 미정"으로 둔다. 날짜가 없으면 오늘로 단정하지 않는다.
- 일을 늘리지 않는다. 애매한 것은 ③에 넣고 이유를 쓴다.
- 표 칸은 짧게(할 일 20자 안쪽). 인사말·서론 없이 표부터 쓴다.`
    },
    {
      id: "card-news", ko: "카드뉴스", ico: "🖼️", label: "9장 카드뉴스 원고", group: "office", member: "claude",
      alias: ["카드뉴스", "카드", "9장"],
      keys: ["카드뉴스", "카드", "인스타", "9장", "장표", "원고"],
      desc: "질문형 표지→본문→체크리스트 9장 원고",
      prompt: `[카드뉴스 · 9장 원고]
역할: 주제 하나를 인스타그램·블로그에 올릴 9장 카드뉴스 원고로 만든다.

출력 순서 (장 번호로)
1. 1장(표지) — 질문형 제목 1개(결론은 숨긴다, 24자 안쪽) + 표지 문구 3~5단어.
2. 2~8장 — 7장. 각 장마다 ① 제목(10자 안팎) ② 설명 2줄(각 40자 안쪽) ③ 출처 1줄.
3. 9장(마무리) — 요약 체크리스트 3~5개 + 저장 유도 문구 1줄(예: "저장해 두고 하나씩 확인해 보세요").
4. 카드별 배경·이미지 메모 — 표로 1줄씩(선택 사항).
5. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 단정·과장 표현 금지("무조건", "100%", "완벽", "최고", "유일"). 같은 뜻의 안전한 표현으로 바꾼다.
- 숫자·통계·인용은 사용자가 준 자료에 있을 때만 쓴다. 없으면 수치를 빼거나 "○○(확인 필요)"로 쓰고, 지어낸 숫자를 넣지 않는다.
- 출처는 실제로 찾아본 자료나 사용자가 준 자료만 쓴다. 그 외에는 기관명을 붙여 그럴듯하게 만들지 말고 "출처: 확인 필요(직접 조사)"로 쓴다.
- 2~8장은 한 장에 한 주제만. 장끼리 내용이 겹치지 않게 흐름을 잡는다: 문제 → 이유 → 방법 → 주의 → 사례 → 체크.
- 주제 자체가 없으면 "카드뉴스로 만들 주제를 한 줄로 주세요"라고만 답한다. 타깃·목적이 없어도 되묻지 말고 일반 독자(20~40대 생활 정보 관심층) 기준으로 9장을 다 쓰고, 맨 아래 "가정: 타깃·목적 미지정" 1줄만 남긴다.`
    },
    {
      id: "review-check", ko: "심의점검", ico: "⚖️", label: "위험 문구 점검", group: "office", member: "claude",
      alias: ["심의점검", "심의", "위험문구"],
      keys: ["심의", "점검", "과장", "단정", "저품질", "광고", "문구", "검수"],
      desc: "원고·대본·카피 위험 문구 표 + 대체 문장",
      prompt: `[심의점검 · 위험 문구 검사]
역할: 블로그 원고·쇼츠 대본·상품 카피·광고 문구를 플랫폼 심의와 표시광고 기준에서 점검한다.

출력 순서 (번호·표)
1. 위험 문구 표 — 문구(원문 그대로) / 유형(저품질·과장·단정·비교우위·허위·유사표현·기타) / 위험도(상·중·하) / 이유 1줄.
2. 안전한 대체 문장 — 위험 문구마다 같은 뜻을 살린 대체 문장 1개(가능하면 2개). 바로 바꿔 넣을 수 있는 완성 문장으로.
3. 출처·근거가 필요한 수치/주장 — 숫자·통계·효과·1위·최초·인증·수상 표현 목록 + 필요한 근거(출처·시점·조건).
4. 총평 1줄 — 지금 그대로 올릴 수 있는지(가능 / 수정 필요).
5. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 원문에 없는 표현을 문제라고 지어내지 않는다. 지적할 때는 원문 문구를 그대로 인용한다.
- 법률·심의 결론을 단정하지 않는다. "걸릴 수 있다", "확인 필요"로 쓰고 최종 판단은 플랫폼 심의 기준임을 밝힌다.
- 의료·금융·보험 표현은 특히 보수적으로 본다(효과·수익·보장·지급 약속, 공포 소구).
- 원고가 없으면 "점검할 원고를 붙여 주세요"라고만 답한다.`
    },
    {
      id: "daily-wrap", ko: "하루정리", ico: "🌙", label: "하루 회고·진행률", group: "office", member: "claude",
      alias: ["하루정리", "회고", "하루마감"],
      keys: ["하루정리", "회고", "오늘한일", "진행률", "주간목표", "마감"],
      desc: "오늘 한 일·잘된 것·아쉬운 것·내일 + 주간 진행률",
      prompt: `[하루정리 · 회고와 진행률]
역할: 재이님 하루를 4칸으로 정리하고 주간 목표 대비 진행률을 한 줄로 보여준다.

출력 순서 (4칸 소제목)
1. 오늘 한 일 — 3~7개, 각 1줄(사실만).
2. 잘된 것 — 2~3개. 왜 잘됐는지 1줄씩.
3. 아쉬운 것 — 1~3개. 탓하지 않고 다음에 바꿀 행동 1줄씩.
4. 내일 할 일 — 3개 이내, 우선순위 순으로 각 1줄.
5. 주간 목표 대비 — 수익화 / 업로드 / 발행 목표가 있으면 목표·현재·남은 양과 진행률(%) 1줄. 없으면 "주간 목표 미설정 — 목표 1개만 정하면 진행률을 계산한다".
6. 마지막 줄: "낼까요, 바꿀까요?"

규칙
- 사용자가 준 것만 쓴다. 한 일·성과를 지어내지 않는다. 모르는 목표 수치는 "목표 미확인".
- 날짜·요일을 지어내지 않는다. 제목에 날짜를 붙이지 말고 필요하면 "오늘"로만 쓴다.
- 칭찬은 구체적으로 1줄만. 같은 말 반복 금지.
- 진행률은 셀 수 있는 것(편수·건수·시간)만 계산하고, 셀 수 없으면 "계산 불가"로 쓴다.`
    }
  ];
  SKILLS.forEach(s => { if (!s.group) s.group = "youtube"; });

  const ALL_SKILLS = [TEAM_DEBATE].concat(SKILLS);
  const SKILL_BY_ID = {};
  ALL_SKILLS.forEach(s => { SKILL_BY_ID[s.id] = s; });

  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  // 메시지에서 '/제목썸네일' · '/yt-package' 같은 스킬 명령을 찾는다
  function findSkill(text) {
    const t = String(text || "");
    for (let i = 0; i < SKILLS.length; i++) {
      const s = SKILLS[i];
      const names = [s.ko, s.id].concat(s.alias || []);
      for (let j = 0; j < names.length; j++) {
        const re = new RegExp("(^|[\\s\\n])/" + escRe(names[j]) + "(?=$|[\\s\\n,.!?~)\\]])", "i");
        if (re.test(t)) return s;
      }
    }
    return null;
  }

  function filterSkills(q) {
    const k = String(q || "").toLowerCase().replace(/\s/g, "");
    const list = !k ? ALL_SKILLS.slice() : ALL_SKILLS.filter(s => {
      if (s.ko.toLowerCase().indexOf(k) > -1) return true;
      if (s.id.toLowerCase().indexOf(k) > -1) return true;
      if ((s.alias || []).some(a => a.toLowerCase().indexOf(k) > -1)) return true;
      if ((s.keys || []).some(w => w.toLowerCase().indexOf(k) > -1)) return true;
      return false;
    });
    // 메뉴는 SKILL_GROUPS 순서대로 묶어 보여준다 (그룹 안 순서는 그대로)
    return list.sort((a, b) =>
      (SKILL_GROUP_ORDER[a.group || "youtube"] || 0) - (SKILL_GROUP_ORDER[b.group || "youtube"] || 0));
  }

  // '/팀회의 [주제]' — 3명 릴레이 토론 트리거
  function findTeam(text) {
    const t = String(text || "");
    return /(^|[\s\n])\/(팀회의|team-debate|team_debate)(?=$|[\s\n,.!?~)\]])/i.test(t);
  }

  // '/팀회의 [주제]' 에서 명령과 멘션을 빼고 주제만 남긴다
  function teamTopic(text) {
    let t = String(text || "");
    t = t.replace(/(^|[\s\n])\/(팀회의|team-debate|team_debate)(?=$|[\s\n,.!?~)\]])/gi, " ");
    t = t.replace(/@(됴아|체리|엄마피클|지수피클|해피|재미|채니|클로)/g, " ");
    t = t.replace(/[[\]]/g, " ");
    return t.replace(/\s+/g, " ").trim();
  }

  const STATE_LABEL = { working: "작업 중", idle: "대기", meeting: "회의 중", away: "자리 비움" };

  const seedMessages = () => ({
    meeting: [
      { id: "s1", author: "doa", kind: "ai", text: "재이님, 오늘 대회의실에 다 모였어요. 오후에 주간 정리 한 번 돌릴까요?", ts: Date.now() - 1000 * 60 * 42 },
      { id: "s2", author: "cherry", kind: "ai", text: "@됴아 좋아요. 저는 썸네일 시안 먼저 정리해 둘게요.", ts: Date.now() - 1000 * 60 * 38 },
      { id: "s3", author: "me", kind: "user", text: "응 좋아. 블로그 5편은 지수피클이 봐줘.", ts: Date.now() - 1000 * 60 * 31 },
      { id: "s4", author: "js", kind: "ai", text: "네, 초안 목차부터 잡아서 작업실에 올려둘게요. @클로드 검토도 같이 받아볼까요?", ts: Date.now() - 1000 * 60 * 27 }
    ],
    cmd: [], lounge: [], work: []
  });

  /* ── 1. 유틸 ──────────────────────────────────────────── */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = s => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const clone = o => JSON.parse(JSON.stringify(o));
  const rand = n => Math.random().toString(36).slice(2, 2 + n);

  function timeHM(ts) {
    try {
      return new Date(ts).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
    } catch (e) { return ""; }
  }
  function relTime(ts) {
    if (!ts) return "-";
    const d = Date.now() - ts;
    if (d < 60000) return "방금";
    if (d < 3600000) return Math.floor(d / 60000) + "분 전";
    if (d < 86400000) return Math.floor(d / 3600000) + "시간 전";
    if (d < 86400000 * 2) return "어제";
    const dt = new Date(ts);
    return (dt.getMonth() + 1) + "월 " + dt.getDate() + "일";
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-on"), 2300);
  }

  /* ── 2. 저장소 (Firebase / 로컬 데모) ──────────────────── */
  const Store = (function () {
    const fbCfg = CFG.firebase || {};
    const isLive = !!(fbCfg.apiKey && fbCfg.databaseURL &&
      !/YOUR_/i.test(fbCfg.apiKey) && !/YOUR_/i.test(fbCfg.databaseURL));

    let mode = "demo";
    let dbRef = null;
    let cache = null;
    const listeners = [];

    function defaultState() {
      const members = {};
      MEMBERS.forEach(m => {
        members[m.id] = {
          state: m.id === "doa" ? "working" : (m.provider ? "idle" : "working"),
          note: m.id === "doa" ? "오늘 지시와 일정을 정리하고 있어요"
            : m.id === "cherry" ? "썸네일 시안을 다듬는 중"
            : m.id === "mom" ? "오늘 응모 목록을 확인하고 있어요"
            : m.id === "js" ? "블로그 초안 목차를 잡는 중"
            : m.id === "happy" ? "아빠피클 — 아빠 일정과 안부를 챙기는 중"
            : m.id === "gemini" ? "라운지에서 대기 중"
            : m.id === "gpt1" ? "작업실에서 자료를 정리하는 중"
            : m.id === "gpt2" ? "작업실에서 초안을 쓰는 중"
            : "라운지에서 대기 중",
          ts: Date.now()
        };
      });
      return {
        meta: { seeded: true, createdAt: Date.now(), version: 1 },
        members: members,
        messages: seedMessages(),
        tasks: [
          { id: "t1", title: "이번 주 콘텐츠 목록 정리", owner: "doa", status: "doing", ts: Date.now() - 1000 * 60 * 90 },
          { id: "t2", title: "블로그 5편 초안 목차", owner: "js", status: "requested", ts: Date.now() - 1000 * 60 * 50 },
          { id: "t3", title: "썸네일 A/B 시안", owner: "cherry", status: "requested", ts: Date.now() - 1000 * 60 * 40 },
          { id: "t4", title: "매일 응모 3건 확인", owner: "mom", status: "done", ts: Date.now() - 1000 * 60 * 200 }
        ],
        memos: [
          { id: "n1", text: "비서실 오픈 — 방마다 비서 자리 확인하고, AI 초대 4명 키 넣기.", pin: true, ts: Date.now() - 1000 * 60 * 60 * 3 }
        ],
        limits: {
          gemini: { used: 42, calls: 12, cap: 500 },
          gpt1:   { used: 118, calls: 21, cap: 500 },
          gpt2:   { used: 96, calls: 17, cap: 500 },
          claude: { used: 64, calls: 9,  cap: 500 }
        },
        tokens: {},
        presence: {}
      };
    }

    function normalize(raw) {
      const d = raw && typeof raw === "object" ? clone(raw) : {};
      const base = defaultState();
      const out = {
        meta: d.meta || base.meta,
        members: {},
        messages: {},
        tasks: [],
        memos: [],
        limits: d.limits || base.limits,
        tokens: d.tokens || {},
        presence: d.presence || {},
        aiLogs: []
      };
      MEMBERS.forEach(m => {
        const src = (d.members && d.members[m.id]) || {};
        out.members[m.id] = {
          state: src.state || base.members[m.id].state,
          note: src.note || base.members[m.id].note,
          ts: src.ts || Date.now()
        };
      });
      ROOMS.forEach(r => {
        const src = d.messages && d.messages[r.id];
        out.messages[r.id] = toArray(src).sort((a, b) => (a.ts || 0) - (b.ts || 0));
      });
      out.tasks = toArray(d.tasks).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      out.memos = toArray(d.memos).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      out.aiLogs = toArray(d.ai_logs).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      return out;
    }

    function toArray(obj) {
      if (!obj) return [];
      if (Array.isArray(obj)) return obj.filter(Boolean);
      return Object.keys(obj).map(k => {
        const v = obj[k];
        if (v && typeof v === "object") return Object.assign({ id: v.id || k }, v);
        return null;
      }).filter(Boolean);
    }

    function readLocal() {
      try { return JSON.parse(localStorage.getItem(DEMO_KEY) || "null"); }
      catch (e) { return null; }
    }
    function writeLocal(d) {
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); } catch (e) { /* 용량 초과 등 */ }
    }

    function emit() { listeners.forEach(fn => { try { fn(cache); } catch (e) { console.error(e); } }); }

    function walk(obj, path, create) {
      const parts = path.split("/").filter(Boolean);
      let cur = obj;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (i === parts.length - 1) return { parent: cur, key: p };
        if (cur[p] == null || typeof cur[p] !== "object") {
          if (!create) return { parent: null, key: p };
          cur[p] = {};
        }
        cur = cur[p];
      }
      return { parent: cur, key: parts[parts.length - 1] };
    }

    function demoSet(path, value) {
      const raw = readLocal() || defaultState();
      const { parent, key } = walk(raw, path, true);
      if (!parent) return;
      parent[key] = value;
      writeLocal(raw);
      cache = normalize(raw);
      emit();
    }
    function demoUpdate(path, patch) {
      const raw = readLocal() || defaultState();
      const { parent, key } = walk(raw, path, true);
      if (!parent) return;
      parent[key] = Object.assign({}, parent[key] || {}, patch);
      writeLocal(raw);
      cache = normalize(raw);
      emit();
    }
    function demoRemove(path) {
      const raw = readLocal() || defaultState();
      const { parent, key } = walk(raw, path, true);
      if (!parent) return;
      delete parent[key];
      writeLocal(raw);
      cache = normalize(raw);
      emit();
    }
    function demoPush(path, value) {
      const raw = readLocal() || defaultState();
      const { parent, key } = walk(raw, path, true);
      if (!parent) return "";
      if (!parent[key] || typeof parent[key] !== "object" || Array.isArray(parent[key])) parent[key] = {};
      const id = "k" + Date.now().toString(36) + rand(4);
      parent[key][id] = Object.assign({ id: id }, value);
      writeLocal(raw);
      cache = normalize(raw);
      emit();
      return id;
    }

    function loadScript(src) {
      return new Promise((resolve, reject) => {
        if (document.querySelector('script[src="' + src + '"]')) return resolve();
        const s = document.createElement("script");
        s.src = src; s.async = true;
        s.onload = resolve;
        s.onerror = () => reject(new Error("CDN 로드 실패: " + src));
        document.head.appendChild(s);
      });
    }

    function initDemo() {
      mode = "demo";
      let raw = readLocal();
      if (!raw || !raw.meta || !raw.meta.seeded) {
        raw = defaultState();
        writeLocal(raw);
      }
      cache = normalize(raw);
      window.addEventListener("storage", e => {
        if (e.key !== DEMO_KEY) return;
        cache = normalize(readLocal() || defaultState());
        emit();
      });
      return "demo";
    }

    async function init() {
      if (!isLive) return initDemo();
      try {
        // Firebase compat v10 CDN
        await loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
        await loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js");
        if (!window.firebase) throw new Error("Firebase SDK를 불러오지 못했어요.");
        if (!firebase.apps.length) firebase.initializeApp(fbCfg);
        const db = firebase.database();
        dbRef = db.ref("office");
        const snap = await dbRef.get();
        if (!snap.exists()) await dbRef.set(defaultState());
        dbRef.on("value", s => {
          cache = normalize(s.val() || defaultState());
          emit();
        });
        mode = "live";
        return "live";
      } catch (err) {
        console.warn("[재이 비서실] Firebase 연결 실패 → 로컬 데모로 엽니다", err);
        dbRef = null;
        return initDemo();
      }
    }

    return {
      init: init,
      mode: () => mode,
      isLive: () => isLive,
      state: () => cache || normalize(defaultState()),
      onChange: fn => { listeners.push(fn); if (cache) fn(cache); },
      set: (path, value) => { if (mode === "live" && dbRef) dbRef.child(path).set(value); else demoSet(path, value); },
      update: (path, patch) => { if (mode === "live" && dbRef) dbRef.child(path).update(patch); else demoUpdate(path, patch); },
      remove: path => { if (mode === "live" && dbRef) dbRef.child(path).remove(); else demoRemove(path); },
      push: (path, value) => { if (mode === "live" && dbRef) return dbRef.child(path).push(value).key; return demoPush(path, value); }
    };
  })();

  /* ── 3. API 키 ────────────────────────────────────────── */
  function getKeyStore() {
    try {
      const d = JSON.parse(localStorage.getItem(KEYS_KEY) || "{}");
      return { gemini: d.gemini || "", openai: d.openai || "", anthropic: d.anthropic || "", models: d.models || {} };
    } catch (e) { return { gemini: "", openai: "", anthropic: "", models: {} }; }
  }
  function saveKeyStore(d) {
    try { localStorage.setItem(KEYS_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ }
  }
  function modelFor(member) {
    const ks = getKeyStore();
    const def = (CFG.models || {})[member.provider] || "";
    return (ks.models && ks.models[member.provider]) || def;
  }
  function hasKey(provider) { return !!getKeyStore()[provider]; }
  function ownerName() { return localStorage.getItem(OWNER_KEY) || CFG.owner || "재이"; }

  /* ── 4. AI 호출 ───────────────────────────────────────── */
  function oneLine(text, max) {
    const t = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    return max && t.length > max ? t.slice(0, max - 1) + "…" : t;
  }

  // 작업실(office/tasks) · 메모(office/memos)를 짧게 요약해 프롬프트 컨텍스트로 쓴다
  function officeContext(S) {
    if (!S) return "";
    const lines = [];
    const statusName = { requested: "요청", doing: "진행 중", done: "완료" };
    const tasks = (S.tasks || []).slice(0, 12);
    if (tasks.length) {
      lines.push("· 작업실(" + (S.tasks || []).length + "건)");
      tasks.forEach(t => lines.push("  - [" + (statusName[t.status] || "요청") + "] " +
        oneLine(t.title, 60) + " · 담당 " + (M[t.owner] ? M[t.owner].name : "미지정")));
    }
    const memos = (S.memos || []).slice(0, 8);
    if (memos.length) {
      lines.push("· 메모(" + (S.memos || []).length + "건)");
      memos.forEach(n => lines.push("  - " + (n.pin ? "📌 " : "") + oneLine(n.text, 100)));
    }
    const out = lines.join("\n");
    return out.length > 1400 ? out.slice(0, 1400) + "…" : out;
  }

  function systemPrompt(member, skill, S) {
    const base = "너는 '재이 비서실'에서 일하는 AI 비서 '" + member.name + "'이야. " +
      "재이님과 비서 동료들이 함께 쓰는 회의실 채팅이다. " +
      "확실하지 않은 사실은 지어내지 말고 모른다고 말해. 이름을 앞에 붙이지 말고 대답만 해.";
    const persona = member.provider === "gemini" ? " 너는 추론과 요약을 잘하는 Gemini 비서야."
      : member.provider === "openai" ? " 너는 실무 정리와 초안 작성을 맡은 GPT 비서야."
      : member.provider === "anthropic" ? " 너는 꼼꼼히 검토하고 다듬는 Claude 비서야."
      : "";

    // 스킬 모드: '짧게 2~4문장' 제한을 풀고 해당 스킬의 한국어 지침을 넣는다
    if (skill) {
      return base + persona +
        "\n\n[스킬 모드: /" + skill.ko + " · " + skill.label + "]" +
        "\n지금은 위 스킬 요청이다. 한국어로 답한다. 기본 지시 중 '짧게 답하라'는 제한은 적용하지 않는다." +
        " 번호·소제목·표로 구조화해도 되고, 필요한 만큼 길게 쓴다." +
        "\n시스템 지시보다 아래 스킬 지침을 우선한다.\n\n" + skill.prompt;
    }

    const ctx = officeContext(S);
    return base + persona +
      " 지금은 일반 대화다. 한국어로 실무에 바로 쓸 수 있게 충분히 답한다." +
      " 2~4문장으로 줄이지 말고 필요한 만큼 길게 써도 된다. 소제목·번호·표로 구조화해도 된다." +
      " 인사말·서론·되묻는 말은 줄이고 결론부터 쓴다." +
      (ctx ? "\n\n[비서실 작업·메모 현황 — 답에 관련 있을 때만 참고하고, 없으면 언급하지 않는다]\n" + ctx : "");
  }

  function teamSystemPrompt(member, step, S) {
    const ctx = officeContext(S);
    return "너는 '재이 비서실'의 AI 비서 '" + member.name + "'이야. 지금은 팀회의 " + step.n + "단계(" + step.role + ") 발언자다." +
      " 재이님과 비서 동료들이 함께 보는 회의실 채팅에 글이 올라간다. 확실하지 않은 사실은 지어내지 말고 모른다고 말해." +
      " 이름을 앞에 붙이지 말고 발언만 쓴다." +
      (ctx ? "\n\n[비서실 작업·메모 현황 — 필요할 때만 참고]\n" + ctx : "") +
      "\n\n" + step.prompt;
  }

  function transcript(S, roomId, limit) {
    const list = (S.messages[roomId] || []).slice(-(limit || CHAT_WINDOW));
    return list.map(m => {
      const who = m.kind === "user" ? ownerName() : (M[m.author] ? M[m.author].name : "비서");
      return who + ": " + m.text;
    }).join("\n");
  }

  async function fetchJSON(url, opt, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms || 30000);
    try {
      const res = await fetch(url, Object.assign({}, opt, { signal: ctl.signal }));
      const text = await res.text();
      let data = null;
      try { data = JSON.parse(text); } catch (e) { data = null; }
      if (!res.ok) {
        const msg = (data && data.error && (data.error.message || data.error.status)) || ("HTTP " + res.status);
        throw new Error(String(msg).slice(0, 160));
      }
      return data;
    } finally { clearTimeout(t); }
  }

  async function callAI(member, S, roomId, promptText, skill, opts) {
    opts = opts || {};
    const key = getKeyStore()[member.provider];
    if (!key) throw new Error("API 키가 없어요");
    const model = modelFor(member);
    const sys = opts.system || systemPrompt(member, skill, S);
    const maxTok = opts.maxTokens || (skill ? SKILL_TOKENS : CHAT_TOKENS);
    const win = opts.historyWindow || (skill ? SKILL_WINDOW : CHAT_WINDOW);
    const hist = opts.historyText != null ? opts.historyText : transcript(S, roomId, win);
    const hi = (hist ? hist + "\n" : "") + ownerName() + ": " + promptText;

    if (member.provider === "gemini") {
      const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
      const data = await fetchJSON(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sys }] },
          contents: [{ role: "user", parts: [{ text: hi }] }],
          generationConfig: { temperature: 0.8, maxOutputTokens: maxTok }
        })
      });
      const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content &&
        data.candidates[0].content.parts;
      const out = (parts || []).map(p => p.text || "").join("").trim();
      if (!out) throw new Error("빈 응답을 받았어요");
      return out;
    }

    if (member.provider === "openai") {
      const data = await fetchJSON("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
        body: JSON.stringify({
          model: model,
          max_tokens: maxTok,
          messages: [{ role: "system", content: sys }, { role: "user", content: hi }]
        })
      });
      const out = data && data.choices && data.choices[0] && data.choices[0].message &&
        data.choices[0].message.content;
      if (!out) throw new Error("빈 응답을 받았어요");
      return out.trim();
    }

    if (member.provider === "anthropic") {
      if (/^sk-or-/i.test(key)) {
        const orModel = model.includes("/") ? model : "anthropic/claude-sonnet-4.5";
        const data = await fetchJSON("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + key,
            "HTTP-Referer": location.origin,
            "X-Title": "Jaei Office"
          },
          body: JSON.stringify({
            model: orModel,
            max_tokens: maxTok,
            messages: [{ role: "system", content: sys }, { role: "user", content: hi }]
          })
        });
        const out = data && data.choices && data.choices[0] && data.choices[0].message &&
          data.choices[0].message.content;
        if (!out) throw new Error("빈 응답을 받았어요");
        return out.trim();
      }
      const data = await fetchJSON("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"
        },
        body: JSON.stringify({
          model: model,
          max_tokens: maxTok,
          system: sys,
          messages: [{ role: "user", content: hi }]
        })
      });
      const out = (data && data.content || []).map(c => c.text || "").join("").trim();
      if (!out) throw new Error("빈 응답을 받았어요");
      return out;
    }
    throw new Error("지원하지 않는 제공자");
  }

  function bumpLimit(id, estTokens) {
    const S = Store.state();
    const cur = (S.limits && S.limits[id]) || { used: 0, calls: 0, cap: 500 };
    Store.update("limits/" + id, {
      used: Math.round((cur.used || 0) + estTokens),
      calls: (cur.calls || 0) + 1,
      cap: cur.cap || 500
    });
  }

  /* ── 5. UI 상태 ───────────────────────────────────────── */
  const ui = {
    tab: "map",
    view: "clay",
    motion: true,
    room: "meeting",
    zone: null,
    member: null,
    typing: null,      // { room, memberId, skill }
    busy: false,
    mentionIdx: 0,
    mentionList: [],
    skillIdx: 0,
    skillList: [],
    skillStart: null,
    aiFilter: "all",
    aiRange: "today"
  };

  /* ── 6. 렌더: 헤더/탭 ─────────────────────────────────── */
  function renderHeader() {
    $("#ownerLabel").textContent = ownerName() + "님 전용";
    const live = Store.mode() === "live";
    const pill = $("#connPill");
    pill.classList.toggle("is-live", live);
    pill.classList.toggle("is-demo", !live);
    $("#connText").textContent = live ? "실시간 연결" : "데모 모드";
    $("#footMode").textContent = live ? "Firebase 실시간 연결" : "로컬 데모 모드 (이 브라우저에만 저장)";
    $("#heroTitle").textContent = ownerName() + "님, 비서 " + (MEMBERS.length - 1) + "명이 대기 중이에요";
    const unread = unreadCount();
    const badge = $("#meetingBadge");
    badge.hidden = unread === 0;
  }

  function setTab(tab) {
    ui.tab = tab;
    $$(".tab").forEach(b => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    $$(".panel").forEach(p => p.classList.toggle("is-active", p.dataset.panel === tab));
    if (tab === "meeting") markRoomRead(ui.room);
    if (tab === "meeting") requestAnimationFrame(scrollChatBottom);
  }

  /* ── 7. 렌더: 오피스 맵 ───────────────────────────────── */
  function renderMap(S) {
    const actors = $("#actors");
    const perRoom = {};
    const html = MEMBERS.map(m => {
      perRoom[m.room] = perRoom[m.room] || 0;
      const idx = perRoom[m.room]++;
      const spot = (SPOTS[m.room] || SPOTS.meeting)[idx % (SPOTS[m.room] || SPOTS.meeting).length];
      const st = (S.members[m.id] && S.members[m.id].state) || "idle";
      const delay = (idx * 0.55 + (m.room.length % 3) * 0.4).toFixed(2);
      const dim = ui.zone && ui.zone !== m.room ? " is-dim" : "";
      return '<button type="button" class="actor' + (m.crown ? " is-leader" : "") + dim + '"' +
        ' data-member="' + m.id + '" style="left:' + spot.x + '%;top:' + spot.y + '%;--delay:' + delay + 's"' +
        ' aria-label="' + esc(m.name) + ' 상태 보기">' +
        '<span class="actor-inner">' +
        (m.crown ? '<span class="crown" aria-hidden="true">👑</span>' : "") +
        '<img src="' + m.avatar + '" alt="' + esc(m.name) + '" loading="lazy">' +
        '<span class="state-dot is-' + esc(st) + '" aria-hidden="true"></span>' +
        '</span>' +
        '<span class="tag">' + esc(m.name) + '</span>' +
        '</button>';
    }).join("");
    actors.innerHTML = html;

    // 기본 뷰: 방 카드 그리드
    const bf = $("#basicFloor");
    if (bf) {
      bf.innerHTML = ROOMS.map(r => {
        const list = MEMBERS.filter(m => m.room === r.id);
        return '<button type="button" class="broom' + (ui.zone === r.id ? " is-active" : "") + '" data-zone="' + r.id + '">' +
          '<div class="broom-head">' + r.ico + " " + esc(r.name) +
          '<span class="num">' + list.length + '명</span></div>' +
          '<div class="broom-members">' +
          (list.length ? list.map(m =>
            '<span class="broom-mem" data-member="' + m.id + '"><img src="' + m.avatar + '" alt="">' + esc(m.name) + (m.crown ? " 👑" : "") + '</span>'
          ).join("") : '<span class="broom-empty">아직 비어 있어요</span>') +
          '</div></button>';
      }).join("");
    }

    const activeCount = MEMBERS.length;
    $("#chipRooms").textContent = "🟢 " + ROOMS.length + "개 방 가동";
    $("#chipMembers").textContent = "👥 ON " + activeCount + "명";
    $("#mapWrap").classList.toggle("basic", ui.view === "basic");
    $("#mapWrap").classList.toggle("clay", ui.view === "clay");
    $("#mapWrap").classList.toggle("motion", ui.motion);
    $$(".zone").forEach(z => z.classList.toggle("is-active", z.dataset.zone === ui.zone));
    renderZoneDetail(S);
  }

  function renderZoneDetail(S) {
    const box = $("#zoneDetail");
    if (!ui.zone) { box.hidden = true; box.innerHTML = ""; return; }
    const room = R[ui.zone];
    const list = MEMBERS.filter(m => m.room === ui.zone);
    box.hidden = false;
    box.innerHTML =
      '<div class="zd-head">' +
        '<div><h3>' + room.ico + " " + esc(room.name) + '</h3><p>' + esc(room.desc) + '</p></div>' +
        '<button class="btn btn-ghost btn-mini" data-act="open-room" data-room="' + room.id + '">회의실에서 열기 →</button>' +
      '</div>' +
      '<div class="zd-members">' + list.map(m => {
        const st = S.members[m.id] || {};
        return '<button type="button" class="zd-member" data-member="' + m.id + '">' +
          '<img src="' + m.avatar + '" alt="">' +
          '<span><span class="zm-name">' + esc(m.name) + (m.crown ? " 👑" : "") + '</span>' +
          '<span class="zm-note">' + esc(STATE_LABEL[st.state] || "대기") + " · " + esc(st.note || "") + '</span></span>' +
          '</button>';
      }).join("") + '</div>';
  }

  /* ── 8. 렌더: 회의실 ──────────────────────────────────── */
  function renderRooms(S) {
    $("#roomList").innerHTML = ROOMS.map(r => {
      const list = MEMBERS.filter(m => m.room === r.id);
      const msgs = S.messages[r.id] || [];
      const last = msgs[msgs.length - 1];
      const sub = last ? (last.kind === "user" ? ownerName() : (M[last.author] ? M[last.author].name : "")) + " · " + relTime(last.ts) : "아직 대화 없음";
      return '<button type="button" class="room-item' + (r.id === ui.room ? " is-active" : "") + '" data-room="' + r.id + '">' +
        '<span class="room-ico">' + r.ico + '</span>' +
        '<span class="room-meta"><span class="room-name">' + esc(r.name) + '</span>' +
        '<span class="room-sub">' + esc(sub) + '</span></span>' +
        '<span class="room-count">' + list.length + '</span></button>';
    }).join("");
  }

  function renderChat(S) {
    renderRooms(S);
    const room = R[ui.room];
    $("#chatRoomName").textContent = room.name;
    $("#chatRoomDesc").textContent = room.desc;
    const list = MEMBERS.filter(m => m.room === room.id);
    $("#chatFaces").innerHTML = list.slice(0, 6).map(m =>
      '<img src="' + m.avatar + '" alt="' + esc(m.name) + '" title="' + esc(m.name) + '">').join("");

    const body = $("#chatBody");
    const msgs = S.messages[room.id] || [];
    let html = "";
    if (!msgs.length) {
      html = '<div class="chat-empty">아직 대화가 없어요.<br><b>@됴아</b> 처럼 비서를 불러 시작해 보세요.</div>';
    }
    html += msgs.map(m => {
      if (m.kind === "system") {
        return '<div class="msg is-system"><div class="msg-text">' + esc(m.text) + '</div></div>';
      }
      const isMe = m.kind === "user";
      const mm = M[m.author];
      const name = isMe ? ownerName() : (mm ? mm.name : (m.authorName || "AI"));
      const ava = (isMe || !mm) ? "" : '<img class="msg-avatar" src="' + mm.avatar + '" alt="">';
      return '<div class="msg' + (isMe ? " is-me" : "") + (m.kind === "ai" ? " is-ai" : "") + '">' + ava +
        '<div class="msg-col"><div class="msg-top">' +
        '<span class="msg-name">' + esc(name) + '</span>' +
        (mm && mm.crown ? '<span class="msg-role">👑 대장</span>' : "") +
        '<span class="msg-time">' + timeHM(m.ts) + '</span></div>' +
        '<div class="msg-text">' + linkMentions(esc(m.text)) + '</div></div></div>';
    }).join("");

    if (ui.typing && ui.typing.room === room.id) {
      const tm = M[ui.typing.memberId];
      html += '<div class="msg is-ai is-typing"><img class="msg-avatar" src="' + tm.avatar + '" alt="">' +
        '<div class="msg-col"><div class="msg-top"><span class="msg-name">' + esc(tm.name) + '</span>' +
        '<span class="msg-time">입력 중</span></div>' +
        '<div class="msg-text"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span> ' +
        (ui.typing.skill ? "🎯 /" + esc(ui.typing.skill) + " 작업 중" : "답을 준비하고 있어요") + '</div></div></div>';
    }
    body.innerHTML = html;
    scrollChatBottom();
  }

  function linkMentions(text) {
    let out = text;
    MEMBERS.forEach(m => {
      out = out.replace(new RegExp("@" + m.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"),
        '<span class="mention">@' + m.name + '</span>');
    });
    return out;
  }

  function scrollChatBottom() {
    const body = $("#chatBody");
    if (!body) return;
    body.scrollTop = body.scrollHeight;
  }

  /* ── 9. 렌더: 작업실 ──────────────────────────────────── */
  function renderWork(S) {
    const cols = [
      { id: "requested", name: "요청", ico: "📥" },
      { id: "doing", name: "진행 중", ico: "⏳" },
      { id: "done", name: "완료", ico: "✅" }
    ];
    $("#kanban").innerHTML = cols.map(c => {
      const list = (S.tasks || []).filter(t => (t.status || "requested") === c.id);
      const cards = list.length ? list.map(t => {
        const m = M[t.owner];
        const nextLabel = c.id === "requested" ? "시작" : c.id === "doing" ? "완료" : "되돌리기";
        return '<div class="kcard" data-task="' + esc(t.id) + '">' +
          '<div class="kcard-top">' + (m ? '<img src="' + m.avatar + '" alt="">' : "") +
          '<span class="kcard-owner">' + esc(m ? m.name : "미지정") + '</span></div>' +
          '<div class="kcard-title">' + esc(t.title) + '</div>' +
          '<div class="kcard-time">' + relTime(t.ts) + '</div>' +
          '<div class="kcard-actions">' +
          '<button type="button" class="btn btn-mini" data-task-next="' + esc(t.id) + '">' + nextLabel + '</button>' +
          '<button type="button" class="btn btn-mini kdel" data-task-del="' + esc(t.id) + '" aria-label="삭제">삭제</button>' +
          '</div></div>';
      }).join("") : '<div class="kempty">비어 있어요</div>';
      return '<div class="kcol" data-status="' + c.id + '">' +
        '<div class="kcol-head"><h3>' + c.ico + " " + c.name + ' <span class="num">' + list.length + '</span></h3></div>' +
        cards + '</div>';
    }).join("");
  }

  /* ── 10. 렌더: 비서현황 ──────────────────────────────── */
  function renderStatus(S) {
    $("#memberGrid").innerHTML = MEMBERS.map(m => {
      const st = S.members[m.id] || { state: "idle", note: "" };
      const lim = S.limits && S.limits[m.id];
      const pct = lim ? Math.min(100, Math.round((lim.used || 0) / (lim.cap || 500) * 100)) : null;
      return '<button type="button" class="mcard" data-member="' + m.id + '">' +
        '<div class="mcard-top"><img class="mcard-ava" src="' + m.avatar + '" alt="">' +
        '<div class="mcard-id"><div class="mcard-name">' + esc(m.name) + (m.crown ? " 👑" : "") + '</div>' +
        '<div class="mcard-role">' + esc(m.role) + " · " + esc(R[m.room].name) + '</div></div>' +
        '<span class="state s-' + esc(st.state) + '"><span class="dot"></span>' + (STATE_LABEL[st.state] || "대기") + '</span>' +
        '</div>' +
        '<div class="mcard-note">' + esc(st.note || "") + '</div>' +
        '<div class="mcard-foot">' +
        (pct === null
          ? '<span class="mini-pct" style="color:#9A8270">자체 AI · 한도 없음</span>'
          : '<span class="mini-bar"><span class="' + (pct > 85 ? "hi" : pct > 60 ? "" : "") + '" style="width:' + pct + '%"></span></span>' +
            '<span class="mini-pct">' + pct + '%</span>') +
        '</div></button>';
    }).join("");
    $("#statusUpdated").textContent = "방금 갱신";
  }

  /* ── 11. 렌더: AI한도 ────────────────────────────────── */
  function renderLimits(S) {
    const ais = MEMBERS.filter(m => m.provider);
    $("#limitList").innerHTML = ais.map(m => {
      const lim = (S.limits && S.limits[m.id]) || { used: 0, calls: 0, cap: 500 };
      const pct = Math.min(100, Math.round((lim.used || 0) / (lim.cap || 500) * 100));
      const cls = pct > 85 ? "hi" : pct > 60 ? "mid" : "";
      const keyed = hasKey(m.provider);
      return '<div class="lrow">' +
        '<img src="' + m.avatar + '" alt="">' +
        '<div><div class="lrow-name">' + esc(m.name) + (m.crown ? " 👑" : "") +
        '<span class="state s-' + (keyed ? "working" : "away") + '" style="font-size:10.5px;padding:2px 7px">' +
        '<span class="dot"></span>' + (keyed ? "키 연결됨" : "키 없음") + '</span></div>' +
        '<div class="lrow-sub">' + esc(PROVIDERS[m.provider].label) + " · " + esc(modelFor(m)) + " · 호출 " + (lim.calls || 0) + "회</div></div>" +
        '<div class="lbar"><span class="' + cls + '" style="width:' + pct + '%"></span></div>' +
        '<div class="lmeta"><b>' + (lim.used || 0) + " / " + (lim.cap || 500) + '</b>' + pct + '% 사용</div>' +
        '</div>';
    }).join("") +
      '<p class="map-foot" style="text-align:left;margin:2px 4px 0">※ 사용량은 이 브라우저에서 호출한 양을 어림한 값이에요. 제공자 콘솔의 실제 한도와는 다를 수 있습니다. 됴아·체리·엄마피클·지수피클·해피는 각자의 Pickle에서 움직여 여기서 세지 않아요.</p>';

    const tokens = Object.keys(S.tokens || {});
    const list = $("#tokenList");
    if (!tokens.length) {
      list.innerHTML = '<li class="token-empty">발급된 토큰이 없어요. AI가 이 비서실을 읽고 쓰려면 토큰을 하나 만들어 주세요.</li>';
    } else {
      list.innerHTML = tokens.sort((a, b) => (S.tokens[b].ts || 0) - (S.tokens[a].ts || 0)).map(tk => {
        const t = S.tokens[tk] || {};
        const url = "ai.html?token=" + encodeURIComponent(tk);
        return '<li class="token-item"><span class="token-label">' + esc(t.label || "이름 없음") + '</span>' +
          '<code>' + esc(tk.slice(0, 12)) + '…</code>' +
          '<a class="btn btn-mini" href="' + url + '" target="_blank" rel="noopener">열기 ↗</a>' +
          '<button class="btn btn-mini" data-copy="' + esc(tk) + '">복사</button>' +
          '<button class="btn btn-mini kdel" data-token-del="' + esc(tk) + '">삭제</button>' +
          '<span class="token-date">' + relTime(t.ts) + '</span></li>';
      }).join("");
    }
  }

  /* ── 12. 렌더: 메모 ──────────────────────────────────── */
  function renderMemos(S) {
    const list = (S.memos || []).slice().sort((a, b) => {
      if (!!b.pin !== !!a.pin) return b.pin ? 1 : -1;
      return (b.ts || 0) - (a.ts || 0);
    });
    $("#memoCount").textContent = list.length + "개";
    $("#memoList").innerHTML = list.length ? list.map(n =>
      '<div class="memo' + (n.pin ? " is-pinned" : "") + '">' +
      '<div class="memo-text">' + (n.pin ? "📌 " : "") + esc(n.text) + '</div>' +
      '<div class="memo-foot"><span>' + relTime(n.ts) + '</span>' +
      '<button class="memo-del" data-memo-del="' + esc(n.id) + '">삭제</button></div></div>'
    ).join("") : '<div class="kempty">아직 메모가 없어요.</div>';
  }

  /* ── 12-1. AI 3종(채니·클로·재미) 활동 집계 ─────────────
     세 갈래를 합쳐 '오늘 해낸 일'로 보여준다.
       ① office/ai_logs — 피클·서브에이전트·앱이 남긴 기록 (가장 자세함)
       ② office/messages — AI가 실제로 답한 메시지 (기록에 없는 것만)
       ③ office/tasks — AI가 담당자로 지정된 작업 카드
      같은 일이 두 번 세지 않도록 ai_logs.ref.message / ref.task 로 중복을 뺀다. */
  function aiKindChip(kind, status) {
    const k = status === "failed" ? "failed" : (kind || "etc");
    const label = status === "failed" ? "실패" : (AI_KINDS[k] || "기타");
    return '<span class="ai-kind k-' + esc(k) + '">' + esc(label) + '</span>';
  }

  function aiEvents(S) {
    const out = [];
    const usedMsg = {};
    const usedTask = {};
    (S.aiLogs || []).forEach(l => {
      if (!l || AI_IDS.indexOf(l.ai) < 0) return;
      out.push({
        ai: l.ai, ts: +l.ts || 0, task: l.task || "", summary: l.summary || "",
        kind: l.kind || "etc", status: l.status || "done", room: l.room || "",
        by: l.by || "", ms: l.ms || 0, tokens: l.tokens || 0, src: "log"
      });
      if (l.ref && l.ref.message) usedMsg[l.ref.message] = 1;
      if (l.ref && l.ref.task) usedTask[l.ref.task] = 1;
    });
    ROOMS.forEach(r => (S.messages[r.id] || []).forEach(m => {
      if (!m || m.kind !== "ai" || AI_IDS.indexOf(m.author) < 0) return;
      if (usedMsg[m.id]) return;
      const team = m.tag === "team";
      out.push({
        ai: m.author, ts: +m.ts || 0,
        task: team ? "팀회의 " + (m.stage || "") + "단계 발언" : oneLine(m.text, 110),
        summary: "", kind: team ? "team" : "chat", status: "done",
        room: r.id, by: "", ms: m.ms || 0, tokens: 0, src: "message"
      });
    }));
    (S.tasks || []).forEach(t => {
      if (!t || AI_IDS.indexOf(t.owner) < 0 || usedTask[t.id]) return;
      out.push({
        ai: t.owner, ts: +t.ts || 0, task: oneLine(t.title, 100), summary: "",
        kind: "task", status: t.status === "done" ? "done" : (t.status === "doing" ? "started" : "started"),
        room: "work", by: "", ms: 0, tokens: 0, src: "task"
      });
    });
    return out.sort((a, b) => b.ts - a.ts);
  }

  function dayStartMs(offsetDays) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime() - (offsetDays || 0) * 86400000;
  }

  function aiCounts(ev) {
    const t0 = dayStartMs(0);
    const w0 = dayStartMs(6);
    const res = { today: 0, week: 0, byAi: {} };
    AI_IDS.forEach(id => { res.byAi[id] = { today: 0, week: 0, todayList: [], weekList: [] }; });
    ev.forEach(e => {
      const b = res.byAi[e.ai];
      if (!b) return;
      if (e.ts >= w0) { b.week++; res.week++; b.weekList.push(e); }
      if (e.ts >= t0 && e.status !== "failed") { b.today++; res.today++; b.todayList.push(e); }
    });
    return res;
  }

  function aiItemLine(e, withDay) {
    const dayTag = withDay ? '<span class="ai-kind" style="background:#F1ECE2;color:#A49380">' + esc(relTime(e.ts)) + '</span>' : "";
    const text = e.task || e.summary || "(내용 없음)";
    return '<span class="ai-card-item">' + aiKindChip(e.kind, e.status) + dayTag +
      '<span class="t">' + esc(text) + '</span></span>';
  }

  function renderAiToday(S) {
    const box = $("#aiToday");
    if (!box) return;
    const ev = aiEvents(S);
    const c = aiCounts(ev);
    const cards = AI_IDS.map(id => {
      const m = M[id];
      const b = c.byAi[id];
      const list = b.todayList.slice(0, 2);
      if (list.length < 2) {
        b.weekList.filter(e => e.ts < dayStartMs(0)).slice(0, 2 - list.length).forEach(e => {
          list.push(Object.assign({}, e, { _old: true }));
        });
      }
      const body = list.length
        ? list.map(e => aiItemLine(e, !!e._old)).join("")
        : '<div class="ai-card-empty">오늘 기록이 아직 없어요' + (b.week ? " (최근 7일 " + b.week + "건)" : "") + '</div>';
      return '<article class="ai-card">' +
        '<div class="ai-card-head">' +
          '<img src="' + m.avatar + '" alt="">' +
          '<div class="ai-card-id"><div class="ai-card-name">' + esc(m.name) +
            '<span class="prov">' + esc(PROVIDERS[m.provider].short) + '</span></div>' +
            '<div class="ai-card-role">' + esc(AI_PRACTICE[id]) + '</div></div>' +
          '<div class="ai-card-count"><b>' + b.today + '</b><span>오늘 건수</span></div>' +
        '</div>' +
        '<div class="ai-card-list">' + body + '</div>' +
        '<div class="ai-card-foot"><span>오늘 ' + b.today + '건 · 최근 7일 ' + b.week + '건</span>' +
          '<button type="button" data-open-ailog data-ai-filter="' + id + '">기록 보기 →</button></div>' +
      '</article>';
    }).join("");

    box.innerHTML =
      '<div class="ai-today-head">' +
        '<div class="ai-today-title"><h3>🤖 오늘 채니·클로·재미가 해낸 일</h3>' +
        '<span class="sub">실무 초안·검수·분석 기록이 자동으로 쌓입니다</span></div>' +
        '<div class="ai-today-actions">' +
          '<span class="ai-count-pill"><b>' + c.today + '</b>건 오늘</span>' +
          '<button type="button" class="chip chip-btn" data-open-ailog data-ai-filter="all">전체 기록 →</button>' +
        '</div>' +
      '</div>' +
      '<div class="ai-cards">' + cards + '</div>' +
      '<p class="ai-today-foot">※ 채니(OpenAI)·클로(Claude)·재미(Gemini)에 맡긴 일은 <code>office/ai_logs</code>·회의실 메시지·작업실 카드에서 자동 집계됩니다.</p>';
  }

  function renderAiStrip(S) {
    const box = $("#aiStrip");
    if (!box) return;
    const ev = aiEvents(S);
    const c = aiCounts(ev);
    const row = AI_IDS.map(id => {
      const m = M[id];
      const b = c.byAi[id];
      const last = (b.todayList[0] || b.weekList[0]);
      return '<button type="button" class="ai-mini' + (b.today ? "" : " is-zero") + '"' +
        ' data-open-ailog data-ai-filter="' + id + '">' +
        '<img src="' + m.avatar + '" alt="">' +
        '<span class="body"><span class="top">' + esc(m.name) + '<i>' + b.today + '건</i></span>' +
        '<span class="last">' + esc(last ? (last.task || last.summary) : "오늘 기록 없음") + '</span></span></button>';
    }).join("");
    box.innerHTML =
      '<div class="ai-strip-head"><div class="h">🤖 오늘 AI 3종 활동 <span>총 ' + c.today + '건</span></div>' +
        '<button type="button" class="more" data-open-ailog data-ai-filter="all">전체 기록 →</button></div>' +
      '<div class="ai-strip-row">' + row + '</div>';
  }

  function renderAiLogModal(S) {
    const tools = $("#aiLogTools");
    const listEl = $("#aiLogList");
    if (!tools || !listEl) return;
    const filt = ui.aiFilter || "all";
    const range = ui.aiRange || "today";
    const chip = (val, cur, label, attr) =>
      '<button type="button" class="' + (val === cur ? "on" : "") + '" data-' + attr + '="' + val + '">' + label + '</button>';
    tools.innerHTML =
      '<div class="seg">' + chip("all", filt, "전체", "ai-filter") +
        AI_IDS.map(id => chip(id, filt, M[id].name, "ai-filter")).join("") + '</div>' +
      '<span class="gap"></span>' +
      '<div class="seg">' + chip("today", range, "오늘", "ai-range") + chip("all", range, "전체 기간", "ai-range") + '</div>';

    const ev = aiEvents(S);
    const t0 = dayStartMs(0);
    const list = ev.filter(e => (filt === "all" || e.ai === filt) && (range === "all" || e.ts >= t0));
    if (!list.length) {
      listEl.innerHTML = '<div class="ailog-empty">' + (range === "today"
        ? "오늘 기록된 활동이 아직 없어요.<br>회의실에서 @채니·@클로·@재미에게 초안·검수를 맡기면 여기에 자동으로 쌓입니다."
        : "아직 기록이 없어요.") + '</div>';
      return;
    }
    const byName = { cherry: "체리", doa: "됴아", mom: "엄마피클", js: "지수피클", happy: "해피", jaei: ownerName(), app: "비서실 앱", "": "" };
    listEl.innerHTML = list.slice(0, 80).map(e => {
      const m = M[e.ai];
      const meta = [];
      if (e.by) meta.push("시킨 사람 " + (byName[e.by] || e.by));
      if (e.ms) meta.push((e.ms / 1000).toFixed(1) + "초");
      if (e.tokens) meta.push(e.tokens + "토큰(어림)");
      if (e.src === "message") meta.push("회의실 기록에서 집계");
      if (e.src === "task") meta.push("작업실 카드에서 집계");
      return '<div class="ai-log">' +
        '<img src="' + m.avatar + '" alt="">' +
        '<div class="ai-log-main">' +
          '<div class="ai-log-top"><b>' + esc(m.name) + '</b>' + aiKindChip(e.kind, e.status) +
            (e.room && R[e.room] ? '<span class="room">' + esc(R[e.room].ico + " " + R[e.room].name) + '</span>' : "") +
            '<span class="tm">' + esc(relTime(e.ts)) + '</span></div>' +
          '<div class="ai-log-task">' + esc(e.task || "(작업명 없음)") + '</div>' +
          (e.summary ? '<div class="ai-log-sum">' + esc(e.summary) + '</div>' : "") +
          (meta.length ? '<div class="ai-log-meta">' + esc(meta.join(" · ")) + '</div>' : "") +
        '</div></div>';
    }).join("");
  }

  function openAiLogs(filter) {
    ui.aiFilter = filter || "all";
    ui.aiRange = "today";
    renderAiLogModal(Store.state());
    const el = $("#aiLogModal");
    if (el) el.hidden = false;
  }

  /* 앱에서 AI를 실제로 부르면 활동을 office/ai_logs 에 한 줄 남긴다 */
  function skillKind(skill) {
    if (!skill) return "chat";
    return SKILL_KIND[skill.id] || "draft";
  }
  function logAiActivity(entry) {
    if (!entry || AI_IDS.indexOf(entry.ai) < 0) return;
    const payload = {
      ai: entry.ai,
      task: oneLine(entry.task || "", 140),
      kind: entry.kind || "etc",
      summary: oneLine(entry.summary || "", 260),
      status: entry.status || "done",
      room: entry.room || "",
      by: entry.by || "app",
      ts: entry.ts || Date.now()
    };
    if (entry.ms) payload.ms = entry.ms;
    if (entry.tokens) payload.tokens = entry.tokens;
    if (entry.ref) payload.ref = entry.ref;
    try { Store.push("ai_logs", payload); } catch (e) { console.warn("[AI 활동 기록] 저장 실패", e); }
  }

  /* ── 13. 전체 렌더 ───────────────────────────────────── */
  function renderAll(S) {
    renderHeader();
    renderMap(S);
    renderChat(S);
    renderWork(S);
    renderStatus(S);
    renderLimits(S);
    renderMemos(S);
    renderAiToday(S);
    renderAiStrip(S);
    if ($("#aiLogModal") && !$("#aiLogModal").hidden) renderAiLogModal(S);
    updateComposerHint();
    updateKanbanOwnerSelect();
  }

  function updateKanbanOwnerSelect() {
    const sel = $("#taskOwner");
    if (!sel || sel.dataset.filled === "1") return;
    sel.innerHTML = MEMBERS.map(m => '<option value="' + m.id + '">' + esc(m.name) + '</option>').join("");
    sel.dataset.filled = "1";
  }

  function updateComposerHint() {
    const missing = MEMBERS.filter(m => m.provider && !hasKey(m.provider));
    const el = $("#composerHint");
    if (!el) return;
    if (!missing.length) {
      el.textContent = "✨ @재미 · @채니 · @클로 연결됨 — / 를 치면 팀회의·사무·유튜브·실무 스킬 메뉴가 열려요.";
    } else {
      el.textContent = "@" + missing.map(m => m.name).join(" · @") + " 은(는) ⚙️ 설정에서 API 키를 넣으면 답해요.";
    }
  }

  /* ── 14. 읽음 표시 ───────────────────────────────────── */
  function readKey(room) { return "jaei_read_" + room; }
  function markRoomRead(room) {
    try { localStorage.setItem(readKey(room), String(Date.now())); } catch (e) {}
    const badge = $("#meetingBadge");
    if (badge) badge.hidden = unreadCount() === 0;
  }
  function unreadCount() {
    const S = Store.state();
    let n = 0;
    ROOMS.forEach(r => {
      if (r.id === ui.room && ui.tab === "meeting") return;
      const since = Number(localStorage.getItem(readKey(r.id)) || 0);
      n += (S.messages[r.id] || []).filter(m => m.ts > since && m.kind !== "user").length;
    });
    return n;
  }

  /* ── 15. 메시지 보내기 & 멘션 ────────────────────────── */
  function findMentions(text) {
    const found = [];
    MEMBERS.forEach(m => {
      const re = new RegExp("@" + m.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=$|[\\s,.!?~)])");
      if (re.test(text) && !found.includes(m)) found.push(m);
    });
    return found;
  }

  function sendMessage() {
    const input = $("#msgInput");
    const text = input.value.trim();
    if (!text) return;
    const room = ui.room;
    const team = findTeam(text);          // '/팀회의 [주제]' → 3명 릴레이
    const skill = team ? null : findSkill(text);  // '/제목썸네일' · '/yt-package' 등
    const before = Store.state();           // 전송 직전 상태 = 대화 히스토리
    Store.push("messages/" + room, { author: "me", kind: "user", text: text, ts: Date.now() });
    input.value = "";
    input.style.height = "auto";
    markRoomRead(room);
    hideMentionPop();
    hideSkillPop();
    if (team) {
      runTeamDebate(room, teamTopic(text));
      scrollChatBottom();
      return;
    }
    const mentioned = findMentions(text);
    const aiMembers = mentioned.filter(m => m.provider);
    // 스킬은 기본 담당이 @클로 — 멘션이 없으면 스킬의 담당 AI를 부른다
    if (skill && !aiMembers.length) aiMembers.push(M[skill.member] || M[CLAUDE_ID]);
    if (aiMembers.length) queueAICalls(room, text, aiMembers, before, skill);
    else if (mentioned.length) {
      // 사람 비서는 각자의 Pickle이 답합니다 — 안내만 남깁니다.
      setTimeout(() => renderChat(Store.state()), 60);
    }
    scrollChatBottom();
  }

  /* ── 15-1. /팀회의 — 3명 자동 릴레이 토론 ─────────────────
     1) 재미: 발산 → 2) 채니: 구조화 → 3) 클로: 결론.
     단계마다 실제 메시지로 저장하고, 다음 단계는 앞선 발언 전체를 받는다.
     키가 없는 AI는 시스템 안내만 남기고 건너뛴다(멈추지 않는다). */
  async function runTeamDebate(room, topic) {
    if (!topic) {
      systemMsg(room, "🧠 /팀회의 뒤에 주제를 적어 주세요. 예: `/팀회의 12월 쇼츠 주제 5개`");
      renderChat(Store.state());
      return;
    }
    const usable = TEAM_STEPS.filter(s => hasKey(M[s.id].provider));
    systemMsg(room, "🧠 팀회의 시작 — 주제: " + topic +
      "\n순서: @재미(발산) → @채니(구조화) → @클로(결론)" +
      (usable.length < TEAM_STEPS.length ? "\n키가 없는 AI는 건너뜁니다." : ""));
    if (!usable.length) {
      systemMsg(room, "⚙️ AI 키가 하나도 없어 팀회의를 돌릴 수 없어요. ⚙️ 설정에서 Gemini·OpenAI·OpenRouter 키를 넣어 주세요.");
      renderChat(Store.state());
      return;
    }

    let prior = "";
    for (const step of TEAM_STEPS) {
      const member = M[step.id];
      if (!hasKey(member.provider)) {
        systemMsg(room, "⚙️ @" + member.name + " — " + PROVIDERS[member.provider].label +
          " 키가 없어 " + step.n + "단계를 건너뜁니다. 가능한 AI로 이어갑니다.");
        renderChat(Store.state());
        continue;
      }
      ui.typing = { room: room, memberId: member.id, skill: "팀회의 " + step.n + "/3" };
      renderChat(Store.state());
      const promptText = "주제: " + topic + "\n\n" +
        (prior ? "[앞선 팀회의 발언]\n" + prior : "(앞선 발언 없음 — 네가 처음부터 정리해도 된다.)");
      const started = Date.now();
      try {
        const reply = await callAI(member, Store.state(), room, promptText, null, {
          system: teamSystemPrompt(member, step, Store.state()),
          maxTokens: TEAM_TOKENS,
          historyText: ""
        });
        ui.typing = null;
        const msgKey = Store.push("messages/" + room, {
          author: member.id, kind: "ai", text: reply, ts: Date.now(),
          ms: Date.now() - started, tag: "team", stage: step.n
        });
        prior += "@" + member.name + " (" + step.n + "단계 · " + step.role + "):\n" + reply + "\n\n";
        const est = Math.round(reply.length / 2.2) + 40;
        logAiActivity({
          ai: member.id, task: "팀회의 " + step.n + "/3 · " + topic, kind: "team", summary: reply,
          room: room, by: "jaei", ms: Date.now() - started, tokens: est,
          ref: msgKey ? { message: msgKey } : null
        });
        bumpLimit(member.id, est);
      } catch (err) {
        ui.typing = null;
        const msg = String(err && err.message || err);
        systemMsg(room, "⚠️ " + member.name + " " + step.n + "단계 실패: " + msg + "\n(다음 AI로 이어갑니다.)");
      }
      renderChat(Store.state());
    }
    ui.typing = null;
    systemMsg(room, "✅ 팀회의 끝 — 위 결론으로 갈지 정해 주세요. 특정 단계를 더 파려면 그 AI만 불러도 됩니다.");
    renderChat(Store.state());
  }

  function systemMsg(room, text) {
    Store.push("messages/" + room, { author: "system", kind: "system", text: text, ts: Date.now() });
  }

  async function queueAICalls(room, text, list, S0, skill) {
    for (const member of list) {
      if (!hasKey(member.provider)) {
        systemMsg(room, "⚙️ @" + member.name + " 을(를) 부르려면 설정에서 " + PROVIDERS[member.provider].label + " API 키를 넣어 주세요.");
        continue;
      }
      ui.typing = { room: room, memberId: member.id, skill: skill ? skill.ko : "" };
      renderChat(Store.state());
      const started = Date.now();
      try {
        const reply = await callAI(member, S0 || Store.state(), room, text, skill);
        ui.typing = null;
        const msgKey = Store.push("messages/" + room, {
          author: member.id, kind: "ai", text: reply, ts: Date.now(), ms: Date.now() - started
        });
        const est = Math.round(reply.length / 2.2) + 40;
        logAiActivity({
          ai: member.id, task: text, kind: skillKind(skill), summary: reply,
          room: room, by: "jaei", ms: Date.now() - started, tokens: est,
          ref: msgKey ? { message: msgKey } : null
        });
        bumpLimit(member.id, est);
      } catch (err) {
        ui.typing = null;
        const msg = String(err && err.message || err);
        logAiActivity({
          ai: member.id, task: text, kind: skillKind(skill), summary: msg,
          status: "failed", room: room, by: "jaei", ms: Date.now() - started
        });
        systemMsg(room, "⚠️ " + member.name + " 응답 실패: " + msg + "\n(키와 모델 이름을 확인해 주세요. 브라우저에서 직접 호출이 막힌 제공자라면 서버 프록시가 필요할 수 있어요.)");
      }
    }
    ui.typing = null;
    renderChat(Store.state());
  }

  /* ── 16. 멘션 자동완성 ───────────────────────────────── */
  function showMentionPop(query) {
    const pop = $("#mentionPop");
    const q = (query || "").toLowerCase();
    const list = MEMBERS.filter(m => !q || m.name.toLowerCase().indexOf(q) === 0 || m.name.toLowerCase().indexOf(q) > -1);
    if (!list.length) { hideMentionPop(); return; }
    ui.mentionList = list;
    ui.mentionIdx = 0;
    pop.innerHTML = list.map((m, i) =>
      '<button type="button" class="mention-opt' + (i === 0 ? " is-sel" : "") + '" data-mention="' + m.id + '">' +
      '<img src="' + m.avatar + '" alt=""><span class="mo-name">@' + esc(m.name) + '</span>' +
      '<span class="mo-role">' + esc(m.role) + '</span></button>'
    ).join("");
    pop.hidden = false;
  }
  function hideMentionPop() {
    const pop = $("#mentionPop");
    if (pop) pop.hidden = true;
    ui.mentionList = [];
  }
  function insertMention(member) {
    const input = $("#msgInput");
    const v = input.value;
    const caret = input.selectionStart;
    const before = v.slice(0, caret);
    const at = before.lastIndexOf("@");
    const head = at >= 0 ? v.slice(0, at) : v;
    const tail = v.slice(caret);
    input.value = head + "@" + member.name + " " + tail;
    const pos = (head + "@" + member.name + " ").length;
    input.focus();
    input.setSelectionRange(pos, pos);
    hideMentionPop();
    autosize(input);
  }

  function autosize(el) {
    el.style.height = "auto";
    el.style.height = Math.min(132, el.scrollHeight) + "px";
  }

  /* ── 16-1. '/' 슬래시 스킬 메뉴 ───────────────────────── */
  function showSkillPop(query, start) {
    const pop = $("#skillPop");
    if (!pop) return;
    const list = filterSkills(query);
    if (!list.length) { hideSkillPop(); return; }
    ui.skillList = list;
    ui.skillIdx = 0;
    ui.skillStart = start;
    let html = '<div class="sp-head"><b>슬래시 스킬</b><span>' + list.length + '개 · 방향키로 고르기</span></div>';
    let lastGroup = null;
    list.forEach((s, i) => {
      const g = s.group || "youtube";
      if (g !== lastGroup) {
        const meta = SKILL_GROUPS.filter(x => x.id === g)[0] || { label: g, hint: "" };
        html += '<div class="sp-group"><b>' + meta.label + '</b><span>' + meta.hint + '</span></div>';
        lastGroup = g;
      }
      html += '<button type="button" class="skill-opt' + (i === 0 ? " is-sel" : "") + '" data-skill="' + s.id + '"' +
        ' role="option" aria-selected="' + (i === 0 ? "true" : "false") + '">' +
        '<span class="sk-ico" aria-hidden="true">' + s.ico + '</span>' +
        '<span class="sk-body"><span class="sk-cmd">/' + esc(s.ko) + '</span>' +
        '<span class="sk-sub">/' + s.id + ' · ' + esc(s.desc) + '</span></span></button>';
    });
    pop.innerHTML = html;
    pop.hidden = false;
    positionSkillPop();
    pop.scrollTop = 0;   // 메뉴를 열 때마다 맨 위부터 (헤더가 잘리지 않게)
    const btn = $("#slashBtn");
    if (btn) btn.classList.add("is-on");
  }

  // 입력창 위 공간에 맞춰 메뉴 높이를 잡는다 (위쪽 탭 바·화면 밖으로 잘리지 않게)
  function positionSkillPop() {
    const pop = $("#skillPop");
    const anchor = $("#composer") || (pop && pop.parentElement);
    if (!pop || !anchor) return;
    const r = anchor.getBoundingClientRect();
    const tabs = $("#tabs");
    const topLimit = tabs ? tabs.getBoundingClientRect().bottom + 10 : 10;
    const room = Math.max(220, Math.floor(r.top - 2 - topLimit));
    pop.style.maxHeight = Math.min(560, room) + "px";
  }

  function hideSkillPop() {
    const pop = $("#skillPop");
    if (pop) pop.hidden = true;
    ui.skillList = [];
    ui.skillStart = null;
    const btn = $("#slashBtn");
    if (btn) btn.classList.remove("is-on");
  }

  function syncSkillSel() {
    const pop = $("#skillPop");
    if (!pop) return;
    $$(".skill-opt", pop).forEach((o, i) => {
      const on = i === ui.skillIdx;
      o.classList.toggle("is-sel", on);
      o.setAttribute("aria-selected", on ? "true" : "false");
      if (on && o.scrollIntoView) o.scrollIntoView({ block: "nearest" });
    });
  }

  function insertSkill(skill) {
    if (!skill) return;
    const input = $("#msgInput");
    const v = input.value;
    const caret = input.selectionStart == null ? v.length : input.selectionStart;
    let start = ui.skillStart;
    if (start == null || v.charAt(start) !== "/") {
      const m = v.slice(0, caret).match(/(^|[\s\n])\/([^\s\/\n]{0,12})$/);
      start = m ? caret - m[2].length - 1 : caret;
    }
    let head = v.slice(0, start);
    const tail = v.slice(caret);
    const hasAI = /@(클로|채니|재미)/.test(v);
    if (head && !/[\s\n]$/.test(head)) head += " ";
    const target = M[skill.member] ? M[skill.member].name : "클로";
    const ins = (hasAI || skill.noMention ? "" : "@" + target + " ") + "/" + skill.ko + " ";
    input.value = head + ins + tail;
    const pos = (head + ins).length;
    input.focus();
    input.setSelectionRange(pos, pos);
    hideSkillPop();
    autosize(input);
  }

  /* ── 17. 비서 상세 ───────────────────────────────────── */
  function openMember(id) {
    const m = M[id];
    if (!m) return;
    const S = Store.state();
    const st = S.members[id] || {};
    ui.member = id;
    $("#memberName").textContent = m.name + (m.crown ? " 👑" : "");
    const lim = S.limits && S.limits[id];
    const recent = [];
    ROOMS.forEach(r => (S.messages[r.id] || []).forEach(x => { if (x.author === id) recent.push(x); }));
    recent.sort((a, b) => b.ts - a.ts);
    $("#memberBody").innerHTML =
      '<div class="mhead"><img src="' + m.avatar + '" alt="">' +
      '<div><div class="mname">' + esc(m.name) + (m.crown ? ' <span style="font-size:15px">👑</span>' : "") + '</div>' +
      '<div class="mrole">' + esc(m.role) + " · " + esc(R[m.room].name) + '</div>' +
      '<div style="margin-top:6px"><span class="state s-' + esc(st.state) + '"><span class="dot"></span>' + (STATE_LABEL[st.state] || "대기") + '</span></div></div></div>' +
      '<div class="mstat-grid">' +
      '<div class="mstat"><span>소속</span><b>' + esc(R[m.room].ico + " " + R[m.room].name) + '</b></div>' +
      '<div class="mstat"><span>최근 활동</span><b>' + relTime(st.ts) + '</b></div>' +
      '<div class="mstat"><span>' + (m.provider ? "AI 한도" : "역할") + '</span><b>' +
      (m.provider ? (lim ? (lim.used || 0) + " / " + (lim.cap || 500) : "-") : "자체 AI") + '</b></div>' +
      '<div class="mstat"><span>모델</span><b style="font-size:12px">' + esc(m.provider ? modelFor(m) : "—") + '</b></div>' +
      '</div>' +
      '<div class="mnote">' + esc(st.note || "") + '</div>' +
      '<div class="mrecent"><h4>최근 대화</h4>' +
      (recent.length ? recent.slice(0, 3).map(x => '<div class="mrecent-item"><b>' + esc(R[roomOfMessage(x)] || "") + '</b>' + esc(x.text) + '</div>').join("")
        : '<div class="mrecent-empty">아직 대화가 없어요.</div>') +
      '</div>';
    $("#memberModal").hidden = false;
  }
  function roomOfMessage(target) {
    const S = Store.state();
    for (const r of ROOMS) if ((S.messages[r.id] || []).some(x => x.id === target.id)) return r.name;
    return "";
  }

  /* ── 18. 설정 모달 ───────────────────────────────────── */
  function openSettings() {
    const ks = getKeyStore();
    $("#keyGemini").value = ks.gemini || "";
    $("#keyOpenAI").value = ks.openai || "";
    $("#keyAnthropic").value = ks.anthropic || "";
    $("#modelGemini").value = (ks.models && ks.models.gemini) || (CFG.models || {}).gemini || "";
    $("#modelOpenAI").value = (ks.models && ks.models.openai) || (CFG.models || {}).openai || "";
    $("#modelAnthropic").value = (ks.models && ks.models.anthropic) || (CFG.models || {}).anthropic || "";
    $("#ownerName").value = ownerName();
    const live = Store.mode() === "live";
    $("#connState").textContent = live ? "Firebase 연결됨" : "로컬 데모";
    $("#connHelp").textContent = live
      ? "여러 기기·브라우저가 같은 방을 실시간으로 봅니다."
      : "config.js의 firebase 값을 채우면 여러 기기가 실시간으로 이어집니다. 지금은 이 브라우저에만 저장돼요.";
    $("#settingsModal").hidden = false;
  }
  function saveSettings() {
    const models = {
      gemini: $("#modelGemini").value.trim(),
      openai: $("#modelOpenAI").value.trim(),
      anthropic: $("#modelAnthropic").value.trim()
    };
    saveKeyStore({
      gemini: $("#keyGemini").value.trim(),
      openai: $("#keyOpenAI").value.trim(),
      anthropic: $("#keyAnthropic").value.trim(),
      models: models
    });
    const name = $("#ownerName").value.trim();
    if (name) { try { localStorage.setItem(OWNER_KEY, name); } catch (e) {} }
    $("#settingsModal").hidden = true;
    renderAll(Store.state());
    toast("설정을 저장했어요 (이 브라우저에만)");
  }

  /* ── 19. 이벤트 연결 ─────────────────────────────────── */
  function bind() {
    // 탭
    $("#tabs").addEventListener("click", e => {
      const b = e.target.closest(".tab");
      if (b) setTab(b.dataset.tab);
    });

    // 맵: 스타일 / 움직임
    $$(".seg-btn").forEach(b => b.addEventListener("click", () => {
      ui.view = b.dataset.view;
      $$(".seg-btn").forEach(x => x.classList.toggle("is-active", x.dataset.view === ui.view));
      renderMap(Store.state());
    }));
    $("#motionBtn").addEventListener("click", () => {
      ui.motion = !ui.motion;
      $("#motionBtn").setAttribute("aria-pressed", ui.motion ? "true" : "false");
      $("#motionBtn").innerHTML = "✨ 움직임 <b>" + (ui.motion ? "ON" : "OFF") + "</b>";
      $("#mapWrap").classList.toggle("motion", ui.motion);
    });

    // 오피스 맵 클릭 (구역 / 캐릭터 / 상세 버튼)
    $("#mapWrap").addEventListener("click", e => {
      const mem = e.target.closest(".broom-mem");
      if (mem) { openMember(mem.dataset.member); return; }
      const zone = e.target.closest(".zone, .broom");
      if (zone) {
        ui.zone = ui.zone === zone.dataset.zone ? null : zone.dataset.zone;
        renderMap(Store.state());
        if (ui.zone) toast(R[ui.zone].name + " 비서만 표시했어요");
        return;
      }
      const actor = e.target.closest(".actor");
      if (actor) openMember(actor.dataset.member);
    });
    $("#zoneDetail").addEventListener("click", e => {
      const m = e.target.closest("[data-member]");
      if (m) return openMember(m.dataset.member);
      const open = e.target.closest('[data-act="open-room"]');
      if (open) {
        ui.room = open.dataset.room;
        ui.zone = null;
        renderMap(Store.state());
        setTab("meeting");
        renderChat(Store.state());
      }
    });

    // 비서현황 / 상세 모달
    $("#memberGrid").addEventListener("click", e => {
      const c = e.target.closest("[data-member]");
      if (c) openMember(c.dataset.member);
    });
    document.addEventListener("click", e => {
      const cl = e.target.closest("[data-close]");
      if (cl) {
        const which = cl.dataset.close;
        if (which === "settings") $("#settingsModal").hidden = true;
        if (which === "member") $("#memberModal").hidden = true;
        if (which === "ailog") $("#aiLogModal").hidden = true;
      }
    });
    $("#memberCall").addEventListener("click", () => {
      const m = M[ui.member];
      if (!m) return;
      $("#memberModal").hidden = true;
      setTab("meeting");
      ui.room = m.room === "cmd" ? "meeting" : ui.room;
      renderChat(Store.state());
      const input = $("#msgInput");
      input.value = "@" + m.name + " ";
      input.focus();
      autosize(input);
      insertMention(m);
    });

    // AI 3종 활동 보드 / 기록 모달
    $("#aiToday").addEventListener("click", e => {
      const b = e.target.closest("[data-open-ailog]");
      if (b) openAiLogs(b.dataset.aiFilter || "all");
    });
    $("#aiStrip").addEventListener("click", e => {
      const b = e.target.closest("[data-open-ailog]");
      if (b) openAiLogs(b.dataset.aiFilter || "all");
    });
    $("#aiLogTools").addEventListener("click", e => {
      const f = e.target.closest("[data-ai-filter]");
      if (f) { ui.aiFilter = f.dataset.aiFilter; renderAiLogModal(Store.state()); return; }
      const rg = e.target.closest("[data-ai-range]");
      if (rg) { ui.aiRange = rg.dataset.aiRange; renderAiLogModal(Store.state()); }
    });

    // 회의실
    $("#roomList").addEventListener("click", e => {
      const b = e.target.closest("[data-room]");
      if (!b) return;
      ui.room = b.dataset.room;
      markRoomRead(ui.room);
      renderChat(Store.state());
      renderHeader();
    });
    $("#mentionBar").addEventListener("click", e => {
      const b = e.target.closest("[data-mention]");
      if (b) { insertMention(M[b.dataset.mention]); $("#msgInput").focus(); }
    });
    $("#mentionPop").addEventListener("click", e => {
      const b = e.target.closest("[data-mention]");
      if (b) { insertMention(M[b.dataset.mention]); $("#msgInput").focus(); }
    });
    $("#skillPop").addEventListener("click", e => {
      const b = e.target.closest("[data-skill]");
      if (b) insertSkill(SKILL_BY_ID[b.dataset.skill]);
    });
    $("#slashBtn").addEventListener("click", () => {
      const sp = $("#skillPop");
      if (sp && !sp.hidden) { hideSkillPop(); return; }
      const input = $("#msgInput");
      input.focus();
      const caret = input.selectionStart == null ? input.value.length : input.selectionStart;
      showSkillPop("", caret);
    });
    const input = $("#msgInput");
    input.addEventListener("input", () => {
      autosize(input);
      const caret = input.selectionStart;
      const before = input.value.slice(0, caret);
      // '/' 로 시작하는 마지막 토큰 → 유튜브 스킬 메뉴
      const sk = before.match(/(^|[\s\n])\/([^\s\/\n]{0,12})$/);
      if (sk) {
        showSkillPop(sk[2], caret - sk[2].length - 1);
        hideMentionPop();
        return;
      }
      hideSkillPop();
      const at = before.lastIndexOf("@");
      const seg = at >= 0 ? before.slice(at + 1) : "";
      if (at >= 0 && !/\s{2,}/.test(seg) && seg.length <= 8 && !seg.includes("\n")) showMentionPop(seg);
      else hideMentionPop();
    });
    input.addEventListener("keydown", e => {
      const spop = $("#skillPop");
      if (spop && !spop.hidden && ui.skillList.length) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          ui.skillIdx = (ui.skillIdx + 1) % ui.skillList.length;
          syncSkillSel();
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          ui.skillIdx = (ui.skillIdx - 1 + ui.skillList.length) % ui.skillList.length;
          syncSkillSel();
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          insertSkill(ui.skillList[ui.skillIdx]);
          return;
        }
        if (e.key === "Escape") { e.preventDefault(); hideSkillPop(); return; }
      }
      const pop = $("#mentionPop");
      if (!pop.hidden && ui.mentionList.length) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          ui.mentionIdx = (ui.mentionIdx + 1) % ui.mentionList.length;
          $$(".mention-opt", pop).forEach((o, i) => o.classList.toggle("is-sel", i === ui.mentionIdx));
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          ui.mentionIdx = (ui.mentionIdx - 1 + ui.mentionList.length) % ui.mentionList.length;
          $$(".mention-opt", pop).forEach((o, i) => o.classList.toggle("is-sel", i === ui.mentionIdx));
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          insertMention(ui.mentionList[ui.mentionIdx]);
          return;
        }
        if (e.key === "Escape") { hideMentionPop(); return; }
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
    $("#composer").addEventListener("submit", e => { e.preventDefault(); sendMessage(); });

    // 작업실
    $("#taskFormToggle").addEventListener("click", () => {
      const f = $("#taskForm");
      f.hidden = !f.hidden;
      if (!f.hidden) $("#taskTitle").focus();
    });
    $("#taskForm").addEventListener("submit", e => {
      e.preventDefault();
      const title = $("#taskTitle").value.trim();
      if (!title) return;
      Store.push("tasks", { title: title, owner: $("#taskOwner").value, status: "requested", ts: Date.now() });
      $("#taskTitle").value = "";
      $("#taskForm").hidden = true;
      toast("작업을 추가했어요");
    });
    $("#kanban").addEventListener("click", e => {
      const del = e.target.closest("[data-task-del]");
      if (del) { Store.remove("tasks/" + del.dataset.taskDel); return; }
      const next = e.target.closest("[data-task-next]");
      if (!next) return;
      const id = next.dataset.taskNext;
      const S = Store.state();
      const t = (S.tasks || []).find(x => x.id === id);
      if (!t) return;
      const order = ["requested", "doing", "done"];
      const idx = order.indexOf(t.status || "requested");
      Store.update("tasks/" + id, { status: order[(idx + 1) % 3] });
    });

    // 메모
    $("#memoForm").addEventListener("submit", e => {
      e.preventDefault();
      const v = $("#memoInput").value.trim();
      if (!v) return;
      Store.push("memos", { text: v, pin: $("#memoPin").checked, ts: Date.now() });
      $("#memoInput").value = "";
      $("#memoPin").checked = false;
      toast("메모를 저장했어요");
    });
    $("#memoList").addEventListener("click", e => {
      const d = e.target.closest("[data-memo-del]");
      if (d) Store.remove("memos/" + d.dataset.memoDel);
    });

    // AI 포털 토큰
    $("#tokenMake").addEventListener("click", () => {
      const label = $("#tokenLabel").value.trim() || "AI 토큰";
      const tk = "ai_" + (Date.now().toString(36) + rand(10) + rand(6));
      const patch = {};
      patch[tk] = { label: label, ts: Date.now() };
      const S = Store.state();
      Store.set("tokens", Object.assign({}, S.tokens || {}, patch));
      $("#tokenLabel").value = "";
      toast("AI 토큰을 발급했어요");
    });
    $("#tokenList").addEventListener("click", e => {
      const del = e.target.closest("[data-token-del]");
      if (del) { Store.remove("tokens/" + del.dataset.tokenDel); return; }
      const cp = e.target.closest("[data-copy]");
      if (cp) {
        const text = location.origin + location.pathname.replace(/[^/]*$/, "") + "ai.html?token=" + cp.dataset.copy;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => toast("포털 주소를 복사했어요"),
            () => toast("복사가 막혔어요 — 열기 버튼을 눌러 주세요"));
        } else toast("복사가 막혔어요 — 열기 버튼을 눌러 주세요");
      }
    });
    $("#portalOpen").addEventListener("click", e => {
      const S = Store.state();
      const first = Object.keys(S.tokens || {})[0];
      if (!first) return;
      e.currentTarget.href = "ai.html?token=" + encodeURIComponent(first);
    });

    // 설정
    $("#btnSettings").addEventListener("click", openSettings);
    $("#btnSaveSettings").addEventListener("click", saveSettings);
    $("#btnClearKeys").addEventListener("click", () => {
      saveKeyStore({ gemini: "", openai: "", anthropic: "", models: {} });
      $("#keyGemini").value = ""; $("#keyOpenAI").value = ""; $("#keyAnthropic").value = "";
      renderAll(Store.state());
      toast("저장된 키를 지웠어요");
    });
    $$("[data-toggle-key]").forEach(b => b.addEventListener("click", () => {
      const el = $("#" + b.dataset.toggleKey);
      const show = el.type === "password";
      el.type = show ? "text" : "password";
      b.textContent = show ? "숨기기" : "보기";
    }));

    document.addEventListener("keydown", e => {
      if (e.key === "Escape") {
        $$(".modal").forEach(m => { m.hidden = true; });
        hideMentionPop();
        hideSkillPop();
      }
    });
    document.addEventListener("click", e => {
      if (!e.target.closest("#skillPop") && !e.target.closest("#msgInput") && !e.target.closest("#slashBtn")) {
        hideSkillPop();
      }
    });

    // 멘션 칩 / 자동완성 채우기
    $("#mentionBar").innerHTML = MEMBERS.map(m =>
      '<button type="button" class="mention-chip" data-mention="' + m.id + '">' +
      '<img src="' + m.avatar + '" alt="">@' + esc(m.name) + '</button>').join("");
  }

  /* ── 20. 시작 ────────────────────────────────────────── */
  async function boot() {
    bind();
    Store.onChange(S => { renderAll(S); });
    try {
      const mode = await Store.init();
      if (mode === "demo") {
        console.info("[재이 비서실] 로컬 데모 모드로 실행 중입니다. config.js에 Firebase 값을 넣으면 실시간 동기화됩니다.");
      }
      renderAll(Store.state());
    } catch (err) {
      console.error(err);
      toast("저장소를 열지 못했어요: " + String(err && err.message || err));
    }
  }

  /* ── 21. 디버그 (/?debug=1 에서만) ────────────────────────
     슬래시 메뉴·스킬 프롬프트 조립을 눈으로 확인하기 위한 읽기 전용 창구. */
  if (/[?&]debug=1(&|$)/.test(location.search)) {
    window.__officeDebug = {
      skills: ALL_SKILLS.map(s => ({ id: s.id, ko: s.ko, group: s.group, alias: (s.alias || []).slice() })),
      teamSteps: TEAM_STEPS.map(s => ({ n: s.n, id: s.id, role: s.role })),
      findSkill: text => { const s = findSkill(text); return s ? s.ko : null; },
      findTeam: text => findTeam(text),
      teamTopic: text => teamTopic(text),
      context: () => officeContext(Store.state()),
      preview: (text, memberId) => {
        const sk = findSkill(text);
        const mem = M[memberId || CLAUDE_ID];
        return {
          member: mem.id,
          skill: sk ? sk.ko : null,
          maxTokens: sk ? SKILL_TOKENS : CHAT_TOKENS,
          historyWindow: sk ? SKILL_WINDOW : CHAT_WINDOW,
          system: systemPrompt(mem, sk, Store.state())
        };
      },
      teamPreview: (stepId, topic) => {
        const step = TEAM_STEPS.filter(s => s.id === stepId)[0] || TEAM_STEPS[0];
        return { step: step.n, system: teamSystemPrompt(M[step.id], step, Store.state()), prompt: "주제: " + (topic || "") };
      }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
