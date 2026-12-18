/* 테마 전환 (DESIGN.md 17장). config.theme 가 'dell96'이면 테마 CSS를 켠다. */
window.Game = window.Game || {};
(function (G) {
  const link = document.getElementById('themeCss');
  if (link) link.disabled = G.CONFIG.theme !== 'dell96';
})(window.Game);
