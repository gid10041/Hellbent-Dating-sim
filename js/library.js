/* 도서관 (16.4). 책장(책등 목록) → 책을 펼치는 애니메이션 → e북 보기.
   쪽 넘김 상태(viewer)는 화면 없이 테스트할 수 있게 따로 둔다. 상태(State)는 쓰지 않는다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const OPEN_MS = 650;   // 펼치기 애니메이션이 끝나기를 기다리는 시간 (CSS .book-cover 와 맞춘다)
  let token = 0;         // 펼치는 도중 패널을 닫거나 다른 책을 고르면 이전 예약을 무시한다
  let host = null;       // 지금 쓰는 패널 (G.Popup 또는 G.ScenePanel)

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // ----- 순수 로직: 쪽 넘김 -----
  // 첫 쪽에서 이전, 마지막 쪽에서 다음은 무시한다 (범위를 벗어나지 않는다)
  function viewer(book) {
    const pages = book.pages || [];
    const n = pages.length;
    let i = 0;
    return {
      index: () => i,
      total: () => n,
      page: () => pages[i] || '',
      prev() { if (i > 0) i--; return i; },
      next() { if (i < n - 1) i++; return i; },
      canPrev: () => i > 0,
      canNext: () => i < n - 1
    };
  }

  function findBook(id) { return C.library.find(b => b.id === id) || null; }

  // ----- 책장 -----
  function buildShelf() {
    const shelf = el('div', 'shelf');
    const row = el('div', 'shelf-row');
    C.library.forEach(book => {
      const spine = el('button', 'spine', book.title);
      spine.type = 'button';
      spine.setAttribute('aria-label', book.title);
      spine.style.background = book.spine;
      spine.style.color = book.text || '#ffffff';
      spine.addEventListener('click', () => openBook(book));
      row.appendChild(spine);
    });
    shelf.appendChild(row);
    shelf.appendChild(el('div', 'shelf-board'));
    return shelf;
  }

  // 책을 펼친다: 표지가 열리는 애니메이션을 보여 준 뒤 e북 보기 화면으로 바꾼다
  function openBook(book) {
    const my = ++token;
    host.setTitle(book.title);
    const stage = el('div', 'book-stage');
    const cover = el('div', 'book-cover', book.title);
    cover.style.background = book.spine;
    cover.style.color = book.text || '#ffffff';
    stage.appendChild(cover);
    host.setBody(stage);
    setTimeout(() => cover.classList.add('opening'), 30);
    setTimeout(() => {
      if (my !== token || !host.isOpen()) return;   // 닫혔거나 다른 책을 골랐다
      showViewer(book);
    }, OPEN_MS);
  }

  // e북 보기: 쪽을 넘기며 읽는다. 책장으로 돌아갈 수 있다.
  function showViewer(book) {
    const v = viewer(book);
    const box = el('div', 'ebook');
    const page = el('div', 'ebook-page', v.page());
    const pager = el('div', 'ebook-pager');
    const prev = el('button', 'btn', '이전');
    const count = el('span', 'ebook-count', '');
    const next = el('button', 'btn', '다음');
    prev.type = 'button'; next.type = 'button';
    const back = el('button', 'btn', '책장으로');
    back.type = 'button';

    function paint() {
      page.textContent = v.page();
      count.textContent = (v.index() + 1) + ' / ' + v.total();
      prev.disabled = !v.canPrev();
      next.disabled = !v.canNext();
    }
    prev.addEventListener('click', () => { v.prev(); paint(); });
    next.addEventListener('click', () => { v.next(); paint(); });
    back.addEventListener('click', () => {
      token++;
      host.setTitle('도서관');
      host.setBody(buildShelf());
    });

    pager.append(prev, count, next);
    box.append(page, pager, back);
    paint();
    host.setTitle(book.title);
    host.setBody(box);
    return { v, paint, prev, next, count, page, back };
  }

  // 도서관 팝업을 연다 (책장부터)
  // h: 열 패널 (기본: 화면 팝업). 장소 안에서 열 때는 G.ScenePanel을 넘긴다.
  function open(h) {
    token++;
    host = h || G.Popup;
    host.open({ title: '도서관', body: buildShelf(), buttons: [] });
  }

  G.Library = { viewer, findBook, buildShelf, openBook, showViewer, open };
})(window.Game);
