/* 풀 수색 로직 (DESIGN.md 21장 2차 개정). 화면을 다루지 않는 순수 함수.
   rnd: 0 이상 1 미만의 난수 함수 (테스트에서 고정할 수 있게 밖에서 넣는다).
   좌표는 모두 풀숲(world) 기준 px. */
window.Game = window.Game || {};

(function (G) {
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  // 종류 뽑기: 확률 합 100 기준 누적으로 고른다.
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

  // 빛 안 판정 (빛 중심에서 반지름 이내)
  function isLit(sp, light, radius) {
    if (!light) return false;
    return dist(sp.x, sp.y, light.x, light.y) <= radius;
  }

  // 무리와 반짝임 만들기. 무리는 풀숲을 가로로 고르게 나눈 자리에 놓고, 무리 안에서 흩어진다.
  function makeSession(o) {
    const rnd = o.rnd;
    const clusters = [];
    const sparkles = [];
    const margin = o.spread + 40;
    for (let k = 0; k < o.clusterCount; k++) {
      const band = (o.worldW - margin * 2) / o.clusterCount;
      const cx = margin + band * (k + 0.5) + (rnd() - 0.5) * band * 0.3;
      const cy = o.worldH * (0.3 + rnd() * 0.4);
      const ids = [];
      for (let j = 0; j < o.perCluster; j++) {
        const id = sparkles.length;
        sparkles.push({
          id, cluster: k,
          x: cx + (rnd() * 2 - 1) * o.spread,
          y: cy + (rnd() * 2 - 1) * o.spread,
          kind: pickKind(rnd, o.weights),
          found: false
        });
        ids.push(id);
      }
      clusters.push({ id: k, x: cx, y: cy, ids });
    }
    return {
      clusters, sparkles, found: [],
      radius: o.radius, zoomRadius: o.zoomRadius, zoom: null,
      worldW: o.worldW, worldH: o.worldH
    };
  }

  // 지금 쓰는 빛 반지름 (확대 중이면 확대 반지름)
  function effectiveRadius(session) {
    return session.zoom !== null ? session.zoomRadius : session.radius;
  }

  // 무리가 아직 남아 있는가
  function clusterLeft(session, cid) {
    return session.sparkles.some(s => s.cluster === cid && !s.found);
  }

  // 은은한 빛의 세기 (0~1). 빛 원이 무리에 가까울수록 진하다. 확대 중에는 보이지 않는다.
  function hintStrength(session, light, range) {
    if (!light || session.zoom !== null) return {};
    const out = {};
    session.clusters.forEach(c => {
      if (!clusterLeft(session, c.id)) { out[c.id] = 0; return; }
      const d = dist(c.x, c.y, light.x, light.y);
      out[c.id] = d >= range ? 0 : 1 - d / range;
    });
    return out;
  }

  // 2초 꾹 누르기를 시작할 수 있는 무리 (빛 원이 무리 가운데 가까이 있을 때). 없으면 null.
  function holdCluster(session, light, zone) {
    if (!light || session.zoom !== null) return null;
    let best = null, bd = Infinity;
    session.clusters.forEach(c => {
      if (!clusterLeft(session, c.id)) return;
      const d = dist(c.x, c.y, light.x, light.y);
      if (d <= zone && d < bd) { best = c; bd = d; }
    });
    return best;
  }

  // 확대 시작. 무리가 남아 있고 다른 확대 중이 아닐 때만.
  function startZoom(session, cid) {
    if (session.zoom !== null || !clusterLeft(session, cid)) return false;
    session.zoom = cid;
    return true;
  }

  // 보이는가: 빛 안에 있고 (확대 중이면 확대한 무리의 것만), 아직 채집되지 않았다
  function visible(session, sp, light) {
    if (sp.found) return false;
    if (session.zoom !== null && sp.cluster !== session.zoom) return false;
    return isLit(sp, light, effectiveRadius(session));
  }

  // 탭 처리. 보이는 반짝임만 채집된다. 확대한 무리를 다 모으면 확대가 자동으로 취소된다.
  //   반환: { kind, zoomEnded } 또는 null
  function tap(session, id, light) {
    const sp = session.sparkles.find(s => s.id === id);
    if (!sp || !visible(session, sp, light)) return null;
    sp.found = true;
    session.found.push(sp.kind);
    let zoomEnded = false;
    if (session.zoom !== null && !clusterLeft(session, session.zoom)) {
      session.zoom = null;
      zoomEnded = true;
    }
    return { kind: sp.kind, zoomEnded };
  }

  // 찾은 것을 종류별로 묶는다. 설정 순서대로.
  function summarize(found, weights) {
    const counts = {};
    found.forEach(k => { counts[k] = (counts[k] || 0) + 1; });
    return Object.keys(weights).filter(k => counts[k]).map(k => ({ kind: k, n: counts[k] }));
  }

  G.Gather = {
    pickKind, isLit, makeSession, effectiveRadius, clusterLeft,
    hintStrength, holdCluster, startZoom, visible, tap, summarize
  };
})(window.Game);
