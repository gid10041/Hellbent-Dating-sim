// 21장 2차: 풀 수색 (무리 반짝임, 빛 판정, 은은한 빛, 2초 꾹 누르기 확대, 자동 취소, 연결).
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'gather.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, F = G.Gather, CFG = C.minigames.gather;
const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };
const W = CFG.weights;

// ----- 설정 -----
check('config: 제한 시간 20초', CFG.timeLimit === 20);
check('config: 무리 3개, 무리당 3개 (총 9개, 이전 14개보다 적다)', CFG.clusterCount === 3 && CFG.perCluster === 3 && CFG.clusterCount * CFG.perCluster < 14);
check('config: 빛 원 64px, 무리 빛 130px, 꾹 누르기 40px 안, 2초', CFG.lensRadius === 64 && CFG.hintRange === 130 && CFG.glowZone === 40 && CFG.holdMs === 2000);
check('config: 확대는 화면 긴 쪽의 0.75, 풀숲은 화면의 2배, 슬라이드 140px/초', CFG.zoomRatio === 0.75 && CFG.worldRatio === 2 && CFG.slideSpeed === 140);
check('config: 종류별 확률 합 100', Object.values(W).reduce((a, b) => a + b, 0) === 100);
check('config: 풀 수색 행동 준비됨', C.actions.gather.ready === true);

// ----- 확률 -----
check('pick: 0.49 → 일반 풀', F.pickKind(seq([0.49]), W) === 'grass');
check('pick: 0.5 → 꽃', F.pickKind(seq([0.5]), W) === 'flower');
check('pick: 0.75 → 은빛 풀', F.pickKind(seq([0.75]), W) === 'silver_grass');
check('pick: 0.9 → 네잎 풀', F.pickKind(seq([0.9]), W) === 'four_leaf_grass');

// ----- 세션 만들기 (무리) -----
const sess = F.makeSession({ rnd: seq([0.2, 0.7, 0.4, 0.9, 0.5, 0.3]), clusterCount: 3, perCluster: 3, spread: 26, worldW: 800, worldH: 300, radius: 64, zoomRadius: 300, weights: W });
check('session: 무리 3개, 반짝임 9개', sess.clusters.length === 3 && sess.sparkles.length === 9);
check('session: 무리마다 반짝임 3개', sess.clusters.every(c => c.ids.length === 3));
check('session: 반짝임은 자기 무리 근처에 흩어진다 (반경 안)', sess.sparkles.every(sp => {
  const c = sess.clusters[sp.cluster];
  return Math.hypot(sp.x - c.x, sp.y - c.y) <= 26 * Math.SQRT2 + 1e-9;
}));
check('session: 무리는 풀숲 안에 있다', sess.clusters.every(c => c.x > 0 && c.x < 800 && c.y > 0 && c.y < 300));
check('session: 무리는 가로로 흩어져 있다 (겹치지 않음)', (() => {
  const xs = sess.clusters.map(c => c.x).sort((a, b) => a - b);
  return xs[1] - xs[0] > 100 && xs[2] - xs[1] > 100;
})());
check('session: 처음엔 확대 중이 아니다', sess.zoom === null);

// ----- 빛 안 판정 -----
check('lit: 반지름 안은 빛 안', F.isLit({ x: 10, y: 10 }, { x: 10, y: 10 }, 64));
check('lit: 밖은 빛 밖', !F.isLit({ x: 200, y: 10 }, { x: 10, y: 10 }, 64));

// ----- 은은한 빛 (빛 원이 가까울수록 진하다) -----
const c0 = sess.clusters[0];
const hs = F.hintStrength(sess, { x: c0.x, y: c0.y }, 130);
check('hint: 빛 원이 무리 가운데에 있으면 가장 진하다 (1)', hs[0] === 1);
const far = F.hintStrength(sess, { x: c0.x + 500, y: c0.y }, 130);
check('hint: 멀면 보이지 않는다 (0)', far[0] === 0);
const mid = F.hintStrength(sess, { x: c0.x + 65, y: c0.y }, 130);
check('hint: 중간 거리는 그 사이 세기', mid[0] > 0 && mid[0] < 1);
check('hint: 빛이 없으면 빈 값', Object.keys(F.hintStrength(sess, null, 130)).length === 0);

// ----- 2초 꾹 누르기 (무리 가운데 근처에서만) -----
check('hold: 무리 가운데 근처에서 꾹 누르기가 시작된다', F.holdCluster(sess, { x: c0.x + 10, y: c0.y }, 40).id === 0);
check('hold: 무리에서 멀면 시작되지 않는다', F.holdCluster(sess, { x: c0.x + 80, y: c0.y }, 40) === null);
check('hold: 빛이 없으면 시작되지 않는다', F.holdCluster(sess, null, 40) === null);

// ----- 확대 -----
const z = F.makeSession({ rnd: seq([0.2, 0.7, 0.4, 0.9, 0.5, 0.3]), clusterCount: 3, perCluster: 3, spread: 26, worldW: 800, worldH: 300, radius: 64, zoomRadius: 300, weights: W });
check('zoom: 확대를 시작한다', F.startZoom(z, 1) === true && z.zoom === 1);
check('zoom: 확대 중에는 다른 무리 확대를 시작하지 않는다', F.startZoom(z, 2) === false);
check('zoom: 확대 중에는 반지름이 화면 크기 (zoomRadius)', F.effectiveRadius(z) === 300);
check('zoom: 확대 중에는 은은한 빛이 보이지 않는다', Object.keys(F.hintStrength(z, { x: z.clusters[1].x, y: z.clusters[1].y }, 130)).length === 0);
check('zoom: 확대 중에는 다른 무리 꾹 누르기가 안 된다', F.holdCluster(z, { x: z.clusters[2].x, y: z.clusters[2].y }, 40) === null);
const cz = z.clusters[1];
check('zoom: 확대하면 그 무리의 반짝임이 보인다', z.sparkles.filter(sp => sp.cluster === 1).every(sp => F.visible(z, sp, { x: cz.x, y: cz.y })));
check('zoom: 확대 중 다른 무리의 반짝임은 화면이 커도 안 보인다', z.sparkles.filter(sp => sp.cluster !== 1).every(sp => !F.visible(z, sp, { x: cz.x, y: cz.y })));

// 탭: 확대 중 무리 반짝임 세 개를 모두 모으면 확대가 자동으로 취소된다
const ids1 = z.clusters[1].ids;
const light1 = { x: cz.x, y: cz.y };
const r1 = F.tap(z, ids1[0], light1);
check('zoom tap: 보이는 반짝임은 채집된다', r1 && r1.kind && r1.zoomEnded === false);
check('zoom tap: 같은 반짝임은 한 번만', F.tap(z, ids1[0], light1) === null);
check('zoom tap: 다른 무리 반짝임은 확대 중 탭해도 무시', F.tap(z, z.clusters[0].ids[0], light1) === null);
F.tap(z, ids1[1], light1);
const r3 = F.tap(z, ids1[2], light1);
check('zoom tap: 무리를 다 모으면 확대가 자동으로 취소된다', r3 && r3.zoomEnded === true && z.zoom === null);
check('zoom: 취소 뒤 반지름은 원래 크기', F.effectiveRadius(z) === 64);
check('zoom: 모은 무리는 다시 확대할 수 없다', F.startZoom(z, 1) === false);

// ----- 보통 상태의 탭 -----
const n = F.makeSession({ rnd: seq([0.1, 0.2]), clusterCount: 3, perCluster: 3, spread: 26, worldW: 800, worldH: 300, radius: 64, zoomRadius: 300, weights: W });
const sp0 = n.sparkles[0];
check('normal: 빛 밖의 반짝임은 탭해도 무시', F.tap(n, sp0.id, { x: sp0.x + 500, y: sp0.y }) === null);
const got = F.tap(n, sp0.id, { x: sp0.x, y: sp0.y });
check('normal: 빛 안의 반짝임은 채집된다', got && n.found.length === 1);
check('normal: 확대가 아니면 zoomEnded 는 false', got.zoomEnded === false);

// ----- 결과 묶기 -----
const sum = F.summarize(['grass', 'flower', 'grass', 'four_leaf_grass', 'grass'], W);
check('summary: 같은 종류는 한 줄', sum.find(x => x.kind === 'grass').n === 3);
check('summary: 설정 순서대로', sum.map(x => x.kind).join() === 'grass,flower,four_leaf_grass');
check('summary: 아무것도 없으면 빈 목록', F.summarize([], W).length === 0);

// ----- 화면 연결 -----
const view = fs.readFileSync('js/gather_view.js', 'utf8');
const css = fs.readFileSync('css/place.css', 'utf8');
const placeJs = fs.readFileSync('js/place.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
check('view: 빛 원은 항상 그린다 (paintLens를 시작 때 호출)', view.includes('paintAll();\n    cur.raf'));
check('view: 모바일은 빛 원을 끌어 옮긴다 (pointerdown에서 시작)', view.includes("field.addEventListener('pointerdown'") && view.includes('setPointerCapture'));
check('view: PC 마우스는 움직이면 빛이 따라간다', view.includes("e.pointerType !== 'mouse'"));
check('view: 꾹 누르기 진행 바는 2초 (holdMs)', view.includes('CFG.holdMs / 1000') && view.includes('setTimeout(() => completeHold(), CFG.holdMs)'));
check('view: 진행 바는 노란색', view.includes("stroke', '#ffd23a'"));
check('view: 꾹 누르기 중 빛이 무리에서 벗어나면 취소', view.includes('cancelHold();'));
check('view: 확대는 빛 원을 무리 가운데로 옮기고 화면 크기로 키운다', view.includes('cur.light = { x: cl.x, y: cl.y };') && view.includes('tween(cur.session.zoomRadius)'));
check('view: 무리를 모으면 원래 크기로 돌아온다', view.includes('if (res.zoomEnded) tween(cur.session.radius);'));
check('view: 좌우 화살표는 누르고 있는 동안만 슬라이드', view.includes('cur.slideDir = dir') && view.includes('cur.slideDir = 0'));
check('view: 슬라이드는 풀숲 끝에서 멈춘다', view.includes('Math.min(maxOff') && view.includes('Math.max(0,'));
check('view: 반짝임은 보이는 것만 보인다 (vis 클래스)', view.includes("classList.toggle('vis'"));
check('view: 시작하면 행동을 사용한 것으로 처리', view.includes('d.visit.actionUsed = true'));
check('view: 끝나면 아이템을 넣고 사물을 다시 그린다', view.includes('G.Economy.addItem(f.kind, f.n)') && view.includes('G.Place.refreshObjects()'));
check('view: 제한 시간 0초면 끝난다', view.includes('if (left === 0) finish();'));
check('view: 풀 수색 행동을 등록한다', view.includes("G.Minigames.register('gather'"));
check('css: 무리 빛은 에어브러시 (radial-gradient)', css.includes('.mg-glow') && css.includes('radial-gradient(circle, rgba(255, 240, 170, .9)'));
check('css: 반짝임은 vis일 때만 보인다', css.includes('.mg-sparkle.vis { opacity: 1;'));
check('css: 좌우 화살표 스타일이 있다', css.includes('.mg-arrow.left') && css.includes('.mg-arrow.right'));
check('place: 떠날 때 치운다 (abort)', placeJs.includes('G.GatherView.abort()'));
check('html: 풀 수색 스크립트를 로드한다', html.includes('js/gather.js') && html.includes('js/gather_view.js'));

const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 21장 2차 개정이 있다', design.includes('(2차 개정)') && design.includes('### 21.4 확대 (2초 꾹 누르기)'));

console.log(`\n${ok} passed`);
