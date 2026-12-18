/* 패널 호스트 (16장). 같은 구조를 두 곳에 쓴다.
   - G.Popup: 화면 가운데 모달 (배경을 가리고 닫기 쉬움)
   - G.ScenePanel: 장소 스테이지 안의 패널 (배경을 그대로 두고 장소 안에 머묾, 16.6)
   열 때 만들고 닫을 때 지운다. 한 번에 하나만 연다. 화면 상태(State)는 다루지 않는다. */
window.Game = window.Game || {};

(function (G) {
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // opts: { getContainer, overlayClass, boxClass, backdropCloses }
  function makeHost(opts) {
    let overlay = null, titleEl = null, bodyEl = null;

    function isOpen() { return !!overlay; }

    function close() {
      if (overlay) overlay.remove();
      overlay = null; titleEl = null; bodyEl = null;
    }

    // o: { title, body (Node), buttons: [{ label, primary, disabled, onClick }] }
    function open(o) {
      close();
      const container = opts.getContainer();
      if (!container) return;
      const ov = el('div', opts.overlayClass);
      const box = el('div', opts.boxClass);
      box.setAttribute('role', 'dialog');

      const head = el('div', 'modal-head');
      titleEl = el('h3', '', o.title || '');
      const x = el('button', 'btn popup-x', '닫기');
      x.type = 'button';
      x.addEventListener('click', close);
      head.appendChild(titleEl);
      head.appendChild(x);
      box.appendChild(head);

      bodyEl = el('div', 'popup-body');
      if (o.body) bodyEl.appendChild(o.body);
      box.appendChild(bodyEl);

      if (o.buttons && o.buttons.length) {
        const row = el('div', 'popup-actions');
        o.buttons.forEach(b => {
          const btn = el('button', 'btn' + (b.primary ? ' primary' : ''), b.label);
          btn.type = 'button';
          btn.disabled = !!b.disabled;
          btn.addEventListener('click', () => { if (b.onClick) b.onClick(); });
          row.appendChild(btn);
        });
        box.appendChild(row);
      }

      ov.appendChild(box);
      if (opts.backdropCloses) ov.addEventListener('click', e => { if (e.target === ov) close(); });
      container.appendChild(ov);
      overlay = ov;
    }

    function setTitle(t) { if (titleEl) titleEl.textContent = t; }
    function setBody(node) {
      if (!bodyEl) return;
      bodyEl.innerHTML = '';
      if (node) bodyEl.appendChild(node);
    }

    return { open, close, isOpen, setTitle, setBody };
  }

  G.Popup = makeHost({
    getContainer: () => document.body,
    overlayClass: 'modal popup-overlay',
    boxClass: 'modal-box popup-box',
    backdropCloses: true
  });

  // 장소 스테이지 안 패널: 배경을 가리지 않도록 아래쪽에 뜬다. 배경을 눌러도 닫히지 않는다.
  G.ScenePanel = makeHost({
    getContainer: () => document.getElementById('placeStage'),
    overlayClass: 'scene-panel',
    boxClass: 'scene-box',
    backdropCloses: false
  });
})(window.Game);
