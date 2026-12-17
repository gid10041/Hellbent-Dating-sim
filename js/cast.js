/* 대화 화면 초상화 (6단계). 참여자를 바닥선에 맞춰 한 줄로 세운다. PC는 전원, 모바일은 발언자만.
   정렬 계산(portraitLayout, portraitFiles, formFor)은 화면 없이 테스트할 수 있게 G.Cast.logic에 둔다.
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

  // 가로세로 비율대로 캐릭터를 배치한다.
  //  boxW: 칸 폭, floorY: 칸 위에서 바닥선까지 높이, ratios: 캐릭터별 가로/세로 비율
  //  반환: 공통 높이 h, 캐릭터별 폭 widths, 왼쪽 위치 lefts, 줄인 비율 scale (1이면 그대로)
  function portraitLayout(boxW, floorY, ratios, cfg) {
    const n = ratios.length;
    if (!n) return { h: 0, widths: [], lefts: [], scale: 1 };
    let h = floorY * cfg.heightRatio;
    let widths = ratios.map(r => h * r);
    let gap = cfg.gap;
    let total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1);
    const limit = boxW * cfg.fill;
    let scale = 1;
    if (total > limit) {
      scale = limit / total;          // 전부 같은 비율로 줄인다
      h *= scale;
      widths = widths.map(w => w * scale);
      gap *= scale;
      total = limit;
    }
    let x = (boxW - total) / 2;       // 가운데 정렬
    const lefts = widths.map((w, i) => {
      const left = x;
      x += w + (i < n - 1 ? gap : 0);
      return left;
    });
    return { h, widths, lefts, scale };
  }

  // 초상화 파일 후보 (앞에서부터 시도). 파시아는 지역별 모습 파일을 먼저 본다.
  function portraitFiles(id, emotion, form) {
    const dir = C.images.portraitDir;
    const e = emotion || 'neutral';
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

  // 데스크톱: 그림 비율은 그대로 두고, 전체 폭(span)을 고정한다. 넓은 그림은 서로 겹친다.
  //  첫 캐릭터는 span의 왼쪽 끝, 마지막은 오른쪽 끝, 가운데는 그 사이에 고르게 놓는다.
  function portraitSpread(boxW, floorY, ratios, cfg) {
    const n = ratios.length;
    if (!n) return { h: 0, widths: [], lefts: [], scale: 1 };
    const h = floorY * cfg.heightRatio;
    const widths = ratios.map(r => h * r);
    const span = boxW * cfg.span;
    const start = (boxW - span) / 2;
    const lefts = widths.map((w, i) => {
      if (n === 1) return start + (span - w) / 2;
      return start + (span - widths[n - 1]) * i / (n - 1);
    });
    return { h, widths, lefts, scale: 1 };
  }

  // 호감도 바가 붙는 쪽: 앞에서부터 ceil(n/2)명은 왼쪽, 나머지는 오른쪽 (1명이면 왼쪽)
  function barSide(i, n) {
    if (n < 2) return 'left';
    return i < Math.ceil(n / 2) ? 'left' : 'right';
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

  const logic = { portraitLayout, portraitSpread, portraitFiles, formFor, barSide, measureFoot };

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
    const tag = document.createElement('span');
    tag.className = 'cast-tag';
    tag.textContent = c.name;
    tag.style.background = c.color;
    tag.style.color = c.textColor;
    const bar = document.createElement('div');
    bar.className = 'cast-bar';
    const fill = document.createElement('div');
    fill.className = 'cast-bar-fill';
    fill.style.background = c.color;
    bar.appendChild(fill);
    bar.title = c.name;
    wrap.append(img, tag, bar);
    // 뿅이 끝나면 클래스를 떼어, 나중에 다른 애니메이션과 섞이지 않게 한다
    wrap.addEventListener('animationend', e => {
      if (e.animationName === 'castPop') wrap.classList.remove('pop');
    });
    const n = { id: c.id, wrap, img, bar, fill, cands: [], idx: 0, key: '', hideT: null, foot: 1 };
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

  // 뿅 튀어오르기 (발언자에게만). 애니메이션을 처음부터 다시 돌린다.
  function pop(n) {
    n.wrap.classList.remove('pop');
    void n.wrap.offsetWidth;
    n.wrap.classList.add('pop');
  }

  // 발언권이 넘어와 작은 상태에서 커지고, 커지기가 끝나면 뿅
  function growThenPop(n) {
    n.wrap.classList.remove('dim');
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      n.wrap.removeEventListener('transitionend', onEnd);
      pop(n);
    };
    const onEnd = e => { if (e.target === n.wrap && e.propertyName === 'transform') go(); };
    n.wrap.addEventListener('transitionend', onEnd);
    setTimeout(go, 700);   // 안전장치: 전환이 일어나지 않을 때도 뿅은 나온다
  }

  // 호감도 바를 잠깐 보여 준다 (같은 캐릭터가 또 바뀌면 시간을 새로 센다)
  function flashBar(n) {
    n.wrap.classList.add('show');
    clearTimeout(n.hideT);
    n.hideT = setTimeout(() => n.wrap.classList.remove('show'), CC.barMs);
  }

  // 호감도 변화 숫자 (잠깐 뜬다)
  function makeFloat(delta) {
    const up = delta > 0;
    const el = document.createElement('div');
    el.className = 'cast-float ' + (up ? 'up' : 'down');
    el.textContent = `호감도 ${up ? '상승 +' : '하락 '}${delta}`;
    setTimeout(() => el.remove(), 1800);
    return el;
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
    // 데스크톱: 높이 80%, 전체 폭 64%를 유지하며 겹친다. 모바일은 기본값 (칸 안에 맞춘다).
    const lay = dev === 'desktop'
      ? logic.portraitSpread(W, floorY, ratios, Object.assign({}, CC, CC.desktop))
      : logic.portraitLayout(W, floorY, ratios, CC);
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
      n.wrap.style.bottom = (bottom - (1 - n.foot) * lay.h) + 'px';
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
      nodes.delete(id);
    });
    const form = logic.formFor(o.placeId);
    ids.forEach(id => {
      let n = nodes.get(id);
      if (!n) { n = makeNode(byId.get(id)); nodes.set(id, n); }
      // 이미 붙어 있는 초상화는 옮기지 않는다 (옮기면 애니메이션이 처음부터 다시 돌아간다)
      if (n.wrap.parentNode !== castEl) castEl.appendChild(n.wrap);
      setImg(n, logic.portraitFiles(id, o.emotionOf(id), id === 'd' ? form : null));
      const dimNow = !mobile && id !== speaker;
      if (!dimNow && n.wrap.classList.contains('dim')) {
        growThenPop(n);                    // 발언권을 얻었다: 커진 뒤 뿅
      } else {
        n.wrap.classList.toggle('dim', dimNow);
      }
    });
    visibleIds = ids;
    speakerNow = speaker;

    // 호감도 바: 캐릭터 옆에 붙고, 평소에는 숨어 있다 (변화가 있을 때만 나타남)
    ids.forEach((id, i) => {
      const n = nodes.get(id);
      const side = logic.barSide(i, ids.length);
      n.wrap.classList.toggle('bar-left', side === 'left');
      n.wrap.classList.toggle('bar-right', side === 'right');
      const aff = Math.max(0, Math.min(100, Number(o.affectionOf ? o.affectionOf(id) : 0) || 0));
      n.fill.style.height = aff + '%';
      n.bar.title = `${byId.get(id).name} 호감도 ${aff}`;
    });
    // 호감도가 바뀐 캐릭터의 바를 잠깐 보여 준다
    if (o.floatFor && nodes.has(o.floatFor.id)) flashBar(nodes.get(o.floatFor.id));

    lastSpeaker = speaker;

    if (o.floatFor && nodes.has(o.floatFor.id)) nodes.get(o.floatFor.id).wrap.appendChild(makeFloat(o.floatFor.delta));
    layoutAll();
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
    stageEl.style.setProperty('--pop-ms', PL.popMs + 'ms');
    stageEl.style.setProperty('--pop-px', PL.popPx + 'px');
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
