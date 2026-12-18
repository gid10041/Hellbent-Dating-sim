/* 공통 팝업 (16장). 기존 .modal / .modal-box 스타일을 쓰고, 열 때 만들고 닫을 때 지운다.
   한 번에 팝업 하나만 연다. 화면 상태(State)는 다루지 않는다. */
window.Game = window.Game || {};

(function (G) {
  let overlay = null;
  let titleEl = null;
  let bodyEl = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function isOpen() { return !!overlay; }

  function close() {
    if (overlay) overlay.remove();
    overlay = null; titleEl = null; bodyEl = null;
  }

  // opts: { title, body (Node), buttons: [{ label, primary, disabled, onClick }] }
  function open(opts) {
    close();
    const o = el('div', 'modal popup-overlay');
    const box = el('div', 'modal-box popup-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');

    const head = el('div', 'modal-head');
    titleEl = el('h3', '', opts.title || '');
    const x = el('button', 'btn popup-x', '닫기');
    x.type = 'button';
    x.addEventListener('click', close);
    head.appendChild(titleEl);
    head.appendChild(x);
    box.appendChild(head);

    bodyEl = el('div', 'popup-body');
    if (opts.body) bodyEl.appendChild(opts.body);
    box.appendChild(bodyEl);

    if (opts.buttons && opts.buttons.length) {
      const row = el('div', 'popup-actions');
      opts.buttons.forEach(b => {
        const btn = el('button', 'btn' + (b.primary ? ' primary' : ''), b.label);
        btn.type = 'button';
        btn.disabled = !!b.disabled;
        btn.addEventListener('click', () => { if (b.onClick) b.onClick(); });
        row.appendChild(btn);
      });
      box.appendChild(row);
    }

    o.appendChild(box);
    o.addEventListener('click', e => { if (e.target === o) close(); });
    document.body.appendChild(o);
    overlay = o;
  }

  // 열린 팝업의 제목과 본문을 바꾼다 (도서관: 책장 → e북)
  function setTitle(t) { if (titleEl) titleEl.textContent = t; }
  function setBody(node) {
    if (!bodyEl) return;
    bodyEl.innerHTML = '';
    if (node) bodyEl.appendChild(node);
  }

  G.Popup = { open, close, isOpen, setTitle, setBody };
})(window.Game);
