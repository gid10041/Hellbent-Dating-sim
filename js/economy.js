/* 돈과 아이템 (7단계). 모든 상태 변경은 State.update 로만 한다.
   - 돈 표시는 맵(홈)과 장소 화면에만 둔다. 대화 화면에는 없다.
   - 구매/판매 행동은 상점가(7-4)에서 붙인다. 여기서는 기본 조작만 제공한다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;

  const DEFS = {};
  C.items.forEach(it => { DEFS[it.id] = it; });

  function isCount(n) { return Number.isInteger(n) && n >= 0; }

  function itemDef(id) { return DEFS[id] || null; }

  // 판매가 (없으면 null: 판매 목록에 없는 아이템)
  function sellPrice(id) {
    const d = itemDef(id);
    return d && typeof d.sell === 'number' ? d.sell : null;
  }

  // 구매가 = 판매가 × buyMultiplier (소수점 버림). 상점 목록에 없거나 판매가가 없으면 null.
  function buyPrice(id) {
    const sell = sellPrice(id);
    if (sell == null || !C.shop.stock.includes(id)) return null;
    return Math.floor(sell * C.economy.buyMultiplier);
  }

  function money() { return S.get().money; }
  function count(id) { return S.get().items[id] || 0; }

  // 돈을 더한다. 음수나 소수는 받지 않는다.
  function addMoney(n) {
    if (!isCount(n)) return false;
    S.update(d => { d.money += n; });
    return true;
  }

  // 돈을 쓴다. 돈이 모자라면 아무것도 바꾸지 않고 false.
  function spendMoney(n) {
    if (!isCount(n) || n > money()) return false;
    S.update(d => { d.money -= n; });
    return true;
  }

  // 아이템을 n개 더한다. 정의에 없는 id는 받지 않는다.
  function addItem(id, n = 1) {
    if (!itemDef(id) || !isCount(n) || n === 0) return false;
    S.update(d => { d.items[id] = (d.items[id] || 0) + n; });
    return true;
  }

  // 아이템을 n개 뺀다. 수량이 모자라면 아무것도 바꾸지 않고 false. 0개가 되면 목록에서 지운다.
  function removeItem(id, n = 1) {
    if (!itemDef(id) || !isCount(n) || n === 0 || count(id) < n) return false;
    S.update(d => {
      const left = (d.items[id] || 0) - n;
      if (left > 0) d.items[id] = left;
      else delete d.items[id];
    });
    return true;
  }

  // 돈 표시 갱신 (맵과 장소 화면의 왼쪽 끝 칸)
  const HUD_IDS = ['homeMoney', 'placeMoney'];
  function renderHud() {
    if (typeof document === 'undefined') return;
    const text = '돈 ' + money().toLocaleString('ko-KR');
    HUD_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    });
  }

  S.subscribe(renderHud);
  renderHud();

  G.Economy = {
    itemDef, sellPrice, buyPrice,
    money, count,
    addMoney, spendMoney, addItem, removeItem,
    renderHud
  };
})(window.Game);
