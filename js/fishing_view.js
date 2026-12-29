/* 낚시 화면 (DESIGN.md 23장). 장소 화면 위에 덮는다. 화면 전체가 호수 배경이고,
   아래쪽에 타이밍 바와 캐치! 버튼이 떠 있다 (화면을 나누지 않는다).
   성공하면 물고기가 튀어 오르고 물방울이 튄다 (시스템 연출). 놓치면 물결만 퍼진다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const CFG = C.minigames.fish;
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

  // ----- 타이밍 바 그리기 -----
  function setZones(z) {
    cur.good.style.left = (z.good.lo * 100) + '%';
    cur.good.style.width = ((z.good.hi - z.good.lo) * 100) + '%';
    cur.perfect.style.left = (z.perfect.lo * 100) + '%';
    cur.perfect.style.width = ((z.perfect.hi - z.perfect.lo) * 100) + '%';
  }

  function setNeedle(p) {
    cur.needle.style.left = (p * 100) + '%';
  }

  // ----- 시도 -----
  function startAttempt() {
    cur.zones = G.Fishing.makeZones(Math.random, CFG.perfectWidth, CFG.goodWidth);
    setZones(cur.zones);
    cur.t0 = performance.now();
    cur.running = true;
    cur.info.textContent = `남은 기회 ${cur.attemptsLeft}`;
    cur.catchBtn.disabled = false;
  }

  function attemptResult(result) {
    cur.running = false;
    cur.catchBtn.disabled = true;
    cur.attemptsLeft -= 1;
    const kind = G.Fishing.reward(result, Math.random, CFG.rareChance);
    if (kind) cur.rewards.push(kind);

    if (result === 'miss') {
      ripple(cur.catchX, cur.lakeH * 0.6);
      banner('놓쳤다', 'miss');
    } else {
      const rare = kind === 'rare_fish';
      leap(rare);
      splash(cur.catchX, cur.lakeH * 0.55);
      if (rare) fanfare(cur.catchX, cur.lakeH * 0.3);
      banner(rare ? '월척이다!' : '잡았다!', rare ? 'rare' : 'ok');
    }

    cur.resultTimer = setTimeout(() => {
      if (!cur || cur.done) return;
      clearEffects();
      if (cur.attemptsLeft > 0) startAttempt();
      else finish();
    }, CFG.resultMs);
  }

  // 바늘 움직임 (매 프레임)
  function frame(now) {
    if (!cur) return;
    if (cur.running) {
      const p = G.Fishing.needle(now - cur.t0, CFG.cycleMs);
      setNeedle(p);
      cur.lastPos = p;
    }
    cur.raf = requestAnimationFrame(frame);
  }

  // ----- 연출 (시스템으로 그린다) -----
  // 물고기가 호수 아래에서 호를 그리며 튀어 오른다
  function leap(rare) {
    const f = el('div', 'fish-leap' + (rare ? ' rare' : ''));
    f.style.left = cur.catchX + 'px';
    const img = document.createElement('img');
    img.alt = '';
    img.src = rare ? CFG.art.fishRare : CFG.art.fish;
    img.addEventListener('error', () => f.classList.add('fallback'));
    f.appendChild(img);
    cur.fx.appendChild(f);
    cur.effects.push(() => f.remove());
    // 반짝임: 물고기 주위에 빛이 번쩍인다
    const flash = el('div', 'fish-flash' + (rare ? ' rare' : ''));
    flash.style.left = cur.catchX + 'px';
    flash.style.top = (cur.lakeH * 0.3) + 'px';
    cur.fx.appendChild(flash);
    cur.effects.push(() => flash.remove());
  }

  // 물방울이 사방으로 튄다
  function splash(x, y) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const d = el('div', 'fish-drop');
      const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.4;
      const dist = 40 + Math.random() * 46;
      d.style.left = x + 'px';
      d.style.top = y + 'px';
      d.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      d.style.setProperty('--dy', (Math.sin(ang) * dist - 30).toFixed(1) + 'px');
      d.style.animationDelay = (Math.random() * 0.08).toFixed(2) + 's';
      cur.fx.appendChild(d);
      cur.effects.push(() => d.remove());
    }
  }

  // 놓쳤을 때: 물결이 한 번 퍼진다
  function ripple(x, y) {
    const r = el('div', 'fish-ripple');
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    cur.fx.appendChild(r);
    cur.effects.push(() => r.remove());
  }

  // 월척 빵빠레: 빛의 줄무늬가 돌아가는 원형 (빛나는 색보다 살짝 밝은 색은 CSS에서 정한다)
  function fanfare(x, y) {
    const w = el('div', 'fish-fanfare');
    w.style.left = x + 'px';
    w.style.top = y + 'px';
    w.appendChild(el('div', 'fish-fanfare-rays'));
    cur.fx.appendChild(w);
    cur.effects.push(() => w.remove());
  }

  // 글자 (잡았다! / 월척이다! / 놓쳤다)
  function banner(text, kind) {
    const b = el('div', 'fish-banner ' + kind, text);
    cur.fx.appendChild(b);
    cur.effects.push(() => b.remove());
  }

  // 연출 지우기: 등록된 물고기, 물방울, 물결, 글자를 모두 치운다
  function clearEffects() {
    if (!cur) return;
    cur.effects.splice(0).forEach(f => f());
  }

  // ----- 끝내기 -----
  function stopLoops() {
    if (!cur) return;
    cancelAnimationFrame(cur.raf);
    clearTimeout(cur.resultTimer);
  }

  function finish() {
    if (!cur || cur.done) return;
    cur.done = true;
    stopLoops();
    cur.field.remove();
    const got = G.Fishing.summarize(cur.rewards);
    got.forEach(g => G.Economy.addItem(g.kind, g.n));
    cur = null;
    if (G.Place && G.Place.refreshObjects) G.Place.refreshObjects();
    const body = el('div', 'popup-desc');
    if (!got.length) {
      body.appendChild(el('p', '', '빈손으로 돌아왔다.'));
    } else {
      body.appendChild(el('p', '', '잡은 것'));
      got.forEach(g => body.appendChild(el('p', 'popup-note', `${itemName(g.kind)} ${g.n}마리`)));
    }
    G.ScenePanel.open({
      title: '낚시',
      body,
      buttons: [{ label: '확인', primary: true, onClick: () => G.ScenePanel.close() }]
    });
  }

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

    const field = el('div', 'fish-field');
    if (CFG.art.lake) field.style.backgroundImage = `url('${CFG.art.lake}')`;
    const fx = el('div', 'fish-fx');          // 물고기, 물방울, 빛, 글자가 그려지는 층 (배경 위, 조작부 아래)
    field.appendChild(fx);

    // 위쪽 모서리: 남은 기회와 그만두기
    const top = el('div', 'fish-top');
    const info = el('span', 'fish-info', '');
    const quit = el('button', 'btn fish-quit', '그만두기');
    quit.type = 'button';
    top.appendChild(info);
    top.appendChild(quit);
    field.appendChild(top);

    // 아래쪽: 타이밍 바와 캐치! 버튼이 배경 위에 떠 있다 (바가 위, 버튼이 아래)
    const panel = el('div', 'fish-panel');
    const bar = el('div', 'fish-bar');
    const good = el('div', 'fish-zone good');
    const perfect = el('div', 'fish-zone perfect');
    const needle = el('div', 'fish-needle');
    bar.appendChild(good);
    bar.appendChild(perfect);
    bar.appendChild(needle);
    panel.appendChild(bar);

    const catchBtn = el('button', 'btn primary fish-catch', '캐치!');
    catchBtn.type = 'button';
    panel.appendChild(catchBtn);
    field.appendChild(panel);
    stage.appendChild(field);

    const lakeH = field.clientHeight || 300;
    const lakeW = field.clientWidth || 300;
    cur = {
      field, fx, lakeH, info, good, perfect, needle, catchBtn,
      zones: null, running: false, t0: 0, lastPos: 0,
      attemptsLeft: CFG.attempts, rewards: [], effects: [], catchX: lakeW / 2,
      raf: 0, resultTimer: null, done: false
    };

    catchBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (!cur || cur.done || !cur.running) return;
      const pos = cur.lastPos;
      attemptResult(G.Fishing.judge(pos, cur.zones));
    });
    quit.addEventListener('click', e => { e.stopPropagation(); finish(); });

    startAttempt();
    cur.raf = requestAnimationFrame(frame);
    return true;
  }

  G.FishingView = { open, finish, abort };
  if (G.Minigames) G.Minigames.register('fish', place => open(place));
})(window.Game);
