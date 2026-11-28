/* API 설정 모달. API 키, 사이트 주소, 사용할 AI 모델을 입력하고 기기별 설정(prefs)에 저장한다. */
window.Game = window.Game || {};

(function (G) {
  const UI = G.UI;
  const P = G.Prefs;
  const $ = UI.$;

  const MODELS = [
    { value: 'claude', label: 'Claude Sonnet 4.6' },
    { value: 'luna', label: 'GPT-6 Luna' }
  ];
  let getPicked = () => [];

  function renderModels(current) {
    const label = (MODELS.find(m => m.value === current) || MODELS[0]).label;
    getPicked = UI.chips($('apiModelChips'), MODELS.map(m => m.label), { value: [label] });
  }

  function open() {
    $('apiKeyInput').value = P.get('apiKey') || '';
    $('apiBaseUrlInput').value = P.get('apiBaseUrl') || '';
    renderModels(P.get('model'));
    $('apiError').hidden = true;
    $('apiModal').hidden = false;
  }

  function close() {
    $('apiModal').hidden = true;
  }

  function showError(msg) {
    const box = $('apiError');
    box.textContent = msg;
    box.hidden = false;
  }

  function onSubmit(e) {
    e.preventDefault();
    const key = $('apiKeyInput').value.trim();
    const url = $('apiBaseUrlInput').value.trim();
    const picked = getPicked()[0];
    const model = (MODELS.find(m => m.label === picked) || MODELS[0]).value;

    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      showError('사이트 주소는 https:// 또는 http://로 시작해야 합니다.');
      return;
    }
    if (model === 'luna' && !url) {
      showError('GPT-6 Luna는 중계기 사이트 주소가 필요합니다.');
      return;
    }

    P.set('apiKey', key);
    P.set('apiBaseUrl', url.replace(/\/+$/, ''));
    P.set('model', model);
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
