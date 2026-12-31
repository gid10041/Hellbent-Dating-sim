/* 청소 흐름 로직 (DESIGN.md 26.8). 화면을 다루지 않는 순수 함수.
   - 청소 횟수(brotherDone, primumDone)와 피겔 가 잠금(primumLocked)은 state.cleanStats에 둔다.
   - 달성도 구간: full(100), high(70~99), mid(50~69), low(0~49).
   - 완료한 판만 센다. 중간에 그만두면 applyCompletion을 부르지 않는다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const CFG = C.minigames.clean;
  const SCRIPT = G.CleanScript;

  // 청소 횟수와 잠금 상태의 빈 값
  function createStats() {
    return { brotherDone: 0, primumDone: 0, primumLocked: false };
  }

  // 저장된 값 보정 (없는 값은 기본값, 잘못된 값은 버린다)
  function normalizeStats(src) {
    const base = createStats();
    if (!src || typeof src !== 'object') return base;
    const n = v => (Number.isInteger(v) && v >= 0 ? v : 0);
    base.brotherDone = n(src.brotherDone);
    base.primumDone = n(src.primumDone);
    base.primumLocked = src.primumLocked === true;
    return base;
  }

  // NPC 정보 (id, name, portrait, place, preset ...). 없으면 null.
  function npc(id) {
    return CFG.npcs[id] || null;
  }

  // 장소 id로 청소 대상 NPC 찾기. 청소가 없는 장소면 null.
  function npcAtPlace(placeId) {
    const keys = Object.keys(CFG.npcs);
    for (const k of keys) if (CFG.npcs[k].place === placeId) return CFG.npcs[k];
    return null;
  }

  // 달성도 퍼센트 (정수, 내림). p는 0~1.
  function percentOf(p) {
    const x = Math.min(1, Math.max(0, p));
    return Math.floor(x * 100 + 1e-9);
  }

  // 달성도 구간: full(100) / high(70~99) / mid(50~69) / low(0~49)
  function bandOf(pct) {
    if (pct >= 100) return 'full';
    if (pct >= 70) return 'high';
    if (pct >= 50) return 'mid';
    return 'low';
  }

  // 이 NPC에게 처음 청소하는가 (완료한 판이 없다)
  function isFirst(stats, npcId) {
    if (npcId === 'brother') return stats.brotherDone === 0;
    if (npcId === 'primum') return stats.primumDone === 0;
    return false;
  }

  // 피겔 가 입장 조건 (호감도 50 이상 AND 듀크집 청소 3번 이상). 둘 다 맞아야 한다.
  // 입장 불가 이유 (맞으면 null). state: { affection, cleanStats }
  function primumEntryReason(state) {
    const aff = state.affection && state.affection.d;
    const gate = CFG.gate;
    const stats = normalizeStats(state.cleanStats);
    if (typeof aff !== 'number' || aff < gate.affection) {
      return '파시아 호감도 ' + gate.affection + ' 이상이어야 들어갈 수 있습니다.';
    }
    if (stats.brotherDone < gate.brotherClears) {
      return '듀크집에서 청소를 ' + gate.brotherClears + '번 이상 해야 들어갈 수 있습니다.';
    }
    return null;
  }

  // 청소를 할 수 있는가 (피겔 가는 잠금이 걸리면 청소 불가)
  function canClean(stats, npcId) {
    const s = normalizeStats(stats);
    if (npcId === 'primum' && s.primumLocked) {
      return { ok: false, reason: '이제 피겔 가에서는 청소할 수 없습니다.' };
    }
    return { ok: true, reason: '' };
  }

  // 한 판을 끝까지 마쳤을 때의 횟수와 잠금 갱신 (새 객체를 돌려준다).
  // 피겔 가는 첫 완료에서 달성도가 lockBelow 미만이면 잠근다.
  function applyCompletion(stats, npcId, pct) {
    const s = normalizeStats(stats);
    if (npcId === 'brother') {
      s.brotherDone += 1;
    } else if (npcId === 'primum') {
      const first = s.primumDone === 0;
      s.primumDone += 1;
      if (first && pct < CFG.lockBelow) s.primumLocked = true;
    }
    return s;
  }

  // 시작 대사 줄 (처음이면 first, 아니면 after)
  function introLines(npcId, first) {
    const n = SCRIPT[npcId];
    if (!n) return [];
    return first ? n.intro.first : n.intro.after;
  }

  // 결과 대사 줄 (구간에 맞는 줄)
  function resultLines(npcId, first, pct) {
    const n = SCRIPT[npcId];
    if (!n) return [];
    const set = first ? n.result.first : n.result.after;
    return set[bandOf(pct)] || [];
  }

  // 결과 글자 (구간별). kind: fail(어둠) / ok(잡았다 스타일) / good(연노랑 빵빠레) / perfect(월척 스타일 빵빠레)
  const BANNERS = {
    low:  { text: '실패...', kind: 'fail' },
    mid:  { text: '그럭저럭 성공...!', kind: 'ok' },
    high: { text: '성공!', kind: 'good' },
    full: { text: '완벽함!', kind: 'perfect' }
  };
  function bannerOf(pct) {
    return Object.assign({}, BANNERS[bandOf(pct)]);
  }

  // 튜토리얼 단계 (듀크집 전용)
  function tutorialSteps() {
    return SCRIPT.brother.tutorial.slice();
  }

  // 튜토리얼 판: 가벼운 먼지 3(탭), 무거운 먼지 2(고정 문지르기 횟수). 위치는 고정이다.
  const TUTORIAL_LIGHT = [[25, 40], [50, 62], [72, 38]];
  const TUTORIAL_HEAVY = [[38, 60], [62, 44]];
  function makeTutorialSession() {
    const dust = [];
    TUTORIAL_LIGHT.forEach(([x, y]) => dust.push({ id: dust.length, x, y, thick: false, need: 0, rubs: 0, cleaned: false }));
    TUTORIAL_HEAVY.forEach(([x, y]) => dust.push({ id: dust.length, x, y, thick: true, need: CFG.tutorialRub, rubs: 0, cleaned: false }));
    return { preset: 'tutorial', timeLimit: 0, reward: [0, 0], dust, total: dust.length, thickTotal: TUTORIAL_HEAVY.length };
  }
  // 튜토리얼 단계의 먼지 종류별 목록 (light: 가벼운 것만, heavy: 무거운 것만)
  function tutorialDustOf(session, kind) {
    return session.dust.filter(d => (kind === 'heavy') === d.thick);
  }

  G.CleanFlow = {
    createStats, normalizeStats, npc, npcAtPlace,
    percentOf, bandOf, bannerOf, isFirst,
    primumEntryReason, canClean, applyCompletion,
    introLines, resultLines, tutorialSteps,
    makeTutorialSession, tutorialDustOf
  };
})(window.Game);
