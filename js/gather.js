/* 풀 수색 로직 (DESIGN.md 21장). 화면을 다루지 않는 순수 함수.
   rnd: 0 이상 1 미만의 난수 함수 (테스트에서 고정할 수 있게 밖에서 넣는다). */
window.Game = window.Game || {};

(function (G) {
  // 종류 뽑기: 확률 합 100 기준 누적으로 고른다. 설정에 없는 종류는 쓰지 않는다.
  function pickKind(rnd, weights) {
    const kinds = Object.keys(weights);
    const total = kinds.reduce((a, k) => a + weights[k], 0);
    let x = rnd() * total;
    for (const k of kinds) {
      if (x < weights[k]) return k;
      x -= weights[k];
    }
    return kinds[kinds.length - 1];
  }

  // 반짝임 만들기: 위치는 풀숲 안 (px), 종류는 확률대로. id는 0부터.
  function makeSparkles(rnd, count, W, H, weights) {
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push({ id: i, x: rnd() * W, y: rnd() * H, kind: pickKind(rnd, weights), found: false });
    }
    return out;
  }

  // 반짝임이 빛 안에 있는가 (빛 중심에서 반지름 이내)
  function isLit(sp, light, radius) {
    if (!light) return false;
    const dx = sp.x - light.x, dy = sp.y - light.y;
    return dx * dx + dy * dy <= radius * radius;
  }

  // 탭 처리: 빛 안에 있고 아직 채집되지 않은 반짝임만 채집된다. 채집되면 종류를, 아니면 null.
  function tap(session, id, light) {
    const sp = session.sparkles.find(s => s.id === id);
    if (!sp || sp.found) return null;
    if (!isLit(sp, light, session.radius)) return null;
    sp.found = true;
    session.found.push(sp.kind);
    return sp.kind;
  }

  // 세션 만들기
  function createSession(opts) {
    const rnd = opts.rnd;
    return {
      radius: opts.radius,
      sparkles: makeSparkles(rnd, opts.count, opts.W, opts.H, opts.weights),
      found: []
    };
  }

  // 찾은 것을 종류별로 묶는다. 같은 종류는 한 줄로 합친다. 순서는 설정의 종류 순서.
  function summarize(found, weights) {
    const counts = {};
    found.forEach(k => { counts[k] = (counts[k] || 0) + 1; });
    return Object.keys(weights).filter(k => counts[k]).map(k => ({ kind: k, n: counts[k] }));
  }

  G.Gather = { pickKind, makeSparkles, isLit, tap, createSession, summarize };
})(window.Game);
