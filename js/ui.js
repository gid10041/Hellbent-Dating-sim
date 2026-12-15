/* 공통 UI 유틸: 화면 전환, 토스트, 테마, 칩 선택 */
window.Game = window.Game || {};

(function (G) {
  const $ = id => document.getElementById(id);

  function showScreen(name) {
    document.querySelectorAll('.screen').forEach(el => {
      el.classList.toggle('active', el.id === 'screen-' + name);
    });
    window.scrollTo(0, 0);
  }

  let toastTimer = null;
  function toast(message, ms = 2000) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  function isDark() {
    return document.body.classList.contains('dark');
  }

  function setDark(on) {
    document.body.classList.toggle('dark', on);
    try {
      localStorage.setItem(G.CONFIG.themeKey, on ? 'dark' : 'light');
    } catch (e) { /* 저장 실패는 무시 */ }
  }

  function initTheme() {
    let dark = false;
    try {
      dark = localStorage.getItem(G.CONFIG.themeKey) === 'dark';
    } catch (e) { /* 무시 */ }
    setDark(dark);
  }

  // 칩 버튼 그룹을 그리고, 현재 선택값을 돌려주는 함수를 반환
  // options: 문자열 배열 / opts: { multi: boolean, value: 선택된 값 배열 }
  // 선택지 칩. opts: { multi, value, max(다중일 때 최대 개수), onChange(list), onFull() }
  function chips(container, options, opts = {}) {
    const multi = !!opts.multi;
    const max = opts.max || Infinity;
    const selected = new Set(opts.value || []);
    container.innerHTML = '';
    options.forEach(opt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (selected.has(opt) ? ' on' : '');
      b.textContent = opt;
      b.addEventListener('click', () => {
        if (multi) {
          if (selected.has(opt)) {
            selected.delete(opt);
          } else if (selected.size >= max) {
            if (opts.onFull) opts.onFull();
            return;
          } else {
            selected.add(opt);
          }
          b.classList.toggle('on', selected.has(opt));
        } else {
          selected.clear();
          selected.add(opt);
          container.querySelectorAll('.chip').forEach(c => c.classList.remove('on'));
          b.classList.add('on');
        }
        if (opts.onChange) opts.onChange([...selected]);
      });
      container.appendChild(b);
    });
    return () => [...selected];
  }

  G.UI = { $, showScreen, toast, isDark, setDark, initTheme, chips };
})(window.Game);
