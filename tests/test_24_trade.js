// 24장 거래: 장소별 품목, 구매, 판매, 행동 횟수 미사용, 패널 화면 연결.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console, document: { getElementById: () => null } };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'economy.js', 'trade.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, E = G.Economy, T = G.Trade, S = G.State;
const fresh = () => S.set(S.createState());

// ----- 장소별 품목 설정 -----
check('shops: 상점가는 구매와 판매 모두', C.shops.market.sell === true && C.shops.market.buy === null);
check('shops: 옷가게는 구매만 (옷걸이, 판매 없음)', C.shops.clothes_shop.sell === false);
check('shops: 바는 사기만 (판매 없음)', C.shops.bar.sell === false);
check('shops: 상점가 구매 목록은 shop.stock 전체 (채집품 6종)', T.shopOf('market').buy.length === 6);

// ----- 구매 목록 -----
const prices = { grass: 15, silver_grass: 30, four_leaf_grass: 60, flower: 22, fish: 37, rare_fish: 90 };
const bl = T.buyList('market');
check('buy list: 상점가는 6종, 구매가가 설계와 같다', bl.length === 6 && bl.every(x => prices[x.id] === x.price));
check('buy list: 옷가게와 바는 지금 비어 있다 (옷과 술은 나중에)', T.buyList('clothes_shop').length === 0 && T.buyList('bar').length === 0);
check('buy list: 장소가 없으면 비어 있다', T.buyList('nowhere').length === 0);

// ----- 구매 -----
fresh();
check('buy: 돈이 없으면 살 수 없다', T.buy('market', 'grass') === false && E.count('grass') === 0);
E.addMoney(20);
check('buy: 돈이 모자라면 아무것도 바뀌지 않는다', T.buy('market', 'four_leaf_grass') === false && E.money() === 20 && E.count('four_leaf_grass') === 0);
check('buy: 살 수 있으면 돈이 빠지고 1개 들어온다', T.buy('market', 'grass') === true && E.money() === 5 && E.count('grass') === 1);
check('buy: 다음 구매는 돈이 모자라서 실패', T.buy('market', 'grass') === false && E.count('grass') === 1);
check('buy: 옷가게와 바에서는 살 수 없다', (E.addMoney(500), T.buy('bar', 'grass') === false && T.buy('clothes_shop', 'grass') === false));
check('buy: 상점 목록에 없는 아이템은 살 수 없다', T.buy('market', 'nope') === false);

// ----- 판매 -----
fresh();
check('sell: 가진 것이 없으면 팔 수 없다', T.sell('market', 'grass') === false && E.money() === 0);
E.addItem('grass', 2);
check('sell: 판매 목록에 가진 것만 있다 (상점가)', T.sellList('market').length === 1 && T.sellList('market')[0].owned === 2);
check('sell: 판매는 1개씩, 판매가만큼 돈이 들어온다', T.sell('market', 'grass') === true && E.money() === 10 && E.count('grass') === 1);
check('sell: 마지막 한 개를 팔면 목록에서 사라진다', T.sell('market', 'grass') === true && E.count('grass') === 0 && T.sellList('market').length === 0);
E.addItem('fish', 1);
check('sell: 옷가게와 바에서는 팔 수 없다 (판매 목록이 비어 있다)', T.sellList('bar').length === 0 && T.sell('bar', 'fish') === false && E.count('fish') === 1);

// ----- 행동 횟수를 쓰지 않는다 -----
fresh();
S.update(d => { d.visit = { placeId: 'market', day: 1, slot: '낮', members: [], actionUsed: false }; });
T.buy('market', 'grass'); E.addMoney(100); T.buy('market', 'grass');
check('no action: 거래는 방문의 행동 사용을 바꾸지 않는다', S.get().visit.actionUsed === false);

// ----- 설계 문서와 화면 -----
const view = fs.readFileSync('js/trade_view.js', 'utf8');
const actions = fs.readFileSync('js/actions.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('css/place.css', 'utf8');
check('view: 보유 돈은 창에 표시하지 않는다', !view.includes('보유 돈') && !view.includes('trade-money'));
check('view: 창 제목은 장소 이름만 (거래 글자 없음)', view.includes('st.host.setTitle(st.place.name)') && view.includes('host.open({ title: place.name') && !view.includes('거래 ·'));
check('view: 품목은 바둑판 2열 카드', css.includes('.trade-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));') && view.includes("el('div', 'trade-grid')") && view.includes("el('div', 'trade-card')"));
check('view: 카드 순서 (이름, 가격/소유, 이미지, 버튼)', (() => { const a = view.indexOf("'trade-name'"), b = view.indexOf("'trade-sub'"), c = view.indexOf("'trade-img'"), d = view.indexOf("'btn trade-btn'"); return a > 0 && a < b && b < c && c < d; })());
check('view: 버튼과 탭은 알약 모양 (trade-btn 999px), 글씨 크기는 그대로', css.includes('.trade-btn { height: 32px; padding: 0 16px; border-radius: 999px; }') && !css.includes('.trade-btn { font-size'));
check('view: 테마에서도 거래 버튼은 알약', fs.readFileSync('css/theme-dell96.css','utf8').includes('.trade-btn { border-radius: 999px !important; }'));
check('view: 이미지는 설정 경로에서 읽고, 없으면 빈 칸', view.includes('C.itemArt && C.itemArt[item.id]') && view.includes("addEventListener('error', () => i.remove())"));
check('config: 품목 이미지 경로 (item/{id}.png)', C.itemArt.grass === 'item/grass.png' && C.itemArt.rare_fish === 'item/rare_fish.png' && Object.keys(C.itemArt).length === 6);
check('view: 구매와 판매 탭 (판매 가능한 곳만)', view.includes("canSell") && view.includes("t === 'buy' ? '구매' : '판매'"));
check('view: 사기 버튼은 돈이 모자라면 흐려진다', view.includes("E.money() < x.price"));
check('view: 팔기 버튼은 가진 것이 없으면 흐려진다', view.includes("x.owned <= 0"));
check('view: 사기만 가능한 곳은 안내한다', view.includes('이곳은 사기만 할 수 있어요.'));
check('view: 품목이 없으면 준비 중 문구', view.includes('준비 중인 품목이 없습니다.'));
check('view: 사고 팔면 본문을 다시 그린다', view.includes('T.buy(st.place.id, x.id); render();') && view.includes('T.sell(st.place.id, x.id); render();'));
check('view: 패널 호스트의 본문만 바꾼다 (setBody)', view.includes('st.host.setBody(body())'));
check('view: 거래는 행동 사용을 기록하지 않는다', !view.includes('actionUsed') && !(fs.readFileSync('js/trade.js', 'utf8')).includes('actionUsed'));
check('actions: 거래 행동은 거래 패널을 연다', actions.includes('if (G.TradeView) return G.TradeView.open(place, host);'));
check('html: 거래 스크립트를 로드한다', html.includes('js/trade.js') && html.includes('js/trade_view.js'));
check('css: 거래 카드 스타일이 있다', css.includes('.trade-card') && css.includes('.trade-btn:disabled'));
const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 24장 거래 규칙과 25장 층 순서가 있다', design.includes('## 24. 7-4 거래') && design.includes('## 25. 층 순서'));

console.log(`\n${ok} passed`);
