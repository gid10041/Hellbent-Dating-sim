/* 거래 로직 (DESIGN.md 24장). 화면을 다루지 않는 순수 함수.
   돈과 아이템은 economy.js로만 바꾼다. 행동 횟수는 쓰지 않는다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const E = G.Economy;

  // 장소의 거래 설정 { buy: [id], sell: bool }. 상점가는 shop.stock 전체를 쓴다.
  function shopOf(placeId) {
    const sh = C.shops[placeId];
    if (!sh) return { buy: [], sell: false };
    return {
      buy: sh.buy === null ? C.shop.stock.slice() : sh.buy.slice(),
      sell: !!sh.sell
    };
  }

  // 살 수 있는 목록 (아이템 정의와 구매가가 있는 것만)
  function buyList(placeId) {
    const sh = shopOf(placeId);
    return sh.buy
      .map(id => ({ id, name: E.itemDef(id) ? E.itemDef(id).name : id, price: E.buyPrice(id) }))
      .filter(x => x.price != null);
  }

  // 팔 수 있는 목록: 가진 것 중 판매가가 있는 것 (장소가 판매를 허용할 때만)
  function sellList(placeId) {
    if (!shopOf(placeId).sell) return [];
    return C.items
      .filter(i => E.count(i.id) > 0 && E.sellPrice(i.id) != null)
      .map(i => ({ id: i.id, name: i.name, price: E.sellPrice(i.id), owned: E.count(i.id) }));
  }

  // 구매: 돈이 모자라면 아무것도 바꾸지 않는다. 성공하면 1개를 넣는다.
  function buy(placeId, id) {
    const item = buyList(placeId).find(x => x.id === id);
    if (!item) return false;
    if (!E.spendMoney(item.price)) return false;
    return E.addItem(id, 1);
  }

  // 판매: 가진 것이 없으면 아무것도 바꾸지 않는다. 성공하면 1개를 빼고 판매가를 받는다.
  function sell(placeId, id) {
    if (!sellList(placeId).some(x => x.id === id)) return false;
    if (!E.removeItem(id, 1)) return false;
    return E.addMoney(E.sellPrice(id));
  }

  G.Trade = { shopOf, buyList, sellList, buy, sell };
})(window.Game);
