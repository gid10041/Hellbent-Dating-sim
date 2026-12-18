/* 장소 행동 (16장). 장소마다 행동은 하나다. 행동 버튼은 그 행동의 팝업을 연다.
   - minigame(낚시·풀 수색·청소): 이름, 설명, 시작하기 (기능이 없거나 ready가 false면 "준비 중")
   - trade(거래): 팝업 틀만. 구매·판매는 7-4에서 채운다.
   - library(읽기): 도서관 팝업 (library.js)
   미니게임은 각 단계에서 G.Minigames.register(행동id, 함수)로 등록한다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const handlers = {};

  const Minigames = {
    register(id, fn) { handlers[id] = fn; },
    has(id) { return typeof handlers[id] === 'function'; },
    start(id, place) { if (Minigames.has(id)) handlers[id](place); }
  };
  G.Minigames = Minigames;

  function toast(msg) { if (G.UI && G.UI.toast) G.UI.toast(msg); }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // 미니게임 팝업: 이름과 설명, 시작하기
  function openMinigame(id, info, place, host) {
    const body = el('div', 'popup-desc');
    body.appendChild(el('p', '', info.desc));
    const can = info.ready && Minigames.has(id);
    host.open({
      title: info.label,
      body,
      buttons: [{
        label: can ? '시작하기' : '준비 중',
        primary: true,
        disabled: !can,
        onClick: () => { host.close(); Minigames.start(id, place); }
      }]
    });
  }

  // 거래 팝업 틀 (7-4에서 구매·판매 목록을 채운다)
  function openTrade(place, info, host) {
    const body = el('div', 'popup-desc');
    body.appendChild(el('p', '', info.desc));
    if (place.sellable === false) body.appendChild(el('p', 'popup-note', '이곳은 사기만 할 수 있어요.'));
    body.appendChild(el('p', 'popup-note', '구매와 판매 목록은 준비 중입니다.'));
    host.open({ title: info.label, body, buttons: [] });
  }

  // 장소의 행동 버튼을 눌렀을 때. 열었으면 true.
  function open(place, h) {
    const host = h || G.Popup;
    if (!place || !Array.isArray(place.actions) || place.actions.length === 0) return false;
    const id = place.actions[0];          // 장소당 행동은 하나
    const info = C.actions[id];
    if (!info) { toast('준비 중인 행동입니다.'); return false; }
    if (info.kind === 'library') {
      if (!info.ready) { toast('준비 중인 행동입니다.'); return false; }
      G.Library.open(host);
      return true;
    }
    if (info.kind === 'trade') { openTrade(place, info, host); return true; }
    openMinigame(id, info, place, host);
    return true;
  }

  G.Actions = { open, Minigames };
})(window.Game);
