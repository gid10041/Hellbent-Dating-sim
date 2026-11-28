/* API 설정 상세 화면. API 키와 사이트 주소를 입력하고 기기별 설정(prefs)에 저장한다. */
window.Game = window.Game || {};

(function (G) {
  const UI = G.UI;
  const P = G.Prefs;
  const $ = UI.$;

  let onBack = () => {};

  // 설정 창에서 상세 화면으로 들어갈 때 호출
  function open() {
    $('apiKeyInput').value = P.get('apiKey') || '';
    $('apiBaseUrlInput').value = P.get('apiBaseUrl') || '';
    $('apiError').hidden = true;
    UI.showScreen('api');
  }

  function onSubmit(e) {
    e.preventDefault();
    const key = $('apiKeyInput').value.trim();
    const url = $('apiBaseUrlInput').value.trim();

    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      const box = $('apiError');
      box.textContent = '사이트 주소는 https:// 또는 http://로 시작해야 합니다.';
      box.hidden = false;
      return;
    }

    P.set('apiKey', key);
    P.set('apiBaseUrl', url.replace(/\/+$/, ''));
    UI.toast('API 설정을 저장했습니다.');
    onBack();
  }

  // opts: { onBack() } — 뒤로 가기 또는 저장 후 돌아갈 화면
  function init(opts = {}) {
    if (opts.onBack) onBack = opts.onBack;
    $('apiForm').addEventListener('submit', onSubmit);
    $('btnApiBack').addEventListener('click', () => onBack());
  }

  G.ApiSettings = { init, open };
})(window.Game);
