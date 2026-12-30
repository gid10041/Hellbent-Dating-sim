/* 장소 데이터와 출현 판정 (3단계). 화면 없이 순수 로직으로만 동작한다.
   장소는 항상 열려 있다. 예외는 입장 조건이 있는 장소(gate)뿐이다.
   출현 명단(presence)은 시간대(낮/밤)마다 따로 둔다. 명단이 비어 있으면 그 시간대에는 아무도 없다.
   presence 항목: { id, requires? }
     id: 캐릭터 id (a 미윤, b 레이시, c 듀크, d 파시아, tertius 테르티우스)
     (기획서의 '가끔'은 무시하고 일반 확률로 뽑는다)
     requires: 'tertius' 이면 해금된 뒤에만 후보가 된다
   lore: AI에게만 전달되는 배경 설정 (플레이어에게 보이지 않는다)
   actions: 할 수 있는 행동 종류 (행동 기능은 이후 단계에서 붙인다). 비어 있으면 행동 불가. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;

  const PLACES = [
    { id: 'big_house', name: '큰 저택', region: '천악계', pos: { x: 78.1, y: 23.0 },
      desc: '듀크와 레이시가 살고 있는 저택이다.',
      presence: {
        '낮': [{ id: 'c' }, { id: 'b' }, { id: 'a' }],
        '밤': [{ id: 'c' }, { id: 'b' }, { id: 'a' }, { id: 'd' }]
      },
      lore: '듀크와 레이시가 살고 있고 가끔 파시아가 찾아와서 같이 어울린다. 듀크의 동생인 루이스도 가끔 볼 수 있다. 루이스는 조연 캐릭터로 큰 초상화만 있고 sd는 없다.',
      actions: ['clean'], objects: [{ id: 'brother',  label: '듀크 동생', action: 'clean', x: 62, y: 52, w: 18, h: 36 }] },

    { id: 'clothes_shop', name: '옷 가게', region: '천악계', pos: { x: 60.2, y: 64.3 },
      desc: '천악계의 유명한 옷가게이다.',
      presence: {
        '낮': [{ id: 'b' }, { id: 'a' }],
        '밤': [{ id: 'b' }, { id: 'a' }]
      },
      lore: '레이시의 단골 가게이다. 가끔 레이시가 미윤을 데리고 온다.',
      actions: ['trade'], objects: [{ id: 'hanger',   label: '옷걸이',    action: 'trade', x: 18, y: 38, w: 16, h: 30 }] },

    { id: 'concert_hall', name: '콘서트홀', region: '천악계', pos: { x: 92.2, y: 53.8 },
      desc: '연주회가 자주 열린다.',
      presence: {
        '낮': [{ id: 'c' }, { id: 'b' }],
        '밤': [{ id: 'c' }, { id: 'b' }, { id: 'd' }]
      },
      lore: '듀크가 여기서 자주 연주회를 한다. 그걸 레이시와 파시아가 보러 오는 편이다.',
      actions: [] },

    { id: 'practice_room', name: '연습실', region: '천악계', pos: { x: 46.9, y: 24.8 },
      desc: '저택에서 조금 떨어져 있는 개인 연습실이다. 가끔 연주 소리가 들려온다.',
      presence: {
        '낮': [{ id: 'c' }],
        '밤': [{ id: 'c' }]
      },
      lore: '듀크가 혼자 연습하고 있을 때가 잦다.',
      actions: [] },

    { id: 'small_lake', name: '작은 호수', region: '천악계', pos: { x: 11.1, y: 38.8 },
      desc: '사람이 많이 다니지 않는 호수다. 풀벌레 소리가 작게 들린다.',
      presence: {
        '낮': [{ id: 'a' }],
        '밤': [{ id: 'a' }]
      },
      lore: '미윤이 자주 이곳에서 멍때린다.',
      actions: ['fish'], objects: [{ id: 'lakeside', label: '호숫가',    action: 'fish',  x: 42, y: 62, w: 26, h: 24 }] },

    { id: 'library', name: '도서관', region: '천악계', pos: { x: 35.9, y: 87.0 },
      desc: '책이 가득한 도서관이다.',
      presence: {
        '낮': [{ id: 'c' }, { id: 'a' }],
        '밤': [{ id: 'c' }, { id: 'a' }]
      },
      lore: '듀크는 문학 책을 주로 읽으며 약점을 극복하려 노력한다. 미윤은 독서를 즐겨 하는 편은 아니지만 그림책은 가끔 본다.',
      actions: ['read'], objects: [{ id: 'shelf',    label: '책장',      action: 'read',  x: 4,  y: 18, w: 24, h: 56 }] },

    { id: 'bar', name: '바', region: '천악계', pos: { x: 90.8, y: 94.2 },
      desc: '분위기 좋은 칵테일 바이다. 다른 종류의 술도 취급한다.',
      presence: {
        '낮': [{ id: 'b' }],
        '밤': [{ id: 'b' }, { id: 'd' }]
      },
      lore: '레이시가 술에 취한 상태로 있는 경우도 다소 있다.',
      actions: ['trade'], objects: [{ id: 'waiter',   label: '웨이터',    action: 'trade', x: 70, y: 44, w: 14, h: 40 }], sellable: false },

    { id: 'dark_forest', name: '어두운 숲길', region: '림보', pos: { x: 57.5, y: 69.0 },
      desc: '걷고 있으면 정신이 흐릿해지는 듯한 느낌을 주는 숲길이다.',
      presence: {
        '낮': [{ id: 'd' }, { id: 'a' }],
        '밤': [{ id: 'd' }, { id: 'a' }]
      },
      lore: '파시아와 미윤이 림보에서 자주 만나는 곳이다.',
      actions: ['gather'], objects: [{ id: 'flowerbed',label: '꽃밭',      action: 'gather',x: 34, y: 66, w: 30, h: 20 }] },

    { id: 'shabby_house', name: '허름한 집', region: '천상계', pos: { x: 86.2, y: 75.8 },
      desc: '낡고 허름한 집이다. 아무도 살고 있는 것 같지 않다.',
      presence: {
        '낮': [{ id: 'd' }],
        '밤': []
      },
      lore: '피겔 가의 대리인 업무로 봉사 업무를 하러 파시아가 온다. 폭발 능력을 사용해 이 집 주변을 깨끗하게 정리하고 길을 트는 작업을 한다.',
      actions: [] },

    { id: 'fiegel', name: '피겔 가', region: '천상계', pos: { x: 36.4, y: 20.8 },
      desc: '고풍스럽고 큰 저택이다.',
      gate: { id: 'd', min: 50 },   // 파시아의 호감도가 50 이상이어야 들어갈 수 있다
      cleanGate: true,              // 듀크집 청소 완료 3번 이상이어야 들어갈 수 있다 (26.8)
      presence: {
        '낮': [{ id: 'd' }, { id: 'tertius', requires: 'tertius' }],
        '밤': [{ id: 'tertius', requires: 'tertius' }]
      },
      lore: '파시아와 그의 형제가 사는 집이다. 피겔 가엔 프리뭄 피겔, 세콘도 피겔, 테르티우스 피겔, 그리고 부모님이 있다. 프리뭄과 세콘도는 조연 캐릭터로 큰 초상화만 있다.',
      actions: ['clean'], objects: [{ id: 'primum',   label: '프리뭄',    action: 'clean', x: 48, y: 48, w: 16, h: 36 }] },

    { id: 'market', name: '상점가', region: '천상계', pos: { x: 60.2, y: 63.0 },
      desc: '천사들로 북적북적하다. 희귀한 걸 살 수 있을지도.',
      presence: {
        '낮': [{ id: 'd' }, { id: 'tertius', requires: 'tertius' }],
        '밤': [{ id: 'tertius', requires: 'tertius' }]
      },
      lore: '파시아가 자주 피겔 가의 대리인으로서 대외활동으로 방문하는 곳이다. 조건을 만족하면 테르티우스가 등장하며, 둘이 같이 있을 땐 테르티우스가 파시아의 보디가드를 해 준다.',
      actions: ['trade'], objects: [{ id: 'merchant', label: '상인',      action: 'trade', x: 44, y: 40, w: 15, h: 40 }] },

    { id: 'alley', name: '골목길', region: '천상계', pos: { x: 27.6, y: 88.5 },
      desc: '사람이 자주 다니지 않는 으슥한 골목길이다.',
      presence: {
        '낮': [{ id: 'tertius', requires: 'tertius' }],
        '밤': [{ id: 'tertius', requires: 'tertius' }]
      },
      lore: '테르티우스가 자주 싸움을 벌이는 곳이다.',
      actions: [] }
  ];

  function byId(id) { return PLACES.find(p => p.id === id) || null; }

  // 입장 조건 확인 (gate가 없으면 항상 열려 있다). 둘 다 맞아야 한다.
  function gateReason(place, state) {
    if (place.gate) {
      const v = state.affection[place.gate.id];
      if (!(typeof v === 'number' && v >= place.gate.min)) {
        const ch = G.CONFIG.characters.find(c => c.id === place.gate.id);
        return (ch ? ch.name : place.gate.id) + ' 호감도 ' + place.gate.min + ' 이상이어야 들어갈 수 있습니다.';
      }
    }
    if (place.cleanGate && G.CleanFlow) {
      const need = G.CONFIG.minigames.clean.gate.brotherClears;
      const st = G.CleanFlow.normalizeStats(state.cleanStats);
      if (st.brotherDone < need) return '듀크집에서 청소를 ' + need + '번 이상 해야 들어갈 수 있습니다.';
    }
    return null;
  }
  function isOpen(place, state) { return gateReason(place, state) === null; }

  // 파시아 모습: 장소의 위치로 정한다. 다른 캐릭터는 모습이 하나뿐이므로 null.
  function formOf(charId, region) {
    return charId === 'd' ? (C.fasciaForm[region] || null) : null;
  }

  // 시간대 명단 + 파시아 바쁜 날 규칙
  //  바쁜 날에는 파시아가 천상계 장소에만 나오고, 낮에 있던 파시아 항목을 밤에도 쓴다.
  //  천상계가 아닌 장소에서는 파시아를 뺀다.
  function candidatesOf(place, slot, day) {
    const list = (place.presence[slot] || []).slice();
    const busy = C.fasciaBusy;
    if (day < busy.from || day > busy.to) return list;
    if (place.region !== '천상계') return list.filter(e => e.id !== 'd');
    const fascia = (place.presence['낮'] || []).filter(e => e.id === 'd');
    return list.filter(e => e.id !== 'd').concat(fascia);
  }

  // 후보 수 n에 맞는 인원 확률표에서, 난수(0 이상 1 미만)로 나온 인원 수를 정한다
  function pickCount(n, r) {
    if (n <= 0) return 0;
    const table = C.presence.table[Math.min(n, C.presence.maxPresent)];
    let acc = 0;
    for (let k = 0; k < table.length; k++) {
      acc += table[k];
      if (r < acc) return k;
    }
    return table.length - 1;
  }

  // 후보 중 k명을 같은 확률로 뽑는다 (한 번 뽑은 캐릭터는 다시 뽑지 않는다)
  function pickMembers(list, k, rng) {
    const pool = list.slice();
    const out = [];
    for (let i = 0; i < k && pool.length; i++) {
      const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  }

  // 한 장소, 한 시간대의 출현 판정.
  //  state: { day, affection, unlocks }, rng: 0 이상 1 미만 난수 함수 (테스트에서 고정한다)
  //  반환: { placeId, slot, open, members: [{ id, form }] }
  function roll(placeId, slot, state, rng) {
    const place = byId(placeId);
    if (!place) throw new Error('알 수 없는 장소: ' + placeId);
    const random = rng || Math.random;
    if (!isOpen(place, state)) return { placeId, slot, open: false, members: [] };
    const eligible = candidatesOf(place, slot, state.day)
      .filter(e => !e.requires || (state.unlocks && state.unlocks[e.requires]));
    const k = pickCount(eligible.length, random());
    const picked = pickMembers(eligible, k, random);
    return {
      placeId, slot, open: true,
      members: picked.map(e => ({ id: e.id, form: formOf(e.id, place.region) }))
    };
  }

  G.Places = { all: () => PLACES, byId, isOpen, gateReason, candidatesOf, pickCount, roll, formOf };
})(window.Game);
