# 캐릭터 연애 게임 (1단계: 기반 구축)

## 실행 방법
- `index.html`을 브라우저에서 열거나, GitHub Pages에 올려 사용합니다.
- 모듈 방식이 아닌 일반 스크립트 방식이라 서버 없이도 동작합니다.
- 이미지(`sd/`, `portrait/`)는 2단계에서 연결합니다. 관찰 페이지의 폴더를 이 게임 폴더에 복사해 두세요.

## 파일 구조
```
game/
├── index.html          화면 틀 (타이틀 / 프로필 / 홈)
├── css/
│   ├── base.css        디자인 토큰, 기본 스타일 (관찰 페이지 이식)
│   ├── components.css  버튼, 칩, 입력, 토스트, 호감도 바
│   └── screens.css     화면별 레이아웃
└── js/
    ├── config.js       설정값 (턴 수, 기억 임계치, 호감도 규칙, 캐릭터)
    ├── state.js        게임 상태 구조, 변경 함수, 구독
    ├── storage.js      localStorage 저장/불러오기, 세이브 파일 내보내기/불러오기
    ├── ui.js           화면 전환, 토스트, 테마, 칩 선택
    ├── profile.js      플레이어 프로필 입력 (신규/수정 공용)
    └── main.js         진입점, 타이틀/홈 흐름
```

예정된 파일(2단계 이후): `prompt.js`, `api.js`, `memory.js`, `chat.js`, `choices.js`, `affection.js`, `day.js`, `ending.js`, `activity.js`

## 설정 변경
밸런스 값은 모두 `js/config.js`에서 바꿉니다.
- `day.maxTurns`: 하루 최대 턴 수 (기본 30)
- `affection.maxDeltaPerTurn`: 한 턴 최대 호감도 변동폭 (기본 8)
- `dialogue.*`, `memory.*`: 원문 및 요약 임계치

## 세이브
- 상태가 바뀔 때마다 localStorage에 자동 저장됩니다. 키는 `mi-game-save-v1`입니다.
- 홈 화면의 "세이브 내보내기"로 JSON 파일을 받을 수 있고, 타이틀의 "세이브 불러오기"로 다시 읽습니다.
- 세이브 구조가 바뀌면 `config.js`의 `version`을 올려야 하며, 이전 버전 세이브는 불러오지 않습니다.
