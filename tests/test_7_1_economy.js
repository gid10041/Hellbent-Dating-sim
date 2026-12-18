// 7-1 돈·아이템 기반: 설정값, 기본 조작, 세이브 보정, 돈 표시 위치, 모바일 크기.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

// 화면 요소를 흉내 낸 가짜 document (돈 표시 칸 두 개)
const els = { homeMoney: { textContent: '' }, placeMoney: { textContent: '' } };
const store = {};
const ctx = {
  window: {}, console,
  document: { getElementById: id => els[id] || null },
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  }
};
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'economy.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}
const G = ctx.window.Game, C = G.CONFIG, S = G.State, E = G.Economy;

// 테스트마다 깨끗한 상태로 시작
const fresh = () => { S.set(S.createState()); };

// ----- 1) 설정값 -----
check('config: 시작 돈은 0', C.economy.startMoney === 0);
check('config: 구매 배율은 1.5', C.economy.buyMultiplier === 1.5);
const ids = C.items.map(i => i.id).sort().join(',');
check('config: 아이템 6종 (4.1 목록)', ids === ['fish', 'flower', 'four_leaf_grass', 'grass', 'rare_fish', 'silver_grass'].sort().join(','));
const sellOf = { grass: 10, silver_grass: 20, four_leaf_grass: 40, flower: 15, fish: 25, rare_fish: 60 };
check('config: 판매가가 설계 표와 같다', C.items.every(i => sellOf[i.id] === i.sell));
check('config: 효과는 모두 비어 있다 (효과 아이템은 나중에)', C.items.every(i => i.effect === null));
check('config: 상점 목록은 아이템 6종', C.shop.stock.length === 6 && C.shop.stock.every(id => sellOf[id] != null));

// ----- 2) 가격 -----
const buyOf = { grass: 15, silver_grass: 30, four_leaf_grass: 60, flower: 22, fish: 37, rare_fish: 90 };
check('price: 구매가 = floor(판매가 × 1.5) (4.1 표와 같다)', Object.keys(buyOf).every(id => E.buyPrice(id) === buyOf[id]));
check('price: 판매가 조회', E.sellPrice('grass') === 10 && E.sellPrice('nope') === null);
check('price: 없는 아이템 구매가는 null', E.buyPrice('nope') === null);

// ----- 3) 초기 상태 -----
fresh();
check('state: 새 게임 돈 0, 아이템 비어 있음', S.get().money === 0 && Object.keys(S.get().items).length === 0);

// ----- 4) 돈 조작 -----
fresh();
check('money: 돈이 없으면 쓸 수 없다', E.spendMoney(1) === false && E.money() === 0);
check('money: 더하기', E.addMoney(50) === true && E.money() === 50);
check('money: 모자란 만큼 쓰면 실패하고 돈은 그대로', E.spendMoney(51) === false && E.money() === 50);
check('money: 쓰기 성공', E.spendMoney(30) === true && E.money() === 20);
check('money: 음수는 거부', E.addMoney(-5) === false && E.spendMoney(-5) === false && E.money() === 20);
check('money: 소수는 거부', E.addMoney(1.5) === false && E.money() === 20);

// ----- 5) 아이템 조작 -----
fresh();
check('item: 정의에 없는 아이템은 추가 거부', E.addItem('nope') === false && E.count('nope') === 0);
check('item: 추가', E.addItem('grass', 2) === true && E.count('grass') === 2);
check('item: 기본 1개 추가', E.addItem('fish') === true && E.count('fish') === 1);
check('item: 0개 추가는 거부', E.addItem('grass', 0) === false);
check('item: 모자라게 빼면 실패하고 수량 그대로', E.removeItem('grass', 3) === false && E.count('grass') === 2);
check('item: 빼기 성공', E.removeItem('grass', 1) === true && E.count('grass') === 1);
check('item: 전부 빼면 목록에서 지운다', E.removeItem('grass', 1) === true && !('grass' in S.get().items));

// ----- 6) 상태 변경은 State.update 로만 (구독자가 호출된다) -----
fresh();
let calls = 0;
S.subscribe(() => { calls++; });
E.addMoney(10); E.addItem('flower');
check('update: 변경마다 구독자가 호출된다', calls === 2);
check('update: 실패한 조작은 구독자를 부르지 않는다', (() => {
  const before = calls;
  E.spendMoney(999999); E.removeItem('rare_fish');
  return calls === before;
})());

// ----- 7) 세이브 보정 (같은 버전 5, 기본값 채우기) -----
const oldSave = S.createState();
delete oldSave.money; delete oldSave.items;
const fixed = S.normalize(oldSave);
check('normalize: 돈이 없던 세이브는 0', fixed.money === 0);
check('normalize: 아이템이 없던 세이브는 빈 객체', fixed.items && Object.keys(fixed.items).length === 0);
check('normalize: 보정 후에도 구조 검사를 통과한다', S.isValid(fixed));

const bad = S.normalize(Object.assign(S.createState(), { money: -4, items: { grass: 3, ghost: 9, fish: 0, flower: -1, rare_fish: 1.5 } }));
check('normalize: 음수 돈은 0', bad.money === 0);
check('normalize: 정의에 없는 id와 0 이하·소수 수량은 버린다', bad.items.grass === 3 && bad.items.ghost === undefined && bad.items.fish === undefined && bad.items.flower === undefined && bad.items.rare_fish === undefined);

const arr = S.normalize(Object.assign(S.createState(), { items: [1, 2] }));
check('normalize: 배열 아이템은 빈 객체로', !Array.isArray(arr.items) && Object.keys(arr.items).length === 0);

const kept = S.normalize(Object.assign(S.createState(), { money: 777 }));
check('normalize: 정상 돈은 그대로 둔다', kept.money === 777);

// 저장소에서 읽을 때도 보정된다 (7-1 이전 세이브)
const legacy = S.createState(); delete legacy.money; delete legacy.items;
store['mi-game-save-v1'] = JSON.stringify(legacy);
vm.runInContext(fs.readFileSync('js/storage.js', 'utf8'), ctx);
const loaded = G.Storage.load();
check('storage: 이전 세이브를 읽으면 돈 0, 아이템 빈 객체로 채운다', loaded && loaded.money === 0 && Object.keys(loaded.items).length === 0);
delete store['mi-game-save-v1'];

// ----- 8) 돈 표시 -----
fresh();
E.addMoney(12345);
check('hud: 맵 칸에 돈이 표시된다 (천 단위 쉼표)', els.homeMoney.textContent === '돈 12,345');
check('hud: 장소 칸에도 같은 돈이 표시된다', els.placeMoney.textContent === '돈 12,345');
E.spendMoney(345);
check('hud: 돈이 바뀌면 바로 갱신된다', els.homeMoney.textContent === '돈 12,000');

// ----- 9) 화면 배치 (index.html) -----
const html = fs.readFileSync('index.html', 'utf8');
const pos = s => html.indexOf(s);
const homeAt = pos('id="screen-home"'), placeAt = pos('id="screen-place"'), chatAt = pos('id="screen-chat"');
const hmAt = pos('id="homeMoney"'), pmAt = pos('id="placeMoney"');
check('html: 홈 돈 칸은 홈 화면 안에 있다', hmAt > homeAt && hmAt < placeAt);
check('html: 장소 돈 칸은 장소 화면 안에 있다', pmAt > placeAt && pmAt < chatAt);
check('html: 대화 화면에는 돈 칸이 없다', html.slice(chatAt).indexOf('money-hud') === -1);
check('html: 돈 칸은 헤더 안, 오른쪽 아이콘보다 앞 (왼쪽 끝)', (() => {
  const headAt = html.indexOf('home-head', homeAt);
  const actAt = html.indexOf('head-actions', headAt);
  return headAt > 0 && hmAt > headAt && hmAt < actAt;
})());
check('html: economy.js가 storage.js 뒤에 로드된다', pos('js/economy.js') > pos('js/storage.js') && pos('js/economy.js') > 0);

// ----- 10) 스타일 (왼쪽 배치, 모바일 버튼 축소) -----
const css = fs.readFileSync('css/screens.css', 'utf8');
check('css: 헤더는 양 끝 정렬 (돈 왼쪽, 버튼 오른쪽)', /\.home-head \{[^}]*justify-content:\s*space-between/.test(css.replace(/\s+/g, ' ')) || css.includes('justify-content: space-between'));
check('css: 돈 표시 스타일이 있다', css.includes('.money-hud'));
const mobile = css.slice(css.indexOf('@media (max-width: 699px)'));
check('css: 모바일에서 헤더 아이콘 버튼이 38px로 줄어든다', mobile.includes('.home-head .icon-btn { width: 38px; height: 38px; }'));
check('css: 모바일 돈 표시는 작은 글씨', mobile.includes('.money-hud { font-size: 13px'));

// ----- 11) 설계 문서 -----
const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 4.2에 구매가 계산 방식이 적혀 있다', design.includes('Math.floor(sell × economy.buyMultiplier)'));

console.log(`\n${ok} passed`);
