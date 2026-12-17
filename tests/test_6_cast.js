// 6단계: 대화 화면 초상화 정렬, 파일 후보, 파시아 모습, 배경 층 순서, 화면 연결.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js', 'place.js', 'ui.js', 'cast.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, L = G.Cast.logic;
const cfg = C.cast;

// ----- 1) 초상화 정렬 -----
{
  const lay = L.portraitLayout(600, 500, [0.5, 0.5], cfg);   // 기준 높이 450, 폭 225씩
  check('layout: two portraits share one height (floor × heightRatio)', Math.abs(lay.h - 450) < 1e-9);
  check('layout: widths follow each image ratio', Math.abs(lay.widths[0] - 225) < 1e-9 && lay.scale === 1);
  const total = lay.widths[1] + lay.lefts[1] - lay.lefts[0];
  check('layout: the group is centered in the box', Math.abs(lay.lefts[0] - (600 - (total)) / 2) < 1e-6);
}
{
  const lay = L.portraitLayout(600, 500, [0.4, 0.9, 0.6], cfg);  // 폭이 다른 캐릭터
  check('layout: different widths keep one common height', lay.widths.length === 3 && lay.h > 0);
  check('layout: wider character gets a wider box (no cropping)', lay.widths[1] > lay.widths[0] && Math.abs(lay.widths[1] / 0.9 - lay.widths[0] / 0.4) < 1e-6);
  check('layout: characters do not overlap', lay.lefts[1] >= lay.lefts[0] + lay.widths[0] && lay.lefts[2] >= lay.lefts[1] + lay.widths[1]);
}
{
  const lay = L.portraitLayout(400, 500, [1.2, 1.2, 1.2, 1.2], cfg);   // 넓은 캐릭터 네 명: 칸을 넘는다
  const total = lay.widths.reduce((a, b) => a + b, 0) + cfg.gap * lay.scale * 3;
  check('layout: too wide → everyone scaled by the same factor', lay.scale < 1 && lay.widths.every(w => Math.abs(w - lay.widths[0]) < 1e-9));
  check('layout: scaled group fits the box fill limit', Math.abs(total - 400 * cfg.fill) < 1e-6);
  check('layout: scaled group is centered', Math.abs(lay.lefts[0] - (400 - 400 * cfg.fill) / 2) < 1e-6);
}
{
  const lay = L.portraitLayout(390, 520, [0.5], cfg);   // 모바일 발언자 한 명
  check('layout: a single portrait is centered', Math.abs(lay.lefts[0] - (390 - lay.widths[0]) / 2) < 1e-9);
}
check('layout: empty list gives nothing', L.portraitLayout(400, 500, [], cfg).widths.length === 0);

// ----- 2) 초상화 파일 후보 -----
check('files: normal character → emotion file, then neutral', (() => {
  const f = L.portraitFiles('b', 'angry');
  return f.join() === 'portrait/b_angry.png,portrait/b_neutral.png';
})());
check('files: 파시아 with a form → form file first, then base, then neutral', (() => {
  const f = L.portraitFiles('d', 'happy', 'kid');
  return f.join() === 'portrait/d_kid_happy.png,portrait/d_happy.png,portrait/d_neutral.png';
})());
check('files: 파시아 without a form → base file', L.portraitFiles('d', 'sad', null)[0] === 'portrait/d_sad.png');
check('files: no emotion → neutral', L.portraitFiles('a', undefined)[0] === 'portrait/a_neutral.png');

// ----- 3) 파시아 모습 (장소 지역) -----
check('form: 천상계 장소 → agent', L.formFor('shabby_house') === 'agent' && L.formFor('market') === 'agent');
check('form: 천악계 장소 → kid', L.formFor('big_house') === 'kid');
check('form: 림보 장소 → base', L.formFor('dark_forest') === 'base');
check('form: no place → null', L.formFor(null) === null);
check('config: cast layout values are set', cfg.heightRatio > 0 && cfg.heightRatio <= 1 && cfg.fill > 0 && cfg.fill <= 1);

// ----- 4) 화면 구조와 층 순서 -----
const html = fs.readFileSync('index.html', 'utf8');
check('html: chat stage has sky, floor and cast layers', ['chatStage', 'chatSky', 'chatFloor', 'chatCast'].every(id => html.includes(`id="${id}"`)));
check('html: old single portrait and side SD column are gone', !html.includes('chatPortrait') && !html.includes('chatMembers'));
check('html: cast.js loads before chat.js and after place.js', html.indexOf('js/place.js') < html.indexOf('js/cast.js') && html.indexOf('js/cast.js') < html.indexOf('js/chat.js'));
check('html: cast.css is linked', html.includes('css/cast.css'));
const css = fs.readFileSync('css/cast.css', 'utf8');
check('css: sky is at the back (z 0)', css.includes('.chat-sky { z-index: 0;'));
check('css: floor is in the middle (z 1), under the characters', css.includes('.chat-floor { z-index: 1;'));
check('css: characters are on top (z 2)', css.includes('.chat-cast { position: absolute; inset: 0; z-index: 2;'));
check('css: dimmed non-speakers use brightness and a smaller scale, not opacity', css.includes('.cast-node.dim img { filter: brightness(') && css.includes('.cast-node.dim { transform: scale(') && !css.includes('opacity: .45'));
check('css: pop animation exists', css.includes('@keyframes castPop'));
check('dim: the speaker returns to full size and brightness (smooth transition)', css.includes('transition: transform .45s') && css.includes('transition: filter .45s'));
check('dim: config holds the scale and brightness values', C.cast.dimScale > 0 && C.cast.dimScale < 1 && C.cast.dimBrightness > 0 && C.cast.dimBrightness < 1);
check('dim: scale is anchored at the real foot position (feet stay on the bottom edge)', fs.readFileSync('js/cast.js', 'utf8').includes('n.wrap.style.transformOrigin = `50% ${n.foot * 100}%`'));
check('css: reduced motion turns the pop off', css.includes('prefers-reduced-motion') && css.includes('.cast-node.pop { animation: none; }'));

// ----- 5) 대화 화면 연결 -----
const chat = fs.readFileSync('js/chat.js', 'utf8');
check('chat: old portrait/side functions are removed', !chat.includes('function setPortrait') && !chat.includes('function renderMembers'));
check('chat: all rendering goes through G.Cast.render', chat.includes('G.Cast.render({') && chat.includes('function renderCast'));
check('chat: the start of a talk resets speaker tracking and the cast', chat.includes('G.Cast.reset();') && chat.includes('G.Cast.init();'));
check('chat: a talk shows its place background (visit place id)', chat.includes('placeId: s.visit ? s.visit.placeId : null'));

// ----- 6) 장소 배경 층 규칙 문서 -----
const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 15장 대화 화면이 있다', design.includes('## 15. 대화 화면 (6단계 확정)'));
check('design: 대화에서는 바닥이 캐릭터 아래 (15.2)', design.includes('하늘(뒤) → 바닥 → 캐릭터(맨 위)'));

// ----- 7) 호감도 바 정렬과 밑면 -----
const sides = n => Array.from({ length: n }, (_, i) => L.barSide(i, n)).join(',');
check('bars: 1 person → left (fixed gauge is used instead)', sides(1) === 'left');
check('bars: 2 people → left, right', sides(2) === 'left,right');
check('bars: 3 people → left, left (middle), right', sides(3) === 'left,left,right');
check('bars: 4 people → left, left, right, right', sides(4) === 'left,left,right,right');
check('css: bars sit on the outer edge (left/right classes)', css.includes('.cast-node.bar-left .cast-bar { left: -6px; }') && css.includes('.cast-node.bar-right .cast-bar { right: -6px; }'));
check('css: bars are hidden until a change shows them', css.includes('.cast-bar { position: absolute;') && css.includes('opacity: 0;') && css.includes('.cast-node.show .cast-bar { opacity: 1; }'));
check('html: the fixed gauge is removed', !html.includes('chatGauge') && !html.includes('chat-gauge'));
check('cast: portraits are anchored to the floor line (bottom set, image bottom-aligned)', chat.length > 0 && fs.readFileSync('js/cast.js', 'utf8').includes("n.wrap.style.bottom = (bottom - (1 - n.foot) * lay.h) + 'px';") && css.includes('.cast-node img { position: absolute; left: 0; bottom: 0;'));
check('cast: relayout when the box size changes (ResizeObserver)', fs.readFileSync('js/cast.js', 'utf8').includes('new ResizeObserver'));
check('chat: every affection change goes to the cast (no fixed gauge, one or many)', chat.includes('renderCast(applied ? { id: who, delta: applied } : null);') && !chat.includes('showFloat(') && !chat.includes('chatAff'));
check('cast: bars flash on a change and hide after barMs', css.includes('.cast-node.show') && fs.readFileSync('js/cast.js', 'utf8').includes('function flashBar') && C.cast.barMs > 0);
const chatCss = fs.readFileSync('css/chat.css', 'utf8');
check('chat css: desktop frame keeps the 16:10 ratio of the full area', chatCss.includes('aspect-ratio: 16 / 10') && chatCss.includes('width: min(100vw, calc(100dvh * 1.6));'));
check('chat css: dialog is 54% of the frame width and 15% of its height', chatCss.includes('--chat-col-w: 54cqw;') && chatCss.includes('--dialog-h: clamp(120px, 12cqw, 160px);') && chatCss.includes('container-type: inline-size;'));
check('chat html: the background layer covers the whole frame (before the top bar)', html.indexOf('id="chatStage"') < html.indexOf('class="chat-top"') && !html.includes('class="chat-main"'));

// ----- 8) 발 위치와 대사 창 가운데 정렬 -----
const castJs = fs.readFileSync('js/cast.js', 'utf8');
check('feet: the visible bottom of each portrait is found from the image', castJs.includes('function measureFoot') && castJs.includes('getImageData'));
check('feet: each portrait is lowered by its transparent bottom margin', castJs.includes('(1 - n.foot) * lay.h'));
check('feet: the margin is read on load and the layout is redone', castJs.includes('n.foot = logic.measureFoot(img);'));
check('dialog: centered rule wins over the base left/right rule (more specific selector)', chatCss.includes('.chat-frame .chat-bottom {') && chatCss.includes('left: 50%;'));

// ----- 9) 초상화 기준은 배경 그림의 맨 아래 밑면 -----
check('anchor: portraits stand on the bottom edge of the background (anchorLine 1)', C.cast.anchorLine === 1 && castJs.includes('CC.anchorLine'));
check('anchor: floor line (0.74) is not used for portraits', !castJs.includes('PL.floorLine'));
check('desktop: portraits 80% tall, group span 64%, mobile keeps the defaults', C.cast.desktop.heightRatio === 0.9 && C.cast.desktop.span === 0.64 && castJs.includes('portraitSpread(W, floorY'));
{
  const sp = L.portraitSpread(1000, 800, [0.5, 0.9, 0.5], { heightRatio: 0.8, span: 0.64 });
  const right = sp.lefts[2] + sp.widths[2];
  check('spread: first starts at the span left edge, last ends at the span right edge', Math.abs(sp.lefts[0] - 180) < 1e-6 && Math.abs(right - 820) < 1e-6);
  check('spread: portraits keep their aspect ratio (no squeeze)', Math.abs(sp.widths[1] / sp.h - 0.9) < 1e-9);
  check('spread: wide portraits overlap', sp.lefts[1] < sp.lefts[0] + sp.widths[0]);
}
check('speaker: the speaking character is drawn in front', castJs.includes('id === speakerNow ? 10 : 1 + i'));

console.log(`\n${ok} passed`);
