/* 거래 패널 (DESIGN.md 24장). 보유 돈, "구매"/"판매" 탭, 목록. 열린 패널의 본문만 다시 그린다. */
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

  // 현재 패널 상태 (장소, 호스트, 탭)
  let st = null;

  function row(label, sub, btnLabel, disabled, onClick) {
    const r = el('div', 'trade-row');
    const info = el('div', 'trade-info');
    info.appendChild(el('div', 'trade-name', label));
    info.appendChild(el('div', 'trade-sub', sub));
    const b = el('button', 'btn', btnLabel);
    b.type = 'button';
    b.disabled = disabled;
    b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
    r.appendChild(info);
    r.appendChild(b);
    return r;
  }

  function body() {
    const wrap = el('div', 'popup-body trade-body');
    wrap.appendChild(el('div', 'trade-money', '보유 돈 ' + E.money().toLocaleString('ko-KR')));

    const buys = T.buyList(st.place.id);
    const sells = T.sellList(st.place.id);
    const canSell = T.shopOf(st.place.id).sell;

    // 탭: 판매가 가능한 곳만 두 탭. 판매 불가능한 곳은 구매만.
    if (canSell) {
      const tabs = el('div', 'trade-tabs');
      ['buy', 'sell'].forEach(t => {
        const b = el('button', 'btn' + (st.tab === t ? ' primary' : ''), t === 'buy' ? '구매' : '판매');
        b.type = 'button';
        b.addEventListener('click', e => { e.stopPropagation(); st.tab = t; render(); });
        tabs.appendChild(b);
      });
      wrap.appendChild(tabs);
    } else {
      wrap.appendChild(el('p', 'popup-note', '이곳은 사기만 할 수 있어요.'));
    }

    const list = el('div', 'trade-list');
    if (st.tab === 'buy' || !canSell) {
      if (!buys.length) {
        list.appendChild(el('p', 'popup-note', '준비 중인 품목이 없습니다.'));
      } else {
        buys.forEach(x => {
          list.appendChild(row(x.name, `${x.price} 돈 · 가진 것 ${E.count(x.id)}`, '사기', E.money() < x.price,
            () => { T.buy(st.place.id, x.id); render(); }));
        });
      }
    } else {
      if (!sells.length) {
        list.appendChild(el('p', 'popup-note', '팔 것이 없습니다.'));
      } else {
        sells.forEach(x => {
          list.appendChild(row(x.name, `${x.price} 돈 · 가진 것 ${x.owned}`, '팔기', x.owned <= 0,
            () => { T.sell(st.place.id, x.id); render(); }));
        });
      }
    }
    wrap.appendChild(list);
    return wrap;
  }

  function render() {
    if (!st) return;
    st.host.setTitle('거래 · ' + st.place.name);
    st.host.setBody(body());
  }

  // 거래 패널을 연다. 행동 횟수는 쓰지 않는다 (24.1).
  function open(place, host) {
    const canSell = T.shopOf(place.id).sell;
    st = { place, host, tab: (canSell && T.buyList(place.id).length === 0) ? 'sell' : 'buy' };
    host.open({ title: '거래 · ' + place.name, body: body(), buttons: [] });
    return true;
  }

  function close() { st = null; }

  G.TradeView = { open, render, close };
})(window.Game);
