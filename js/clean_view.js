/* 청소 화면 (DESIGN.md 26.8, 26.9). 흐름: 대사 장면 → (듀크집 첫 방문이면 튜토리얼) → 카운트다운 → 본 게임 → 결과 글자 → 결과 대사 → 보수.
   - 대사 장면은 대화 화면 UI를 쓰되 입력창과 선택지를 숨기고, 화면을 클릭하면 다음 줄로 넘어간다.
   - 판은 장소 화면(placeStage) 위에 펼친다. 넓은 판(worldWidth 2)은 좌우 화살표로 옮긴다.
   - 결과 글자 연출 동안에도 판 배경을 남긴다 (먼지만 치운다). 배경이 사라지면 뒤의 SD가 보이기 때문.
   - 완료한 판만 센다. 중간에 나가면(abort) 보수도 횟수도 잠금도 없다.
   - 입력(탭, 문지르기)은 판을 만들 때 한 번만 붙이고, 지금 판(cur.session)과 콜백(cur.onChange)을 매번 읽는다. */
window.Game = window.Game || {};

(function (G) {
  const CFG = G.CONFIG.minigames.clean;
  const S = G.State;
  const F = G.CleanFlow;
  const UI = G.UI;
  const REST_MS = 180;        // 같은 두꺼운 먼지를 다시 문지르기까지 최소 간격
  const CLEAR_DELAY_MS = 220; // 털린 먼지가 사라지는 시간
  const BANNER_MS = 1800;     // 결과 글자가 떠 있는 시간

  let cur = null;             // 진행 중인 청소 { npc, place, stats, first, view, session, onChange, endAt, done, ... }
  let sceneCleanup = null;    // 대사 장면 정리 함수
  let bannerTimer = null;     // 결과 글자 연출 타이머
  let rewardTimer = null;     // 보상 연출 타이머
  const REWARD_MS = 1800;     // 보상 글자가 떠 있는 시간
  const COIN_COUNT = 12;      // 뿜어져 나오는 동전 수

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function toast(msg) { if (UI && UI.toast) UI.toast(msg); }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  // ----- 대사 장면: 대화 화면 프레임을 장소 테두리 안에 넣는다 -----
  // 프레임은 테두리 크기에 맞춰 그려지고, 글씨 크기는 원래 그대로 둔다 (배율을 쓰지 않는다).
  // 입력창과 선택지는 숨기고, 화면을 클릭하면 다음 줄로 넘어간다. 끝나면 프레임을 제자리로 돌린다.

  function playScene(npc, place, lines, onDone) {
    const stage = document.getElementById('placeStage');
    const frame = document.querySelector('#screen-chat .chat-frame');
    if (!stage || !frame || !lines.length) { onDone(); return; }
    if (sceneCleanup) sceneCleanup();

    const home = { parent: frame.parentNode, next: frame.nextSibling };
    const box = el('div', 'cl-scene');
    const inner = el('div', 'cl-scene-inner');
    inner.appendChild(frame);
    box.appendChild(inner);
    stage.appendChild(box);
    // 장소 테두리 안에 맞춘다. 배율(transform)을 쓰지 않으므로 글씨 크기는 항상 원래 그대로다.
    //  데스크탑: 프레임 = 테두리 크기 (16:10). 대사 상자 높이는 프레임 폭의 12% (원래 데스크탑 비율).
    //  모바일: 세로 프레임. 높이 = 테두리 높이, 폭 = 높이 × 0.68 (원래 모바일 비율). 대사 상자 높이는 프레임 높이의 20%.
    const fit = () => {
      const W = stage.clientWidth, H = stage.clientHeight;
      const desktop = window.innerWidth >= 700;
      const fw = desktop ? W : Math.round(Math.min(W, H * 0.68));
      inner.style.width = W + 'px';
      inner.style.height = H + 'px';
      inner.style.transform = 'none';
      frame.style.width = fw + 'px';
      frame.style.height = H + 'px';
      frame.style.marginLeft = Math.round((W - fw) / 2) + 'px';
      frame.style.aspectRatio = 'auto';
      frame.style.setProperty('container-type', 'size');
      frame.style.setProperty('--dialog-h', desktop ? '12cqw' : '20cqh');
    };
    fit();
    window.addEventListener('resize', fit);

    let idx = 0;
    G.Cast.reset();
    const show = () => {
      const [emo, text] = lines[idx];
      const nameEl = document.getElementById('chatName');
      nameEl.textContent = npc.name;
      nameEl.style.background = npc.color;   // 이름표 칸은 대표색 바탕에 검은 글씨
      nameEl.style.color = npc.textColor || '#0a0a0a';
      document.getElementById('chatPrev').textContent = '';
      document.getElementById('chatStatus').textContent = '';
      document.getElementById('chatLine').textContent = text;
      G.Cast.render({
        chars: [{ id: npc.id, name: npc.name, color: npc.color, portrait: npc.portrait }],
        speakerId: npc.id,
        emotionOf: () => emo,
        affectionOf: () => 0,
        placeId: place.id,
        slot: S.get().slot,
        floatFor: null
      });
    };

    const clear = () => {
      box.removeEventListener('click', next);
      window.removeEventListener('resize', fit);
      // 프레임을 대화 화면의 원래 자리로 돌려놓는다
      frame.removeAttribute('style');
      home.parent.insertBefore(frame, home.next);
      box.remove();
      sceneCleanup = null;
    };
    const next = () => {
      idx += 1;
      if (idx >= lines.length) { clear(); onDone(); }
      else show();
    };
    sceneCleanup = clear;
    box.addEventListener('click', next);
    show();
  }

  // ----- 판 틀 (장소 화면 위): 배경이 깔린 판 + 넓이 (worldWidth) + 좌우 화살표 -----
  function buildBoard(place, npc) {
    const stage = document.getElementById('placeStage');
    if (!stage) return null;
    const pre = CFG.presets[npc.preset];
    const factor = pre.worldWidth || 1;
    const board = el('div', 'cl-board');
    const field = el('div', 'cl-field');
    const world = el('div', 'cl-world');
    world.style.width = (factor * 100) + '%';
    world.style.backgroundImage = 'url("' + CFG.art.background + '")';
    field.appendChild(world);
    const hud = el('div', 'cl-hud');
    const msg = el('div', 'cl-msg');
    msg.hidden = true;
    board.append(field, hud, msg);
    stage.appendChild(board);

    const view = { board, field, world, hud, msg, factor, off: 0, slideDir: 0, lastRub: {}, down: false, raf: 0 };
    if (factor > 1) {
      const arrowL = el('button', 'mg-arrow left', '‹');
      const arrowR = el('button', 'mg-arrow right', '›');
      arrowL.type = arrowR.type = 'button';
      field.append(arrowL, arrowR);
      const slide = dir => e => { e.stopPropagation(); view.slideDir = dir; };
      const stop = () => { view.slideDir = 0; };
      arrowL.addEventListener('pointerdown', slide(-1));
      arrowR.addEventListener('pointerdown', slide(1));
      [arrowL, arrowR].forEach(a => {
        a.addEventListener('pointerup', stop);
        a.addEventListener('pointercancel', stop);
        a.addEventListener('pointerleave', stop);
      });
    }
    bindInput(view);
    startSlideLoop(view);
    return view;
  }

  // 화살표를 누르고 있는 동안 판을 옮긴다 (풀 수색과 같은 방식: 속도는 clean.slideSpeed)
  function startSlideLoop(view) {
    let last = 0;
    const frame = now => {
      if (!view.board.isConnected) return;
      if (view.slideDir) {
        const dt = last ? (now - last) / 1000 : 0;
        const maxOff = Math.max(0, view.field.clientWidth * (view.factor - 1));
        view.off = clamp(view.off + view.slideDir * CFG.slideSpeed * dt, 0, maxOff);
        view.world.style.transform = 'translateX(' + (-view.off) + 'px)';
      }
      last = now;
      view.raf = requestAnimationFrame(frame);
    };
    view.raf = requestAnimationFrame(frame);
  }

  // 먼지 칸 그리기 (kinds: 'all' | 'light' | 'heavy' | 'none')
  // 먼지 위치는 판 폭 기준 %. 넓은 판에서는 x를 판 폭(factor배)으로 나눠 준다.
  function drawDust(view, session, kinds) {
    view.world.querySelectorAll('.cl-dust').forEach(n => n.remove());
    if (kinds === 'none') return;
    session.dust.forEach(d => {
      if (kinds !== 'all' && (kinds === 'heavy') !== d.thick) return;
      const b = el('div', 'cl-dust' + (d.thick ? ' thick' : ''));
      b.dataset.id = String(d.id);
      b.style.left = (d.x / (session.worldWidth || 1)) + '%';
      b.style.top = d.y + '%';
      const img = el('img', 'cl-dust-img');
      img.alt = '';
      img.src = d.thick ? CFG.art.dustThick : CFG.art.dust;
      img.onerror = () => img.remove();
      b.appendChild(img);
      view.world.appendChild(b);
    });
  }

  // 털린 먼지는 사라지고, 문지르는 중인 먼지는 점점 옅어진다
  function refreshDust(view, session) {
    session.dust.forEach(d => {
      const b = view.world.querySelector('.cl-dust[data-id="' + d.id + '"]');
      if (!b || b.classList.contains('done')) return;
      if (d.cleaned) {
        b.classList.add('done');
        setTimeout(() => b.remove(), CLEAR_DELAY_MS);
      } else if (d.thick && d.rubs > 0) {
        b.style.opacity = String(Math.max(0.3, 1 - d.rubs / (d.need + 1)));
      }
    });
  }

  function hitDustId(x, y) {
    const t = document.elementFromPoint(x, y);
    const b = t && t.closest ? t.closest('.cl-dust') : null;
    return b && !b.classList.contains('done') ? Number(b.dataset.id) : null;
  }

  // 입력은 판을 만들 때 한 번만 붙인다. 지금 판과 콜백은 매번 cur에서 읽는다.
  function bindInput(view) {
    view.field.addEventListener('pointerdown', e => {
      if (e.target.closest && e.target.closest('.mg-arrow')) return;   // 화살표는 판 입력이 아니다
      view.down = true;
      if (!cur || !cur.session || cur.counting) return;
      const id = hitDustId(e.clientX, e.clientY);
      if (id == null) return;
      const d = cur.session.dust.find(x => x.id === id);
      if (!d || d.cleaned) return;
      if (d.thick) rub(view, id); else G.Cleaning.tapDust(cur.session, id);
      afterInput(view);
    });
    view.field.addEventListener('pointermove', e => {
      if (!view.down || !cur || !cur.session || cur.counting) return;
      const id = hitDustId(e.clientX, e.clientY);
      if (id == null) return;
      const d = cur.session.dust.find(x => x.id === id);
      if (d && d.thick && !d.cleaned) { rub(view, id); afterInput(view); }
    });
    const up = () => { view.down = false; };
    view.field.addEventListener('pointerup', up);
    view.field.addEventListener('pointercancel', up);
    view.field.addEventListener('pointerleave', up);
  }

  function rub(view, id) {
    const now = Date.now();
    if (view.lastRub[id] && now - view.lastRub[id] < REST_MS) return;
    view.lastRub[id] = now;
    G.Cleaning.rubDust(cur.session, id);
  }

  function afterInput(view) {
    if (!cur || !cur.session) return;
    refreshDust(view, cur.session);
    if (cur.onChange) cur.onChange();
  }

  function cleanedLeft(session) {
    return session.dust.filter(d => !d.cleaned).length;
  }

  // ----- 준비 카운트다운: 화면을 살짝 어둡게 하고 3, 2, 1, 시작! (글자마다 countdownStep ms) -----
  function countdown(view, words, done) {
    const dim = el('div', 'cl-dim');
    const txt = el('div', 'cl-count');
    view.board.append(dim, txt);
    cur.counting = true;
    let k = 0;
    const tick = () => {
      if (!cur || cur.view !== view) return;   // 그만두었으면 멈춘다
      if (k >= words.length) {
        dim.remove();
        txt.remove();
        cur.countTimer = null;
        cur.counting = false;
        done();
        return;
      }
      txt.textContent = words[k];
      txt.classList.toggle('long', words[k].length > 1);
      txt.classList.remove('go');
      void txt.offsetWidth;   // 같은 애니메이션을 다시 돌린다
      txt.classList.add('go');
      k += 1;
      cur.countTimer = setTimeout(tick, CFG.countdownStep);
    };
    tick();
  }

  // ----- 튜토리얼 (듀크집 첫 방문) -----
  function runTutorial(done) {
    const view = cur.view;
    const steps = F.tutorialSteps();
    cur.session = F.makeTutorialSession();
    cur.mode = 'tutorial';
    view.hud.textContent = '튜토리얼';
    let i = 0;
    let advancing = false;

    const go = nextIdx => {
      if (!cur || cur.mode !== 'tutorial') return;   // 그만두었으면 멈춘다
      i = nextIdx;
      advancing = false;
      showStep();
    };

    function showStep() {
      if (i >= steps.length) { cur.onChange = null; done(); return; }
      const st = steps[i];
      view.msg.textContent = st.msg;
      view.msg.hidden = false;
      view.msg.onclick = null;
      if (st.dust) {
        drawDust(view, cur.session, st.dust);
        cur.onChange = () => {
          const left = cur.session.dust.filter(d => (st.dust === 'heavy') === d.thick && !d.cleaned).length;
          if (left === 0 && !advancing) {
            advancing = true;
            setTimeout(() => go(i + 1), 300);
          }
        };
      } else {
        drawDust(view, cur.session, 'none');
        cur.onChange = null;
        view.msg.onclick = () => { view.msg.onclick = null; go(i + 1); };
      }
    }
    showStep();
  }

  // ----- 본 게임 (시간 제한) -----
  function runGame(onFinish) {
    const view = cur.view;
    const pre = CFG.presets[cur.npc.preset];
    cur.session = G.Cleaning.makeSession({ preset: cur.npc.preset, rnd: Math.random });
    cur.mode = 'game';
    view.msg.hidden = true;
    view.msg.onclick = null;
    drawDust(view, cur.session, 'all');
    countdown(view, CFG.countdown, () => startTimer(view, pre, onFinish));
  }

  function startTimer(view, pre, onFinish) {
    if (!cur || cur.done) return;
    cur.endAt = Date.now() + pre.timeLimit * 1000;
    const paintHud = () => {
      const left = Math.max(0, Math.ceil((cur.endAt - Date.now()) / 1000));
      view.hud.textContent = '남은 시간 ' + left + '초 · 먼지 ' +
        (cur.session.total - cleanedLeft(cur.session)) + ' / ' + cur.session.total;
    };
    const finishIfDone = () => {
      if (!cur || cur.done || cur.counting) return;
      if (cleanedLeft(cur.session) === 0 || Date.now() >= cur.endAt) {
        cur.done = true;
        clearInterval(cur.timer);
        cur.onChange = null;
        onFinish(cur.session);
      }
    };
    cur.onChange = () => { paintHud(); finishIfDone(); };
    paintHud();
    cur.timer = setInterval(() => { paintHud(); finishIfDone(); }, 200);
  }

  // ----- 판 끝: 보수, 횟수, 잠금, 결과 글자, 결과 대사 -----
  function finishGame(session) {
    const res = G.Cleaning.finish(session, Math.random);
    const pct = F.percentOf(res.ratio);
    const npc = cur.npc, first = cur.first, place = cur.place;
    const before = cur.stats;
    const stats = F.applyCompletion(before, npc.id, pct);

    // 판은 치우지 않는다 (배경 유지). 먼지만 지우고, 타이머를 멈춘다.
    clearInterval(cur.timer);
    clearTimeout(cur.countTimer);
    if (cur.view) drawDust(cur.view, session, 'none');

    G.Economy.addMoney(res.money);
    S.update(d => { d.cleanStats = stats; });

    const lines = F.resultLines(npc.id, first, pct);
    showResultBanner(F.bannerOf(pct), () => {
      teardownBoard();
      playScene(npc, place, lines, () => {
        UI.showScreen('place');
        showReward(res.money, () => {
          if (!before.primumLocked && stats.primumLocked) {
            toast('이제 피겔 가에서는 청소할 수 없습니다.');
          }
          cur = null;
          if (G.Place && G.Place.refreshObjects) G.Place.refreshObjects();
        });
      });
    });
  }

  // 결과 글자 연출: 실패(어둠) / 그럭저럭 성공(잡았다 스타일) / 성공(연노랑 빵빠레) / 완벽함(월척 스타일 빵빠레)
  function showResultBanner(info, done) {
    const stage = document.getElementById('placeStage');
    if (!stage) { done(); return; }
    const fx = el('div', 'cl-fx');
    if (info.kind === 'fail') fx.appendChild(el('div', 'cl-dark'));
    if (info.kind === 'ok') fx.appendChild(el('div', 'cl-flash'));
    if (info.kind === 'good' || info.kind === 'perfect') {
      const w = el('div', 'cl-fanfare ' + info.kind);
      w.appendChild(el('div', 'cl-rays'));
      fx.appendChild(w);
    }
    fx.appendChild(el('div', 'cl-banner ' + info.kind, info.text));
    stage.appendChild(fx);
    bannerTimer = setTimeout(() => {
      bannerTimer = null;
      fx.remove();
      done();
    }, BANNER_MS);
  }

  // 보상 연출: 화면 가운데 +nn (월척이다! 스타일). 뒤에 빛, 글자 뒤쪽에서 동전이 한 번 뿜어져 나온다.
  function showReward(amount, done) {
    const stage = document.getElementById('placeStage');
    if (!stage) { done(); return; }
    const fx = el('div', 'cl-fx');
    fx.appendChild(el('div', 'cl-glow-reward'));
    for (let i = 0; i < COIN_COUNT; i++) {
      const c = el('div', 'cl-coin');
      const ang = (i / COIN_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const dist = 110 + Math.random() * 60;
      c.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      c.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
      c.style.animationDelay = Math.round(Math.random() * 120) + 'ms';
      fx.appendChild(c);
    }
    fx.appendChild(el('div', 'cl-banner perfect cl-reward', '+' + amount.toLocaleString('ko-KR')));
    stage.appendChild(fx);
    rewardTimer = setTimeout(() => {
      rewardTimer = null;
      fx.remove();
      done();
    }, REWARD_MS);
  }

  function teardownBoard() {
    if (!cur || !cur.view) return;
    clearInterval(cur.timer);
    clearTimeout(cur.countTimer);
    cancelAnimationFrame(cur.view.raf);
    cur.view.board.remove();
    cur.view = null;
    cur.session = null;
  }

  // ----- 시작 -----
  // 행동 버튼을 눌렀을 때. 시작하면 true.
  function open(place) {
    if (cur) return false;
    const npc = F.npcAtPlace(place.id);
    if (!npc) return false;
    const st = F.normalizeStats(S.get().cleanStats);
    const can = F.canClean(st, npc.id);
    if (!can.ok) { toast(can.reason); return false; }

    S.update(d => { if (d.visit) d.visit.actionUsed = true; });
    const first = F.isFirst(st, npc.id);
    cur = { npc, place, stats: st, first, view: null, session: null, onChange: null, mode: 'intro', done: false, counting: false, timer: null, countTimer: null };

    playScene(npc, place, F.introLines(npc.id, first), () => {
      if (!cur) return;
      UI.showScreen('place');
      cur.view = buildBoard(place, npc);
      if (npc.id === 'brother' && first) runTutorial(() => runGame(finishGame));
      else runGame(finishGame);
    });
    return true;
  }

  // 장소를 떠날 때: 대사, 글자, 판을 치운다 (보수, 횟수, 잠금은 주지 않는다)
  function abort() {
    if (sceneCleanup) sceneCleanup();
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
    if (rewardTimer) { clearTimeout(rewardTimer); rewardTimer = null; }
    document.querySelectorAll('#placeStage .cl-fx').forEach(n => n.remove());
    if (!cur) return;
    clearInterval(cur.timer);
    clearTimeout(cur.countTimer);
    if (cur.view) {
      cancelAnimationFrame(cur.view.raf);
      cur.view.board.remove();
    }
    cur = null;
  }

  G.CleanView = { open, abort };
  if (G.Minigames) G.Minigames.register('clean', place => open(place));
})(window.Game);
