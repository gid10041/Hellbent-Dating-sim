// 21장 3차: 풀 수색 (확대 전 반짝임 숨김, 장면 비율 확대, 그림 교체, 진행 바 버그 수정, 연결).
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'gather.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, F = G.Gather, CFG = C.minigames.gather;
const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };
const W = CFG.weights;
const mk = () => F.makeSession({ rnd: seq([0.2, 0.7, 0.4, 0.9, 0.5, 0.3, 0.8, 0.1, 0.6]), clusterCount: 3, perCluster: 3, spread: 26, worldW: 800, worldH: 300, radius: 64, weights: W });

// ----- 설정 -----
check('config: 제한 시간 20초, 무리 3개 × 3개', CFG.timeLimit === 20 && CFG.clusterCount === 3 && CFG.perCluster === 3);
check('config: 빛 원 64px, 무리 빛 130px, 꾹 누르기 40px 안, 2초', CFG.lensRadius === 64 && CFG.hintRange === 130 && CFG.glowZone === 40 && CFG.holdMs === 2000);
check('config: 확대·복귀 500ms, 풀숲은 화면의 2배, 슬라이드 200px/초', CFG.zoomMs === 500 && CFG.worldRatio === 2 && CFG.slideSpeed === 200);
check('config: 반짝임 그림 크기 36px', CFG.sparkleSize === 36);
check('config: 종류별 확률 합 100', Object.values(W).reduce((a, b) => a + b, 0) === 100);
check('config: 풀 수색 행동 준비됨', C.actions.gather.ready === true);

// ----- 그림 경로 (나중에 그림을 넣는다) -----
const art = CFG.art;
check('art: 풀숲 기본 그림과 확대 그림 경로가 있다', art.field === 'minigame/gather/field.png' && art.fieldZoom === 'minigame/gather/field_zoom.png');
const kinds = ['grass', 'flower', 'silver_grass', 'four_leaf_grass'];
check('art: 반짝임 그림은 아이템 4종 각각 따로 있다', kinds.every(k => typeof art.sparkle[k] === 'string'));
check('art: 반짝임 그림 경로는 서로 다르다', new Set(kinds.map(k => art.sparkle[k])).size === 4);
check('art: 반짝임 그림 종류는 확률 종류와 같다', Object.keys(W).every(k => kinds.includes(k)) && kinds.length === Object.keys(W).length);

// ----- 확률 -----
check('pick: 0.49 → 일반 풀', F.pickKind(seq([0.49]), W) === 'grass');
check('pick: 0.5 → 꽃', F.pickKind(seq([0.5]), W) === 'flower');
check('pick: 0.75 → 은빛 풀', F.pickKind(seq([0.75]), W) === 'silver_grass');
check('pick: 0.9 → 네잎 풀', F.pickKind(seq([0.9]), W) === 'four_leaf_grass');

// ----- 무리와 반짝임 -----
const s0 = mk();
check('session: 무리 3개, 반짝임 9개', s0.clusters.length === 3 && s0.sparkles.length === 9);
check('session: 반짝임은 자기 무리 근처에 흩어진다', s0.sparkles.every(sp => { const c = s0.clusters[sp.cluster]; return Math.hypot(sp.x - c.x, sp.y - c.y) <= 26 * Math.SQRT2 + 1e-9; }));
check('session: 처음엔 확대 중이 아니다', s0.zoom === null);
check('session: 빛 반지름은 그대로 64 (확대해도 빛 원은 커지지 않는다)', F.effectiveRadius(s0) === 64);

// ----- 확대 전: 반짝임은 보이지 않는다, 은은한 빛만 보인다 -----
const c0 = s0.clusters[0];
const onCluster = { x: c0.x, y: c0.y };
check('before zoom: 빛 원이 반짝임 바로 위에 있어도 안 보인다', s0.sparkles.every(sp => !F.visible(s0, sp, { x: sp.x, y: sp.y })));
check('before zoom: 빛 원 안의 반짝임을 탭해도 채집되지 않는다', F.tap(s0, s0.sparkles[0].id, { x: s0.sparkles[0].x, y: s0.sparkles[0].y }) === null && s0.found.length === 0);
check('before zoom: 무리 가운데에 가면 은은한 빛이 진해진다', F.hintStrength(s0, onCluster, 130)[0] === 1);
check('before zoom: 멀면 은은한 빛도 안 보인다', F.hintStrength(s0, { x: c0.x + 500, y: c0.y }, 130)[0] === 0);

// ----- 2초 꾹 누르기 (무리 가운데 근처에서만) -----
check('hold: 무리 가운데 근처에서만 시작된다', F.holdCluster(s0, { x: c0.x + 10, y: c0.y }, 40).id === 0 && F.holdCluster(s0, { x: c0.x + 80, y: c0.y }, 40) === null);
check('hold: 빛이 없으면 시작되지 않는다', F.holdCluster(s0, null, 40) === null);

// ----- 확대 -----
const z = mk();
check('zoom: 확대를 시작한다', F.startZoom(z, 1) === true && z.zoom === 1);
check('zoom: 확대 중에는 다른 확대를 시작하지 않는다', F.startZoom(z, 2) === false);
const cz = z.clusters[1];
const lightZ = { x: cz.x, y: cz.y };
check('zoom: 확대하면 그 무리의 반짝임이 보인다', z.sparkles.filter(sp => sp.cluster === 1).every(sp => F.visible(z, sp, lightZ)));
check('zoom: 다른 무리의 반짝임은 확대 중에도 안 보인다', z.sparkles.filter(sp => sp.cluster !== 1).every(sp => !F.visible(z, sp, lightZ)));
check('zoom: 확대 중에는 은은한 빛을 보이지 않는다', Object.keys(F.hintStrength(z, lightZ, 130)).length === 0);
check('zoom: 확대 중에는 다른 무리를 꾹 누를 수 없다', F.holdCluster(z, { x: z.clusters[2].x, y: z.clusters[2].y }, 40) === null);

// 탭: 확대한 무리를 다 모으면 확대가 자동으로 끝난다
const ids1 = cz.ids;
const r1 = F.tap(z, ids1[0], lightZ);
check('zoom tap: 보이는 반짝임은 채집된다', r1 && r1.kind && r1.zoomEnded === false);
check('zoom tap: 같은 반짝임은 한 번만', F.tap(z, ids1[0], lightZ) === null);
check('zoom tap: 다른 무리 반짝임은 확대 중 탭해도 무시', F.tap(z, z.clusters[0].ids[0], lightZ) === null);
F.tap(z, ids1[1], lightZ);
const r3 = F.tap(z, ids1[2], lightZ);
check('zoom tap: 무리를 다 모으면 확대가 자동으로 끝난다', r3 && r3.zoomEnded === true && z.zoom === null);
check('zoom: 끝난 뒤 그 무리는 다시 확대할 수 없다', F.startZoom(z, 1) === false);
check('zoom: 끝난 뒤 다른 무리의 은은한 빛이 다시 보인다', F.hintStrength(z, { x: z.clusters[0].x, y: z.clusters[0].y }, 130)[0] === 1);

// ----- 결과 묶기 -----
const sum = F.summarize(['grass', 'flower', 'grass', 'four_leaf_grass', 'grass'], W);
check('summary: 같은 종류는 한 줄', sum.find(x => x.kind === 'grass').n === 3);
check('summary: 설정 순서대로', sum.map(x => x.kind).join() === 'grass,flower,four_leaf_grass');
check('summary: 아무것도 없으면 빈 목록', F.summarize([], W).length === 0);

// ----- 화면 연결 (view) -----
const view = fs.readFileSync('js/gather_view.js', 'utf8');
const css = fs.readFileSync('css/place.css', 'utf8');
const placeJs = fs.readFileSync('js/place.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');

// 장면 비율 확대: 빛 원, 풀숲, 반짝임이 함께 커진다 (world 하나를 scale)
check('scale: 장면 전체를 world 하나로 같은 비율로 키운다', view.includes("cur.world.style.transform = `translateX(${-cur.off}px) scale(${cur.scale})`"));
check('scale: 확대 크기는 빛 원이 화면 끝에 닿는 값', view.includes('const edge = Math.min(sx, cur.viewW - sx, sy, cur.viewH - sy);') && view.includes('const scaleT = Math.max(1.2, edge / CFG.lensRadius);'));
check('scale: 무리를 화면 가운데에 두고 키운다', view.includes('const offT = clamp(cl.x - cur.viewW / 2, 0, maxOff);'));
check('scale: 확대 중심은 무리 가운데', view.includes('cur.origin = { x: cl.x, y: cl.y };'));
check('scale: 좌표 변환은 확대 비율과 중심을 쓴다', view.includes('x: O.x + (sx - O.x + cur.off) / s') && view.includes('y: O.y + (sy - O.y) / s'));
check('scale: 원래대로 돌아가면 처음 위치로 돌아간다', view.includes('animateTo(1, cur.savedOff, CFG.zoomMs);') && view.includes('cur.savedOff = cur.off;'));
check('scale: 확대 중에는 좌우 슬라이드가 멈춘다', view.includes('else if (cur.slideDir && cur.session.zoom === null)'));
check('scale: 빛 원 크기는 확대와 무관하다 (반지름 그대로)', view.includes('const r = G.Gather.effectiveRadius(cur.session);'));

// 그림 교체
check('art view: 풀숲 기본 그림을 config 경로에서 읽는다', view.includes('bgLayer(\'mg-bg\', ART.field)'));
check('art view: 확대 풀숲 그림을 따로 깐다', view.includes("bgLayer('mg-bg mg-bg-zoom', ART.fieldZoom)"));
check('art view: 확대하면 확대 그림으로 교차 페이드', view.includes("cur.world.classList.add('zoomed')") && view.includes("cur.world.classList.remove('zoomed')") && css.includes('.mg-world.zoomed .mg-bg-zoom { opacity: 1; }'));
check('art view: 반짝임은 종류별 그림을 쓴다', view.includes('ART.sparkle && ART.sparkle[kind]') && view.includes("sparkleNode(sp.kind, CFG.sparkleSize)"));
check('art view: 그림이 없으면 기본 빛 모양 (fallback)', view.includes("classList.add('fallback')") && css.includes('.mg-sparkle.fallback {'));
check('art view: 에어브러시 빛은 시스템으로 그린다 (그림 아님)', css.includes('.mg-glow') && css.includes('radial-gradient(circle, rgba(255, 240, 170, .9) 0%'));

// 확대 전 반짝임 숨김 (화면)
check('hidden: 반짝임은 vis 클래스일 때만 보인다 (확대한 무리만)', view.includes("classList.toggle('vis'") && css.includes('.mg-sparkle.vis { opacity: 1;'));
check('hidden: 반짝임 기본은 투명', css.includes('.mg-sparkle { position: absolute; padding: 0; border: 0; background: transparent; opacity: 0;'));

// 진행 바 버그 수정: 전환 효과 없이 시간에 맞춰 그리고, 누르는 중에만 보인다
check('ring bug: 진행 바에 CSS 전환을 쓰지 않는다', !view.includes('ringCircle.style.transition') && !/\.mg-ring[^}]*transition/.test(css));
check('ring bug: 진행 바는 누르는 시간에 맞춰 그린다', view.includes('setRing((now - cur.holding.t0) / CFG.holdMs)'));
check('ring bug: 진행 바는 누르는 중에만 보인다 (시작 때 켜고, 끝나면 끈다)', view.includes("cur.ring.style.display = 'block';") && view.includes("cur.ring.style.display = 'none';") && view.includes('ring.style.display = \'none\';'));
check('ring bug: 확대가 끝나도 진행 바가 다시 그려지지 않는다 (hold 해제 시 timer 정리)', view.includes('clearTimeout(cur.holding.timer);') && view.includes('function endHold()'));
check('ring bug: 꾹 누르기가 끝나면 진행 바는 빈 상태로 돌아간다', view.includes('setRing(0);'));
check('ring: 진행 바는 노란색', view.includes("stroke', '#ffd23a'"));
check('ring: 꾹 누르기 중 빛이 무리에서 벗어나면 취소', view.includes('if (!cl || cl.id !== cur.holding.cid) endHold();'));
check('ring: 2초 꾹 누르기로 확대', view.includes('setTimeout(() => completeHold(), CFG.holdMs)'));

// 기타 연결
check('view: 시작하면 행동을 사용한 것으로 처리', view.includes('d.visit.actionUsed = true'));
check('view: 끝나면 아이템을 넣고 사물을 다시 그린다', view.includes('G.Economy.addItem(f.kind, f.n)') && view.includes('G.Place.refreshObjects()'));
check('view: 제한 시간 0초면 끝난다', view.includes('if (left === 0) finish();'));
check('view: 풀 수색 행동을 등록한다', view.includes("G.Minigames.register('gather'"));
check('place: 떠날 때 치운다 (abort)', placeJs.includes('G.GatherView.abort()'));
check('html: 풀 수색 스크립트를 로드한다', html.includes('js/gather.js') && html.includes('js/gather_view.js'));

// ----- 3차 수정: 데스크탑 수집 오류, 튜토리얼 -----
check('fix: 반짝임 수집은 누르는 순간 (pointerdown) 처리한다', view.includes('if (item) { onSparkleTap(e, item); return; }') && view.indexOf("if (item) { onSparkleTap") < view.indexOf('field.setPointerCapture(e.pointerId);'));
check('fix: 반짝임에 click 핸들러를 달지 않는다 (데스크탑에서 click이 풀숲으로 간다)', !view.includes("node.addEventListener('click'") && !view.includes("b.addEventListener('click', e => onSparkleTap"));
check('fix: 반짝임 요소를 찾는 표가 있다 (sparkMap)', view.includes('sparkMap.set(node, item)') && view.includes('cur.sparkMap.get(sEl)'));
check('fix: 반짝임을 누르면 포인터를 묶지 않는다', view.indexOf('setPointerCapture') > view.indexOf('if (item) { onSparkleTap'));
check('tut: 문구 셋 (밝은 곳을 찾아보자, 꾹 눌러보자, 반짝이를 클릭해서 수집!)', view.includes("'밝은 곳을 찾아보자', '꾹 눌러보자', '반짝이를 클릭해서 수집!'"));
check('tut: 다시 보지 않기 체크박스는 오른쪽 아래 (flex-end)', view.includes("'tut-check'") && css.includes('.tut-check { display: flex; justify-content: flex-end;'));
check('tut: 확인 버튼은 가운데 정렬, 체크박스 아래', css.includes('.tut-ok { display: flex; justify-content: center;') && view.indexOf("'tut-check'") < view.indexOf("'tut-ok'"));
check('tut: 확인하면 닫히고 시작한다 (begin)', view.includes('G.Popup.close();\n      begin(place);'));
check('tut: 체크하고 확인하면 다음부터 건너뛴다 (gatherTutorialHidden)', view.includes("G.Prefs.set('gatherTutorialHidden', true)") && view.includes("G.Prefs.get('gatherTutorialHidden')"));
check('tut: 처음이 아니면 바로 시작한다', view.includes('return begin(place);'));
const prefsJs = fs.readFileSync('js/prefs.js', 'utf8');
check('prefs: 튜토리얼 설정 기본값은 보이기 (false)', prefsJs.includes('gatherTutorialHidden: false'));

const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 21장 3차 개정과 그림 교체, 진행 바 규칙이 있다', design.includes('(3차 개정)') && design.includes('### 21.9 그림 교체') && design.includes('### 21.10 진행 바'));

console.log(`\n${ok} passed`);
