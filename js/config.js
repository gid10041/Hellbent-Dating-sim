/* 게임 설정값. 밸런스와 기억 정책은 이 파일에서만 바꾼다. */
window.Game = window.Game || {};

(function (G) {
  G.CONFIG = {
    version: 4,
    title: '두근두근 헬벤트 미연시',
    saveKey: 'mi-game-save-v1',
    slotCount: 10,          // 수동 세이브 칸 수
    slotKeyPrefix: 'mi-game-slot-',
    themeKey: 'mi-game-theme',

    // 캐릭터 (id는 관찰 페이지와 동일, 이미지 파일명 규칙에 사용)
    characters: [
      { id: 'a', name: '미윤', nameEn: 'Miyoon', color: '#5b8cff', textColor: '#ffffff' },
      { id: 'b', name: '레이시', nameEn: 'Lacie', color: '#ff3b47', textColor: '#ffffff' },
      { id: 'c', name: '듀크', nameEn: 'Duke', color: '#f0d53a', textColor: '#000000' },
      { id: 'd', name: '파시아', nameEn: 'Fascia', color: '#3fbfe8', textColor: '#000000' }
    ],

    // 이미지 경로 규칙: sd/{id}_sd_{emotion}.png
    images: {
      sdDir: 'sd',
      sdFile: '{id}_sd_{emotion}.png',
      sdClickMs: 1000,  // SD 클릭 시 click 이미지를 보여주는 시간
      portraitDir: 'portrait',
      portraitFile: '{id}_{emotion}.png'   // 1:1 대화 큰 초상화
    },

    // 호감도별 SD 기본 표정
    // angryMax 이하 → angry, happyMin 이상 → happy, 그 사이 → neutral
    mood: {
      angryMax: 20,
      happyMin: 60
    },

    // 하루 / 턴
    // 턴 = 플레이어가 한 번 응답(선택지 또는 자유 입력)하는 한 사이클
    day: {
      maxTurns: 30,        // 하루 최대 턴 수 (반드시 지킴)
      wrapUpFromTurn: 24   // 이 턴부터 캐릭터가 헤어질 분위기를 잡기 시작 (조정 가능)
    },

    // 난입 (3단계). enabled가 false면 캐릭터는 등장하지 않는다 (3-4 단계부터 켜짐)
    intruder: {
      enabled: true,
      maxPerDay: 2,       // 하루 등장 난입 인원 (중복 제외, 상대 제외)
      maxStayTurns: 15,   // 한 번 등장 후 최대 체류 턴 (도달하면 강제 퇴장, 4단계 구현)
      minStayTurns: 4,     // 등장 후 이 체류 턴을 채우기 전에는 AI가 자리를 뜨게 하지 않는다
      leaveHintFrom: 12,   // 이 체류 턴부터 퇴장 준비 지시 (4단계 구현)
      mentionChance: 0.7, // 플레이어 직전 말에 이름이 나오면 턴마다 등장 확률
      baseChance: 0.15,    // 이름이 나오지 않아도 턴마다 등장 확률
      delayMin: 0,         // 등장이 정해진 뒤 도착까지 기다리는 턴 (최소)
      delayMax: 0,         // 이름이 없는 기본 확률 등장의 도착 텀 최대 (0 = 그 턴에 바로)
      mentionDelayMax: 1,  // 이름을 불러서 생긴 등장의 도착 텀 최대 (최소는 delayMin)
    },
    stage: {
      maxPresent: 3      // 무대 동시 인원 (상대 포함)
    },

    // 최근 원문 / 오늘 요약 임계치
    dialogue: {
      recentTurnLimit: 8,  // 최근 원문 유지 턴 수
      compressTrigger: 8,  // 완료된 턴이 이 수에 도달하면 압축 실행 (AI 대사가 뜬 직후 백그라운드)
      compressChunk: 4     // 한 번에 오늘 요약으로 보내는 턴 수
    },

    // 날짜별 / 주간 요약
    memory: {
      detailedDays: 4,       // 상세 일별 요약 유지 일수
      weeklyGroupSize: 7,    // 대기 날짜를 묶는 단위
      summaryMode: 'batch'   // 'batch'(4명 한 번에) | 'per-character'(캐릭터별 호출)
    },

    // 호감도 (수치는 테스트하며 조정)
    affection: {
      min: 0,
      max: 100,
      start: 30,           // 시작 호감도
      endingAt: 100,       // 엔딩 기준
      maxDeltaPerTurn: 3,  // 한 턴 최대 변동폭 (일상 대화는 ±1~2, ±3은 큰 사건일 때만)
      dailyMaxChange: 10,  // 하루 변화 한도: 하루 시작 값 기준 위아래 각각 10
      keyFactThreshold: 6  // 하루 누적 호감도 변화가 이 값 이상이면 핵심 사실 갱신
    },

    // AI 호출 설정 (모델 이름은 Claude 직접 호출에만 쓴다)
    api: {
      claudeModel: 'claude-sonnet-4-6',
      turnMaxTokens: 600,    // 턴 응답 최대 토큰 (대사 + 선택지 3개)
      summaryMaxTokens: 2500, // 하루 마감 요약 최대 토큰 (캐릭터 여러 명 + 주간 요약 포함)
      compressMaxTokens: 800  // 턴 중 압축 최대 토큰 (오늘 요약 한 덩어리)
    },

    // 플레이어 프로필 선택지와 기본값 (미선택 시 적용)
    profileOptions: {
      traits: ['다정함', '장난기', '진지함', '털털함', '능글맞음', '조용함', '무뚝뚝함', '활발함'],
      speech: ['존댓말', '반말']
    },
    profileDefaults: {
      traits: ['다정함'],
      speech: '존댓말'
    }
  };
})(window.Game);
