/* 풀 수색 화면 (DESIGN.md 21장 2차 개정). 장소 화면 위에 덮어 쓴다.
   - 빛 원: 항상 보인다. PC는 마우스를 움직이면, 모바일은 빛 원을 끌면 옮겨 간다.
   - 무리의 은은한 빛: 빛 원이 가까우면 보인다. 빛 원을 2초 꾹 누르면 확대 (노란 진행 바).
   - 확대: 빛 원이 화면 크기로 커지고 그 무리의 반짝임만 보인다. 다 모으면 자동으로 원래대로.
   - 풀숲은 화면보다 넓다. 좌우 화살표를 누르고 있으면 천천히 슬라이드된다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const CFG = C.minigames.gather;
  const GLOW_MAX = 0.6;    // 은은한 빛의 가장 진한 세기
  const TWEEN_MS = 400;    // 빛 원 크기가 바뀌는 시간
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

  // 화면 좌표 → 풀숲 좌표 (풀숲이 옆으로 밀린 만큼 더한다)
  function toWorld(e) {
    const r = cur.field.getBoundingClientRect();
    return { x: e.clientX - r.left + cur.offset, y: e.clientY - r.top };
  }

  // ----- 그리기 -----
  function paintLens() {
    const r = cur.visR;
    const L = cur.light || { x: -9999, y: -9999 };
    const size = 2 * r;
    cur.lens.style.width = cur.lens.style.height = size + 'px';
    cur.lens.style.left = (L.x - r) + 'px';
    cur.lens.style.top = (L.y - r) + 'px';
    cur.dark.style.setProperty('--r', r + 'px');
    cur.dark.style.setProperty('--lx', L.x + 'px');
    cur.dark.style.setProperty('--ly', L.y + 'px');
    // 진행 바 원: 빛 원 테두리 바깥쪽
    const rr = r + 6, circ = 2 * Math.PI * rr;
    cur.ring.style.width = cur.ring.style.height = (2 * rr + 8) + 'px';
    cur.ring.style.left = (L.x - rr - 4) + 'px';
    cur.ring.style.top = (L.y - rr - 4) + 'px';
    cur.ringCircle.setAttribute('r', String(rr));
    cur.ringCircle.setAttribute('cx', String(rr + 4));
    cur.ringCircle.setAttribute('cy', String(rr + 4));
    cur.ringCircle.style.strokeDasharray = String(circ);
    if (!cur.holding) cur.ringCircle.style.strokeDashoffset = String(circ);
  }

  function paintHints() {
    const strength = G.Gather.hintStrength(cur.session, cur.light, CFG.hintRange);
    cur.glows.forEach(g => {
      const st = strength[g.cid] || 0;
      g.el.style.opacity = String(st * GLOW_MAX);
    });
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

  // ----- 2초 꾹 누르기 -----
  function startHold() {
    if (cur.holding) return;
    const cl = G.Gather.holdCluster(cur.session, cur.light, CFG.glowZone);
    if (!cl) return;
    const timer = setTimeout(() => completeHold(), CFG.holdMs);
    cur.holding = { cid: cl.id, timer };
    cur.ring.classList.add('charging');
    cur.ringCircle.style.strokeDashoffset = '0';
  }

  function cancelHold() {
    if (!cur || !cur.holding) return;
    clearTimeout(cur.holding.timer);
    cur.holding = null;
    cur.ring.classList.remove('charging');
    cur.ringCircle.style.strokeDashoffset = String(2 * Math.PI * (cur.visR + 6));
  }

  function completeHold() {
    if (!cur || !cur.holding) return;
    const cid = cur.holding.cid;
    cur.holding = null;
    cur.ring.classList.remove('charging');
    if (G.Gather.startZoom(cur.session, cid)) {
      const cl = cur.session.clusters[cid];
      cur.light = { x: cl.x, y: cl.y };   // 무리 가운데로 빛을 옮긴다
      tween(cur.session.zoomRadius);
    }
    paintAll();
  }

  // 빛 원 크기를 부드럽게 바꾼다 (화면 표시만. 판정은 세션의 반지름을 쓴다)
  function tween(to) {
    cur.tween = { from: cur.visR, to, t0: performance.now() };
  }

  // ----- 반짝임을 탭 -----
  function onSparkleTap(e, item) {
    e.stopPropagation();
    if (!cur || cur.done) return;
    const res = G.Gather.tap(cur.session, item.sp.id, cur.light);
    if (!res) return;
    item.el.classList.remove('vis');
    item.el.style.display = 'none';
    if (res.zoomEnded) tween(cur.session.radius);   // 무리를 다 모았다: 원래대로
    paintAll();
  }

  // ----- 좌우 슬라이드 -----
  function slideLoop(now) {
    if (!cur) return;
    if (cur.tween) {
      const k = Math.min(1, (now - cur.tween.t0) / TWEEN_MS);
      cur.visR = cur.tween.from + (cur.tween.to - cur.tween.from) * k;
      if (k >= 1) cur.tween = null;
      paintLens();
    }
    if (cur.slideDir) {
      const dt = cur.lastNow ? (now - cur.lastNow) / 1000 : 0;
      const maxOff = Math.max(0, cur.worldW - cur.viewW);
      cur.offset = Math.min(maxOff, Math.max(0, cur.offset + cur.slideDir * CFG.slideSpeed * dt));
      cur.world.style.transform = `translateX(${-cur.offset}px)`;
    }
    cur.lastNow = now;
    cur.raf = requestAnimationFrame(slideLoop);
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

  // ----- 시작 -----
  function open(place) {
    const stage = document.getElementById('placeStage');
    if (!stage || cur) return false;
    S.update(d => { if (d.visit) d.visit.actionUsed = true; });

    const viewW = stage.clientWidth || 300, viewH = stage.clientHeight || 200;
    const worldW = Math.round(viewW * CFG.worldRatio);
    const zoomR = Math.max(viewW, viewH) * CFG.zoomRatio;
    const session = G.Gather.makeSession({
      rnd: Math.random, clusterCount: CFG.clusterCount, perCluster: CFG.perCluster,
      spread: CFG.clusterSpread, worldW, worldH: viewH, radius: CFG.lensRadius,
      zoomRadius: zoomR, weights: CFG.weights
    });

    const field = el('div', 'mg-field');
    const world = el('div', 'mg-world');
    world.style.width = worldW + 'px';
    const dark = el('div', 'mg-dark');
    world.appendChild(dark);

    const glows = session.clusters.map(c => {
      const g = el('div', 'mg-glow');
      g.style.left = c.x + 'px';
      g.style.top = c.y + 'px';
      world.appendChild(g);
      return { cid: c.id, el: g };
    });

    const lens = el('div', 'mg-lens');
    const ring = el('div', 'mg-ring');
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'mg-ring-svg');
    const ringCircle = document.createElementNS(svgNS, 'circle');
    ringCircle.setAttribute('fill', 'none');
    ringCircle.setAttribute('stroke', '#ffd23a');
    ringCircle.setAttribute('stroke-width', '4');
    ringCircle.setAttribute('stroke-linecap', 'round');
    ringCircle.style.transition = `stroke-dashoffset ${CFG.holdMs / 1000}s linear`;
    svg.appendChild(ringCircle);
    ring.appendChild(svg);

    const sparkEls = session.sparkles.map(sp => {
      const b = el('button', 'mg-sparkle');
      b.type = 'button';
      b.style.left = sp.x + 'px';
      b.style.top = sp.y + 'px';
      b.setAttribute('aria-label', '반짝임');
      world.appendChild(b);
      const item = { el: b, sp };
      b.addEventListener('click', e => onSparkleTap(e, item));
      return item;
    });

    world.appendChild(lens);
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
      field, world, dark, lens, ring, ringCircle, glows, sparkEls, session,
      light: { x: viewW / 2, y: viewH / 2 }, offset: 0, viewW, worldW,
      visR: session.radius, tween: null, holding: null, pressing: false,
      slideDir: 0, lastNow: 0, raf: 0, timer: null, done: false
    };

    // 빛 원 조작 (PC 마우스 이동, 모바일 끌기)
    field.addEventListener('pointerdown', e => {
      if (!cur || cur.done) return;
      if (e.target.closest && e.target.closest('.mg-arrow, .mg-quit')) return;
      field.setPointerCapture(e.pointerId);
      cur.pressing = true;
      setLight(toWorld(e));
      startHold();
    });
    field.addEventListener('pointermove', e => {
      if (!cur || cur.done) return;
      if (!cur.pressing && e.pointerType !== 'mouse') return;
      setLight(toWorld(e));
      if (cur.holding) {
        const cl = G.Gather.holdCluster(cur.session, cur.light, CFG.glowZone);
        if (!cl || cl.id !== cur.holding.cid) cancelHold();
      }
    });
    const release = () => {
      if (!cur) return;
      cur.pressing = false;
      cancelHold();
    };
    field.addEventListener('pointerup', release);
    field.addEventListener('pointercancel', release);

    // 좌우 화살표: 누르고 있는 동안 슬라이드
    const slide = (dir) => (e) => {
      e.stopPropagation();
      if (!cur) return;
      cur.slideDir = dir;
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
    cur.raf = requestAnimationFrame(slideLoop);
    return true;
  }

  G.GatherView = { open, finish, abort };
  if (G.Minigames) G.Minigames.register('gather', place => open(place));
})(window.Game);
