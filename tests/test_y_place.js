// 5단계: 장소 화면 로직 (화면 없이 검사). 버튼 규칙, 걷기, 클릭 반응, 이름 공개, 배경, 흐름 연결.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js', 'place.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, P = G.Places, C = G.CONFIG, L = G.Place.logic;
const fixed = r => () => r;
const bar = P.byId('bar'), hut = P.byId('shabby_house'), lake = P.byId('small_lake');
const near = (a, b) => Math.abs(a - b) < 1e-9;

// ----- 1) 하단 버튼 규칙 -----
check('buttons: 인원 있음, 시작 전 → 대화하기 + 시간 보내기', (() => {
  const b = L.buttonsFor(bar, { placeId: 'bar', members: [{ id: 'b' }], talkStarted: false });
  return b.talk && b.skip;
})());
check('buttons: 인원 없음 → 시간 보내기만 (대화하기 없음)', (() => {
  const b = L.buttonsFor(hut, { placeId: 'shabby_house', members: [] });
  return !b.talk && b.skip && !b.act;
})());
check('buttons: 행동 가능 장소 → 행동 함께 표시', L.buttonsFor(lake, { members: [{ id: 'a' }] }).act === true);
check('buttons: 행동 불가 장소(콘서트홀) → 행동 없음', L.buttonsFor(P.byId('concert_hall'), { members: [{ id: 'c' }] }).act === false);
check('buttons: 대화를 시작하면 행동과 시간 보내기 숨김', (() => {
  const b = L.buttonsFor(lake, { members: [{ id: 'a' }], talkStarted: true });
  return !b.act && !b.skip && !b.talk;
})());
check('buttons: 행동을 한 뒤에는 행동 숨김 (대화하기와 시간 보내기는 남음)', (() => {
  const b = L.buttonsFor(lake, { members: [{ id: 'a' }], actionUsed: true });
  return !b.act && b.talk && b.skip;
})());

// ----- 2) 걷기 범위와 쉬기 -----
check('clampX: 바닥 밖으로 나가지 않는다', L.clampX(-50) === C.place.floorMin && L.clampX(500) === C.place.floorMax && L.clampX(40) === 40);

{
  const rng = fixed(0.5);
  const w = L.newWalker('a', 50, 30);
  check('walker: starts resting at its place', w.phase === 'rest' && w.x === 50);
  L.tick(w, 10, rng);
  check('walker: picks a target inside the floor once rest ends', w.phase === 'walk' && w.target >= C.place.floorMin && w.target <= C.place.floorMax);
  let escaped = false;
  for (let i = 0; i < 4000; i++) {
    L.tick(w, C.place.tickMs, () => Math.random());
    if (w.x < C.place.floorMin - 1e-9 || w.x > C.place.floorMax + 1e-9) escaped = true;
  }
  check('walker: over a long wander it never leaves the floor', !escaped);
}
{
  const w = L.newWalker('b', 10, 30);
  w.phase = 'walk'; w.target = 10.5;
  L.tick(w, 1000, fixed(0));
  check('walker: arrives exactly at the target and then rests', w.x === 10.5 && w.phase === 'rest' && w.restLeft >= C.place.restMin);
}

// ----- 3) 바닥 탭: 가장 가까운 캐릭터가 걸어간다 -----
{
  const ws = [L.newWalker('a', 20, 30), L.newWalker('c', 70, 30)];
  L.tapFloor(ws, 60);
  check('floor tap: the nearest walker goes there', ws[1].phase === 'walk' && near(ws[1].target, 60) && ws[0].phase === 'rest');
  L.tapFloor(ws, 200);
  check('floor tap: target is clamped to the floor', ws[1].target === C.place.floorMax);
}
{
  const ws = [L.newWalker('a', 50, 30)];
  L.pressWalker(ws[0]);
  L.tapFloor(ws, 10);
  check('floor tap: ignored while the walker is reacting', ws[0].phase === 'react' && ws[0].target === null);
}

// ----- 4) 클릭 반응 -----
check('mood: value at or below angryMax → angry', L.reactionMood(C.mood.angryMax) === 'angry');
check('mood: just above angryMax → none', L.reactionMood(C.mood.angryMax + 1) === null);
check('mood: value at or above happyMin → happy', L.reactionMood(C.mood.happyMin) === 'happy');
check('mood: just below happyMin → none', L.reactionMood(C.mood.happyMin - 1) === null);

check('click steps: middle value has only the click image', (() => {
  const s = L.clickSteps(40);
  return s.length === 1 && s[0].img === 'click' && s[0].ms === C.images.sdClickMs;
})());
check('click steps: low value adds an angry extra step', (() => {
  const s = L.clickSteps(10);
  return s.length === 2 && s[1].img === 'angry' && s[1].ms === C.place.clickExtraMs;
})());
check('click steps: high value adds a happy extra step', L.clickSteps(90)[1].img === 'happy');

{
  const w = L.newWalker('c', 40, 40);
  w.phase = 'walk'; w.target = 80;
  L.pressWalker(w);
  check('press while walking: stops and starts reacting', w.phase === 'react' && w.target === null && L.currentImg(w) === 'click');
  w.stepLeft = 5;
  L.pressWalker(w);
  check('press during reaction: restarts the click count from 1 second', w.steps.length === 1 && w.stepLeft === C.images.sdClickMs && w.phase === 'react');
  // 클릭 이미지 시간이 끝나면 (호감도 중간값이라 추가 반응 없음) 쉬기로 넘어간다
  L.tick(w, C.images.sdClickMs + 1, fixed(0));
  check('react: after the click image it pauses on neutral', w.phase === 'pause' && L.currentImg(w) === 'neutral');
  L.tick(w, C.place.pauseMs + 1, fixed(0));
  check('react: after the pause it resumes wandering (rest → walk)', w.phase === 'rest' && w.restLeft === 0);
  L.tick(w, C.place.tickMs, fixed(0.3));
  check('react: wandering resumes with a new target', w.phase === 'walk' && w.target !== null);
}
{
  // 호감도 추가 반응: click → 추가 표정 → neutral → 대기 → 재개
  const w = L.newWalker('a', 40, 5);
  L.pressWalker(w);
  L.tick(w, C.images.sdClickMs + 1, fixed(0));
  check('extra reaction: after click the angry face shows', w.phase === 'react' && L.currentImg(w) === 'angry');
  L.tick(w, C.place.clickExtraMs + 1, fixed(0));
  check('extra reaction: after the angry face it pauses on neutral', w.phase === 'pause' && L.currentImg(w) === 'neutral');
}

// ----- 5) 이름 공개 (그 장소에서 만났을 때만) -----
check('name: unknown before meeting here → ?', L.nameLabel(S.createState(), 'bar', 'b') === '?');
check('name: known at the place where met', L.nameLabel({ metAt: { bar: { b: true } } }, 'bar', 'b') === '레이시');
check('name: meeting elsewhere does not reveal it here', L.nameLabel({ metAt: { small_lake: { b: true } } }, 'bar', 'b') === '?');

// ----- 6) 배경 파일 (하늘·바닥 × 데스크탑·모바일, 천악계는 게임 낮에 밤 그림) -----
check('bg: 천상계 낮 데스크탑 하늘', L.bgFor(P.byId('market'), '낮', 'sky', 'desktop') === 'bg/market_day_desktop_sky.png');
check('bg: 천상계 밤 모바일 바닥', L.bgFor(P.byId('market'), '밤', 'floor', 'mobile') === 'bg/market_night_mobile_floor.png');
check('bg: 천악계 낮 → night (flipSlots)', L.bgFor(bar, '낮', 'sky', 'desktop') === 'bg/bar_night_desktop_sky.png');
check('bg: 천악계 밤 → day (flipSlots)', L.bgFor(bar, '밤', 'floor', 'mobile') === 'bg/bar_day_mobile_floor.png');
check('bg: 림보 장소도 같은 규칙', L.bgFor(P.byId('dark_forest'), '낮', 'sky', 'desktop') === 'bg/dark_forest_day_desktop_sky.png');
check('bg: 기본값은 데스크탑 하늘', L.bgFor(P.byId('market'), '낮') === 'bg/market_day_desktop_sky.png');

// ----- 7) SD 파일 경로 -----
check('sd: normal file for the default face', L.sdSrc('a', 'neutral').primary === 'sd/a_sd_neutral.png' && L.sdSrc('a', 'neutral').candidates.length === 1);
check('sd: 파시아 form file first, base file second', (() => {
  const s = L.sdSrc('d', 'click', 'kid');
  return s.candidates[0] === 'sd/d_kid_sd_click.png' && s.candidates[1] === 'sd/d_sd_click.png';
})());
check('sd: walk falls back to neutral when the walk file is missing', (() => {
  const s = L.sdSrc('b', 'walk');
  return s.candidates.join() === 'sd/b_sd_walk.png,sd/b_sd_neutral.png';
})());

// ----- 7-2) 걷는 중 walk / neutral 1초 교대 -----
{
  const w = L.newWalker('a', 20, 30);
  L.tapFloor([w], 80);
  check('walk frames: walking starts on walk', w.phase === 'walk' && L.currentImg(w) === 'walk');
  L.tick(w, C.place.walkFrameMs - 50, fixed(0));
  check('walk frames: still walk just before 1 second', L.currentImg(w) === 'walk');
  L.tick(w, 100, fixed(0));
  check('walk frames: switches to neutral after 1 second', L.currentImg(w) === 'neutral' && w.phase === 'walk');
  L.tick(w, C.place.walkFrameMs, fixed(0));
  check('walk frames: back to walk after another second', L.currentImg(w) === 'walk');
}
{
  const w = L.newWalker('b', 50, 30);
  w.phase = 'walk'; w.target = 52; w.frameOn = true; w.frameLeft = 500;
  L.tick(w, 1000, fixed(0));
  check('walk frames: resting is neutral only', w.phase === 'rest' && L.currentImg(w) === 'neutral');
}
{
  const w = L.newWalker('c', 40, 40);
  w.phase = 'walk'; w.target = 80; w.frameOn = true;
  L.pressWalker(w);
  check('walk frames: pressing stops the alternation (click image shows)', L.currentImg(w) === 'click');
}

// ----- 7-3) 좌우 방향과 걸음 뛰기 -----
check('facing: starts facing left (original art)', L.newWalker('a', 50, 30).facing === 'left');
{
  const w = L.newWalker('a', 20, 30);
  L.tapFloor([w], 80);
  L.tick(w, 50, fixed(0));
  check('facing: walking right turns right', w.facing === 'right');
  L.tapFloor([w], 5);
  L.tick(w, 50, fixed(0));
  check('facing: walking left turns back to left', w.facing === 'left');
}
{
  const w = L.newWalker('b', 50, 30);
  L.tapFloor([w], 90);
  L.tick(w, 50, fixed(0));
  L.pressWalker(w);
  L.tick(w, C.images.sdClickMs + 1, fixed(0));
  check('facing: reaction keeps the last walking direction', w.facing === 'right');
}
check('hop: walking hops continuously', L.hopping({ phase: 'walk' }) === true);
check('hop: resting, reacting, pausing do not hop', ['rest', 'react', 'pause'].every(p => L.hopping({ phase: p }) === false));
check('speed: mobile uses walkPerSec', L.walkSpeed(false) === C.place.walkPerSec);
check('speed: desktop uses the slower walkPerSecDesktop', L.walkSpeed(true) === C.place.walkPerSecDesktop && C.place.walkPerSecDesktop < C.place.walkPerSec);
{
  const w = L.newWalker('c', 10, 30);
  L.tapFloor([w], 90);
  L.tick(w, 1000, fixed(0), C.place.walkPerSecDesktop);
  check('speed: desktop walker moves less in the same time', Math.abs(w.x - (10 + C.place.walkPerSecDesktop)) < 1e-9);
}
check('config: hop height and time are set', C.place.hopPx > 0 && C.place.hopMs > 0);
check('config: hop and walk swap share the 0.7 second rhythm', C.place.hopMs === 700 && C.place.walkFrameMs === 700);

// ----- 7-6) 바닥선: 기기와 칸 크기가 달라도 SD 발은 그림의 바닥선에 닿는다 -----
{
  const line = C.place.floorLine;
  // 데스크탑과 같은 16:10 칸: 바닥선은 칸 높이의 (1 - 0.74) 위치
  const d = L.floorBottomPx(948, 592, 1600, 1000, line);
  check('floor: 16:10 box puts feet at the floor line (26% from the bottom)', Math.abs(d - 592 * (1 - line)) < 1);
  // 모바일: 높이는 데스크탑과 같은 1000px로 두고 폭만 좁게 자른 그림 → 같은 비율 위치
  const m = L.floorBottomPx(390, 520, 800, 1000, line);
  check('floor: a width-cropped image with the same height gives the same floor position', Math.abs(m - 520 * (1 - line)) < 1);
  // 모바일 세로 그림(1000x1400)을 세로 칸에 덮을 때도 바닥선은 칸 안에 있다
  const v = L.floorBottomPx(390, 520, 1000, 1400, line);
  check('floor: portrait mobile image keeps the feet inside the box', v > 0 && v < 520);
  // 칸 높이가 달라도 발 위치는 칸 높이에 비례한다 (같은 16:10 칸)
  const d2 = L.floorBottomPx(1264, 790, 1600, 1000, line);
  check('floor: a bigger 16:10 box scales the feet position', Math.abs(d2 - 790 * (1 - line)) < 1);
}
check('config: floor line and fallback sizes are set', C.place.floorLine > 0 && C.place.floorLine < 1 && C.place.bgSizeFallback.mobile.h === 1400);
{
  const js = fs.readFileSync('js/place.js', 'utf8');
  check('place: SD position follows the floor line after every paint and resize', js.includes('layoutFloor();') && js.includes("window.addEventListener('resize'"));
}

// ----- 7-5) 클릭 눌림 -----
{
  const w = L.newWalker('a', 40, 30);
  const before = w.pressSeq;
  L.pressWalker(w);
  check('squash: a press starts a new squash', w.pressSeq === before + 1 && L.pressed(w));
  L.pressWalker(w);
  check('squash: a press during the reaction restarts the squash', w.pressSeq === before + 2 && L.pressed(w));
  L.tick(w, C.images.sdClickMs + 1, fixed(0));
  check('squash: only the reaction phase is pressed', !L.pressed(w));
}
check('config: squash time is set', C.place.squashMs > 0);

// ----- 7-6) 연속 클릭과 감정 그림 뿅 -----
{
  const w = L.newWalker('a', 40, 5);           // 낮은 호감도 → 추가 반응 angry
  L.pressWalker(w);
  const pop0 = w.popSeq;
  L.tick(w, C.images.sdClickMs + 1, fixed(0));  // click 끝 → angry 그림
  check('pop: the emotion face appearing counts one pop', w.popSeq === pop0 + 1 && L.currentImg(w) === 'angry');
  L.tick(w, 100, fixed(0));
  check('pop: staying on the same face does not pop again', w.popSeq === pop0 + 1);
  L.pressWalker(w);
  L.tick(w, C.images.sdClickMs + 1, fixed(0));
  check('pop: a repeat press pops the face again', w.popSeq === pop0 + 2);
}
{
  const w = L.newWalker('b', 40, 40);          // 중간 호감도 → 추가 반응 없음
  L.pressWalker(w);
  const pop0 = w.popSeq;
  L.tick(w, C.images.sdClickMs + 1, fixed(0));
  check('pop: no extra face means no pop', w.popSeq === pop0);
}
check('config: pop time and height are set', C.place.popMs > 0 && C.place.popPx > 0);

// ----- 7-4) 배경 비율 (데스크탑 16:10)과 그림 크기 -----
{
  const css = fs.readFileSync('css/place.css', 'utf8');
  check('css: desktop stage uses the map ratio 16 / 10', css.includes('aspect-ratio: 16 / 10'));
  check('css: mobile keeps the stage fill (no ratio on small screens)', css.indexOf('aspect-ratio: 16 / 10') < css.indexOf('@media (max-width: 699px)'));
  check('css: hop animation and reduced-motion guard exist', css.includes('@keyframes placeHop') && css.includes('prefers-reduced-motion'));
  check('css: squash animation exists and is turned off by reduced motion', css.includes('@keyframes placeSquash') && css.includes('img.hop, .place-sd img.squash, .place-sd img.pop'));
  check('css: pop animation exists (up, then back)', css.includes('@keyframes placePop') && css.includes('translate: 0 calc(var(--pop-px'));
  const html = fs.readFileSync('index.html', 'utf8');
  check('html: place stage has an id for the hop variables', html.includes('id="placeStage"'));
  check('html: floor layer sits above the SD layer', html.includes('id="placeFg"') && html.indexOf('id="placeFg"') > html.indexOf('id="placeSds"'));
  check('css: sky is behind the SD (z 0 < 1) and floor in front (z 2)', css.includes('.place-sds { position: absolute; inset: 0; pointer-events: none; z-index: 1; }') && css.includes('.place-fg { position: absolute; inset: 0; pointer-events: none; z-index: 2; }'));
}

// ----- 8) 흐름 연결 (main.js와 장소 화면) -----
const main = fs.readFileSync('js/main.js', 'utf8');
const body = (name, next) => main.slice(main.indexOf('function ' + name), main.indexOf('function ' + next));
const goPlaceSrc = body('goPlace', 'skipSlot');
check('flow: 여기로 가기 opens the place screen and does not start a talk', goPlaceSrc.includes('G.Place.enter()') && !goPlaceSrc.includes('startTalk'));
check('flow: 시간 보내기 leaves the place and commits the slot', body('skipSlot', 'talkFromPlace').includes('G.Place.leave()') && body('skipSlot', 'talkFromPlace').includes('G.Day.commit(null)'));
check('flow: 대화하기 marks the talk as started before chatting', body('talkFromPlace', 'resumeTalk').includes('talkStarted = true') || main.includes('d.visit.talkStarted = true'));
check('flow: home leaves the place screen first', body('goHome', 'showResume').includes('G.Place.leave()'));
check('flow: home reopens the place screen when a visit is unfinished', main.includes('if (S.get().visit) G.Place.enter();'));

// ----- 9) 설정과 구조 -----
check('config: place block has floor range and timing', C.place && C.place.floorMin < C.place.floorMax && C.place.tickMs > 0 && C.place.pauseMs > 0);
const html = fs.readFileSync('index.html', 'utf8');
check('index: place screen exists', html.includes('id="screen-place"'));
check('index: place.js loads after map.js', html.indexOf('js/place.js') > html.indexOf('js/map.js') && html.indexOf('js/place.js') > 0);
check('index: place.css is linked', html.includes('css/place.css'));
check('index: no leftover 임시 시간 보내기 text in the map flow', !main.includes('아무도 없어서'));
const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 12장 장소 화면이 있다', design.includes('## 12. 장소 화면'));
check('design: 9장 이미지 규칙은 한 번만 있다', design.split('## 9. 이미지 규칙').length === 2);

console.log(`\n${ok} passed`);
