/* 게임 상태 관리. 모든 상태 변경은 State.set / State.update 로만 한다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;

  // 캐릭터별 기억 한 칸의 빈 구조
  //   raw:         프롬프트용 원문 (완료된 턴. 압축되면 빠진다. 프롬프트에는 최근 8턴만 쓴다)
  //   marks:       오늘 호감도 변화 기록 [{turn, delta, keyEvent}] (하루 마감 때 비운다)
  //   todayDigest: 오늘 요약 (압축이 누적되는 문자열)
  //   detailed:    상세 일별 요약 [{day, text, line}] (최근 4일)
  //   waiting:     대기 일별 요약 [{day, line}] (주간 묶음 전)
  //   weekly:      주간 요약 [{fromDay, toDay, text}] (영구)
  //   keyFacts:    핵심 사실 (영구)
  function emptyMemory() {
    return {
      raw: [],
      marks: [],
      todayDigest: '',
      detailed: [],
      waiting: [],
      weekly: [],
      keyFacts: []
    };
  }

  // 새 게임 상태
  //   history: 날짜별 대화 기록 { "1": { "a": [메시지...], ... }, ... }
  //            기억(memory)과 달리 요약에 쓰이지 않고, 보기 위해서만 쓰인다.
  //   phase:   하루 진행 상태 ('playing' | 'summarizing' | 'summaryFailed')
  function createState() {
    const affection = {};
    const dayStart = {};
    const memory = {};
    const endings = {};
    C.characters.forEach(ch => {
      affection[ch.id] = C.affection.start;
      dayStart[ch.id] = C.affection.start;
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
      partnerId: null,       // 오늘 대화 상대 (정하면 다음 날까지 바꿀 수 없음)
      phase: 'playing',
      profileChanged: false, // 플레이어 정보 변경 여부 (핵심 사실 갱신 트리거)
      profile: null,
      affection,
      affectionDayStart: dayStart,
      memory,
      history: {},
      stage: { cast: {}, appearedToday: [], pending: null },
      endings
    };
  }

  // 불러온 데이터가 현재 버전 구조인지 확인
  function isValid(s) {
    if (!s || s.version !== C.version) return false;
    if (typeof s.day !== 'number' || typeof s.turnsToday !== 'number') return false;
    if (!s.affection || !s.memory || !s.endings || !s.history || !s.stage) return false;
    if (typeof s.history !== 'object') return false;
    return C.characters.every(ch =>
      typeof s.affection[ch.id] === 'number' &&
      s.memory[ch.id] &&
      Array.isArray(s.memory[ch.id].raw)
    );
  }

  function clamp(v) {
    return Math.min(C.affection.max, Math.max(C.affection.min, v));
  }

  function getCharacter(id) {
    return C.characters.find(ch => ch.id === id);
  }

  // 오늘 가능한 호감도 범위: 하루 시작 값 기준 위아래 dailyMaxChange, 그리고 0~100
  function dayRange(id) {
    const s = current;
    const start = (s.affectionDayStart && s.affectionDayStart[id] != null)
      ? s.affectionDayStart[id] : s.affection[id];
    return {
      lo: Math.max(C.affection.min, start - C.affection.dailyMaxChange),
      hi: Math.min(C.affection.max, start + C.affection.dailyMaxChange)
    };
  }

  // 대화 한 줄을 원문(raw)과 날짜별 기록(history)에 함께 넣는다.
  // draft(복사본) 안에서만 호출한다.
  function pushMessage(draft, id, msg) {
    draft.memory[id].raw.push(msg);
    const key = String(draft.day);
    if (!draft.history[key]) draft.history[key] = {};
    if (!draft.history[key][id]) draft.history[key][id] = [];
    draft.history[key][id].push(Object.assign({}, msg));
  }

  // 특정 날짜, 특정 캐릭터의 대화 기록 (없으면 빈 배열)
  function dayLog(s, day, id) {
    const d = s.history && s.history[String(day)];
    return (d && d[id]) || [];
  }

  // 프롬프트에 넣을 최근 n턴의 원문.
  // 턴 번호 기준으로 자른다. AI 대사와 그 응답은 같은 턴 번호를 쓴다.
  function recentTurns(raw, n) {
    if (!raw.length) return [];
    const last = Math.max(...raw.map(m => m.turn));
    const first = last - n + 1;
    return raw.filter(m => m.turn >= first);
  }

  // 플레이어가 침묵한 진행의 자리 표시 문구 (화면에는 보이지 않고, 프롬프트에만 쓴다)
  const SILENT_TEXT = '(플레이어는 말없이 듣고 있었다)';

  // 원문 한 줄을 프롬프트용 문장으로 만든다. name은 AI 발언자의 이름.
  function lineFor(m, name) {
    if (m.role === 'player') return m.silent ? SILENT_TEXT : `플레이어: ${m.text}`;
    // 발언자가 기록되어 있으면 그 캐릭터 이름을 쓴다 (무대 원문에는 여러 캐릭터의 발언이 섞인다)
    const ch = m.speaker ? getCharacter(m.speaker) : null;
    return `${ch ? ch.name : name}(${m.emotion}): ${m.text}`;
  }

  // 지금 무대에 있는 캐릭터 id (상대 + 난입 캐릭터)
  function stageIdsOf(d) {
    return [d.partnerId].concat(Object.keys(d.stage.cast));
  }

  // 무대 발언 한 줄. 지금 무대의 모든 캐릭터 원문(raw)에 같은 줄을 넣는다 (6.1 기억 원칙).
  // 기록(history)은 발언자 버킷에만 넣는다. 플레이어 줄은 상대 버킷에 넣는다 (speakerId = 상대).
  function pushStage(draft, speakerId, msg) {
    stageIdsOf(draft).forEach(id => draft.memory[id].raw.push(Object.assign({}, msg)));
    const key = String(draft.day);
    if (!draft.history[key]) draft.history[key] = {};
    if (!draft.history[key][speakerId]) draft.history[key][speakerId] = [];
    draft.history[key][speakerId].push(Object.assign({}, msg));
  }

  // AI 발언 한 번이 끝날 때마다 이미 무대에 있던 캐릭터의 체류 턴을 +1 한다.
  // 호출 순서: 체류 +1 → 등장 → 발언 기록 → 퇴장. 그래서 등장한 턴은 1턴으로 남는다.
  function tickStage(draft) {
    Object.keys(draft.stage.cast).forEach(id => { draft.stage.cast[id].stayTurns += 1; });
  }

  // 난입 캐릭터 등장: 체류 1턴으로 시작, 오늘 등장 목록에 올리고, 시스템 줄을 남긴다.
  // 다시 등장하면 체류 턴은 다시 1부터 센다. 등장 목록은 중복으로 넣지 않는다.
  function enterStage(draft, id, turn) {
    if (draft.stage.pending && draft.stage.pending.id === id) draft.stage.pending = null;
    draft.stage.cast[id] = { arrivedTurn: turn, stayTurns: 1 };
    if (!draft.stage.appearedToday.includes(id)) draft.stage.appearedToday.push(id);
    pushSystem(draft, id, 'enter', turn);
  }

  // 난입 캐릭터 퇴장: 무대에서 빼고 시스템 줄을 남긴다. 이후 무대 발언의 원문은 받지 않는다.
  function leaveStage(draft, id, turn) {
    delete draft.stage.cast[id];
    pushSystem(draft, id, 'leave', turn);
  }

  // 등장/퇴장 시스템 줄. 대화 기록에만 남기고, 원문(raw)과 프롬프트에는 넣지 않는다.
  //   kind: 'enter' | 'leave', turn: 이 줄이 생긴 AI 발언의 턴 번호
  function pushSystem(draft, id, kind, turn) {
    const key = String(draft.day);
    if (!draft.history[key]) draft.history[key] = {};
    if (!draft.history[key][id]) draft.history[key][id] = [];
    draft.history[key][id].push({ role: 'system', kind, turn });
  }

  // 시스템 줄의 글자. name은 등장/퇴장하는 캐릭터 이름.
  function systemText(m, name) {
    return m.kind === 'leave' ? `— ${name} 퇴장 —` : `— ${name} 등장 —`;
  }

  // 하루 대화 기록을 턴 순서로 합친다 (캐릭터별 기록 → 하나의 흐름).
  // 같은 턴 안의 순서: 등장 → AI 발언 → 퇴장 → 플레이어 응답. 각 항목에 charId를 붙인다.
  // 침묵 진행(silent)은 그대로 포함하므로, 화면에 보일 때 호출하는 쪽에서 거른다.
  function dayTimeline(s, day) {
    const d = s.history && s.history[String(day)];
    if (!d) return [];
    const rank = m => {
      if (m.role === 'system') return m.kind === 'leave' ? 2 : 0;
      return m.role === 'ai' ? 1 : 3;
    };
    const items = [];
    Object.keys(d).forEach(id => d[id].forEach((m, i) => items.push({ m, id, i })));
    items.sort((a, b) => (a.m.turn - b.m.turn) || (rank(a.m) - rank(b.m)) || (a.i - b.i));
    return items.map(x => Object.assign({}, x.m, { charId: x.id }));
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
    getCharacter,
    dayRange,
    pushMessage,
    dayLog,
    recentTurns,
    lineFor,
    SILENT_TEXT,
    pushSystem,
    systemText,
    dayTimeline,
    stageIdsOf,
    pushStage,
    tickStage,
    enterStage,
    leaveStage
  };
})(window.Game);
