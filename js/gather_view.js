/* 풀 수색 화면 (DESIGN.md 21장). 장소 화면 위에 덮어 쓴다 (화면을 바꾸지 않는다).
   빛이 있는 곳만 보이고, 빛 안의 반짝임을 탭하면 채집된다. 시간이 끝나거나 그만두면 결과를 패널로 보인다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const CFG = C.minigames.gather;
  let cur = null;   // 지금 진행 중인 풀 수색 { field, timer, session, light, done }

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

  function setLight(light) {
    cur.light = light;
    const f = cur.field;
    if (light) {
      f.style.setProperty('--lx', light.x + 'px');
      f.style.setProperty('--ly', light.y + 'px');
    } else {
      f.style.setProperty('--lx', '-999px');
      f.style.setProperty('--ly', '-999px');
    }
    cur.sparkEls.forEach((node, i) => {
      const sp = cur.session.sparkles[i];
      const lit = !sp.found && G.Gather.isLit(sp, light, cur.session.radius);
      node.classList.toggle('lit', lit);
    });
  }

  function finish() {
    if (!cur || cur.done) return;
    cur.done = true;
    clearInterval(cur.timer);
    cur.field.remove();
    const found = G.Gather.summarize(cur.session.found, CFG.weights);
    found.forEach(f => G.Economy.addItem(f.kind, f.n));
    const cref = cur;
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
    return cref;
  }

  // 풀 수색 시작: 장소 화면 위에 덮개를 깔고, 행동을 사용한 것으로 처리한다.
  function open(place) {
    const stage = document.getElementById('placeStage');
    if (!stage || cur) return false;
    // 시작하는 순간 이번 시간대의 행동을 사용한다 (중간에 그만둬도 사용)
    S.update(d => { if (d.visit) d.visit.actionUsed = true; });

    const field = el('div', 'mg-field');
    const dark = el('div', 'mg-dark');
    field.appendChild(dark);
    const hud = el('div', 'mg-hud');
    const timerEl = el('span', 'mg-timer', String(CFG.timeLimit));
    const quit = el('button', 'btn mg-quit', '그만두기');
    quit.type = 'button';
    hud.appendChild(el('span', '', '남은 시간 '));
    hud.appendChild(timerEl);
    hud.appendChild(el('span', '', ' 초'));
    field.appendChild(hud);
    field.appendChild(quit);
    stage.appendChild(field);

    const W = field.clientWidth || 300, H = field.clientHeight || 200;
    const session = G.Gather.createSession({
      rnd: Math.random, count: CFG.sparkleCount, W, H,
      radius: CFG.lightRadius, weights: CFG.weights
    });
    cur = { field, session, light: null, done: false, sparkEls: [], timer: null };

    session.sparkles.forEach(sp => {
      const b = el('button', 'mg-sparkle');
      b.type = 'button';
      b.style.left = sp.x + 'px';
      b.style.top = sp.y + 'px';
      b.setAttribute('aria-label', '반짝임');
      b.addEventListener('click', e => {
        e.stopPropagation();
        if (!cur || cur.done) return;
        const kind = G.Gather.tap(cur.session, sp.id, cur.light);
        if (kind) { b.remove(); }
      });
      field.appendChild(b);
      cur.sparkEls.push(b);
    });

    field.addEventListener('pointermove', e => {
      if (!cur || cur.done) return;
      const r = field.getBoundingClientRect();
      setLight({ x: e.clientX - r.left, y: e.clientY - r.top });
    });
    field.addEventListener('pointerdown', e => {
      if (!cur || cur.done) return;
      const r = field.getBoundingClientRect();
      setLight({ x: e.clientX - r.left, y: e.clientY - r.top });
    });
    field.addEventListener('pointerleave', () => { if (cur && !cur.done) setLight(null); });
    quit.addEventListener('click', e => { e.stopPropagation(); finish(); });

    const t0 = Date.now();
    cur.timer = setInterval(() => {
      if (!cur || cur.done) return;
      const left = Math.max(0, Math.ceil(CFG.timeLimit - (Date.now() - t0) / 1000));
      timerEl.textContent = String(left);
      if (left === 0) finish();
    }, 200);
    setLight(null);
    return true;
  }

  // 장소를 떠날 때: 타이머와 덮개만 치운다 (결과는 주지 않는다)
  function abort() {
    if (!cur) return;
    clearInterval(cur.timer);
    cur.field.remove();
    cur = null;
  }

  G.GatherView = { open, finish, abort };
  if (G.Minigames) G.Minigames.register('gather', place => open(place));
})(window.Game);
