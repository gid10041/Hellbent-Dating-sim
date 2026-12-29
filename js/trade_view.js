/* 거래 패널 (DESIGN.md 24장). 창 제목은 장소 이름. "구매"/"판매" 탭, 품목은 바둑판 2열 카드.
   카드 순서: 이름, 가격 / 소유 개수, 이미지, 버튼(알약). 열린 패널의 본문만 다시 그린다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const E = G.Economy;
  const T = G.Trade;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  let st = null;   // { place, host, tab }

  // 품목 카드 한 장
  function card(item, sub, btnLabel, disabled, onClick) {
    const c = el('div', 'trade-card');
    c.appendChild(el('div', 'trade-name', item.name));
    c.appendChild(el('div', 'trade-sub', sub));
    const img = el('div', 'trade-img');
    const src = C.itemArt && C.itemArt[item.id];
    if (src) {
      const i = document.createElement('img');
      i.alt = item.name;
      i.src = src;
      i.addEventListener('error', () => i.remove());   // 그림이 없으면 빈 칸
      img.appendChild(i);
    }
    c.appendChild(img);
    const b = el('button', 'btn trade-btn', btnLabel);
    b.type = 'button';
    b.disabled = disabled;
    b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
    c.appendChild(b);
    return c;
  }

  function body() {
    const wrap = el('div', 'popup-body trade-body');
    const buys = T.buyList(st.place.id);
    const sells = T.sellList(st.place.id);
    const canSell = T.shopOf(st.place.id).sell;

    if (canSell) {
      const tabs = el('div', 'trade-tabs');
      ['buy', 'sell'].forEach(t => {
        const b = el('button', 'btn trade-btn trade-tab' + (st.tab === t ? ' primary' : ''), t === 'buy' ? '구매' : '판매');
        b.type = 'button';
        b.addEventListener('click', e => { e.stopPropagation(); st.tab = t; render(); });
        tabs.appendChild(b);
      });
      wrap.appendChild(tabs);
    } else {
      wrap.appendChild(el('p', 'popup-note', '이곳은 사기만 할 수 있어요.'));
    }

    const grid = el('div', 'trade-grid');
    const buyMode = st.tab === 'buy' || !canSell;
    if (buyMode) {
      if (!buys.length) {
        grid.appendChild(el('p', 'popup-note', '준비 중인 품목이 없습니다.'));
      } else {
        buys.forEach(x => {
          grid.appendChild(card(x, `${x.price} 돈 / 소유 ${E.count(x.id)}`, '사기', E.money() < x.price,
            () => { T.buy(st.place.id, x.id); render(); }));
        });
      }
    } else {
      if (!sells.length) {
        grid.appendChild(el('p', 'popup-note', '팔 것이 없습니다.'));
      } else {
        sells.forEach(x => {
          grid.appendChild(card(x, `${x.price} 돈 / 소유 ${x.owned}`, '팔기', x.owned <= 0,
            () => { T.sell(st.place.id, x.id); render(); }));
        });
      }
    }
    wrap.appendChild(grid);
    return wrap;
  }

  function render() {
    if (!st) return;
    st.host.setTitle(st.place.name);
    st.host.setBody(body());
  }

  // 거래 패널을 연다. 행동 횟수는 쓰지 않는다 (24.1).
  function open(place, host) {
    const canSell = T.shopOf(place.id).sell;
    st = { place, host, tab: (canSell && T.buyList(place.id).length === 0) ? 'sell' : 'buy' };
    host.open({ title: place.name, body: body(), buttons: [] });
    return true;
  }

  function close() { st = null; }

  G.TradeView = { open, render, close };
})(window.Game);
