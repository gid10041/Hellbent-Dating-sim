/* 게임 상태 관리. 모든 상태 변경은 State.set / State.update 로만 한다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;

  // 캐릭터별 기억 한 칸의 빈 구조
  function emptyMemory() {
    return {
      recent: [],       // 최근 원문 (최대 8턴)
      todayDigest: '',  // 오늘 요약 (압축된 앞부분)
      detailed: [],     // 상세 일별 요약 (최근 4일)
      waiting: [],      // 대기 일별 요약 (한 줄씩, 주간 묶음 전)
      weekly: [],       // 주간 요약 (영구)
      keyFacts: []      // 핵심 사실 (영구)
    };
  }

  // 새 게임 상태
  function createState() {
    const affection = {};
    const memory = {};
    const endings = {};
    C.characters.forEach(ch => {
      affection[ch.id] = C.affection.start;
      memory[ch.id] = emptyMemory();
      endings[ch.id] = false;
    });
    const now = Date.now();
    return {
      version: C.version,
      createdAt: now,
      updatedAt: now,
      day: 1,
      turnsToday: 0,
      partnerId: null,   // 오늘 대화 상대 (정하면 다음 날까지 바꿀 수 없음)
      profile: null,
      affection,
      memory,
      endings
    };
  }

  // 불러온 데이터가 현재 버전 구조인지 확인
  function isValid(s) {
    if (!s || s.version !== C.version) return false;
    if (typeof s.day !== 'number' || typeof s.turnsToday !== 'number') return false;
    if (!s.affection || !s.memory || !s.endings) return false;
    return C.characters.every(ch =>
      typeof s.affection[ch.id] === 'number' &&
      s.memory[ch.id] &&
      Array.isArray(s.memory[ch.id].recent)
    );
  }

  function clamp(v) {
    return Math.min(C.affection.max, Math.max(C.affection.min, v));
  }

  function getCharacter(id) {
    return C.characters.find(ch => ch.id === id);
  }

  let current = createState();
  const subscribers = [];

  G.State = {
    get() { return current; },

    // 상태 통째로 교체
    set(next) {
      current = next;
      current.updatedAt = Date.now();
      subscribers.forEach(fn => fn(current));
    },

    // 복사본을 만들어 수정한 뒤 교체 (불변성 유지)
    update(mutator) {
      const draft = JSON.parse(JSON.stringify(current));
      mutator(draft);
      G.State.set(draft);
    },

    subscribe(fn) { subscribers.push(fn); },

    createState,
    emptyMemory,
    isValid,
    clamp,
    getCharacter
  };
})(window.Game);
