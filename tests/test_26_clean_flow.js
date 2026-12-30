// 26.8 청소 대사와 조건: 구간, 입장 조건, 잠금, 대사 선택, 튜토리얼 판, 세이브 보정.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'cleaning.js', 'clean_script.js', 'clean_flow.js', 'places.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}
const G = ctx.window.Game, C = G.CONFIG, CFG = C.minigames.clean, F = G.CleanFlow, S = G.State, SC = G.CleanScript, P = G.Places;

// ----- 1) 설정 -----
check('config: NPC 두 명 (루이스=듀크집, 프리뭄=피겔 가)', CFG.npcs.brother.place === 'big_house' && CFG.npcs.primum.place === 'fiegel');
check('config: 초상화 접두어 luis, primum', CFG.npcs.brother.portrait === 'luis' && CFG.npcs.primum.portrait === 'primum');
check('config: 피겔 가 입장 조건 호감도 50, 듀크집 3번', CFG.gate.affection === 50 && CFG.gate.brotherClears === 3);
check('config: 피겔 가 잠금 기준 50% 미만', CFG.lockBelow === 50);
check('config: 튜토리얼 먼지 가벼움 3, 무거움 2, 문지르기 2번', CFG.tutorialDust.light === 3 && CFG.tutorialDust.heavy === 2 && CFG.tutorialRub === 2);
check('config: 청소 행동 준비됨', C.actions.clean.ready === true);

// ----- 2) 달성도 구간 (0~49 / 50~69 / 70~99 / 100) -----
check('band: 0 → low', F.bandOf(0) === 'low');
check('band: 49 → low', F.bandOf(49) === 'low');
check('band: 50 → mid', F.bandOf(50) === 'mid');
check('band: 69 → mid', F.bandOf(69) === 'mid');
check('band: 70 → high', F.bandOf(70) === 'high');
check('band: 99 → high', F.bandOf(99) === 'high');
check('band: 100 → full', F.bandOf(100) === 'full');
check('percent: 14/28 = 50%, 13/28 = 46% (내림)', F.percentOf(14 / 28) === 50 && F.percentOf(13 / 28) === 46);
check('percent: 범위 밖은 0~100으로 자른다', F.percentOf(-1) === 0 && F.percentOf(2) === 100);

// ----- 3) 입장 조건 (호감도 50 이상 AND 듀크집 청소 3번 이상) -----
const mk = (aff, brotherDone) => ({ affection: { d: aff }, cleanStats: { brotherDone, primumDone: 0, primumLocked: false } });
check('entry: 둘 다 못 맞으면 막힌다 (호감도 49, 듀크집 0)', F.primumEntryReason(mk(49, 0)) !== null);
check('entry: 호감도만 맞으면 막힌다 (듀크집 2번)', F.primumEntryReason(mk(50, 2)) !== null);
check('entry: 듀크집 3번만 맞으면 막힌다 (호감도 49)', F.primumEntryReason(mk(49, 3)) !== null);
check('entry: 둘 다 맞으면 열린다', F.primumEntryReason(mk(50, 3)) === null);
check('entry: 이유 문구는 조건을 말한다', /호감도 50/.test(F.primumEntryReason(mk(10, 0))) && /3번/.test(F.primumEntryReason(mk(60, 1))));
check('entry: 세이브에 청소 기록이 없으면 횟수 0으로 본다', F.primumEntryReason({ affection: { d: 80 } }) !== null);

// 장소 게이트 (places.js): 피겔 가는 두 조건을 모두 본다, 큰 저택은 항상 열림
const fiegel = P.byId('fiegel'), big = P.byId('big_house');
const st = (aff, brotherDone) => ({ affection: { d: aff, a: 50, b: 50, c: 50 }, cleanStats: { brotherDone, primumDone: 0, primumLocked: false } });
check('place: 피겔 가 gateReason은 조건이 모자라면 문구를 준다', typeof P.gateReason(fiegel, st(50, 2)) === 'string');
check('place: 피겔 가 gateReason은 둘 다 맞으면 null', P.gateReason(fiegel, st(50, 3)) === null);
check('place: 큰 저택은 항상 열려 있다', P.gateReason(big, st(0, 0)) === null);

// ----- 4) 청소 가능 여부와 잠금 -----
check('lock: 처음에는 피겔 가 청소 가능', F.canClean(F.createStats(), 'primum').ok === true);
check('lock: 피겔 가 첫 완료가 49%면 잠긴다', (() => {
  const s = F.applyCompletion(F.createStats(), 'primum', 49);
  return s.primumLocked === true && F.canClean(s, 'primum').ok === false;
})());
check('lock: 피겔 가 첫 완료가 50%면 잠기지 않는다', F.applyCompletion(F.createStats(), 'primum', 50).primumLocked === false);
check('lock: 첫 완료가 70%였다면 그 뒤 낮아도 잠기지 않는다', (() => {
  const s1 = F.applyCompletion(F.createStats(), 'primum', 70);
  const s2 = F.applyCompletion(s1, 'primum', 10);
  return s2.primumLocked === false && s2.primumDone === 2;
})());
check('lock: 듀크집은 달성도가 낮아도 잠기지 않는다', (() => {
  let s = F.createStats();
  for (let i = 0; i < 5; i++) s = F.applyCompletion(s, 'brother', 0);
  return s.primumLocked === false && s.brotherDone === 5 && F.canClean(s, 'brother').ok === true;
})());
check('lock: applyCompletion은 원래 값을 바꾸지 않는다', (() => {
  const base = F.createStats();
  F.applyCompletion(base, 'brother', 100);
  return base.brotherDone === 0;
})());

// ----- 5) 첫 방문 여부 -----
check('first: 듀크집은 완료 전까지 첫 방문', F.isFirst(F.createStats(), 'brother') === true);
check('first: 듀크집 완료 뒤에는 첫 방문이 아니다', F.isFirst(F.applyCompletion(F.createStats(), 'brother', 80), 'brother') === false);
check('first: 피겔 가 첫 완료 뒤에는 첫 방문이 아니다', F.isFirst(F.applyCompletion(F.createStats(), 'primum', 80), 'primum') === false);

// ----- 6) 대사 선택 -----
const firstLine = lines => lines[0][1];
check('script: 듀크집 첫 대사 8줄, 첫 줄은 "안녕, 처음 보는 얼굴이네."', SC.brother.intro.first.length === 8 && firstLine(SC.brother.intro.first) === '안녕, 처음 보는 얼굴이네.');
check('script: 듀크집 그 이후 대사 2줄', SC.brother.intro.after.length === 2);
check('script: 프리뭄 첫 대사 14줄, 마지막은 증명하라는 말', SC.primum.intro.first.length === 14 && /증명해봐/.test(SC.primum.intro.first[13][1]));
check('script: 프리뭄 그 이후 대사 2줄', SC.primum.intro.after.length === 2);
check('script: 모든 대사 줄의 감정은 허용된 감정이다', (() => {
  const emo = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'embarrassed', 'thinking'];
  const all = [];
  ['brother', 'primum'].forEach(id => {
    all.push(...SC[id].intro.first, ...SC[id].intro.after);
    ['first', 'after'].forEach(k => ['full', 'high', 'mid', 'low'].forEach(b => all.push(...SC[id].result[k][b])));
  });
  return all.every(([e, t]) => emo.includes(e) && t.trim().length > 0);
})());
check('result: 구간마다 줄이 있다 (듀크집/프리뭄, 처음/그 이후)', ['brother', 'primum'].every(id =>
  ['first', 'after'].every(k => ['full', 'high', 'mid', 'low'].every(b => SC[id].result[k][b].length > 0))));
check('result: 듀크집 첫 100%는 "재능이 있네" 대사', /재능이 있네/.test(F.resultLines('brother', true, 100)[0][1]));
check('result: 듀크집 그 이후 49% 줄은 "익숙하지 않은" 대사', /익숙하지/.test(F.resultLines('brother', false, 49)[0][1]));
check('result: 프리뭄 첫 50% 구간은 "가끔은 받아줄게"로 끝난다', /받아줄게/.test(F.resultLines('primum', true, 50).slice(-1)[0][1]));
check('result: 프리뭄 첫 49%는 "못 받아줄 것 같아"로 끝난다', /못 받아줄/.test(F.resultLines('primum', true, 49).slice(-1)[0][1]));
check('result: 프리뭄 그 이후 100%는 "완벽해"', /완벽해/.test(F.resultLines('primum', false, 100)[0][1]));
check('result: 없는 NPC는 빈 줄', F.resultLines('nobody', true, 100).length === 0 && F.introLines('nobody', true).length === 0);

// ----- 7) 튜토리얼 -----
const steps = F.tutorialSteps();
check('tutorial: 6단계, 먼지 단계는 가벼움 → 무거움 순서', steps.length === 6 && steps[1].dust === 'light' && steps[3].dust === 'heavy');
check('tutorial: 첫 단계는 인사 말 (먼지 없음)', steps[0].msg.startsWith('이 창고는') && !steps[0].dust);
check('tutorial: 마지막 단계는 "그럼 부탁할게!"', steps[5].msg === '그럼 부탁할게!');
const tut = F.makeTutorialSession();
check('tutorial 판: 먼지 5개 (가벼움 3, 무거움 2)', tut.total === 5 && F.tutorialDustOf(tut, 'light').length === 3 && F.tutorialDustOf(tut, 'heavy').length === 2);
check('tutorial 판: 무거운 먼지는 문지르기 2번으로 고정', F.tutorialDustOf(tut, 'heavy').every(d => d.thick && d.need === 2));
check('tutorial 판: 가벼운 먼지는 탭 한 번에 털린다', (() => {
  const t = F.makeTutorialSession();
  const id = F.tutorialDustOf(t, 'light')[0].id;
  return G.Cleaning.tapDust(t, id).cleaned === true;
})());
check('tutorial 판: 먼지끼리 겹치지 않는다', (() => {
  for (let i = 0; i < tut.dust.length; i++) for (let j = i + 1; j < tut.dust.length; j++) {
    if (Math.hypot(tut.dust[i].x - tut.dust[j].x, tut.dust[i].y - tut.dust[j].y) < 5) return false;
  }
  return true;
})());
check('tutorial 판: 튜토리얼 판은 보수가 없다 (보상 범위 0)', tut.reward[0] === 0 && tut.reward[1] === 0);

// ----- 8) 세이브 보정 (버전은 그대로, 기본값을 채운다) -----
const old = { version: C.version, day: 1, turnsToday: 0, slot: '낮', participants: [], affection: {}, memory: {}, endings: {}, history: {} };
const fixed = S.normalize(old);
check('save: 청소 기록이 없는 세이브에 기본값을 채운다', fixed.cleanStats.brotherDone === 0 && fixed.cleanStats.primumDone === 0 && fixed.cleanStats.primumLocked === false);
const bad = S.normalize({ cleanStats: { brotherDone: -3, primumDone: 'x', primumLocked: 'yes' } });
check('save: 잘못된 값은 0 또는 false로 바꾼다', bad.cleanStats.brotherDone === 0 && bad.cleanStats.primumDone === 0 && bad.cleanStats.primumLocked === false);
check('save: 새 게임 상태에 청소 기록이 있다', S.createState().cleanStats.brotherDone === 0);

// ----- 9) 설계 문서 -----
const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 26.8 입장 조건과 구간이 적혀 있다', design.includes('26.8') && design.includes('0~49 / 50~69 / 70~99 / 100'));

console.log(`\n${ok} passed`);
