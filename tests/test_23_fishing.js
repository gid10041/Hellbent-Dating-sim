// 23장 낚시: 바늘, 목표 구간, 판정, 보상, 묶기, 설정, 화면 배치(위아래 1:1, 버튼은 바 아래), 연출, 연결.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'fishing.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, F = G.Fishing, CFG = C.minigames.fish;
const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };

// ----- 설정 -----
check('config: 시도 3번, 한 번 왕복 1600ms', CFG.attempts === 3 && CFG.cycleMs === 1600);
check('config: 정확 구간이 보통 구간보다 좁다', CFG.perfectWidth < CFG.goodWidth && CFG.perfectWidth > 0 && CFG.goodWidth < 1);
check('config: 금빛 물고기 확률 0.4, 결과 연출 1400ms', CFG.rareChance === 0.4 && CFG.resultMs === 1400);
check('config: 낚시 행동 준비됨', C.actions.fish.ready === true);
check('config: 물고기 아이템 (fish, rare_fish)이 정의되어 있다', C.items.some(i => i.id === 'fish') && C.items.some(i => i.id === 'rare_fish'));
check('art: 호수, 물고기, 금빛 물고기 그림 경로가 있다', CFG.art.lake === 'minigame/fishing/lake.png' && CFG.art.fish === 'minigame/fishing/fish.png' && CFG.art.fishRare === 'minigame/fishing/fish_rare.png');

// ----- 바늘 -----
check('needle: 처음은 왼쪽 끝 (0)', F.needle(0, 1600) === 0);
check('needle: 절반에서 오른쪽 끝 (1)', F.needle(800, 1600) === 1);
check('needle: 한 바퀴 돌면 다시 왼쪽 (0)', F.needle(1600, 1600) === 0);
check('needle: 중간 지점은 0.5', Math.abs(F.needle(400, 1600) - 0.5) < 1e-9);
check('needle: 값은 항상 0~1 사이', [0, 123, 555, 1234, 9999, -300].every(t => { const p = F.needle(t, 1600); return p >= 0 && p <= 1; }));

// ----- 목표 구간 -----
const z0 = F.makeZones(seq([0]), CFG.perfectWidth, CFG.goodWidth);
const z1 = F.makeZones(seq([0.999999]), CFG.perfectWidth, CFG.goodWidth);
check('zones: 가운데는 20~80% 사이', z0.center >= 0.2 - 1e-9 && z1.center <= 0.8 + 1e-9);
check('zones: 정확 구간 폭은 설정값', Math.abs((z0.perfect.hi - z0.perfect.lo) - CFG.perfectWidth) < 1e-9);
check('zones: 보통 구간 폭은 설정값', Math.abs((z0.good.hi - z0.good.lo) - CFG.goodWidth) < 1e-9);
check('zones: 정확 구간은 보통 구간 안에 있다', z0.good.lo <= z0.perfect.lo && z0.perfect.hi <= z0.good.hi);
check('zones: 시도마다 위치가 바뀔 수 있다', F.makeZones(seq([0.1]), 0.1, 0.28).center !== F.makeZones(seq([0.9]), 0.1, 0.28).center);

// ----- 판정 -----
const Z = { center: 0.5, perfect: { lo: 0.45, hi: 0.55 }, good: { lo: 0.36, hi: 0.64 } };
check('judge: 가운데는 정확', F.judge(0.5, Z) === 'perfect');
check('judge: 정확 구간 경계도 정확', F.judge(0.45, Z) === 'perfect' && F.judge(0.55, Z) === 'perfect');
check('judge: 정확 구간 밖, 보통 구간 안은 보통', F.judge(0.4, Z) === 'good' && F.judge(0.6, Z) === 'good');
check('judge: 보통 구간 경계도 보통', F.judge(0.36, Z) === 'good' && F.judge(0.64, Z) === 'good');
check('judge: 구간 밖은 놓침', F.judge(0.1, Z) === 'miss' && F.judge(0.9, Z) === 'miss');

// ----- 보상 -----
check('reward: 정확이고 확률 안이면 금빛 물고기', F.reward('perfect', seq([0.1]), 0.4) === 'rare_fish');
check('reward: 정확이고 확률 밖이면 물고기', F.reward('perfect', seq([0.9]), 0.4) === 'fish');
check('reward: 보통이면 물고기 1마리', F.reward('good', seq([0.1]), 0.4) === 'fish');
check('reward: 놓치면 아무것도 없다', F.reward('miss', seq([0.1]), 0.4) === null);
check('reward: 금빛 확률 경계 (0.4 미만이면 금빛)', F.reward('perfect', seq([0.39]), 0.4) === 'rare_fish' && F.reward('perfect', seq([0.4]), 0.4) === 'fish');

// ----- 묶기 -----
const sum = F.summarize(['fish', 'rare_fish', 'fish', null, 'fish']);
check('summary: 물고기는 모아서 센다 (null 제외)', sum.find(x => x.kind === 'fish').n === 3);
check('summary: 금빛 물고기는 따로', sum.find(x => x.kind === 'rare_fish').n === 1);
check('summary: 순서는 물고기, 금빛 물고기', sum.map(x => x.kind).join() === 'fish,rare_fish');
check('summary: 아무것도 없으면 빈 목록', F.summarize([null, null]).length === 0);

// ----- 화면 배치 -----
const view = fs.readFileSync('js/fishing_view.js', 'utf8');
const css = fs.readFileSync('css/place.css', 'utf8');
const placeJs = fs.readFileSync('js/place.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
check('layout: 화면 전체가 호수 배경이다 (field가 전체를 덮고 배경 그림을 깐다)', css.includes('.fish-field {\n  position: absolute; inset: 0; z-index: 40;') && view.includes('field.style.backgroundImage'));
check('layout: 화면을 반반 나누지 않는다 (grid 나눔 없음)', !css.includes('grid-template-rows: 1fr 1fr') && !view.includes('fish-lake'));
check('layout: 조작부(fish-panel)는 배경 위에 떠 있다 (아래 고정, 배경 위 층)', css.includes('.fish-panel {\n  position: absolute; left: 0; right: 0; bottom: 0; z-index: 2;') && view.includes("el('div', 'fish-panel')"));
check('layout: 위쪽 모서리에 남은 기회와 그만두기', view.includes("el('div', 'fish-top')") && view.includes('fish-quit'));
check('layout: 연출은 배경 위, 조작부 아래 층 (fish-fx)', view.includes("el('div', 'fish-fx')") && view.includes('cur.fx.appendChild('));
check('layout: 타이밍 바가 패널에 들어간다', view.includes("panel.appendChild(bar)"));
check('layout: 캐치 버튼은 바 아래 (바를 먼저 넣고 버튼을 나중에)', view.indexOf('panel.appendChild(bar)') > 0 && view.indexOf('panel.appendChild(bar)') < view.indexOf('panel.appendChild(catchBtn)'));
check('layout: 바와 버튼은 세로로 쌓는다 (column)', css.includes('.fish-panel {') && css.includes('flex-direction: column'));
check('layout: 바늘이 바 위를 움직인다 (left %)', view.includes("cur.needle.style.left = (p * 100) + '%'"));
check('layout: 정확 구간과 보통 구간을 바에 그린다', view.includes('cur.good.style.left') && view.includes('cur.perfect.style.left'));
check('layout: 결과 중에는 캐치 버튼을 막는다', view.includes('cur.catchBtn.disabled = true;') && view.includes('cur.catchBtn.disabled = false;'));
check('layout: 캐치! 버튼이 판정을 부른다', view.includes('G.Fishing.judge(pos, cur.zones)'));
check('layout: 남은 기회를 보여 준다', view.includes('남은 기회 ${cur.attemptsLeft}'));

// ----- 연출 -----
check('fx: 성공하면 물고기가 튀어 오른다 (leap)', view.includes('function leap(rare)') && css.includes('@keyframes fishLeap'));
check('fx: 물고기 주위에 빛이 번쩍인다 (flash)', view.includes('function leap(') && view.includes("'fish-flash'") && css.includes('@keyframes flashPop'));
check('fx: 물방울이 사방으로 튄다 (splash, 시스템)', view.includes('function splash(') && view.includes('--dx') && css.includes('@keyframes dropFly'));
check('fx: 성공 글자는 잡았다!', view.includes("banner(rare ? '월척이다!' : '잡았다!'") && !view.includes('짜잔'));
check('fx: 금빛 물고기는 월척이다!', view.includes("'월척이다!'"));
check('fx: 월척은 빵빠레 (돌아가는 줄무늬)', view.includes('if (rare) fanfare(') && view.includes('function fanfare(') && css.includes('@keyframes fanfareSpin') && css.includes('repeating-conic-gradient'));
check('fx: 빵빠레 색은 빛나는 색보다 밝다 (#fff7cc 계열)', css.includes('rgba(255, 247, 204, .9)') && css.includes('.fish-flash.rare') && css.includes('rgba(255, 230, 120'));
check('fx: 놓치면 물결과 놓쳤다 (물고기 없음)', view.includes('function ripple(') && view.includes("banner('놓쳤다', 'miss')") && css.includes('@keyframes ripple'));
check('fx: 금빛 물고기는 다른 색 (rare)', view.includes("rare ? ' rare' : ''") && css.includes('.fish-leap.rare.fallback'));
check('fx: 물고기 그림이 없으면 기본 모양 (fallback)', view.includes("classList.add('fallback')") && css.includes('.fish-leap.fallback'));
check('fx: 낚싯대와 손은 나오지 않는다 (호숫가 연출)', !view.includes('낚싯대') && !view.includes('낚싯줄'));
check('fx: 다음 시도 전에 연출을 지운다 (clearEffects)', view.includes('clearEffects();') && view.includes('cur.effects.push('));

// ----- 층 순서 (25장): 빵빠레 < 빛 < 물고기 < 물방울 < 글자 -----
const zOf = sel => { const m = css.match(new RegExp('\\.' + sel + ' \\{[^}]*z-index: (\\d+)')); return m ? Number(m[1]) : -1; };
check('layers: 빵빠레(5) < 빛(10) < 물고기(20) < 물방울(25) < 글자(30)', zOf('fish-fanfare') < zOf('fish-flash') && zOf('fish-flash') < zOf('fish-leap') && zOf('fish-leap') < zOf('fish-drop') && zOf('fish-drop') < zOf('fish-banner') && zOf('fish-banner') === 30);

// ----- 흐름 -----
check('flow: 시작하면 행동을 사용한 것으로 처리', view.includes('d.visit.actionUsed = true'));
check('flow: 세 번 시도가 끝나면 결과를 보여 준다', view.includes('if (cur.attemptsLeft > 0) startAttempt();') && view.includes('else finish();'));
check('flow: 끝나면 물고기를 넣고 사물을 다시 그린다', view.includes('G.Economy.addItem(g.kind, g.n)') && view.includes('G.Place.refreshObjects()'));
check('flow: 그만두면 지금까지 얻은 것을 준다', view.includes("quit.addEventListener('click', e => { e.stopPropagation(); finish(); });"));
check('flow: 풀 수색과 같은 패널로 결과를 보여 준다', view.includes('G.ScenePanel.open({') && view.includes("title: '낚시'"));
check('flow: 낚시 행동을 등록한다', view.includes("G.Minigames.register('fish'"));
check('flow: 장소를 떠나면 치운다', placeJs.includes('G.FishingView.abort()'));
check('html: 낚시 스크립트를 로드한다', html.includes('js/fishing.js') && html.includes('js/fishing_view.js'));

// ----- 설계 문서 -----
const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 23장 낚시 규칙이 있다', design.includes('## 23. 7-3 낚시') && design.includes('### 23.4 성공 연출'));

console.log(`\n${ok} passed`);
