/* 장소 화면 (5단계). 여기로 가기 뒤에 열리는 화면이다.
   순수 로직(버튼 규칙, 걷기, 클릭 반응, 배경과 이미지 경로)은 화면 없이 테스트할 수 있게 G.Place.logic에 둔다.
   걷기·반응 상태는 화면에만 있는 임시 값이라 게임 상태(State)에 넣지 않는다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const P = G.Places;
  const UI = G.UI;
  const L = C.place;


  // ----- 순수 로직 -----

  // 하단 버튼 규칙 (DESIGN 12장)
  //  대화하기: 출현 인원이 있고 아직 대화를 시작하지 않았을 때
  //  시간 보내기: 대화를 시작하기 전에 항상
  //  행동: 행동 가능 장소이고, 대화를 시작하지 않았고, 행동을 하지 않았을 때
  function buttonsFor(place, visit) {
    const started = !!(visit && visit.talkStarted);
    const talkers = G.WorldMap.talkersOf(visit);
    return {
      talk: talkers.length > 0 && !started,
      skip: !started,
      act: place.actions.length > 0 && !started && !(visit && visit.actionUsed)
    };
  }

  function clampX(x) {
    return Math.min(L.floorMax, Math.max(L.floorMin, x));
  }

  function randomIn(lo, hi, rng) {
    return lo + (hi - lo) * rng();
  }

  // 호감도 추가 반응 표정: 낮으면 angry, 높으면 happy, 그 사이는 없음 (config.mood 기준)
  function reactionMood(value) {
    if (value <= C.mood.angryMax) return 'angry';
    if (value >= C.mood.happyMin) return 'happy';
    return null;
  }

  // 클릭 반응 순서: click → (추가 반응이 있으면 그 표정) → 끝
  function clickSteps(value) {
    const steps = [{ img: 'click', ms: C.images.sdClickMs }];
    const mood = reactionMood(value);
    if (mood) steps.push({ img: mood, ms: L.clickExtraMs });
    return steps;
  }

  // 새 걷는 캐릭터. phase: walk | rest | react | pause
  function newWalker(id, x, value) {
    return {
      id, value: value == null ? C.affection.start : value,
      x: clampX(x), target: null, phase: 'rest', restLeft: 0,
      steps: [], stepLeft: 0, pauseLeft: 0,
      frameOn: false, frameLeft: 0,  // 걷는 중 walk/neutral 교대 상태
      facing: 'left',                // 마지막 걸음 방향 (기본 왼쪽 = 원본 그림). 오른쪽이면 그림을 좌우반전
      pressSeq: 0,                   // 눌릴 때마다 올라가는 번호 (눌림 애니메이션을 다시 시작하는 데 쓴다)
      popSeq: 0                      // 감정 그림으로 바뀔 때마다 올라가는 번호 (뿅 애니메이션용)
    };
  }

  // 걷기 시작: walk 그림부터 보이고, walkFrameMs마다 neutral과 번갈아 바뀐다
  function startWalk(w, target) {
    w.target = clampX(target);
    w.phase = 'walk';
    w.frameOn = true;
    w.frameLeft = L.walkFrameMs;
  }

  // 화면 폭에 따른 걷기 속도: 데스크탑(700px 이상)은 walkPerSecDesktop
  function walkSpeed(isDesktop) {
    return isDesktop ? L.walkPerSecDesktop : L.walkPerSec;
  }

  // 눌림 애니메이션 중인지: 클릭 반응 중에만
  function pressed(w) {
    return w.phase === 'react';
  }

  // 뛰는 중인지: 걷는 동안만 연속으로 뛴다
  function hopping(w) {
    return w.phase === 'walk';
  }

  // 시간 dt(ms)만큼 진행한다. 반환은 같은 객체.
  //  rng: 0 이상 1 미만 난수 함수 (테스트에서 고정)
  function tick(w, dt, rng, speed) {
    if (w.phase === 'react') {
      w.stepLeft -= dt;
      if (w.stepLeft <= 0) {
        w.steps.shift();
        if (w.steps.length) {
          w.stepLeft = w.steps[0].ms;
          if (w.steps[0].img !== 'click') w.popSeq++;   // 감정 그림이 나타난다
        }
        else { w.phase = 'pause'; w.pauseLeft = L.pauseMs; }
      }
      return w;
    }
    if (w.phase === 'pause') {
      w.pauseLeft -= dt;
      if (w.pauseLeft <= 0) { w.phase = 'rest'; w.restLeft = 0; }
      return w;
    }
    if (w.phase === 'rest') {
      w.restLeft -= dt;
      if (w.restLeft <= 0) {
        startWalk(w, randomIn(L.floorMin, L.floorMax, rng));
      }
      return w;
    }
    // walk: 그림 교대 시간을 먼저 센다
    w.frameLeft -= dt;
    if (w.frameLeft <= 0) {
      w.frameOn = !w.frameOn;
      w.frameLeft = L.walkFrameMs;
    }
    const step = (speed || L.walkPerSec) * dt / 1000;
    const d = w.target - w.x;
    if (d !== 0) w.facing = d > 0 ? 'right' : 'left';
    if (Math.abs(d) <= step) {
      w.x = w.target;
      w.target = null;
      w.phase = 'rest';
      w.restLeft = randomIn(L.restMin, L.restMax, rng);
    } else {
      w.x += Math.sign(d) * step;
    }
    return w;
  }

  // SD를 눌렀다. 반응 중에 다시 눌러도 처음부터 다시 반응한다 (click 1초 카운트부터 새로 시작).
  function pressWalker(w) {
    w.pressSeq++;
    w.steps = clickSteps(w.value);
    w.stepLeft = w.steps[0].ms;
    w.phase = 'react';
    w.target = null;
    return w;
  }

  // 바닥을 눌렀다: 가장 가까운 캐릭터가 그 위치로 걸어간다. 반응 중이면 무시한다.
  function tapFloor(ws, x) {
    if (!ws.length) return ws;
    let best = 0;
    ws.forEach((w, i) => { if (Math.abs(w.x - x) < Math.abs(ws[best].x - x)) best = i; });
    const w = ws[best];
    if (w.phase === 'react') return ws;
    startWalk(w, x);
    return ws;
  }

  // 지금 보여 줄 그림: 반응 중이면 현재 단계, 걷는 중이면 walk/neutral 교대, 그 밖에는 neutral
  function currentImg(w) {
    if (w.phase === 'react' && w.steps.length) return w.steps[0].img;
    if (w.phase === 'walk') return w.frameOn ? 'walk' : 'neutral';
    return 'neutral';
  }

  // 이름: 그 장소에서 만났으면 이름, 아니면 '?'
  function nameLabel(state, placeId, id) {
    const known = !!(state.metAt && state.metAt[placeId] && state.metAt[placeId][id]);
    if (!known) return '?';
    const c = C.characters.find(x => x.id === id);
    return c ? c.name : id;
  }

  // 배경 파일: bg/{장소 id}_{day|night}_{desktop|mobile}_{sky|floor}.png
  //  game 낮 = day, 천악계는 반대 (flipSlots). layer: sky(뒤) | floor(앞), device: desktop | mobile
  function bgFor(place, slot, layer, device) {
    const flip = (C.map.flipSlots || []).includes(place.region);
    const day = (slot === '낮') !== flip;
    return `bg/${place.id}_${day ? 'day' : 'night'}_${device || 'desktop'}_${layer || 'sky'}.png`;
  }

  // 바닥선 위치: 칸 높이 기준, 칸 아래에서 발까지의 거리(px).
  //  그림은 칸을 덮는다 (cover, 가운데 정렬). 확대·잘린 뒤의 바닥선 높이를 구한다.
  function floorBottomPx(boxW, boxH, imgW, imgH, line) {
    const scale = Math.max(boxW / imgW, boxH / imgH);
    const renderedH = imgH * scale;
    const offsetTop = (boxH - renderedH) / 2;
    const floorY = offsetTop + line * renderedH;
    return boxH - floorY;
  }

  // SD 이미지 후보 목록 (앞에서부터 시도한다. 파일이 없으면 다음 후보로 넘어간다).
  //  파시아 형태 → 기본 파일 → (walk만) neutral 순서.
  function sdSrc(id, img, form) {
    const file = C.images.sdFile.replace('{id}', id).replace('{emotion}', img);
    const list = [];
    if (id === 'd' && form) list.push(`${C.images.sdDir}/d_${form}_sd_${img}.png`);
    list.push(`${C.images.sdDir}/${file}`);
    if (img === 'walk') list.push(`${C.images.sdDir}/${C.images.sdFile.replace('{id}', id).replace('{emotion}', 'neutral')}`);
    return { candidates: list, primary: list[0] };
  }

  // 행동 이름 (목록 버튼용). 없으면 행동 id를 그대로 쓴다.
  function actionLabel(id) {
    return (C.actions[id] && C.actions[id].label) || id;
  }

  const logic = {
    buttonsFor, clampX, reactionMood, clickSteps, newWalker, tick,
    pressWalker, tapFloor, currentImg, nameLabel, bgFor, sdSrc, actionLabel,
    walkSpeed, hopping, pressed, floorBottomPx
  };

  // ----- 화면 -----
  let walkers = [];        // 지금 장소에 있는 캐릭터의 걷기 상태 [{ id, x, phase, ... , form }]
  let timer = null;
  let handlers = {};

  function startTimer() {
    stopTimer();
    timer = setInterval(() => {
      const speed = logic.walkSpeed(isDesktop());
      walkers.forEach(w => logic.tick(w, L.tickMs, Math.random, speed));
      paintAll();
    }, L.tickMs);
  }

  function isDesktop() {
    return !!(window.matchMedia && window.matchMedia('(min-width: 700px)').matches);
  }

  function stopTimer() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  // 화면에서 걷기 캐릭터 한 명의 그림, 위치, 이름을 맞춘다
  function paintSd(w, el) {
    const s = S.get();
    const img = el.querySelector('img');
    const key = logic.currentImg(w);
    if (el.dataset.img !== key) {
      el.dataset.img = key;
      const list = logic.sdSrc(w.id, key, w.form).candidates;
      let k = 0;
      img.onerror = () => { k++; if (k < list.length) img.src = list[k]; };
      img.src = list[0];
    }
    // 오른쪽으로 걸을 때는 그림을 좌우반전 (모든 그림에 적용)
    img.style.transform = w.facing === 'right' ? 'scaleX(-1)' : '';
    // 걷는 동안만 연속으로 통통 뛴다
    img.classList.toggle('hop', logic.hopping(w));
    // 누를 때마다 눌림 애니메이션을 처음부터 다시 돌린다
    if (el.dataset.press !== String(w.pressSeq)) {
      el.dataset.press = String(w.pressSeq);
      img.classList.remove('squash', 'pop');
      void img.offsetWidth;
      if (logic.pressed(w)) img.classList.add('squash');
    }
    // 감정 그림으로 바뀔 때마다 위로 뿅 튀어나온다
    if (el.dataset.pop !== String(w.popSeq)) {
      el.dataset.pop = String(w.popSeq);
      img.classList.remove('squash', 'pop');
      void img.offsetWidth;
      if (w.popSeq > 0) img.classList.add('pop');
    }
    // 반응이 끝나면 눌림과 뿅 애니메이션을 지운다 (걷기 뛰기가 가려지지 않도록)
    if (!logic.pressed(w)) img.classList.remove('squash', 'pop');
    el.style.left = w.x + '%';
    el.querySelector('.place-sd-name').textContent =
      logic.nameLabel(s, s.visit.placeId, w.id);
  }

  function paintAll() {
    const box = UI.$('placeSds');
    walkers.forEach(w => {
      const el = box.querySelector(`[data-id="${w.id}"]`);
      if (el) paintSd(w, el);
    });
  }

  function buildSd(w) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'place-sd';
    el.dataset.id = w.id;
    const name = document.createElement('span');
    name.className = 'place-sd-name';
    const img = document.createElement('img');
    img.alt = '';
    el.append(name, img);
    el.addEventListener('click', e => {
      e.stopPropagation();
      walkers.forEach(x => { if (x.id === w.id) logic.pressWalker(x); });
      paintAll();
    });
    return el;
  }

  function renderButtons(place, visit) {
    const b = logic.buttonsFor(place, visit);
    UI.$('btnPlaceTalk').hidden = !b.talk;
    UI.$('btnPlaceSkip').hidden = !b.skip;
  }

  // 장소의 사물 (16.6): 사물을 누르면 그 행동이 장면 패널로 열린다. 쓸 수 없으면 흐리게 누르지 않는다.
  function renderObjects(place, visit) {
    const stage = UI.$('placeStage');
    const old = stage.querySelector('.place-objects');
    if (old) old.remove();
    const objs = place.objects || [];
    if (!objs.length) return;
    const can = logic.buttonsFor(place, visit).act;
    const layer = document.createElement('div');
    layer.className = 'place-objects' + (C.placeObjects && C.placeObjects.artOn ? ' art-on' : '');
    objs.forEach(o => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'place-object';
      b.setAttribute('aria-label', o.label);
      b.disabled = !can;
      b.style.left = o.x + '%';
      b.style.top = o.y + '%';
      b.style.width = o.w + '%';
      b.style.height = o.h + '%';
      const chip = document.createElement('span');
      chip.className = 'place-object-label';
      chip.textContent = o.label;
      b.appendChild(chip);
      b.addEventListener('click', () => {
        if (!b.disabled && current) G.Actions.open(current.place, G.ScenePanel);
      });
      layer.appendChild(b);
    });
    stage.appendChild(layer);
  }


  // 장소 화면을 연다. 방문 기록(visit)이 없으면 열지 않고 false를 돌려준다.
  function enter() {
    const s = S.get();
    const visit = s.visit;
    const place = visit ? P.byId(visit.placeId) : null;
    if (!place) return false;

    UI.showScreen('place');
    UI.$('placeHead').textContent = `Day ${s.day} · ${s.slot} ${s.slot === '낮' ? '☀' : '☾'}`;
    UI.$('placeBgName').textContent = place.name;
    UI.$('placeDesc').textContent = place.desc;

    // 배경: 하늘(뒤)과 바닥(앞)을 기기에 맞는 그림으로 보여 준다
    current = { place, slot: s.slot };
    paintBg();

    // 걷는 캐릭터: 이번 방문의 출현 인원 중 대화 캐릭터(SD가 있는 캐릭터)만
    const ids = G.WorldMap.talkersOf(visit);
    const n = ids.length;
    walkers = ids.map((id, i) => {
      const m = visit.members.find(x => x.id === id);
      const w = logic.newWalker(id, 100 * (i + 1) / (n + 1), s.affection[id]);
      w.form = m ? m.form : null;
      return w;
    });
    const box = UI.$('placeSds');
    box.innerHTML = '';
    walkers.forEach(w => box.appendChild(buildSd(w)));
    layoutFloor();
    UI.$('placeStage').style.setProperty('--hop-px', L.hopPx + 'px');
    UI.$('placeStage').style.setProperty('--hop-ms', L.hopMs + 'ms');
    UI.$('placeStage').style.setProperty('--squash-ms', L.squashMs + 'ms');
    UI.$('placeStage').style.setProperty('--pop-ms', L.popMs + 'ms');
    UI.$('placeStage').style.setProperty('--pop-px', L.popPx + 'px');
    paintAll();

    renderButtons(place, visit);
    G.ScenePanel.close();
    renderObjects(place, visit);
    startTimer();
    return true;
  }

  // 읽은 그림 크기 (하늘 그림에서 읽는다). 없으면 config 기본값.
  let bgDims = {};

  // SD 발이 바닥선에 닿도록 위치를 맞춘다 (칸 크기, 기기, 그림 크기에 따라)
  function layoutFloor() {
    const stage = UI.$('placeStage');
    const W = stage.clientWidth, H = stage.clientHeight;
    if (!W || !H) return;
    const device = isDesktop() ? 'desktop' : 'mobile';
    const dim = bgDims[device] || L.bgSizeFallback[device];
    const bottom = logic.floorBottomPx(W, H, dim.w, dim.h, L.floorLine);
    UI.$('placeSds').querySelectorAll('.place-sd').forEach(el => { el.style.bottom = bottom + 'px'; });
  }

  // 현재 보여 주는 장소와 시간대 (기기 폭이 바뀌면 배경을 다시 고른다)
  let current = null;

  // 기기 종류에 맞춰 하늘(뒤)과 바닥(앞) 그림을 넣는다. 그림이 없으면 임시 표현.
  function paintBg() {
    if (!current) return;
    const device = isDesktop() ? 'desktop' : 'mobile';
    const stage = UI.$('placeStage');
    setLayer(UI.$('placeBg'), logic.bgFor(current.place, current.slot, 'sky', device), 'sky');
    setLayer(UI.$('placeFg'), logic.bgFor(current.place, current.slot, 'floor', device), 'floor');
    stage.classList.toggle('device-desktop', device === 'desktop');
    layoutFloor();
  }

  function setLayer(box, src, kind) {
    box.querySelectorAll('img').forEach(x => x.remove());
    const img = document.createElement('img');
    img.alt = '';
    if (kind === 'sky') {
      box.classList.remove('no-img');
      img.onerror = () => { img.remove(); box.classList.add('no-img'); };
      img.onload = () => {
        bgDims[isDesktop() ? 'desktop' : 'mobile'] = { w: img.naturalWidth, h: img.naturalHeight };
        layoutFloor();
      };
      box.prepend(img);
    } else {
      // 바닥 그림이 없으면 점선 바닥선을 보여 준다
      UI.$('placeStage').classList.add('no-floor');
      img.onload = () => UI.$('placeStage').classList.remove('no-floor');
      img.onerror = () => img.remove();
      box.appendChild(img);
    }
    img.src = src;
  }

  // 장소 화면을 떠난다 (대화 시작, 시간 보내기, 홈으로 갈 때). 걷기 타이머를 멈춘다.
  function leave() {
    stopTimer();
    current = null;
    G.ScenePanel.close();
    if (G.GatherView) G.GatherView.abort();
    if (G.FishingView) G.FishingView.abort();
    if (G.CleanView) G.CleanView.abort();
    const layer = UI.$('placeStage') && UI.$('placeStage').querySelector('.place-objects');
    if (layer) layer.remove();
    walkers = [];
    const box = UI.$('placeSds');
    if (box) box.innerHTML = '';
  }

  // 바닥을 누르면 가장 가까운 캐릭터가 그 위치로 걸어간다
  function bindFloor() {
    UI.$('placeFloor').addEventListener('click', e => {
      const rect = UI.$('placeFloor').getBoundingClientRect();
      if (!rect.width) return;
      const x = (e.clientX - rect.left) / rect.width * 100;
      walkers = logic.tapFloor(walkers, x);
      paintAll();
    });
  }

  function init(h) {
    handlers = h || {};
    bindFloor();
    window.addEventListener('resize', () => { if (current) layoutFloor(); });
    // 화면 폭이 700px을 넘나들면 배경 그림을 그 기기 쪽으로 바꾼다
    if (window.matchMedia) {
      const mq = window.matchMedia('(min-width: 700px)');
      const again = () => paintBg();
      if (mq.addEventListener) mq.addEventListener('change', again);
      else if (mq.addListener) mq.addListener(again);
    }
    UI.$('btnPlaceTalk').addEventListener('click', () => { leave(); if (handlers.onTalk) handlers.onTalk(); });
    UI.$('btnPlaceSkip').addEventListener('click', () => { leave(); if (handlers.onSkip) handlers.onSkip(); });
    UI.$('btnPlaceLog').addEventListener('click', () => handlers.onLog && handlers.onLog());
    UI.$('btnPlaceSave').addEventListener('click', () => handlers.onSave && handlers.onSave());
    UI.$('btnPlaceLoad').addEventListener('click', () => handlers.onLoad && handlers.onLoad());
    UI.$('btnPlaceProfile').addEventListener('click', () => handlers.onProfile && handlers.onProfile());
    UI.$('btnPlaceSettings').addEventListener('click', () => handlers.onSettings && handlers.onSettings());
  }

  // 사물 다시 그리기 (행동을 쓴 뒤 흐리게 바꾸려고 쓴다)
  function refreshObjects() {
    if (current) renderObjects(current.place, S.get().visit);
  }

  G.Place = { logic, enter, leave, init, refreshObjects };
})(window.Game);
