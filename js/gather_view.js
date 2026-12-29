/* 풀 수색 화면 (DESIGN.md 21장 3차 개정). 장소 화면 위에 덮어 쓴다.
   - 빛 원: 항상 보인다. PC는 마우스 이동, 모바일은 빛 원을 끌어 옮긴다.
   - 확대하기 전: 무리의 은은한 빛만 보인다. 반짝임은 보이지 않는다.
   - 2초 꾹 누르기: 노란 진행 바가 누르는 동안만 돈다. 끝나면 장면 전체가 같은 비율로 확대된다.
   - 확대: 빛 원이 화면 끝에 닿을 때까지 커지고, 풀숲과 반짝임도 같이 커진다. 그 무리의 반짝임을 모으면 원래대로.
   - 그림: 풀숲, 확대 풀숲, 반짝임 (종류별) 그림을 config의 경로에서 읽는다. 없으면 기본 모양. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const CFG = C.minigames.gather;
  const ART = CFG.art;
  const GLOW_MAX = 0.6;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  let cur = null;

  function itemName(id) {
    const d = C.items.find(i => i.id === id);
    return d ? d.name : id;
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ----- 장면 좌표 -----
  // 장면은 world 요소 하나를 옮기고(off) 키운다(scale). 확대 중심은 origin (풀숲 좌표).
  // 화면 점 P = origin + scale × (world점 − origin) − off  →  world점 = origin + (P − origin + off) / scale
  function toWorld(e) {
    const r = cur.field.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const s = cur.scale, O = cur.origin;
    return {
      x: O.x + (sx - O.x + cur.off) / s,
      y: O.y + (sy - O.y) / s
    };
  }

  function applyWorld() {
    cur.world.style.transformOrigin = `${cur.origin.x}px ${cur.origin.y}px`;
    cur.world.style.transform = `translateX(${-cur.off}px) scale(${cur.scale})`;
  }

  // 장면을 목표 값까지 부드럽게 옮긴다 (ms 동안)
  function animateTo(toScale, toOff, ms) {
    cur.anim = { t0: performance.now(), ms, fs: cur.scale, fo: cur.off, ts: toScale, to: toOff };
  }

  // ----- 그리기 -----
  function paintLens() {
    const r = G.Gather.effectiveRadius(cur.session);
    const L = cur.light || { x: -9999, y: -9999 };
    cur.lens.style.left = (L.x - r) + 'px';
    cur.lens.style.top = (L.y - r) + 'px';
    cur.dark.style.setProperty('--lx', L.x + 'px');
    cur.dark.style.setProperty('--ly', L.y + 'px');
    cur.dark.style.setProperty('--r', r + 'px');
    const rr = cur.ringR;
    cur.ring.style.left = (L.x - rr - 4) + 'px';
    cur.ring.style.top = (L.y - rr - 4) + 'px';
  }

  function paintHints() {
    const strength = G.Gather.hintStrength(cur.session, cur.light, CFG.hintRange);
    cur.glows.forEach(g => { g.el.style.opacity = String((strength[g.cid] || 0) * GLOW_MAX); });
  }

  function paintSparkles() {
    cur.sparkEls.forEach(({ el: node, sp }) => {
      node.classList.toggle('vis', G.Gather.visible(cur.session, sp, cur.light));
    });
  }

  function paintAll() {
    paintLens();
    paintHints();
    paintSparkles();
  }

  function setLight(p) {
    cur.light = p;
    paintAll();
  }

  // ----- 2초 꾹 누르기 (진행 바는 시간에 맞춰 직접 그린다. 누르는 중에만 보인다.) -----
  function startHold() {
    if (cur.holding) return;
    const cl = G.Gather.holdCluster(cur.session, cur.light, CFG.glowZone);
    if (!cl) return;
    cur.holding = {
      cid: cl.id,
      t0: performance.now(),
      timer: setTimeout(() => completeHold(), CFG.holdMs)
    };
    cur.ring.style.display = 'block';
    setRing(0);
  }

  function setRing(p) {
    cur.ringCircle.style.strokeDashoffset = String(cur.ringC * (1 - clamp(p, 0, 1)));
  }

  function endHold() {
    if (!cur || !cur.holding) return;
    clearTimeout(cur.holding.timer);
    cur.holding = null;
    cur.ring.style.display = 'none';
  }

  function completeHold() {
    if (!cur || !cur.holding) return;
    const cid = cur.holding.cid;
    endHold();
    if (G.Gather.startZoom(cur.session, cid)) startZoomView(cid);
    paintAll();
  }

  // 확대: 무리를 화면 가운데에 두고, 빛 원이 화면 끝에 닿을 때까지 장면을 같은 비율로 키운다
  function startZoomView(cid) {
    const cl = cur.session.clusters[cid];
    const maxOff = Math.max(0, cur.worldW - cur.viewW);
    const offT = clamp(cl.x - cur.viewW / 2, 0, maxOff);
    const sx = cl.x - offT, sy = cl.y;
    const edge = Math.min(sx, cur.viewW - sx, sy, cur.viewH - sy);
    const scaleT = Math.max(1.2, edge / CFG.lensRadius);
    cur.savedOff = cur.off;
    cur.origin = { x: cl.x, y: cl.y };
    cur.light = { x: cl.x, y: cl.y };
    cur.world.classList.add('zoomed');
    animateTo(scaleT, offT, CFG.zoomMs);
  }

  // 원래대로: 장면을 처음 크기와 처음 위치로 되돌린다
  function endZoomView() {
    cur.world.classList.remove('zoomed');
    animateTo(1, cur.savedOff, CFG.zoomMs);
  }

  // ----- 반짝임 탭 -----
  function onSparkleTap(e, item) {
    e.stopPropagation();
    if (!cur || cur.done) return;
    const res = G.Gather.tap(cur.session, item.sp.id, cur.light);
    if (!res) return;
    item.el.classList.remove('vis');
    item.el.style.display = 'none';
    if (res.zoomEnded) endZoomView();
    paintAll();
  }

  // ----- 매 프레임: 장면 이동, 확대 애니메이션, 진행 바 -----
  function frame(now) {
    if (!cur) return;
    if (cur.anim) {
      const a = cur.anim;
      const k = Math.min(1, (now - a.t0) / a.ms);
      const e = k * k * (3 - 2 * k);
      cur.scale = a.fs + (a.ts - a.fs) * e;
      cur.off = a.fo + (a.to - a.fo) * e;
      if (k >= 1) { cur.anim = null; }
      applyWorld();
    } else if (cur.slideDir && cur.session.zoom === null) {
      const dt = cur.lastNow ? (now - cur.lastNow) / 1000 : 0;
      const maxOff = Math.max(0, cur.worldW - cur.viewW);
      cur.off = clamp(cur.off + cur.slideDir * CFG.slideSpeed * dt, 0, maxOff);
      applyWorld();
    }
    if (cur.holding) setRing((now - cur.holding.t0) / CFG.holdMs);
    cur.lastNow = now;
    cur.raf = requestAnimationFrame(frame);
  }

  // ----- 끝내기 -----
  function stopLoops() {
    if (!cur) return;
    clearInterval(cur.timer);
    cancelAnimationFrame(cur.raf);
    if (cur.holding) clearTimeout(cur.holding.timer);
  }

  function finish() {
    if (!cur || cur.done) return;
    cur.done = true;
    stopLoops();
    cur.field.remove();
    const found = G.Gather.summarize(cur.session.found, CFG.weights);
    found.forEach(f => G.Economy.addItem(f.kind, f.n));
    cur = null;
    if (G.Place && G.Place.refreshObjects) G.Place.refreshObjects();
    const body = el('div', 'popup-desc');
    if (!found.length) {
      body.appendChild(el('p', '', '아무것도 찾지 못했다.'));
    } else {
      body.appendChild(el('p', '', '찾은 것'));
      found.forEach(f => body.appendChild(el('p', 'popup-note', `${itemName(f.kind)} ${f.n}개`)));
    }
    G.ScenePanel.open({
      title: '풀 수색',
      body,
      buttons: [{ label: '확인', primary: true, onClick: () => G.ScenePanel.close() }]
    });
  }

  // 장소를 떠날 때: 타이머와 덮개만 치운다 (결과는 주지 않는다)
  function abort() {
    if (!cur) return;
    stopLoops();
    cur.field.remove();
    cur = null;
  }

  // ----- 그림 -----
  function bgLayer(cls, src) {
    const d = el('div', cls);
    if (src) d.style.backgroundImage = `url('${src}')`;
    return d;
  }

  function sparkleNode(kind, size) {
    const b = el('button', 'mg-sparkle');
    b.type = 'button';
    b.style.width = b.style.height = size + 'px';
    b.style.margin = (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px';
    b.setAttribute('aria-label', '반짝임');
    const src = ART.sparkle && ART.sparkle[kind];
    if (src) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = src;
      img.addEventListener('error', () => b.classList.add('fallback'));
      b.appendChild(img);
    } else {
      b.classList.add('fallback');
    }
    return b;
  }

  // ----- 튜토리얼 (처음 시작할 때만. "다시 보지 않기"를 체크하면 다음부터 건너뛴다) -----
  function showTutorial(place) {
    const body = el('div', 'tut');
    const steps = el('ol', 'tut-steps');
    ['밝은 곳을 찾아보자', '꾹 눌러보자', '반짝이를 클릭해서 수집!'].forEach(t => steps.appendChild(el('li', '', t)));
    body.appendChild(steps);

    const check = document.createElement('input');
    check.type = 'checkbox';
    const checkRow = el('label', 'tut-check');
    checkRow.appendChild(check);
    checkRow.appendChild(document.createTextNode(' 다시 보지 않기'));
    body.appendChild(checkRow);

    const okRow = el('div', 'tut-ok');
    const ok = el('button', 'btn primary', '확인');
    ok.type = 'button';
    ok.addEventListener('click', e => {
      e.stopPropagation();
      if (check.checked && G.Prefs) G.Prefs.set('gatherTutorialHidden', true);
      G.Popup.close();
      begin(place);
    });
    okRow.appendChild(ok);
    body.appendChild(okRow);

    G.Popup.open({ title: '풀 수색', body, buttons: [] });
  }

  // ----- 시작 -----
  // 처음이면 튜토리얼을 먼저 보여 주고, 확인을 누르면 시작한다.
  function open(place) {
    if (cur) return false;
    if (G.Prefs && !G.Prefs.get('gatherTutorialHidden')) {
      showTutorial(place);
      return true;
    }
    return begin(place);
  }

  function begin(place) {
    const stage = document.getElementById('placeStage');
    if (!stage || cur) return false;
    S.update(d => { if (d.visit) d.visit.actionUsed = true; });

    const viewW = stage.clientWidth || 300, viewH = stage.clientHeight || 200;
    const worldW = Math.round(viewW * CFG.worldRatio);
    const session = G.Gather.makeSession({
      rnd: Math.random, clusterCount: CFG.clusterCount, perCluster: CFG.perCluster,
      spread: CFG.clusterSpread, worldW, worldH: viewH, radius: CFG.lensRadius,
      weights: CFG.weights
    });

    const field = el('div', 'mg-field');
    const world = el('div', 'mg-world');
    world.style.width = worldW + 'px';
    world.style.height = viewH + 'px';
    world.appendChild(bgLayer('mg-bg', ART.field));
    world.appendChild(bgLayer('mg-bg mg-bg-zoom', ART.fieldZoom));
    const dark = el('div', 'mg-dark');
    world.appendChild(dark);

    const glows = session.clusters.map(c => {
      const g = el('div', 'mg-glow');
      g.style.left = c.x + 'px';
      g.style.top = c.y + 'px';
      world.appendChild(g);
      return { cid: c.id, el: g };
    });

    const sparkMap = new Map();   // 반짝임 그림 요소 → 항목 (누르는 순간 수집에 쓴다)
    const sparkEls = session.sparkles.map(sp => {
      const node = sparkleNode(sp.kind, CFG.sparkleSize);
      node.style.left = sp.x + 'px';
      node.style.top = sp.y + 'px';
      world.appendChild(node);
      const item = { el: node, sp };
      sparkMap.set(node, item);
      return item;
    });

    const lens = el('div', 'mg-lens');
    lens.style.width = lens.style.height = (2 * CFG.lensRadius) + 'px';
    world.appendChild(lens);

    const ringR = CFG.lensRadius + 6;
    const ring = el('div', 'mg-ring');
    ring.style.width = ring.style.height = (2 * ringR + 8) + 'px';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'mg-ring-svg');
    svg.setAttribute('viewBox', `0 0 ${2 * ringR + 8} ${2 * ringR + 8}`);
    const ringCircle = document.createElementNS(SVG_NS, 'circle');
    const ringC = 2 * Math.PI * ringR;
    ringCircle.setAttribute('cx', String(ringR + 4));
    ringCircle.setAttribute('cy', String(ringR + 4));
    ringCircle.setAttribute('r', String(ringR));
    ringCircle.setAttribute('fill', 'none');
    ringCircle.setAttribute('stroke', '#ffd23a');
    ringCircle.setAttribute('stroke-width', '4');
    ringCircle.setAttribute('stroke-linecap', 'round');
    ringCircle.style.strokeDasharray = String(ringC);
    ringCircle.style.strokeDashoffset = String(ringC);
    svg.appendChild(ringCircle);
    ring.appendChild(svg);
    ring.style.display = 'none';
    world.appendChild(ring);

    field.appendChild(world);

    const arrowL = el('button', 'mg-arrow left', '‹');
    const arrowR = el('button', 'mg-arrow right', '›');
    arrowL.type = arrowR.type = 'button';
    field.appendChild(arrowL);
    field.appendChild(arrowR);

    const hud = el('div', 'mg-hud');
    const timerEl = el('span', 'mg-timer', String(CFG.timeLimit));
    hud.appendChild(el('span', '', '남은 시간 '));
    hud.appendChild(timerEl);
    hud.appendChild(el('span', '', ' 초'));
    field.appendChild(hud);
    const quit = el('button', 'btn mg-quit', '그만두기');
    quit.type = 'button';
    field.appendChild(quit);
    stage.appendChild(field);

    cur = {
      field, world, dark, lens, ring, ringCircle, ringR, ringC, glows, sparkEls, sparkMap, session,
      viewW, viewH, worldW,
      light: { x: viewW / 2, y: viewH / 2 },
      scale: 1, off: 0, origin: { x: 0, y: 0 }, savedOff: 0, anim: null,
      holding: null, pressing: false, slideDir: 0, lastNow: 0, raf: 0, timer: null, done: false
    };
    applyWorld();

    // 빛 원 조작 (PC 마우스 이동, 모바일 끌기)
    field.addEventListener('pointerdown', e => {
      if (!cur || cur.done) return;
      if (e.target.closest && e.target.closest('.mg-arrow, .mg-quit')) return;
      setLight(toWorld(e));
      // 반짝임은 누르는 순간 수집한다. 이때 포인터를 풀숲에 묶지 않는다 (묶으면 데스크탑에서 click이 풀숲으로 간다).
      const sEl = e.target.closest ? e.target.closest('.mg-sparkle') : null;
      const item = sEl ? cur.sparkMap.get(sEl) : null;
      if (item) { onSparkleTap(e, item); return; }
      field.setPointerCapture(e.pointerId);
      cur.pressing = true;
      startHold();
    });
    field.addEventListener('pointermove', e => {
      if (!cur || cur.done) return;
      if (!cur.pressing && e.pointerType !== 'mouse') return;
      setLight(toWorld(e));
      if (cur.holding) {
        const cl = G.Gather.holdCluster(cur.session, cur.light, CFG.glowZone);
        if (!cl || cl.id !== cur.holding.cid) endHold();
      }
    });
    const release = () => {
      if (!cur) return;
      cur.pressing = false;
      endHold();
    };
    field.addEventListener('pointerup', release);
    field.addEventListener('pointercancel', release);

    // 좌우 화살표: 누르고 있는 동안 슬라이드 (확대 중에는 움직이지 않는다)
    const slide = dir => e => {
      e.stopPropagation();
      if (cur) cur.slideDir = dir;
    };
    const stop = () => { if (cur) cur.slideDir = 0; };
    arrowL.addEventListener('pointerdown', slide(-1));
    arrowR.addEventListener('pointerdown', slide(1));
    [arrowL, arrowR].forEach(a => {
      a.addEventListener('pointerup', stop);
      a.addEventListener('pointercancel', stop);
      a.addEventListener('pointerleave', stop);
    });

    quit.addEventListener('click', e => { e.stopPropagation(); finish(); });

    const t0 = Date.now();
    cur.timer = setInterval(() => {
      if (!cur || cur.done) return;
      const left = Math.max(0, Math.ceil(CFG.timeLimit - (Date.now() - t0) / 1000));
      timerEl.textContent = String(left);
      if (left === 0) finish();
    }, 200);

    paintAll();
    cur.raf = requestAnimationFrame(frame);
    return true;
  }

  G.GatherView = { open, finish, abort };
  if (G.Minigames) G.Minigames.register('gather', place => open(place));
})(window.Game);
