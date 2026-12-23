// 21장: 풀 수색. 순수 로직(확률, 빛 안 판정, 채집, 결과 묶기)과 설정, 연결을 검사한다.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'gather.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, F = G.Gather, CFG = C.minigames.gather;

// 고정 난수: 주어진 값을 차례로 돌려준다
const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };

// ----- 설정 -----
check('config: 풀 수색 20초, 반짝임 14개, 빛 반지름 64px', CFG.timeLimit === 20 && CFG.sparkleCount === 14 && CFG.lightRadius === 64);
const wsum = Object.values(CFG.weights).reduce((a, b) => a + b, 0);
check('config: 종류별 확률 합은 100', wsum === 100);
check('config: 확률은 일반 풀 50, 꽃 25, 은빛 풀 15, 네잎 풀 10', CFG.weights.grass === 50 && CFG.weights.flower === 25 && CFG.weights.silver_grass === 15 && CFG.weights.four_leaf_grass === 10);
check('config: 종류는 모두 아이템 정의에 있다', Object.keys(CFG.weights).every(k => C.items.some(i => i.id === k)));
check('config: 풀 수색 행동이 준비되었다', C.actions.gather.ready === true);

// ----- 확률 뽑기 -----
const w = CFG.weights;
check('pick: 0.49 → 일반 풀 (0~50)', F.pickKind(seq([0.49]), w) === 'grass');
check('pick: 0.5 → 꽃 (50~75)', F.pickKind(seq([0.5]), w) === 'flower');
check('pick: 0.74 → 꽃', F.pickKind(seq([0.74]), w) === 'flower');
check('pick: 0.75 → 은빛 풀 (75~90)', F.pickKind(seq([0.75]), w) === 'silver_grass');
check('pick: 0.9 → 네잎 풀 (90~100)', F.pickKind(seq([0.9]), w) === 'four_leaf_grass');
check('pick: 0.999 → 네잎 풀 (끝 값도 안전)', F.pickKind(seq([0.999]), w) === 'four_leaf_grass');
check('pick: 많이 뽑으면 일반 풀이 가장 많다 (대략 50%)', (() => {
  const r = Math.random; const cnt = {};
  for (let i = 0; i < 20000; i++) { const k = F.pickKind(r, w); cnt[k] = (cnt[k] || 0) + 1; }
  return cnt.grass > cnt.flower && cnt.flower > cnt.silver_grass && cnt.silver_grass > cnt.four_leaf_grass && Math.abs(cnt.grass / 20000 - 0.5) < 0.02;
})());

// ----- 반짝임 만들기 -----
const sp = F.makeSparkles(seq([0.1, 0.2, 0.3, 0.4]), 4, 300, 200, w);
check('sparkles: 개수만큼 만든다', sp.length === 4 && sp.every((s, i) => s.id === i));
check('sparkles: 위치는 풀숲 안', sp.every(s => s.x >= 0 && s.x <= 300 && s.y >= 0 && s.y <= 200));
check('sparkles: 처음엔 모두 채집되지 않았다', sp.every(s => s.found === false));

// ----- 빛 안 판정 -----
const one = { x: 100, y: 100, kind: 'grass', found: false };
check('light: 빛 중심 안은 보인다', F.isLit(one, { x: 100, y: 100 }, 64) === true);
check('light: 반지름 경계(정확히 64px)도 안이다', F.isLit(one, { x: 164, y: 100 }, 64) === true);
check('light: 반지름 밖은 안 보인다', F.isLit(one, { x: 170, y: 100 }, 64) === false);
check('light: 빛이 없으면 안 보인다', F.isLit(one, null, 64) === false);

// ----- 탭 처리 -----
const session = F.createSession({ rnd: seq([0.1]), count: 3, W: 300, H: 200, radius: 64, weights: w });
session.sparkles[0].x = 50; session.sparkles[0].y = 50; session.sparkles[0].kind = 'flower';
session.sparkles[1].x = 250; session.sparkles[1].y = 150; session.sparkles[1].kind = 'grass';
const light = { x: 52, y: 52 };
check('tap: 빛 안의 반짝임은 채집된다', F.tap(session, 0, light) === 'flower');
check('tap: 채집된 반짝임은 한 번만 (두 번째는 무시)', F.tap(session, 0, light) === null);
check('tap: 빛 밖의 반짝임은 무시된다', F.tap(session, 1, light) === null);
check('tap: 없는 id는 무시된다', F.tap(session, 99, light) === null);
check('tap: 채집된 것은 찾은 목록에 들어간다', session.found.length === 1 && session.found[0] === 'flower');

// ----- 결과 묶기 -----
const sum = F.summarize(['grass', 'flower', 'grass', 'four_leaf_grass', 'grass'], w);
check('summary: 같은 종류는 한 줄로 합친다', sum.find(x => x.kind === 'grass').n === 3);
check('summary: 설정 순서대로 묶는다', sum.map(x => x.kind).join() === 'grass,flower,four_leaf_grass');
check('summary: 아무것도 없으면 빈 목록', F.summarize([], w).length === 0);

// ----- 연결 (화면과 행동) -----
const view = fs.readFileSync('js/gather_view.js', 'utf8');
const placeJs = fs.readFileSync('js/place.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
check('view: 시작하면 행동을 사용한 것으로 처리한다', view.includes('d.visit.actionUsed = true'));
check('view: 끝나면 결과를 넣는다 (economy.addItem)', view.includes('G.Economy.addItem(f.kind, f.n)'));
check('view: 끝나면 사물을 다시 그린다', view.includes('G.Place.refreshObjects()'));
check('view: 제한 시간 0초면 끝난다', view.includes('if (left === 0) finish();'));
check('view: 그만두기도 끝낸다', view.includes("quit.addEventListener('click', e => { e.stopPropagation(); finish(); });"));
check('view: 풀 수색 행동을 등록한다', view.includes("G.Minigames.register('gather'"));
check('view: 빛 밖에서는 반짝임이 보이지 않는다 (lit 클래스)', view.includes("node.classList.toggle('lit', lit)"));
check('place: 떠날 때 진행 중인 풀 수색을 치운다', placeJs.includes('G.GatherView.abort()'));
check('place: 사물 다시 그리기를 공개한다', placeJs.includes('G.Place = { logic, enter, leave, init, refreshObjects }'));
check('html: 풀 수색 스크립트를 로드한다', html.includes('js/gather.js') && html.includes('js/gather_view.js'));
const css = fs.readFileSync('css/place.css', 'utf8');
check('css: 덮개와 빛 스타일이 있다', css.includes('.mg-field') && css.includes('radial-gradient(circle var(--r) at var(--lx) var(--ly)'));
check('css: 반짝임은 빛 안에서만 보인다', css.includes('.mg-sparkle {\n') && css.includes('.mg-sparkle.lit { opacity: 1;'));

const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 21장 풀 수색 규칙이 있다', design.includes('## 21. 7-2 풀 수색'));
check('design: 22장 호숫가 연출 (낚싯대·손 암시 없음)이 있다', design.includes('낚싯대도, 손도 화면에 보이지 않는다'));

console.log(`\n${ok} passed`);
