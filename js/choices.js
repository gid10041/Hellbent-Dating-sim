/* 선택지 버튼과 대사 글자 렌더링.
   괄호 지문((...) 또는 （...）)은 불투명도를 낮춰 흐리게 보인다. 선택지의 type은 화면에 보이지 않는다. */
window.Game = window.Game || {};

(function (G) {
  const $ = G.UI.$;
  const ACTION = /(\([^()]*\)|（[^（）]*）)/;

  // 텍스트를 일반 글자와 괄호 지문으로 나눠 넣는다
  function renderRich(el, text) {
    el.textContent = '';
    String(text).split(ACTION).forEach(part => {
      if (!part) return;
      if (ACTION.test(part) && /^[(（]/.test(part)) {
        const s = document.createElement('span');
        s.className = 'action';
        s.textContent = part;
        el.appendChild(s);
      } else {
        el.appendChild(document.createTextNode(part));
      }
    });
  }

  function clear() {
    const box = $('chatChoices');
    box.innerHTML = '';
    box.hidden = true;
  }

  // list: [{ text, type }], onPick(choice)
  function showChoices(list, onPick) {
    const box = $('chatChoices');
    box.innerHTML = '';
    list.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chat-choice';
      renderRich(b, c.text);
      b.addEventListener('click', () => onPick(c));
      box.appendChild(b);
    });
    box.hidden = false;
  }

  // AI 응답 실패 시 다시 시도 버튼
  function showRetry(onRetry) {
    const box = $('chatChoices');
    box.innerHTML = '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chat-choice retry';
    b.textContent = '다시 시도';
    b.addEventListener('click', onRetry);
    box.appendChild(b);
    box.hidden = false;
  }

  G.Choices = { renderRich, clear, showChoices, showRetry };
})(window.Game);
