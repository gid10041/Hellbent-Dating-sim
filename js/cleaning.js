/* 청소 로직 (DESIGN.md 26장). 화면을 다루지 않는 순수 함수.
   rnd: 0 이상 1 미만의 난수 함수 (테스트에서 고정할 수 있게 밖에서 넣는다).
   먼지 좌표는 판 기준 0~100 (가로·세로). 돈 반영은 장소 연결(8-2)에서 한다. */
window.Game = window.Game || {};

(function (G) {
  const CFG = G.CONFIG.minigames.clean;
  const BOARD_MIN = 8, BOARD_SPAN = 84;   // 먼지가 판 가장자리에 붙지 않도록 여백

  // 사물 이름으로 설정 가져오기 (없으면 null)
  function preset(id) {
    return CFG.presets[id] || null;
  }

  // 먼지 자리 뽑기: 서로 minGap 이상 떨어지도록 다시 뽑는다 (60번 안에 못 찾으면 그 자리를 쓴다)
  function placeDust(rnd, count, gap, factor) {
    const span = BOARD_SPAN * factor;   // 넓은 판이면 x 범위도 그만큼 넓다 (x는 보이는 폭 100 기준)
    const out = [];
    for (let i = 0; i < count; i++) {
      let c = null;
      for (let t = 0; t < 60; t++) {
        c = { x: BOARD_MIN + rnd() * span, y: BOARD_MIN + rnd() * BOARD_SPAN };
        if (out.every(o => Math.hypot(o.x - c.x, o.y - c.y) >= gap)) break;
      }
      out.push({ id: i, x: c.x, y: c.y, thick: false, need: 0, rubs: 0, cleaned: false });
    }
    return out;
  }

  // 두꺼운 먼지 고르기: 무작위로 섞은 뒤 앞에서 thickCount개를 고른다
  function markThick(rnd, dust, thickCount) {
    const idx = dust.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    idx.slice(0, thickCount).forEach(i => {
      const d = dust[i];
      d.thick = true;
      d.need = CFG.rubTimes[Math.floor(rnd() * CFG.rubTimes.length)];
    });
  }

  // 한 판 만들기. 사물 id(preset)로 설정을 고른다.
  function makeSession(o) {
    const pre = preset(o.preset);
    if (!pre) return null;
    const factor = pre.worldWidth || 1;
    const dust = placeDust(o.rnd, pre.dustCount, CFG.minGap, factor);
    const thickCount = Math.round(pre.dustCount * pre.thickRatio);
    markThick(o.rnd, dust, thickCount);
    return {
      preset: o.preset,
      timeLimit: pre.timeLimit,
      reward: pre.reward.slice(),
      dust,
      worldWidth: factor,
      total: dust.length,
      thickTotal: thickCount
    };
  }

  function findDust(session, id) {
    return session.dust.find(d => d.id === id) || null;
  }

  // 탭: 일반 먼지는 한 번에 털린다. 두꺼운 먼지는 탭으로는 안 털린다.
  function tapDust(session, id) {
    const d = findDust(session, id);
    if (!d || d.cleaned) return { ok: false, cleaned: false };
    if (d.thick) return { ok: false, cleaned: false, thick: true };
    d.cleaned = true;
    return { ok: true, cleaned: true };
  }

  // 문지르기 한 번: 두꺼운 먼지만 닳는다. need번 닳으면 없어진다.
  function rubDust(session, id) {
    const d = findDust(session, id);
    if (!d || d.cleaned || !d.thick) return { ok: false, cleaned: false };
    d.rubs += 1;
    if (d.rubs >= d.need) d.cleaned = true;
    return { ok: true, cleaned: d.cleaned };
  }

  function cleanedCount(session) {
    return session.dust.filter(d => d.cleaned).length;
  }

  // 털어낸 비율 p (0~1)
  function ratio(session) {
    return session.total ? cleanedCount(session) / session.total : 0;
  }

  // 배율: p = 0이면 rateMin, p = 1이면 rateMax
  function multiplier(p) {
    const x = Math.min(1, Math.max(0, p));
    return CFG.rateMin + (CFG.rateMax - CFG.rateMin) * x;
  }

  // 보수: 범위 안 무작위 값 × 배율, unit 단위 반올림, 최소 unit
  function reward(session, rnd) {
    const [lo, hi] = session.reward;
    const base = lo + rnd() * (hi - lo);
    const raw = base * multiplier(ratio(session));
    const unit = CFG.unit;
    return Math.max(unit, Math.round(raw / unit) * unit);
  }

  // 끝내기 (정상 종료와 시간 초과 모두 같은 계산). 돈 반영은 호출하는 쪽에서 한다.
  function finish(session, rnd) {
    return {
      cleaned: cleanedCount(session),
      total: session.total,
      ratio: ratio(session),
      money: reward(session, rnd)
    };
  }

  G.Cleaning = {
    preset, makeSession, tapDust, rubDust,
    cleanedCount, ratio, multiplier, reward, finish
  };
})(window.Game);
