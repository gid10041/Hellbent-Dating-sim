/* 대화 기록 (홈에서 열기). 날짜 목록 → 날짜를 고르면 그날 대화를 캐릭터별로 메시지형으로 보여 준다.
   데이터는 state.history 에서 읽는다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const UI = G.UI;
  const $ = UI.$;

  // 대화가 있는 날짜 목록 (최근 날짜가 위로)
  function daysWithLog(s) {
    return Object.keys(s.history || {})
      .filter(k => Object.values(s.history[k]).some(arr => arr.length))
      .map(Number)
      .sort((a, b) => b - a);
  }

  function makeMsg(m, ch) {
    const isPlayer = m.role === 'player';
    const wrap = document.createElement('div');
    wrap.className = 'chat-msg ' + (isPlayer ? 'player' : 'ai');
    const bub = document.createElement('div');
    bub.className = 'chat-bubble';
    if (!isPlayer) {
      bub.style.background = ch.color;
      bub.style.color = ch.textColor;
    }
    G.Choices.renderRich(bub, m.text);
    wrap.appendChild(bub);
    return wrap;
  }

  function renderDays() {
    const s = S.get();
    $('logTitle').textContent = '대화 기록';
    $('btnLogBack').hidden = true;
    const box = $('logList');
    box.innerHTML = '';

    const days = daysWithLog(s);
    if (!days.length) {
      const p = document.createElement('p');
      p.className = 'hint';
      p.textContent = '아직 대화 기록이 없습니다.';
      box.appendChild(p);
      return;
    }

    days.forEach(day => {
      const byChar = s.history[String(day)] || {};
      const names = C.characters
        .filter(c => (byChar[c.id] || []).length)
        .map(c => {
          const turns = byChar[c.id].filter(m => m.role === 'ai').length;
          return `${c.name} ${turns}턴`;
        })
        .join(' · ');

      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'log-day';

      const left = document.createElement('span');
      left.textContent = `Day ${day}` + (day === s.day ? ' (오늘)' : '');
      left.className = 'log-day-title';

      const right = document.createElement('span');
      right.textContent = names;
      right.className = 'log-day-sub';

      b.append(left, right);
      b.addEventListener('click', () => renderDay(day));
      box.appendChild(b);
    });
  }

  function renderDay(day) {
    const s = S.get();
    $('logTitle').textContent = `Day ${day} 대화`;
    $('btnLogBack').hidden = false;
    const box = $('logList');
    box.innerHTML = '';

    const byChar = s.history[String(day)] || {};
    C.characters.forEach(ch => {
      const msgs = byChar[ch.id] || [];
      if (!msgs.length) return;
      const head = document.createElement('div');
      head.className = 'log-char';
      head.textContent = ch.name;
      head.style.color = ch.color;
      box.appendChild(head);
      msgs.filter(m => !m.silent).forEach(m => box.appendChild(makeMsg(m, ch)));   // 침묵 진행은 화면에 보이지 않는다
    });
    box.scrollTop = 0;
  }

  function open() {
    renderDays();
    $('logModal').hidden = false;
  }

  function close() {
    $('logModal').hidden = true;
  }

  function init() {
    $('btnLogClose').addEventListener('click', close);
    $('btnLogBack').addEventListener('click', renderDays);
    $('logModal').addEventListener('click', e => {
      if (e.target.id === 'logModal') close();
    });
  }

  G.Log = { init, open, close };
})(window.Game);
