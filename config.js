/* ============================================================
   재이 비서실 — config.js
   여기 값만 채우면 바로 실시간 동기화로 바뀝니다.
   ============================================================ */
window.OFFICE_CONFIG = {

  /* 비서실 이름 / 주인 */
  appName: "재이 비서실",
  owner: "재이",

  /* ── Firebase Realtime Database ──────────────────────────
     아래 6개 값을 채우면 app.js가 자동으로 실시간 모드로 전환합니다.
     비워 두면 로컬 데모 모드(localStorage)로 미리보기 됩니다.
     콘솔 > 프로젝트 설정 > 내 앱 > SDK 설정 및 구성 에서 복사하세요. */
  firebase: {
    apiKey:            "AIzaSyBDpmlJKOBy8aJKHvh6_tJ5453M143G8po",
    authDomain:        "jaei-office.firebaseapp.com",
    databaseURL:       "https://jaei-office-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId:         "jaei-office",
    storageBucket:     "jaei-office.firebasestorage.app",
    messagingSenderId: "535991720651",
    appId:             "1:535991720651:web:9bc1adf3aad0a29a2a194e"
  },

  /* ── AI 모델 기본값 ──────────────────────────────────────
     설정(⚙️)에서 브라우저별로 바꿀 수 있습니다. */
  models: {
    gemini:    "gemini-3.1-flash-lite",
    openai:    "gpt-4o-mini",
    anthropic: "claude-sonnet-4-5"
  },

  /* 데모 모드 저장 키 (localStorage) */
  demoStoreKey: "jaei_office_v1",

  /* AI 전용 포털 (ai.html) 안내 */
  portalVersion: "1.0.0"
};
