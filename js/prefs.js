/* 사용자 설정(기기별 선호). 세이브 데이터와 분리해서 localStorage에 둔다. */
window.Game = window.Game || {};

(function (G) {
  const KEY = 'mi-game-prefs';
  const DEFAULTS = {
    useChoices: false,   // 선택지 사용 여부 (기본 off, 기능은 2단계 이후 연결)
    apiKey: '',          // API 키 (이 기기 브라우저에만 저장)
    apiBaseUrl: '',      // 사이트 주소 (GPT-6 Luna 중계기 주소, Claude는 쓰지 않음)
    model: 'claude',     // 'claude' | 'luna'
    gatherTutorialHidden: false  // 풀 수색 튜토리얼 다시 보지 않기
  };

  function read() {
    try {
      return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}'));
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function write(p) {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch (e) { /* 저장 실패는 무시 */ }
  }

  let prefs = read();

  G.Prefs = {
    get(name) { return prefs[name]; },
    set(name, value) {
      prefs = Object.assign({}, prefs, { [name]: value });
      write(prefs);
    }
  };
})(window.Game);
