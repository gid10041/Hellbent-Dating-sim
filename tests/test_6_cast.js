// 6단계: 대화 화면 초상화 정렬, 파일 후보, 파시아 모습, 배경 층 순서, 화면 연결.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js', 'place.js', 'ui.js', 'cast.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, L = G.Cast.logic;
const cfg = C.cast;

// ----- 1) 초상화 정렬 (18장: 데스크톱은 폭 제한 안에서 겹침, 모바일은 칸 높이에 꽉 채움) -----
const D = Object.assign({}, cfg, cfg.desktop);
{
  const lay = L.portraitSpread(600, 500, [0.5, 0.5], D);   // 높이 450, 폭 225씩
  check('spread: two portraits share one height (floor × heightRatio)', Math.abs(lay.h - 450) < 1e-9);
  check('spread: two portraits 300px apart (ideal pitch, 18.1)', Math.abs((lay.lefts[1] - lay.lefts[0]) - 300) < 1e-6);
  const center = (lay.lefts[0] + lay.lefts[1] + 225) / 2;
  check('spread: the group is centered in the box', Math.abs(center - 300) < 1e-6);
}
{
  const lay = L.portraitSpread(600, 500, [0.5, 0.5, 0.5, 0.5], D);   // 넷: 칸이 부족해 더 겹친다
  check('spread: four people overlap when the box is short of room', lay.lefts[1] - lay.lefts[0] < 225);
  check('spread: four people keep an even pitch', Math.abs((lay.lefts[3] - lay.lefts[0]) / 3 - (lay.lefts[1] - lay.lefts[0])) < 1e-6);
}
{
  const lay = L.portraitSpread(600, 500, [0.4, 0.9, 0.6], D);
  check('spread: different widths keep one common height', lay.widths.length === 3 && lay.h > 0);
  check('spread: wider character gets a wider box', lay.widths[1] > lay.widths[0] && Math.abs(lay.widths[1] / 0.9 - lay.widths[0] / 0.4) < 1e-6);
}
check('spread: empty list gives nothing', L.portraitSpread(600, 500, [], D).widths.length === 0);
check('spread: a single portrait is centered', (() => {
  const lay = L.portraitSpread(600, 500, [0.5], D);
  return Math.abs(lay.lefts[0] - (600 - lay.widths[0]) / 2) < 1e-9;
})());
check('fill (mobile): the portrait fills the box height (heightRatio 1)', (() => {
  const lay = L.portraitFill(390, 520, [0.5], C.cast.mobile);
  return Math.abs(lay.h - 520) < 1e-9 && Math.abs(lay.widths[0] - 260) < 1e-9;
})());
check('fill (mobile): a single portrait is centered (sides may be cut)', (() => {
  const lay = L.portraitFill(390, 520, [0.5], C.cast.mobile);
  return Math.abs(lay.lefts[0] - (390 - 260) / 2) < 1e-9;
})());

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
check('config: cast layout values are set', cfg.heightRatio > 0 && cfg.heightRatio <= 1 && cfg.desktop.span > 0 && cfg.desktop.span <= 1 && cfg.mobile.heightRatio > 0);

// ----- 4) 화면 구조와 층 순서 -----
const html = fs.readFileSync('index.html', 'utf8');
check('html: chat stage has sky, floor and cast layers', ['chatStage', 'chatSky', 'chatFloor', 'chatCast'].every(id => html.includes(`id="${id}"`)));
check('html: old single portrait and side SD column are gone', !html.includes('chatPortrait') && !html.includes('chatMembers'));
check('html: cast.js loads before chat.js and after place.js', html.indexOf('js/place.js') < html.indexOf('js/cast.js') && html.indexOf('js/cast.js') < html.indexOf('js/chat.js'));
check('html: cast.css is linked', html.includes('css/cast.css'));
const castJs = fs.readFileSync('js/cast.js', 'utf8');
const css = fs.readFileSync('css/cast.css', 'utf8');
check('css: sky is at the back (z 0)', css.includes('.chat-sky { z-index: 0;'));
check('css: floor is in the middle (z 1), under the characters', css.includes('.chat-floor { z-index: 1;'));
check('css: characters are on top (z 2)', css.includes('.chat-cast { position: absolute; inset: 0; z-index: 2;'));
check('css: dimmed non-speakers use brightness and a smaller scale, not opacity', css.includes('.cast-node.dim img { filter: brightness(') && css.includes('.cast-node.dim { transform: scale(') && !css.includes('opacity: .45'));
check('css: no pop animation (removed)', !css.includes('castPop') && !css.includes('.cast-node.pop'));
check('dim: the speaker returns to full size and brightness (smooth transition)', css.includes('transition: transform .45s') && css.includes('transition: filter .45s'));
check('dim: config holds the scale and brightness values', C.cast.dimScale > 0 && C.cast.dimScale < 1 && C.cast.dimBrightness > 0 && C.cast.dimBrightness < 1);
check('dim: scale is anchored at the real foot position (feet stay on the bottom edge)', fs.readFileSync('js/cast.js', 'utf8').includes('n.wrap.style.transformOrigin = `50% ${n.foot * 100}%`'));
check('css: no reduced-motion rule is needed for the pop anymore', !css.includes('.cast-node.pop'));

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

// ----- 7) 호감도 바 (18.3): 캐릭터 왼쪽, 모든 바 같은 높이, 변화가 있을 때만 -----
check('bars: all bars share one height (barTop) and sit at each portrait left edge', castJs.includes('n.bar.style.top = barTopPx') && castJs.includes('n.bar.style.left = (mobile ? 8 : lay.lefts[i])'));
check('bars: bars are placed on the cast layer, not inside the portrait', castJs.includes('castEl.appendChild(n.bar)') && castJs.includes('wrap.appendChild(img);') && !castJs.includes('wrap.append(img, bar)'));
check('css: bars are hidden until a change shows them', css.includes('.cast-bar { position: absolute;') && css.includes('opacity: 0;') && css.includes('.cast-bar.show { opacity: 1; }'));
check('html: the fixed gauge is removed', !html.includes('chatGauge') && !html.includes('chat-gauge'));
check('cast: portraits are anchored to the floor line (bottom set, image bottom-aligned)', chat.length > 0 && fs.readFileSync('js/cast.js', 'utf8').includes("n.wrap.style.bottom = (base - (1 - n.foot) * lay.h) + 'px';") && css.includes('.cast-node img { position: absolute; left: 0; bottom: 0;'));
check('cast: relayout when the box size changes (ResizeObserver)', fs.readFileSync('js/cast.js', 'utf8').includes('new ResizeObserver'));
check('chat: every affection change goes to the cast (no fixed gauge, one or many)', chat.includes('renderCast(applied ? { id: who, delta: applied } : null);') && !chat.includes('showFloat(') && !chat.includes('chatAff'));
check('cast: bars flash on a change and hide after barMs', css.includes('.cast-bar.show') && fs.readFileSync('js/cast.js', 'utf8').includes('function flashBar') && C.cast.barMs > 0);
const chatCss = fs.readFileSync('css/chat.css', 'utf8');
check('chat css: desktop frame keeps the 16:10 ratio of the full area', chatCss.includes('aspect-ratio: 16 / 10') && chatCss.includes('width: min(100vw, calc(100dvh * 1.6));'));
check('chat css: dialog is 54% of the frame width and 15% of its height', chatCss.includes('--chat-col-w: 54cqw;') && chatCss.includes('--dialog-h: clamp(120px, 12cqw, 160px);') && chatCss.includes('container-type: inline-size;'));
check('chat html: the background layer covers the whole frame (before the top bar)', html.indexOf('id="chatStage"') < html.indexOf('class="chat-top"') && !html.includes('class="chat-main"'));

// ----- 8) 발 위치와 대사 창 가운데 정렬 -----
check('feet: the visible bottom of each portrait is found from the image', castJs.includes('function measureFoot') && castJs.includes('getImageData'));
check('feet: each portrait is lowered by its transparent bottom margin', castJs.includes('(1 - n.foot) * lay.h'));
check('feet: the margin is read on load and the layout is redone', castJs.includes('n.foot = logic.measureFoot(img);'));
check('dialog: centered rule wins over the base left/right rule (more specific selector)', chatCss.includes('.chat-frame .chat-bottom {') && chatCss.includes('left: 50%;'));

// ----- 9) 초상화 기준은 배경 그림의 맨 아래 밑면 -----
check('anchor: portraits stand on the bottom edge of the background (anchorLine 1)', C.cast.anchorLine === 1 && castJs.includes('CC.anchorLine'));
check('anchor: floor line (0.74) is not used for portraits', !castJs.includes('PL.floorLine'));
check('desktop: span 0.96 (1.5x of 0.64), extra per person, max 1, ideal pitch 300', C.cast.desktop.heightRatio === 0.9 && C.cast.desktop.span === 0.96 && C.cast.desktop.extraSpan === 0.02 && C.cast.desktop.maxSpan === 1 && C.cast.desktop.idealPitch === 300 && castJs.includes('portraitSpread(W, floorY'));
{
  const sp = L.portraitSpread(1000, 800, [0.5, 0.9, 0.5], { heightRatio: 0.8, span: 0.64, idealPitch: 300 });
  check('spread: wide portraits overlap when the box is short of room', sp.lefts[1] < sp.lefts[0] + sp.widths[0]);
  check('spread: portraits keep their aspect ratio (no squeeze)', Math.abs(sp.widths[1] / sp.h - 0.9) < 1e-9);
}
check('speaker: the speaking character is drawn in front', castJs.includes('id === speakerNow ? 10 : 1 + i'));

// ----- 10) 발언권 전환: 커지고 작아지는 전환만 (뿅 없음) -----
const cjs = fs.readFileSync('js/cast.js', 'utf8');
check('turn: the speaker and the others toggle the dim class (smooth CSS transition)', cjs.includes("n.wrap.classList.toggle('dim', !mobile && id !== speaker)") && css.includes('transition: transform .45s'));
check('turn: no pop function or pop class in the cast', !cjs.includes('function pop') && !cjs.includes('growThenPop') && !cjs.includes("'pop'"));
check('turn: already placed portraits are not moved (animations stay put)', cjs.includes('if (n.wrap.parentNode !== castEl) castEl.appendChild(n.wrap);'));

// ----- 11) 대화 화면 상단 배치 -----
const top = html.slice(html.indexOf('class="chat-top"'), html.indexOf('class="chat-bottom"'));
check('top: 대화 마치기 is on the left', top.indexOf('btnChatEnd') < top.indexOf('chat-center'));
check('top: history, save, load, then settings on the right (settings last)', top.indexOf('btnChatHistory') > top.indexOf('chat-center') && top.indexOf('btnChatHistory') < top.indexOf('btnChatSave') && top.indexOf('btnChatSave') < top.indexOf('btnChatLoad') && top.indexOf('btnChatLoad') < top.indexOf('btnChatSettings'));
check('top: a two-line center with Day (larger) above the turn count', top.indexOf('id="chatDay"') < top.indexOf('id="chatTurn"') && chatCss.includes('.chat-day { font-size: 18px;'));
check('top: the grid keeps the center column in the middle', chatCss.includes('grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);'));
check('chat: the Day line uses the same text as the map', chat.includes("`Day ${st.day} · ${st.slot} ${st.slot === '낮' ? '☀' : '☾'}`"));

// ----- 12) 이어하기 문구와 모바일 상단 배치 -----
const mainJs = fs.readFileSync('js/main.js', 'utf8');
check('resume: the text lists every participant (not only the partner)', mainJs.includes('G.State.participantsOf(s)') && mainJs.includes("names.join(', ')") && !mainJs.includes('ch.name}${waWith(ch.name)}'));
check('resume: the 와/과 ending follows the last name', mainJs.includes('waWith(last)'));
check('mobile top: the center text sits next to the 대화 마치기 side, away from the buttons', chatCss.includes('.chat-top { grid-template-columns: auto minmax(0, 1fr) auto;') && chatCss.includes('.chat-center { justify-self: start;'));

// ----- 13) 초상화 이름표 없음 -----
check('name tag: removed from the portraits (no cast-tag in code or CSS)', !cjs.includes('cast-tag') && !css.includes('cast-tag'));

console.log(`\n${ok} passed`);
