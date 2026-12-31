/* 청소 화면 (DESIGN.md 26.8). 흐름: 대사 장면 → (듀크집 첫 방문이면 튜토리얼) → 본 게임 → 결과 대사 → 보수.
   - 대사 장면은 대화 화면 UI를 쓰되 입력창과 선택지를 숨기고, 화면을 클릭하면 다음 줄로 넘어간다.
   - 튜토리얼과 본 게임은 장소 화면 안에 판을 펼친다. 튜토리얼 메시지는 아래 메시지 바에 보인다.
   - 완료한 판만 센다. 중간에 나가면(abort) 보수도 횟수도 잠금도 없다.
   - 입력(탭, 문지르기)은 판을 만들 때 한 번만 붙이고, 지금 판(cur.session)과 콜백(cur.onChange)을 매번 읽는다. */
window.Game = window.Game || {};

(function (G) {
  const CFG = G.CONFIG.minigames.clean;
  const S = G.State;
  const F = G.CleanFlow;
  const UI = G.UI;
  const REST_MS = 180;       // 같은 두꺼운 먼지를 다시 문지르기까지 최소 간격
  const CLEAR_DELAY_MS = 220; // 털린 먼지가 사라지는 시간

  let cur = null;            // 진행 중인 청소 { npc, place, stats, first, view, session, onChange, endAt, done }
  let sceneCleanup = null;   // 대사 장면 정리 함수
  let bannerTimer = null;    // 결과 글자 연출 타이머
  const BANNER_MS = 1800;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function toast(msg) { if (UI && UI.toast) UI.toast(msg); }

  // ----- 대사 장면 (대화 화면 UI, 입력 없이 클릭으로 넘김) -----
  function playScene(npc, place, lines, onDone) {
    const screen = document.getElementById('screen-chat');
    if (!screen || !lines.length) { onDone(); return; }
    if (sceneCleanup) sceneCleanup();
    UI.showScreen('chat');
    screen.classList.add('cutscene');
    G.Cast.reset();
    let idx = 0;

    const show = () => {
      const [emo, text] = lines[idx];
      const nameEl = document.getElementById('chatName');
      nameEl.textContent = npc.name;
      nameEl.style.background = npc.color;   // 이름표는 대표색 바탕에 어두운 글자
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
      screen.removeEventListener('click', next);
      screen.classList.remove('cutscene');
      sceneCleanup = null;
    };
    const next = () => {
      idx += 1;
      if (idx >= lines.length) { clear(); onDone(); }
      else show();
    };
    sceneCleanup = clear;
    screen.addEventListener('click', next);
    show();
  }

  // ----- 판 틀 (장소 화면 위) -----
  function buildBoard(place) {
    const stage = document.getElementById('placeStage');
    if (!stage) return null;
    const board = el('div', 'cl-board');
    const field = el('div', 'cl-field');
    const hud = el('div', 'cl-hud');
    const msg = el('div', 'cl-msg');
    msg.hidden = true;
    board.append(field, hud, msg);
    stage.appendChild(board);
    field.style.backgroundImage = 'url("' + CFG.art.background + '")';
    const view = { board, field, hud, msg, lastRub: {}, down: false };
    bindInput(view);
    return view;
  }

  // 먼지 칸 그리기 (kinds: 'all' | 'light' | 'heavy')
  function drawDust(view, session, kinds) {
    view.field.innerHTML = '';
    if (kinds === 'none') return;
    session.dust.forEach(d => {
      if (kinds !== 'all' && (kinds === 'heavy') !== d.thick) return;
      const b = el('div', 'cl-dust' + (d.thick ? ' thick' : ''));
      b.dataset.id = String(d.id);
      b.style.left = d.x + '%';
      b.style.top = d.y + '%';
      const img = el('img', 'cl-dust-img');
      img.alt = '';
      img.src = d.thick ? CFG.art.dustThick : CFG.art.dust;
      img.onerror = () => img.remove();
      b.appendChild(img);
      view.field.appendChild(b);
    });
  }

  // 털린 먼지는 사라지고, 문지르는 중인 먼지는 점점 옅어진다
  function refreshDust(view, session) {
    session.dust.forEach(d => {
      const b = view.field.querySelector('.cl-dust[data-id="' + d.id + '"]');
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

  // 입력은 보드를 만들 때 한 번만 붙인다. 지금 판과 콜백은 매번 cur에서 읽는다.
  function bindInput(view) {
    view.field.addEventListener('pointerdown', e => {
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

  // ----- 튜토리얼 (듀크집 첫 방문) -----
  function runTutorial(done) {
    const view = cur.view;
    const steps = F.tutorialSteps();
    cur.session = F.makeTutorialSession();
    cur.mode = 'tutorial';
    view.hud.textContent = '튜토리얼';
    let i = 0;
    let advancing = false;

    const go = (nextIdx) => {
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

  // ----- 준비 카운트다운: 화면을 살짝 어둡게 하고 3, 2, 1 (흰 글씨, 검은 테두리) -----
  function countdown(view, n, done) {
    const dim = el('div', 'cl-dim');
    const txt = el('div', 'cl-count');
    view.board.append(dim, txt);
    cur.counting = true;
    let k = n;
    const tick = () => {
      if (!cur || cur.view !== view) return;   // 그만두었으면 멈춘다
      if (k <= 0) {
        dim.remove();
        txt.remove();
        cur.countTimer = null;
        cur.counting = false;
        done();
        return;
      }
      txt.textContent = String(k);
      txt.classList.remove('go');
      void txt.offsetWidth;   // 같은 애니메이션을 다시 돌린다
      txt.classList.add('go');
      k -= 1;
      cur.countTimer = setTimeout(tick, 1000);
    };
    tick();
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

  // ----- 판 끝: 보수, 횟수, 잠금, 결과 대사 -----
  function finishGame(session) {
    const res = G.Cleaning.finish(session, Math.random);
    const pct = F.percentOf(res.ratio);
    const npc = cur.npc, first = cur.first, place = cur.place;
    const before = cur.stats;
    const stats = F.applyCompletion(before, npc.id, pct);
    teardownBoard();

    G.Economy.addMoney(res.money);
    S.update(d => { d.cleanStats = stats; });

    const lines = F.resultLines(npc.id, first, pct);
    const afterBanner = () => {
      playScene(npc, place, lines, () => {
        UI.showScreen('place');
        toast('보수 ' + res.money.toLocaleString('ko-KR') + '원');
        if (!before.primumLocked && stats.primumLocked) {
          toast('이제 피겔 가에서는 청소할 수 없습니다.');
        }
        cur = null;
        if (G.Place && G.Place.refreshObjects) G.Place.refreshObjects();
      });
    };
    showResultBanner(F.bannerOf(pct), afterBanner);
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

  function teardownBoard() {
    if (!cur || !cur.view) return;
    clearInterval(cur.timer);
    clearTimeout(cur.countTimer);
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
    cur = { npc, place, stats: st, first, view: null, session: null, onChange: null, mode: 'intro', done: false, timer: null };

    playScene(npc, place, F.introLines(npc.id, first), () => {
      if (!cur) return;
      UI.showScreen('place');
      cur.view = buildBoard(place);
      if (npc.id === 'brother' && first) runTutorial(() => runGame(finishGame));
      else runGame(finishGame);
    });
    return true;
  }

  // 장소를 떠날 때: 대사와 판을 치운다 (보수, 횟수, 잠금은 주지 않는다)
  function abort() {
    if (sceneCleanup) sceneCleanup();
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
    document.querySelectorAll('#placeStage .cl-fx').forEach(n => n.remove());
    if (!cur) return;
    clearInterval(cur.timer);
    clearTimeout(cur.countTimer);
    if (cur.view) cur.view.board.remove();
    cur = null;
  }

  G.CleanView = { open, abort };
  if (G.Minigames) G.Minigames.register('clean', place => open(place));
})(window.Game);
