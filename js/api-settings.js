/* API 설정 모달. API 키와 사이트 주소를 입력하고 기기별 설정(prefs)에 저장한다. */
window.Game = window.Game || {};

(function (G) {
  const UI = G.UI;
  const P = G.Prefs;
  const $ = UI.$;

  function open() {
    $('apiKeyInput').value = P.get('apiKey') || '';
    $('apiBaseUrlInput').value = P.get('apiBaseUrl') || '';
    $('apiError').hidden = true;
    $('apiModal').hidden = false;
  }

  function close() {
    $('apiModal').hidden = true;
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
    close();
  }

  function init() {
    $('apiForm').addEventListener('submit', onSubmit);
    $('btnApiClose').addEventListener('click', close);
    $('apiModal').addEventListener('click', e => {
      if (e.target.id === 'apiModal') close();
    });
  }

  G.ApiSettings = { init, open, close };
})(window.Game);
