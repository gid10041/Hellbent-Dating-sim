/* 홈 지도 (4단계). 지도 순서, 장소 정보, 여기로 가기 가능 여부, 방문 판정은 화면 없이 테스트할 수 있다.
   화면 그리기(render, bind)는 아래쪽에 따로 둔다.
   데스크탑: 정보창이 점 위에 말풍선으로 뜬다. 모바일: 아래쪽 패널로 바뀐다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const P = G.Places;
  const UI = G.UI;

  // 지도 이동 상태. shown: 화면에 그려진 지도, target: 가고 싶은 지도, phase: idle | out(사라짐) | in(나타남)
  let nav = { shown: 0, target: 0, phase: 'idle' };
  let navTimer = null;
  let selectedId = null;  // 정보창이 열린 장소
  let onChoose = null;    // 여기로 가기를 눌렀을 때 호출하는 함수 (main.js가 넘긴다)

  const views = () => C.map.views;

  function nameOf(id) {
    if (id === 'tertius') return '테르티우스';
    const c = C.characters.find(x => x.id === id);
    return c ? c.name : id;
  }

  // 지역과 게임 시간대(낮/밤)에 맞는 그림 파일. 그림이 한 장뿐이면 그 파일, 없으면 null.
  //  낮이면 그림의 day, 밤이면 night. flipSlots 지역은 반대로 쓴다 (천악계: 게임 낮에 night 그림).
  function imageFor(region, slot) {
    const entry = C.map.images[region];
    if (!entry) return null;
    if (typeof entry === 'string') return entry;
    const flip = (C.map.flipSlots || []).includes(region);
    const pic = (slot === '낮') !== flip ? 'day' : 'night';
    return entry[pic] || null;
  }

  // 지도 번호를 한 칸 옮긴다 (dir: +1 다음, -1 이전). 끝에서는 멈춘다.
  function moveView(i, dir) {
    return Math.min(views().length - 1, Math.max(0, i + dir));
  }

  function placesIn(region) {
    return P.all().filter(p => p.region === region);
  }

  function gateText(place) {
    return `${nameOf(place.gate.id)} 호감도 ${place.gate.min} 이상이어야 들어갈 수 있습니다.`;
  }

  // 이 장소, 이 시간대에 만날 수 있는 사람. 아직 만나지 못한 사람은 이름을 감춘다 ('?').
  // 해금되지 않은 테르티우스는 목록에 나오지 않는다.
  function membersOf(place, state) {
    return P.candidatesOf(place, state.slot, state.day)
      .filter(e => !e.requires || (state.unlocks && state.unlocks[e.requires]))
      .map(e => {
        const known = !!(state.metAt && state.metAt[place.id] && state.metAt[place.id][e.id]);
        return { id: e.id, known, label: known ? nameOf(e.id) : '?' };
      });
  }

  // 여기로 가기를 누를 수 있는지. 이번 시간대에 이미 장소를 정했다면 못 간다.
  function canGo(placeId, state) {
    const place = P.byId(placeId);
    if (!place) return { ok: false, reason: '알 수 없는 장소입니다.' };
    if (state.visit) return { ok: false, reason: '이번 시간대에는 이미 장소를 정했습니다. 바꿀 수 없습니다.' };
    if (!P.isOpen(place, state)) return { ok: false, reason: gateText(place) };
    return { ok: true, reason: '' };
  }

  // 여기로 가기: 출현 판정을 한 번 해서 이번 시간대의 방문 기록을 만든다. 상태는 바꾸지 않는다 (호출하는 쪽이 저장).
  //  rng: 0 이상 1 미만 난수 함수 (테스트에서 고정)
  function choose(placeId, state, rng) {
    const g = canGo(placeId, state);
    if (!g.ok) return { ok: false, reason: g.reason, visit: null };
    const r = P.roll(placeId, state.slot, state, rng);
    return {
      ok: true,
      reason: '',
      visit: { placeId, day: state.day, slot: state.slot, members: r.members }
    };
  }

  // 방문 기록에서 지금 대화에 들어갈 캐릭터 id (순서 유지). 아직 대화에 나오지 않는 캐릭터는 뺀다.
  function talkersOf(visit) {
    if (!visit) return [];
    return visit.members.map(m => m.id).filter(id => C.characters.some(c => c.id === id));
  }

  // ----- 화면 -----
  function isDesktop() {
    return !!(window.matchMedia && window.matchMedia('(min-width: 700px)').matches);
  }

  function render() {
    const s = S.get();
    const region = views()[nav.shown];
    UI.$('mapRegion').textContent = region;
    // 끝 지도에서는 그쪽 화살표를 아예 숨긴다 (천상계는 왼쪽, 천악계는 오른쪽)
    UI.$('btnMapPrev').hidden = nav.target === 0;
    UI.$('btnMapNext').hidden = nav.target === views().length - 1;

    // 지도 그림: 지역마다 한 장. 그림이 없으면 배경색만 보인다.
    const board = UI.$('mapBoard');
    const src = imageFor(region, s.slot);
    board.style.backgroundImage = src ? `url('${src}')` : '';

    // 점만 찍는다 (장소 이름은 맵에 쓰지 않는다. 이름은 점을 누르면 나오는 정보 칸에 있다)
    const pins = UI.$('mapPins');
    pins.innerHTML = '';
    placesIn(region).forEach(place => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'map-pin';
      b.dataset.id = place.id;
      b.title = place.name;
      b.setAttribute('aria-label', place.name);
      b.style.left = place.pos.x + '%';
      b.style.top = place.pos.y + '%';
      if (!P.isOpen(place, s)) b.classList.add('closed');
      if (place.id === selectedId) b.classList.add('selected');
      if (s.visit && s.visit.placeId === place.id) b.classList.add('chosen');
      pins.appendChild(b);
    });
    renderInfo(region, s);
  }

  // 데스크탑 말풍선 위치 (맵 칸 안에 머물도록).
  //  bw, bh: 맵 칸 크기, w, h: 말풍선 크기, gap: 점과 말풍선 사이 간격
  //  위쪽 공간이 모자라면 점 아래에 놓고, 좌우는 칸 밖으로 나가지 않게 민다.
  //  sideZone: 좌우 화살표 영역. 말풍선은 이 안쪽으로만 놓인다.
  function bubbleLayout(pos, bw, bh, w, h, gap = 18, sideZone = 0) {
    const pad = 8;
    const px = pos.x / 100 * bw;
    const py = pos.y / 100 * bh;
    const minL = Math.max(pad, sideZone);
    const maxL = Math.max(minL, bw - w - Math.max(pad, sideZone));
    const left = Math.min(Math.max(px - w / 2, minL), maxL);
    let top = py - gap - h;
    let below = false;
    if (top < pad) {
      top = py + gap;
      below = true;
    }
    if (top + h > bh - pad) top = Math.max(pad, bh - h - pad);
    // 꼬리: 창 가운데에서 점 쪽으로 나온다. 창이 화면 끝에 밀렸다면 점의 가로 위치를 따라간다.
    const tailX = Math.min(Math.max(px - left, 18), Math.max(18, w - 18));
    return { left, top, below, tailX };
  }

  // 정보 칸. 모바일: 항상 아래쪽에 보이고, 장소를 누르기 전에는 안내 문구를 띄운다.
  //         데스크탑: 점 위의 말풍선이라 장소를 골랐을 때만 보인다.
  function renderInfo(region, s) {
    const box = UI.$('mapInfo');
    const place = selectedId ? P.byId(selectedId) : null;
    const shown = place && place.region === region ? place : null;
    box.hidden = isDesktop() && !shown;
    box.classList.toggle('empty', !shown);

    if (!shown) {
      UI.$('mapInfoName').textContent = '장소를 눌러 보세요';
      UI.$('mapInfoDesc').textContent = '점을 누르면 장소 정보와 만날 수 있는 사람이 여기에 나타나요.';
      UI.$('mapInfoMembers').innerHTML = '';
      UI.$('mapInfoNote').textContent = '';
      UI.$('btnPlaceGo').disabled = true;
      box.style.left = '';
      box.style.top = '';
      return;
    }

    UI.$('mapInfoName').textContent = shown.name;
    UI.$('mapInfoDesc').textContent = shown.desc;

    const list = UI.$('mapInfoMembers');
    list.innerHTML = '';
    const ms = membersOf(shown, s);
    if (!ms.length) {
      const none = document.createElement('span');
      none.className = 'map-info-empty';
      none.textContent = '이 시간대에는 아무도 없습니다.';
      list.appendChild(none);
    } else {
      ms.forEach(m => {
        const c = document.createElement('span');
        c.className = 'map-member' + (m.known ? '' : ' unknown');
        c.textContent = m.label;
        list.appendChild(c);
      });
    }

    const g = canGo(shown.id, s);
    UI.$('btnPlaceGo').disabled = !g.ok;
    UI.$('mapInfoNote').textContent = g.reason;

    // 데스크탑: 점 위(공간이 모자라면 아래)에 맵 칸 안으로 맞춰 놓는다. 모바일: 위치를 비우고 아래 칸에 둔다.
    if (isDesktop()) {
      const board = UI.$('mapBoard');
      const at = bubbleLayout(shown.pos, board.clientWidth, board.clientHeight, box.offsetWidth, box.offsetHeight, 18, C.map.arrowZone);
      box.style.left = at.left + 'px';
      box.style.top = at.top + 'px';
      box.classList.toggle('below', at.below);
      box.style.setProperty('--tail-x', at.tailX + 'px');
    } else {
      box.style.left = '';
      box.style.top = '';
      box.classList.remove('below');
    }
  }

  // ----- 지도 이동 (순수 상태 전이) -----
  // press: 화살표를 눌렀을 때. 반환: 해야 할 동작 'out' | null
  function navPress(n, dir, last) {
    n.target = Math.min(last, Math.max(0, n.target + dir));
    if (n.phase === 'out') return null;           // 사라지는 중: 끝나면 최신 목표로 간다
    if (n.phase === 'in') { n.phase = 'out'; return 'out'; }   // 나타나는 중이면 바로 다시 사라진다
    if (n.shown !== n.target) { n.phase = 'out'; return 'out'; }
    return null;
  }
  // 사라짐이 끝났을 때: 목표 지도로 바꾸고 나타난다. 반환: 'in'
  function navSwapDone(n) {
    n.shown = n.target;
    n.phase = 'in';
    return 'in';
  }
  // 나타남이 끝났을 때: 그 사이 목표가 바뀌었다면 다시 사라진다. 반환: 'out' | null
  function navInDone(n) {
    n.phase = 'idle';
    if (n.shown !== n.target) { n.phase = 'out'; return 'out'; }
    return null;
  }

  // 동작 실행 (타이머로 단계를 넘긴다)
  // 페이드 대상: 데스크탑은 말풍선까지 포함한 지도 칸(mapWrap), 모바일은 맵 그림(mapBoard)만. 아래 정보 칸은 그대로 둔다.
  function fadeEl() {
    return isDesktop() ? UI.$('mapWrap') : UI.$('mapBoard');
  }

  function runNav(action) {
    const wrap = UI.$('mapWrap');
    clearTimeout(navTimer);
    if (action === 'out') {
      wrap.classList.add('busy');
      fadeEl().style.opacity = '0';
      navTimer = setTimeout(() => runNav(navSwapDone(nav)), C.map.fadeMs);
    } else if (action === 'in') {
      render();
      UI.$('mapWrap').style.opacity = '1';
      UI.$('mapBoard').style.opacity = '1';
      navTimer = setTimeout(() => runNav(navInDone(nav)), C.map.fadeMs);
    } else {
      wrap.classList.remove('busy');
    }
  }

  function move(dir) {
    selectedId = null;
    const action = navPress(nav, dir, views().length - 1);
    // 목표 화살표 숨김은 바로 반영한다 (이동 중이어도 끝 지도에서 화살표가 떠 있지 않도록)
    UI.$('btnMapPrev').hidden = nav.target === 0;
    UI.$('btnMapNext').hidden = nav.target === views().length - 1;
    if (action) runNav(action);
  }

  function bind(chooseCb) {
    onChoose = chooseCb;
    // 이동 페이드 시간은 설정값(config.map.fadeMs)과 같게 맞춘다
    UI.$('mapWrap').style.transition = `opacity ${C.map.fadeMs}ms ease`;
    UI.$('mapBoard').style.transition = `opacity ${C.map.fadeMs}ms ease`;
    UI.$('btnMapPrev').addEventListener('click', () => move(-1));
    UI.$('btnMapNext').addEventListener('click', () => move(1));
    UI.$('mapPins').addEventListener('click', e => {
      const b = e.target.closest('.map-pin');
      selectedId = b ? b.dataset.id : null;
      render();
    });
    UI.$('mapBoard').addEventListener('click', e => {
      // 빈 지도를 누르면 선택을 푼다 (점과 화살표는 제외)
      if (e.target.closest('.map-pin') || e.target.closest('.map-arrow')) return;
      selectedId = null;
      render();
    });
    // 화면 크기가 바뀌면 말풍선 위치를 다시 계산한다
    window.addEventListener('resize', () => { if (selectedId) render(); });
    UI.$('btnPlaceGo').addEventListener('click', () => {
      if (selectedId && onChoose) onChoose(selectedId);
    });
  }

  G.WorldMap = {
    views, moveView, placesIn, membersOf, canGo, choose, talkersOf, bubbleLayout, imageFor,
    navPress, navSwapDone, navInDone,
    render, bind
  };
})(window.Game);
