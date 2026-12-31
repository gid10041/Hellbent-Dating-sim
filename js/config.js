/* 게임 설정값. 밸런스와 기억 정책은 이 파일에서만 바꾼다. */
window.Game = window.Game || {};

(function (G) {
  G.CONFIG = {
    version: 5,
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

    // 시간대 / 턴
    // 하루는 낮, 밤 두 시간대다. 시간대마다 대화 한 번을 한다 (2단계).
    // 턴 = AI 발언 한 번. 한 대화의 최대 턴 수와 마무리 시작 턴을 여기서 정한다.
    day: {
      maxTurns: 20,        // 대화 한 번의 최대 턴 수 (마지막 턴은 마무리 대사)
      wrapUpFromTurn: 16   // 이 턴부터 캐릭터가 헤어질 분위기를 잡기 시작
    },
    slots: ['낮', '밤'],   // 하루의 시간대 순서

    // 화면 테마 (DESIGN.md 17장). 'dell96': 1996 카탈로그 스타일 시험, 'clay': 기존 화면 (현재 기본값)
    theme: 'clay',

    // 돈과 아이템 (7단계)
    //   economy.buyMultiplier: 구매가 = Math.floor(판매가 × 이 값)
    //   items: 아이템 정의 { id, name, kind, sell, effect }
    //     sell: 판매가 (없으면 판매 목록에 안 뜸). effect: 효과 정의 (효과 아이템은 나중에 정한다. 지금은 null).
    //   shop.stock: 상점가에서 살 수 있는 아이템 id 목록
    //   이름은 임시값이다. 나중에 바꿔도 세이브에는 id만 남으므로 안전하다.
    economy: { startMoney: 0, buyMultiplier: 1.5 },
    items: [
      { id: 'grass',           name: '일반 풀',   kind: '채집품', sell: 10, effect: null },
      { id: 'silver_grass',    name: '은빛 풀',   kind: '채집품', sell: 20, effect: null },
      { id: 'four_leaf_grass', name: '네잎 풀',   kind: '채집품', sell: 40, effect: null },
      { id: 'flower',          name: '꽃',        kind: '채집품', sell: 15, effect: null },
      { id: 'fish',            name: '물고기',    kind: '채집품', sell: 25, effect: null },
      { id: 'rare_fish',       name: '금빛 물고기', kind: '채집품', sell: 60, effect: null }
    ],
    shop: {
      stock: ['grass', 'silver_grass', 'four_leaf_grass', 'flower', 'fish', 'rare_fish']
    },

    // 미니게임 설정 (21장). 풀 수색: 시간(초), 반짝임 개수, 빛 반지름(px), 종류별 확률(합 100)
    minigames: {
      gather: {
        timeLimit: 20,        // 제한 시간 (초)
        clusterCount: 3,      // 반짝임 무리 수
        perCluster: 3,        // 무리당 반짝임 수 (총 9개)
        clusterSpread: 26,    // 무리 안에서 흩어지는 반경 (px)
        lensRadius: 64,       // 빛 원 반지름 (px)
        hintRange: 130,       // 무리의 은은한 빛이 보이기 시작하는 거리 (px)
        glowZone: 40,         // 2초 꾹 누르기가 시작되는 거리 (px, 무리 가운데에서)
        holdMs: 2000,         // 꾹 누르는 시간 (ms)
        zoomMs: 500,          // 확대·원래대로 돌아가는 시간 (ms)
        sparkleSize: 36,      // 반짝임 그림 크기 (px)
        worldRatio: 2,        // 풀숲 가로 길이 = 화면 × 이 값
        slideSpeed: 200,      // 화살표를 누르고 있을 때 슬라이드 속도 (px/초, 8-4에서 140 → 200)
        weights: { grass: 50, flower: 25, silver_grass: 15, four_leaf_grass: 10 },
        // 그림 (나중에 넣는다). 파일이 없으면 기본 모양으로 보인다. 확대 그림은 같은 풀숲의 고해상도 그림.
        art: {
          field: 'minigame/gather/field.png',
          fieldZoom: 'minigame/gather/field_zoom.png',
          sparkle: {
            grass: 'minigame/gather/sparkle_grass.png',
            flower: 'minigame/gather/sparkle_flower.png',
            silver_grass: 'minigame/gather/sparkle_silver_grass.png',
            four_leaf_grass: 'minigame/gather/sparkle_four_leaf_grass.png'
          }
        }
      },
      fish: {
        attempts: 3,          // 시도 횟수 (던지기)
        cycleMs: 1600,        // 바늘이 왼쪽 끝에서 오른쪽 끝까지 왕복하는 시간 (ms)
        perfectWidth: 0.10,   // 정확 구간 폭 (바 폭 비율)
        goodWidth: 0.28,      // 보통 구간 폭 (바 폭 비율, 정확 구간을 감싼다)
        rareChance: 0.4,      // 정확 판정일 때 금빛 물고기가 나올 확률
        resultMs: 1400,       // 결과 연출을 보여 주는 시간 (ms)
        art: {
          lake: 'minigame/fishing/lake.png',
          fish: 'minigame/fishing/fish.png',
          fishRare: 'minigame/fishing/fish_rare.png'
        }
      },
      // 청소 (26장). 먼지는 0~100 가로·세로 좌표 (판 기준). 일반 먼지는 탭 한 번, 두꺼운 먼지는 rubTimes 중 무작위 횟수만큼 문질러야 없어진다.
      //   reward: 보수 범위 [최소, 최대]. 보수 = 범위 안 무작위 × (rateMin + (rateMax - rateMin) × p), unit 단위 반올림, 최소 unit.
      //   p = 털어낸 먼지 수 ÷ 전체 먼지 수. 시간 초과여도 p 기준으로 보수를 준다.
      clean: {
        presets: {
          brother: { label: '큰 저택', timeLimit: 10, dustCount: 20, thickRatio: 0.20, reward: [50, 80] },   // 듀크 동생 사물
          primum:  { label: '피겔 가', timeLimit: 15, dustCount: 28, thickRatio: 0.40, reward: [80, 120], worldWidth: 2 }  // 프리뭄 사물 (입장: 파시아 호감도 50 이상 + 듀크집 청소 3번 이상)
        },
        countdown: ['3', '2', '1', '시작!'],   // 본 게임 시작 전 준비 카운트
        countdownStep: 500,   // 한 글자당 시간 (ms)
        slideSpeed: 200,      // 좌우 화살표로 판을 옮길 때 속도 (px/초)
        rubTimes: [2, 3],     // 두꺼운 먼지를 닳게 하는 문지르기 횟수 (먼지마다 무작위)
      tutorialRub: 2,       // 튜토리얼 무거운 먼지 문지르기 횟수 (고정)
      tutorialDust: { light: 3, heavy: 2 },
      // 청소 대사를 하는 NPC. portrait: 초상화 파일 접두어 (portrait/{portrait}_{감정}.png). place: 청소가 열리는 장소 id.
      npcs: {
        brother: { id: 'brother', name: '루이스', nameEn: 'Luis', color: '#fdf68a', textColor: '#0a0a0a', portrait: 'luis', place: 'big_house', preset: 'brother' },
        primum:  { id: 'primum',  name: '프리뭄', nameEn: 'Primum', color: '#ceeffc', textColor: '#0a0a0a', portrait: 'primum', place: 'fiegel', preset: 'primum' }
      },
      gate: {
        affection: 50,      // 파시아 호감도 (피겔 가 입장)
        brotherClears: 3    // 듀크집 청소 완료 횟수 (피겔 가 입장)
      },
      lockBelow: 50,        // 피겔 가 첫 청소 완료가 이 값(%) 미만이면 피겔 가 청소 잠금
        rateMin: 0.1,         // p = 0일 때 배율
        rateMax: 1,           // p = 1일 때 배율
        unit: 10,             // 보수 반올림 단위
        minGap: 9,            // 먼지끼리 최소 거리 (판 기준)
        art: {
          dust: 'minigame/cleaning/dust.png',
          dustThick: 'minigame/cleaning/dust_thick.png',
          background: 'minigame/cleaning/bg.png'   // 장소 테두리 안에 깔리는 판 배경
        }
      },
    },

    // 품목 이미지 경로 (24장 거래 패널에 쓴다). 그림은 나중에 넣는다.
    itemArt: {
      grass: 'item/grass.png',
      silver_grass: 'item/silver_grass.png',
      four_leaf_grass: 'item/four_leaf_grass.png',
      flower: 'item/flower.png',
      fish: 'item/fish.png',
      rare_fish: 'item/rare_fish.png'
    },

    // 거래 품목 (24장). buy: 살 수 있는 아이템 id 목록 (상점가는 shop.stock), sell: 판매 가능 여부
    shops: {
      market:      { buy: null, sell: true },   // null = shop.stock 전체 (상점가)
      clothes_shop:{ buy: [],   sell: false },  // 옷: 12단계에서 채운다
      bar:         { buy: [],   sell: false }   // 술: 아직 없다
    },

    // 장소 사물 (16.6). artOn: 사물 그림을 배경 위에 올렸을 때 true로 바꾼다 (테두리에 옅은 강조선을 보인다).
    placeObjects: { artOn: false },

    // 행동 정의 (16장). 장소마다 행동은 하나다. kind: minigame | trade | library
    //   ready: 미니게임·거래 기능이 완성되었는지. 완성되면 true로 바꾼다.
    actions: {
      fish:   { label: '낚시',    kind: 'minigame', ready: true,  desc: '바늘이 좌우로 움직입니다. 가운데 구간에 맞춰 캐치! 를 누르세요.' },
      gather: { label: '풀 수색', kind: 'minigame', ready: true, desc: '어두운 풀숲에서 반짝이는 것을 찾아 탭하세요. 제한 시간 안에 많이 찾을수록 좋아요.' },
      clean:  { label: '청소',    kind: 'minigame', ready: true,  desc: '먼지를 탭해 털어내세요. 제한 시간 안에 많이 털수록 보수가 올라요.' },
      trade:  { label: '거래',    kind: 'trade',    ready: false, desc: '물건을 사고팔 수 있어요.' },
      read:   { label: '읽기',    kind: 'library',  ready: true,  desc: '책장에서 자료를 골라 읽을 수 있어요.' }
    },

    // 도서관 자료 (임시 문구). spine: 책등 색, text: 책등 글자 색. 자료는 처음부터 모두 보인다.
    library: [
      { id: 'lib_1', title: '임시 자료 1', spine: '#5b8cff', text: '#ffffff',
        pages: ['첫 번째 쪽입니다. 임시 문구예요.', '두 번째 쪽입니다. 나중에 실제 내용으로 바꿉니다.', '마지막 쪽입니다.'] },
      { id: 'lib_2', title: '임시 자료 2', spine: '#ff3b47', text: '#ffffff',
        pages: ['이 자료는 두 쪽입니다.', '임시 문구가 들어 있습니다.'] },
      { id: 'lib_3', title: '임시 자료 3', spine: '#f0d53a', text: '#000000',
        pages: ['세 번째 자료의 첫 쪽입니다.', '두 번째 쪽입니다.', '세 번째 쪽입니다.', '마지막 쪽입니다.'] }
    ],

    // 최근 원문 / 오늘 요약 임계치
    dialogue: {
      recentTurnLimit: 8,  // 최근 원문 유지 턴 수
      compressTrigger: 8,  // 완료된 턴이 이 수에 도달하면 압축 실행 (AI 대사가 뜬 직후 백그라운드)
      compressChunk: 4,    // 한 번에 오늘 요약으로 보내는 턴 수
      // 발언자 (19장): 대화 상대가 같은 시간대에서 연속으로 말한 AI 발언 수
      focus: { softCap: 4, hardCap: 5 }   // 4턴: 다른 캐릭터가 맥락에 맞으면 끼어듦 / 5턴: 반드시 다른 캐릭터가 끼어듦
    },

    // 날짜별 / 주간 요약
    memory: {
      detailedDays: 8,       // 상세 요약 유지 개수 (시간대 단위: 4일 × 낮/밤)
      weeklyGroupSize: 7,    // 대기 요약을 묶는 단위 (항목 수 기준)
      summaryMode: 'batch'   // 'batch'(4명 한 번에) | 'per-character'(캐릭터별 호출)
    },

    // 호감도 (수치는 테스트하며 조정)
    // 대화 한 번 안에서만 제한한다. 대화를 시작한 시점의 값 기준으로 위로 talkMaxUp, 아래로 talkMaxDown까지.
    affection: {
      min: 0,
      max: 100,
      start: 30,           // 시작 호감도
      endingAt: 100,       // 엔딩 기준
      maxDeltaPerTurn: 3,  // AI가 한 턴에 제안할 수 있는 최대 변동폭 (실제 반영은 아래 규칙을 거친다)
      talkMaxUp: 5,        // 대화 한 번에 오를 수 있는 최대치
      talkMaxDown: 10,     // 대화 한 번에 떨어질 수 있는 최대치
      // AI가 올리자고 한 값(1~3)을 실제로 반영할 확률. 반영되면 그 값만큼 오른다.
      upChance: { 1: 0.5, 2: 0.25, 3: 0.25 },
      // AI가 고른 하락 강도(1~3)에 따라 실제로 깎이는 값. 1은 가벼운 짜증(3), 2는 상처(4), 3은 심한 상처(5).
      downByIntensity: { 1: 3, 2: 4, 3: 5 },
      keyFactThreshold: 6  // 하루(시간대) 누적 호감도 변화가 이 값 이상이면 핵심 사실 갱신
    },

    // 캐릭터별 호감도 구간 태도 (대화 시작 시점의 값 기준). upTo 이하인 첫 구간을 쓴다.
    // 구간: 0~19(10), 20~39(30), 40~59(50), 60~79(70), 80~100(90). 값은 구간 대표 수치다.
    attitudes: {
      a: [   // 미윤
        { upTo: 19, text: '당신을 두려워하며 곁에 있고 싶어 하지 않는다. 말을 걸어도 대답하지 않거나 짧게 대답한다. 당신이 떠나길 바라는 눈치이다.' },
        { upTo: 39, text: '소극적이게 굴고 먼저 다가오지 않는다. 아직 상대를 경계하며 두려워한다.' },
        { upTo: 59, text: '가끔 먼저 다가오며 조용히 곁에 머물려고 한다.' },
        { upTo: 79, text: '당신을 보면 반가워하고 같이 있으려고 한다. 평소보다 조금 적극적으로 무언가 같이 하자고 제안한다.' },
        { upTo: 100, text: '대화하며 웃는 비중이 많아지고 곁에 무의식적으로 밀착해 붙어있으려 한다. 작은 선물을 건네주는 경우도 있다. 헤어질 때 눈에 띄게 아쉬운 감정이 눈에 어린다.' }
      ],
      b: [   // 레이시
        { upTo: 19, text: '당신을 보자마자 표정을 구기며 건성으로 차갑게 대한다. 평소 장난기가 빠지며 진심으로 당신의 말을 비웃는다. 당신이 빨리 꺼졌으면 한다. 본인이 직접 대화를 종료하고 떠나기도 한다.' },
        { upTo: 39, text: '매일 지나치는 그저그런 평범한 사람으로 대한다. 스몰토크만 조금 할 뿐, 당신에게 관심을 가지고 있지 않다.' },
        { upTo: 59, text: '같이 놀기 좋은 사람이라고 생각한다. 다른 사람들보다 당신과 노는 쪽을 선택할 것이다. 장난을 많이 건다.' },
        { upTo: 79, text: '당신을 만나면 반가워 한다. 레이시 쪽에서 뭔가 하자고 권유할 때가 많으며 전보다 물리적 거리감이 가까워졌다. 솔직한 속내를 보여주기 시작한다.' },
        { upTo: 100, text: '당신을 매우 좋은 친구라고 생각하며 같이 있을 때 눈에 띄게 즐거워한다. 모든 활동에 당신을 끼워넣으려고 들며 진지한 고민까지 털어놓는다. 팔짱을 끼는 등 스킨십이 조금 생겼다.' }
      ],
      c: [   // 듀크
        { upTo: 19, text: '당신이 말을 걸면 짜증부터 낸다. 당신이 무슨 말을 하든 방해하지 말고 꺼지라고 한다. 본인이 직접 대화를 종료하기도 한다.' },
        { upTo: 39, text: '평범한 사람 대하듯 형식적인 예의만 차린다. 당신에게 관심은 없으며 너무 깊게 간섭하면 짜증낸다. 연주를 쉽게 들려주지 않는다.' },
        { upTo: 59, text: '또 너냐 하는 듯한 표정이지만 당신과의 만남이 싫지 않다. 당신에게 가끔 장난을 걸기도 하며, 연주를 듣고 싶다고 하면 들려준다.' },
        { upTo: 79, text: '당신을 신뢰한다. 연주회에 기꺼이 당신을 초대하며 진지한 고민도 털어놓는다. 당신에게 칭찬받으면 기뻐한다.' },
        { upTo: 100, text: '당신을 높게 평가하며 당신과 함께 있을 때 많이 웃는다. 연주회에 매번 초대하며 당신에게 칭찬받기 위해 노력한다.' }
      ],
      d: [   // 파시아 (기본 모습)
        { upTo: 19, text: '당신을 보자마자 표정이 굳으며 대답을 거의 하지 않고 시선을 피한다. 최소한의 예의만 지키며 빨리 자리를 떠나려고 한다.' },
        { upTo: 39, text: '당신을 경계하지만 예의바르게 대한다. 대화에 소극적이고, 뭔가 같이 하자고 부탁하면 부드럽게 거절한다.' },
        { upTo: 59, text: '당신과 있을 때 편안해 보이며 당신이 부탁하는 것을 잘 들어준다. 예의를 챙기지만 작은 장난을 걸기도 한다. 여전히 당신을 들어주는 쪽이며 본인이 나서서 적극적으로 굴지는 않는다.' },
        { upTo: 79, text: '당신을 반가워하며 형식적이던 예의가 많이 없어지고 진심으로 당신을 대한다. 장난과 농담을 하기도 하며 자주 웃는다. 조금씩 같이 무언가 하자고 제안한다.' },
        { upTo: 100, text: '당신과 만나기를 기대하며 함께 있을 때 많이 웃는다. 당신과 함께하는 시간에 눈에 띄게 즐거워하며 적극적으로 같이 무언가 하자고 제안한다.' }
      ]
    },
    // 캐릭터가 먼저 대화를 끝낼 수 있는 호감도 상한 (이 값 이하일 때만 endTalk가 받아들여진다).
    // 듀크, 레이시는 10구간(0~19)에서 본인이 대화를 끝낸다.
    talkEnd: {
      allowedUpTo: { b: 19, c: 19 }
    },
    // 홈 지도: 지도 순서 (화살표로 한 칸씩 옮긴다. 끝에서는 멈춘다)
    // 지도 그림 (1600x1000 = 16:10). 파일 이름 규칙: map/{지역 영문}_{day|night}.png
    //   day: 밝은 모양, night: 어두운 모양 (그림 자체의 모양 기준). 림보는 낮/밤 구분 없이 한 장.
    map: {
      views: ['천상계', '림보', '천악계'],
      fadeMs: 500,   // 지도 이동: 페이드아웃 500ms → 페이드인 500ms (총 1초)
      arrowZone: 60,  // 데스크탑 말풍선이 피할 좌우 화살표 영역 (px)
      images: {
        '천상계': { day: 'map/heaven_day.png', night: 'map/heaven_night.png' },
        '림보': 'map/limbo.png',
        '천악계': { day: 'map/hell_day.png', night: 'map/hell_night.png' }
      },
      // 게임 낮에 그림의 밤 모양을 쓰는 지역 (천악계는 천상계와 낮/밤이 반대)
      flipSlots: ['천악계']
    },

    // 장소 출현 (3단계). 후보 수에 따른 인원 확률 [0명, 1명, 2명, ...].
    // 후보보다 많은 인원 구간은 후보 수 구간에 합친다. 한 장소에는 최대 maxPresent명까지 나온다.
    presence: {
      maxPresent: 4,
      table: {
        1: [0.10, 0.90],
        2: [0.10, 0.50, 0.40],
        3: [0.10, 0.50, 0.25, 0.15],
        4: [0.10, 0.45, 0.25, 0.13, 0.07]
      }
    },
    // 파시아의 대리인 일이 바쁜 날: 낮, 밤 모두 천상계에서만 나온다
    fasciaBusy: { from: 7, to: 9 },
    // 파시아의 모습은 장소의 위치로 정한다 (천악계 kid, 림보 기본, 천상계 대리인)
    fasciaForm: { '천악계': 'kid', '림보': 'base', '천상계': 'agent' },

    // 파시아 대리인 모습일 때 태도에 덧붙는 설명 (파시아 모습이 생기는 3단계부터 적용)
    attitudeFormNotes: {
      d: {
        agent: '대리인 모습일 때는 모든 호감도 상태에서 조금 더 예의를 차린다. 호감도 70 이상일 때는 당신을 좋아하는 티를 내지 않으려 애쓴다.'
      }
    },

    // 장소 화면 (5단계). 걷기와 반응 시간 (ms, 퍼센트 기준)
    place: {
      floorMin: 8, floorMax: 92,     // 바닥 범위 (가로 %)
      walkPerSec: 8,                  // 걷는 속도 (% / 초), 모바일
      walkPerSecDesktop: 5,           // 걷는 속도 (% / 초), 데스크탑 (700px 이상)
      restMin: 1500, restMax: 4000,   // 목표에 닿은 뒤 쉬는 시간 (ms)
      pauseMs: 1000,                  // 클릭 반응 뒤 neutral로 대기하는 시간 (ms)
      clickExtraMs: 1000,             // 호감도 추가 반응 표정을 보이는 시간 (ms)
      walkFrameMs: 700,              // 걸을 때 walk ↔ neutral 그림 교대 간격 (ms)
      hopPx: 8,                       // 걸음 교대 때 뛰는 높이 (px)
      hopMs: 700,                     // 한 번 뛰는 주기 (ms). 걸음 교대 간격과 같다
      squashMs: 360,                  // 클릭 눌림 전체 시간 (ms). 눌린 순간은 30% 지점
      popMs: 400,                     // 감정 그림 등장 뿅 전체 시간 (ms). 올라간 순간은 35% 지점
      popPx: 10,                      // 뿅 튀어 올라가는 높이 (px)
      floorLine: 0.74,                // 바닥선: 그림 높이의 위에서부터 비율 (데스크탑·모바일 공통)
      bgSizeFallback: {               // 그림 크기를 읽기 전 임시 값 (px)
        desktop: { w: 1600, h: 1000 },
        mobile: { w: 1000, h: 1400 }
      },
      tickMs: 50                      // 갱신 간격 (ms)
    },

    // 대화 화면 초상화 (6단계)
    cast: {
      heightRatio: 0.9,   // 기준 높이 = 바닥선 높이 × 이 값
      barMs: 1800,        // 호감도 바가 나타나 있는 시간 (ms)
      anchorLine: 1,      // 초상화가 서는 기준: 배경 그림의 맨 아래 밑면 (0 = 위, 1 = 아래)
      // 데스크톱 (700px 이상). 18장: 폭 제한은 span (인원이 늘면 extraSpan씩 더 넓힌다, 최대 maxSpan).
      //   idealPitch: 초상화 사이 간격의 최대치 (px). 칸이 부족하면 그보다 더 겹친다.
      desktop: { heightRatio: 0.9, span: 0.96, extraSpan: 0.02, maxSpan: 1, idealPitch: 300 },
      // 모바일 (700px 미만): 발언자 한 명을 칸 높이에 꽉 채운다. 옆은 잘린다. (heightRatio = 칸 높이 대비)
      mobile: { heightRatio: 1 },
      // 호감도 바 (18.3): 모든 바는 같은 높이(칸 위에서 barTop 비율), 길이는 칸 높이의 barHeight 비율
      barTop: 0.14,
      barHeight: 0.3,
      // 호감도 변화 숫자: 바 오른쪽에 뜬다. dx: 바에서 떨어진 거리(px), dyMobile: 모바일에서 아래로 내리는 거리(px)
      float: { dx: 14, dyMobile: 36 },
      dimScale: 0.92,      // 발언자가 아닌 초상화의 크기 (원래 크기의 비율, 밑면 가운데 기준)
      dimBrightness: 0.75  // 발언자가 아닌 초상화의 밝기 (1 = 그대로). 투명도가 아니라 어둡게 한다
    },

    // AI 호출 설정 (모델 이름은 Claude 직접 호출에만 쓴다)
    api: {
      claudeModel: 'claude-sonnet-4-6',
      turnMaxTokens: 600,    // 턴 응답 최대 토큰 (대사 + 선택지 3개)
      summaryMaxTokens: 2500, // 하루 마감 요약 최대 토큰 (캐릭터 여러 명 + 주간 요약 포함)
      compressMaxTokens: 800  // 턴 중 압축 최대 토큰 (오늘 요약 한 덩어리)
    },

    // 플레이어 프로필 선택지와 기본값 (미선택 시 적용)
    // 종족 (프로필). 혼혈은 구성 2개를 고른다.
    raceLabels: { angel: '천사', demon: '악마', half: '혼혈' },
    halfKindLabels: { angel: '천사', demon: '악마', creature: '인간(크리처)' },
    halfKindHint: '당신에게 동물적 특징이 섞입니다.',
    // 종족별 시작 호감도 (천사 / 악마 / 혼혈). 표에 없는 캐릭터와 종족 미입력은 affection.start.
    raceAffection: {
      d: { angel: 30, demon: 30, half: 40 },  // 파시아
      c: { angel: 20, demon: 30, half: 30 },  // 듀크
      b: { angel: 25, demon: 30, half: 30 },  // 레이시
      a: { angel: 20, demon: 30, half: 40 }   // 미윤
    },
    profileOptions: {
      traits: ['다정함', '장난기', '진지함', '털털함', '능글맞음', '조용함', '무뚝뚝함', '활발함'],
      speech: ['존댓말', '반말']
    },
    profileDefaults: {
      traits: ['다정함'],
      speech: '존댓말'
    },
    fish: {
      attempts: 3,          // 시도 횟수 (던지기)
      cycleMs: 1600,        // 바늘이 왼쪽 끝에서 오른쪽 끝까지 왕복하는 시간 (ms)
      perfectWidth: 0.10,   // 정확 구간 폭 (바 폭 비율)
      goodWidth: 0.28,      // 보통 구간 폭 (바 폭 비율, 정확 구간을 감싼다)
      rareChance: 0.4,      // 정확 판정일 때 금빛 물고기가 나올 확률
      resultMs: 1400,       // 결과 연출을 보여 주는 시간 (ms)
      art: {
        lake: 'minigame/fishing/lake.png',
        fish: 'minigame/fishing/fish.png',
        fishRare: 'minigame/fishing/fish_rare.png'
      }
    }
  };
})(window.Game);
