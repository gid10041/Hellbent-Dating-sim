// 지도 이동: 페이드아웃 → 페이드인 (500ms + 500ms), 빠르게 눌러도 끊기지 않고 최신 목표로 간다. 끝 화살표는 숨긴다.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, W = G.WorldMap, C = G.CONFIG;
const fresh = () => ({ shown: 0, target: 0, phase: 'idle' });
const LAST = 2;

// 1) 기본 한 번 이동: 사라짐 → 나타남 → 끝
{
  const n = fresh();
  check('move: press next returns out', W.navPress(n, 1, LAST) === 'out' && n.phase === 'out' && n.target === 1);
  check('move: still shows the old map while fading out', n.shown === 0);
  check('move: after fade-out the new map is shown and fades in', W.navSwapDone(n) === 'in' && n.shown === 1 && n.phase === 'in');
  check('move: after fade-in it is idle with nothing left', W.navInDone(n) === null && n.phase === 'idle' && n.shown === 1);
}

// 2) 빠르게 여러 번 누르면 중간 지도를 건너뛰고 마지막 목표로 간다 (끊기지 않음)
{
  const n = fresh();
  W.navPress(n, 1, LAST);
  check('rapid: pressing again while fading out does not start another fade', W.navPress(n, 1, LAST) === null && n.target === 2 && n.phase === 'out');
  W.navSwapDone(n);
  check('rapid: shows the latest target (2), not the middle one', n.shown === 2);
  check('rapid: ends idle', W.navInDone(n) === null && n.phase === 'idle');
}

// 3) 나타나는 중에 누르면 바로 다시 사라진다 (기다리지 않음)
{
  const n = fresh();
  W.navPress(n, 1, LAST); W.navSwapDone(n);
  check('interrupt: press during fade-in fades out again at once', W.navPress(n, 1, LAST) === 'out' && n.phase === 'out' && n.target === 2);
  W.navSwapDone(n);
  check('interrupt: then shows 2', n.shown === 2);
  W.navInDone(n);
}

// 4) 사라지는 중에 되돌아가면 같은 지도를 다시 나타나게 한다
{
  const n = fresh();
  W.navPress(n, 1, LAST);
  W.navPress(n, -1, LAST);
  W.navSwapDone(n);
  check('back-and-forth: ends on the original map', n.shown === 0 && n.target === 0);
  W.navInDone(n);
  check('back-and-forth: idle', n.phase === 'idle');
}

// 5) 끝 지도에서 더 가려고 하면 멈춘다
{
  const n = fresh();
  check('edge: prev at the first map does nothing', W.navPress(n, -1, LAST) === null && n.target === 0 && n.phase === 'idle');
  n.shown = 2; n.target = 2;
  check('edge: next at the last map does nothing', W.navPress(n, 1, LAST) === null && n.target === 2);
}

// 6) 시간: 페이드아웃 500ms + 페이드인 500ms = 총 1초
check('timing: fade is 500ms per step (1 second total)', C.map.fadeMs === 500);

// 7) 화살표 숨김과 애니메이션 연결 (화면 코드 확인)
{
  const src = fs.readFileSync('js/map.js', 'utf8');
  check('arrows: 천상계 hides prev (target 0)', src.includes("UI.$('btnMapPrev').hidden = nav.target === 0;"));
  check('arrows: 천악계 hides next (last map)', src.includes("UI.$('btnMapNext').hidden = nav.target === views().length - 1;"));
  check('animation: busy class is set while moving', src.includes("wrap.classList.add('busy')"));
  const css = fs.readFileSync('css/screens.css', 'utf8');
  check('css: arrows hidden attribute respected', css.includes('.map-arrow[hidden] { display: none; }'));
  check('css: map fades (opacity transition)', css.includes('.map-wrap { transition: opacity 500ms ease; }'));
  check('css: pins not clickable while moving', css.includes('.map-wrap.busy #mapPins { pointer-events: none; }'));
}

console.log(`\n${ok} passed`);
if (ok < 20) process.exitCode = 1;
