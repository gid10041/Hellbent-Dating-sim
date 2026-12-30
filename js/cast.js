/* 대화 화면 초상화 (6단계). 참여자를 바닥선에 맞춰 한 줄로 세운다. PC는 전원, 모바일은 발언자만.
   정렬 계산(portraitSpread, portraitFill, portraitFiles, formFor)은 화면 없이 테스트할 수 있게 G.Cast.logic에 둔다.
   배경은 장소 화면과 같은 하늘·바닥 그림을 쓰되, 대화에서는 바닥이 캐릭터 아래에 온다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const UI = G.UI;
  const P = G.Places;
  const CC = C.cast;
  const PL = C.place;
  const plogic = G.Place.logic;

  // ----- 순수 로직 -----

  // 데스크톱 (18.1): 폭 제한 span (인원이 늘면 extraSpan씩 더 넓힌다, 최대 maxSpan).
  //  초상화 사이 간격(pitch)은 idealPitch 이하로만 벌린다. 칸이 부족하면 pitch를 줄여 더 겹친다.
  //  반환: 공통 높이 h, 캐릭터별 폭 widths, 왼쪽 위치 lefts
  function portraitSpread(boxW, floorY, ratios, cfg) {
    const n = ratios.length;
    if (!n) return { h: 0, widths: [], lefts: [], scale: 1 };
    const h = floorY * cfg.heightRatio;
    const widths = ratios.map(r => h * r);
    const avg = widths.reduce((a, b) => a + b, 0) / n;
    const extra = Math.max(0, n - 2) * (cfg.extraSpan || 0);
    const frac = Math.min(cfg.maxSpan == null ? 1 : cfg.maxSpan, cfg.span + extra);
    const span = boxW * frac;
    const pitch = n > 1 ? Math.max(0, Math.min(cfg.idealPitch, (span - avg) / (n - 1))) : 0;
    const total = pitch * (n - 1) + avg;
    const start = (boxW - total) / 2;
    const lefts = widths.map((w, i) => start + avg / 2 + i * pitch - w / 2);
    return { h, widths, lefts, scale: 1 };
  }

  // 모바일 (18.2): 칸 높이에 꽉 채운다. 옆은 칸 밖으로 잘려도 된다. 가운데에 놓는다.
  function portraitFill(boxW, boxH, ratios, cfg) {
    const n = ratios.length;
    if (!n) return { h: 0, widths: [], lefts: [], scale: 1 };
    const h = boxH * cfg.heightRatio;
    const widths = ratios.map(r => h * r);
    const total = widths.reduce((a, b) => a + b, 0);
    let x = (boxW - total) / 2;
    const lefts = widths.map(w => { const l = x; x += w; return l; });
    return { h, widths, lefts, scale: 1 };
  }

  // 초상화 파일 후보 (앞에서부터 시도). 파시아는 지역별 모습 파일을 먼저 본다.
  function portraitFiles(id, emotion, form, prefix) {
    const dir = C.images.portraitDir;
    const e = emotion || 'neutral';
    // 조연 NPC (청소 대사 등): 접두어가 있으면 {접두어}_{감정}.png
    if (prefix) return [`${dir}/${prefix}_${e}.png`, `${dir}/${prefix}_neutral.png`];
    if (id === 'd') {
      const list = [];
      if (form) list.push(`${dir}/d_${form}_${e}.png`);
      list.push(`${dir}/d_${e}.png`);
      list.push(`${dir}/d_neutral.png`);
      return list;
    }
    const file = C.images.portraitFile;
    return [
      `${dir}/${file.replace('{id}', id).replace('{emotion}', e)}`,
      `${dir}/${file.replace('{id}', id).replace('{emotion}', 'neutral')}`
    ];
  }

  // 장소 지역에 따른 파시아 모습 (천악계 kid, 림보 base, 천상계 agent). 장소가 없으면 null.
  function formFor(placeId) {
    const place = placeId ? P.byId(placeId) : null;
    return place ? (C.fasciaForm[place.region] || null) : null;
  }

  // 그림에서 실제로 보이는 맨 아래 위치 (0~1, 그림 높이 기준). 아래쪽 투명 여백은 제외한다.
  //  그림을 작게 줄여 알파 값을 읽는다. 읽을 수 없으면 그림 맨 아래를 발로 본다.
  const footCache = {};
  function measureFoot(img) {
    const key = img.getAttribute('src') || '';
    if (key in footCache) return footCache[key];
    let f = 1;
    try {
      const W = 300;   // 샘플 가로 (세로는 그림 비율대로). 촘촘할수록 발 위치가 정확하다
      const H = Math.max(1, Math.round(img.naturalHeight * W / img.naturalWidth));
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const cx = cv.getContext('2d');
      cx.drawImage(img, 0, 0, W, H);
      const data = cx.getImageData(0, 0, W, H).data;
      let found = -1;
      outer: for (let y = H - 1; y >= 0; y--) {
        for (let x = 0; x < W; x++) {
          if (data[(y * W + x) * 4 + 3] > 16) { found = y; break outer; }
        }
      }
      f = found >= 0 ? (found + 1) / H : 1;
    } catch (e) {
      f = 1;
    }
    footCache[key] = f;
    return f;
  }

  const logic = { portraitSpread, portraitFill, portraitFiles, formFor, measureFoot };

  // ----- 화면 -----
  let stageEl = null, skyEl = null, floorEl = null, castEl = null;
  const nodes = new Map();      // id -> { id, wrap, img, cands, idx, key }
  const ratioOf = {};           // id -> 가로/세로 비율 (그림을 읽은 뒤 채운다)
  const bgDims = {};            // 기기 -> 배경 그림 크기 (읽은 뒤 채운다)
  let visibleIds = [];
  let speakerNow = null;        // 지금 발언자 (발언자는 맨 앞에 나온다)
  let lastSpeaker = null;
  let bgKey = '';
  let last = null;              // 마지막 render 인자 (창 크기가 바뀔 때 다시 쓴다)

  function els() {
    if (!stageEl) {
      stageEl = UI.$('chatStage');
      skyEl = UI.$('chatSky');
      floorEl = UI.$('chatFloor');
      castEl = UI.$('chatCast');
    }
    return !!stageEl;
  }

  function device() {
    return window.matchMedia && window.matchMedia('(min-width: 700px)').matches ? 'desktop' : 'mobile';
  }

  // 배경 층 (하늘, 바닥). 방문한 장소가 없으면 배경 없음.
  function setBg(placeId, slot) {
    const dev = device();
    const key = [placeId || '', slot || '', dev].join('|');
    if (key === bgKey) return;
    bgKey = key;
    skyEl.innerHTML = '';
    floorEl.innerHTML = '';
    stageEl.classList.toggle('no-bg', !placeId);
    const place = placeId ? P.byId(placeId) : null;
    if (!place) return;
    addLayer(skyEl, plogic.bgFor(place, slot, 'sky', dev), img => {
      bgDims[dev] = { w: img.naturalWidth, h: img.naturalHeight };
      layoutAll();
    });
    addLayer(floorEl, plogic.bgFor(place, slot, 'floor', dev), null);
  }

  function addLayer(box, src, onLoad) {
    const img = document.createElement('img');
    img.alt = '';
    img.onload = () => { if (onLoad) onLoad(img); };
    img.onerror = () => img.remove();
    img.src = src;
    box.appendChild(img);
  }

  function makeNode(c) {
    const wrap = document.createElement('div');
    wrap.className = 'cast-node';
    const img = document.createElement('img');
    img.alt = c.name;
    const bar = document.createElement('div');
    bar.className = 'cast-bar';
    const fill = document.createElement('div');
    fill.className = 'cast-bar-fill';
    fill.style.background = c.color;
    bar.appendChild(fill);
    bar.title = c.name;
    const val = document.createElement('div');
    val.className = 'cast-bar-val';
    val.textContent = '0';
    wrap.appendChild(img);
    const n = { id: c.id, wrap, img, bar, fill, val, cands: [], idx: 0, key: '', hideT: null, foot: 1 };
    img.onload = () => {
      if (img.naturalHeight) ratioOf[c.id] = img.naturalWidth / img.naturalHeight;
      n.foot = logic.measureFoot(img);
      layoutAll();
    };
    img.onerror = () => {
      n.idx++;
      if (n.idx < n.cands.length) img.src = n.cands[n.idx];
      else img.hidden = true;
    };
    return n;
  }

  // 그림 후보를 바꾼다 (같은 후보면 아무 일도 하지 않는다)
  function setImg(n, list) {
    const key = list.join('|');
    if (n.key === key) return;
    n.key = key;
    n.cands = list;
    n.idx = 0;
    n.img.hidden = false;
    n.img.src = list[0];
  }

  // 호감도 바를 잠깐 보여 준다 (같은 캐릭터가 또 바뀌면 시간을 새로 센다)
  function flashBar(n) {
    n.bar.classList.add('show');
    n.val.classList.add('show');
    clearTimeout(n.hideT);
    n.hideT = setTimeout(() => { n.bar.classList.remove('show'); n.val.classList.remove('show'); }, CC.barMs);
  }

  // 호감도 변화 숫자 (잠깐 뜬다)
  function makeFloat(delta) {
    const up = delta > 0;
    const el = document.createElement('div');
    el.className = 'cast-float ' + (up ? 'up' : 'down');
    el.textContent = `호감도 ${up ? '+' : '-'}${Math.abs(delta)}`;
    setTimeout(() => el.remove(), 1800);
    return el;
  }

  // 변화 숫자를 호감도 바 오른쪽에 붙인다 (모바일은 아래로 내린다). 바 위치가 정해진 뒤에 부른다.
  function placeFloat(n, el) {
    if (!castEl) return;
    const mobile = device() === 'mobile';
    const F = CC.float;
    const x = parseFloat(n.bar.style.left) + 10 + F.dx;
    const y = parseFloat(n.bar.style.top) + parseFloat(n.bar.style.height) / 2 + (mobile ? F.dyMobile : 0);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    castEl.appendChild(el);
  }

  // 칸에 맞춰 바닥선과 배치를 다시 계산한다
  function layoutAll() {
    if (!els()) return;
    const W = stageEl.clientWidth, H = stageEl.clientHeight;
    if (!W || !H || !visibleIds.length) return;
    const dev = device();
    const dim = bgDims[dev] || PL.bgSizeFallback[dev];
    // 초상화는 배경 그림의 맨 아래 밑면에 선다 (바닥 경계선이 아니라 그림의 아래 끝)
    let bottom = plogic.floorBottomPx(W, H, dim.w, dim.h, CC.anchorLine);
    if (!(bottom >= 0)) bottom = H * (1 - CC.anchorLine);   // 그림 크기를 알 수 없을 때의 임시 값
    const floorY = H - bottom;
    const ratios = visibleIds.map(id => ratioOf[id] || 0.5);
    const mobile = dev === 'mobile';
    // 데스크톱: 칸 폭 제한 안에서 겹친다. 모바일: 칸 높이에 꽉 채우고, 발밑은 칸 맨 아래에 둔다.
    const lay = mobile
      ? logic.portraitFill(W, H, ratios, CC.mobile)
      : logic.portraitSpread(W, floorY, ratios, Object.assign({}, CC, CC.desktop));
    const base = mobile ? 0 : bottom;
    const barTopPx = H * CC.barTop, barHPx = H * CC.barHeight;
    visibleIds.forEach((id, i) => {
      const n = nodes.get(id);
      if (!n) return;
      n.wrap.style.width = lay.widths[i] + 'px';
      n.wrap.style.height = lay.h + 'px';
      n.wrap.style.left = lay.lefts[i] + 'px';
      // 발언자는 맨 앞, 나머지는 참여 순서대로 쌓는다
      n.wrap.style.zIndex = id === speakerNow ? 10 : 1 + i;
      // 확대·축소의 기준점은 실제 발 위치 (그림 아래 여백이 있어도 발은 바닥선에 머문다)
      n.wrap.style.transformOrigin = `50% ${n.foot * 100}%`;
      // 그림 아래 투명 여백만큼 내려서, 실제로 보이는 발이 바닥선에 닿게 한다
      n.wrap.style.bottom = (base - (1 - n.foot) * lay.h) + 'px';
      // 호감도 바: 캐릭터 왼쪽 가장자리, 모든 바가 같은 높이 (모바일은 칸 왼쪽에 고정)
      n.bar.style.top = barTopPx + 'px';
      n.bar.style.height = barHPx + 'px';
      const barLeft = mobile ? 8 : lay.lefts[i];
      n.bar.style.left = barLeft + 'px';
      // 수치 라벨: 바 바로 아래, 바 가운데 정렬
      n.val.style.left = (barLeft + 5 - 20) + 'px';
      n.val.style.top = (barTopPx + barHPx + 6) + 'px';
    });
  }

  // 참여자 표시. o = { chars:[{id,name,color,textColor}], speakerId, emotionOf(id), affectionOf(id), placeId, slot, floatFor }
  function render(o) {
    if (!els()) return;
    last = o;
    setBg(o.placeId, o.slot);
    const mobile = device() === 'mobile';
    const speaker = o.speakerId;
    const byId = new Map(o.chars.map(c => [c.id, c]));
    // 모바일은 발언자 한 명만, PC는 참여자 전원
    let ids = mobile ? o.chars.filter(c => c.id === speaker).map(c => c.id) : o.chars.map(c => c.id);
    if (!ids.length) ids = o.chars.slice(0, 1).map(c => c.id);

    [...nodes.keys()].filter(id => !ids.includes(id)).forEach(id => {
      nodes.get(id).wrap.remove();
      nodes.get(id).bar.remove();
      nodes.get(id).val.remove();
      nodes.delete(id);
    });
    const form = logic.formFor(o.placeId);
    ids.forEach(id => {
      let n = nodes.get(id);
      if (!n) { n = makeNode(byId.get(id)); nodes.set(id, n); }
      // 이미 붙어 있는 초상화는 옮기지 않는다 (옮기면 애니메이션이 처음부터 다시 돌아간다)
      if (n.wrap.parentNode !== castEl) castEl.appendChild(n.wrap);
      if (n.bar.parentNode !== castEl) castEl.appendChild(n.bar);
      if (n.val.parentNode !== castEl) castEl.appendChild(n.val);
      setImg(n, logic.portraitFiles(id, o.emotionOf(id), id === 'd' ? form : null, byId.get(id).portrait || null));
      // 발언자는 원래 크기로 커지고, 나머지는 작아진다 (CSS 전환으로 자연스럽게)
      n.wrap.classList.toggle('dim', !mobile && id !== speaker);
    });
    visibleIds = ids;
    speakerNow = speaker;

    // 호감도 바: 평소에는 숨어 있다 (변화가 있을 때만 나타남). 채움 높이는 호감도
    ids.forEach(id => {
      const n = nodes.get(id);
      const aff = Math.max(0, Math.min(100, Number(o.affectionOf ? o.affectionOf(id) : 0) || 0));
      n.fill.style.height = aff + '%';
      n.val.textContent = String(aff);
      n.bar.title = `${byId.get(id).name} 호감도 ${aff}`;
    });
    // 호감도가 바뀐 캐릭터의 바를 잠깐 보여 준다
    if (o.floatFor && nodes.has(o.floatFor.id)) flashBar(nodes.get(o.floatFor.id));

    lastSpeaker = speaker;

    layoutAll();
    if (o.floatFor && nodes.has(o.floatFor.id)) placeFloat(nodes.get(o.floatFor.id), makeFloat(o.floatFor.delta));
  }

  // 대화 시작: 발언자 전환 기록을 비운다 (처음 나오는 발언자는 뛰지 않는다)
  function reset() {
    lastSpeaker = null;
    bgKey = '';
  }

  function init() {
    if (!els()) return;
    // 칸 크기가 바뀌거나 화면이 나타날 때마다 바닥선과 배치를 다시 맞춘다
    if (window.ResizeObserver) new ResizeObserver(() => layoutAll()).observe(stageEl);
    stageEl.style.setProperty('--dim-scale', CC.dimScale);
    stageEl.style.setProperty('--dim-bright', CC.dimBrightness);
    window.addEventListener('resize', () => {
      if (!last) return;
      setBg(last.placeId, last.slot);
      layoutAll();
    });
    if (window.matchMedia) {
      const mq = window.matchMedia('(min-width: 700px)');
      const again = () => { if (last) { setBg(last.placeId, last.slot); layoutAll(); } };
      if (mq.addEventListener) mq.addEventListener('change', again);
      else if (mq.addListener) mq.addListener(again);
    }
  }

  G.Cast = { logic, render, reset, init, layoutAll };
})(window.Game);
