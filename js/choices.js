/* 선택지 서랍과 대사 글자 렌더링.
   선택지는 입력창 위의 서랍에 들어가며, 손잡이 버튼으로 열고 닫는다.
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

  // 서랍 열림/닫힘 (손잡이 화살표도 같이 바뀐다)
  function setOpen(on) {
    $('chatChoices').classList.toggle('open', on);
    $('chatHandle').classList.toggle('open', on);
    $('chatHandle').setAttribute('aria-expanded', String(on));
  }

  function isOpen() {
    return $('chatChoices').classList.contains('open');
  }

  // 서랍 내용을 비우고 손잡이를 숨긴다
  function clear() {
    $('chatChoices').innerHTML = '';
    setOpen(false);
    $('chatHandle').hidden = true;
  }

  // list: [{ text, type }], onPick(choice). 서랍은 닫힌 채로 손잡이만 보인다. 사용자가 열어야 한다.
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
    $('chatHandle').hidden = false;
    setOpen(false);
  }

  // AI 응답 실패 시 서랍 안의 다시 시도 버튼
  function showRetry(onRetry) {
    const box = $('chatChoices');
    box.innerHTML = '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chat-choice retry';
    b.textContent = '다시 시도';
    b.addEventListener('click', onRetry);
    box.appendChild(b);
    $('chatHandle').hidden = false;
    setOpen(true);
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('chatHandle').addEventListener('click', () => setOpen(!isOpen()));
  });

  G.Choices = { renderRich, clear, showChoices, showRetry, setOpen };
})(window.Game);
