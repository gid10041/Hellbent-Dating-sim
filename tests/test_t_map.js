// 4단계: 홈 지도 로직 (화면 없이 검사). 지도 순서, 정보창 목록, 여기로 가기, 방문 기록, 만남 기록
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));

const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, P = G.Places, M = G.WorldMap, C = G.CONFIG;

const st = (over = {}) => Object.assign(S.createState(), { day: 1, slot: '낮' }, over);
const fixed = r => () => r;

// ----- 1) 지도 순서와 위치 -----
check('map views: 천상계 → 림보 → 천악계', C.map.views.join() === '천상계,림보,천악계');
check('moveView: next from 0 is 1', M.moveView(0, 1) === 1);
check('moveView: prev from 1 is 0', M.moveView(1, -1) === 0);
check('moveView: stops at the first map', M.moveView(0, -1) === 0);
check('moveView: stops at the last map', M.moveView(2, 1) === 2);
check('placesIn 천상계 has 4 places', M.placesIn('천상계').length === 4);
check('placesIn 림보 has 1 place', M.placesIn('림보').length === 1);
check('placesIn 천악계 has 7 places', M.placesIn('천악계').length === 7);
check('every place has a map position inside the board', P.all().every(p => p.pos && p.pos.x >= 5 && p.pos.x <= 95 && p.pos.y >= 5 && p.pos.y <= 95));

// ----- 2) 정보창: 만날 수 있는 사람 ('?' 가림) -----
{
  const s = st({ slot: '낮' });
  const ms = M.membersOf(P.byId('concert_hall'), s);
  check('members: concert hall at 낮 lists 듀크, 레이시', ms.map(m => m.id).join() === 'c,b');
  check('members: not met → name hidden as ?', ms.every(m => m.label === '?' && m.known === false));
  const s2 = st({ slot: '낮', metAt: { concert_hall: { c: true } } });
  const ms2 = M.membersOf(P.byId('concert_hall'), s2);
  check('members: met 듀크 at this place shows name, 레이시 still ?', ms2[0].label === '듀크' && ms2[1].label === '?');
  const s3 = st({ slot: '낮', metAt: { library: { c: true } } });
  check('members: met 듀크 at another place does NOT unlock here', M.membersOf(P.byId('concert_hall'), s3)[0].label === '?');
}
check('members: 허름한 집 at night is empty (아무도 없음)', M.membersOf(P.byId('shabby_house'), st({ slot: '밤' })).length === 0);
check('members: 골목길 hides 테르티우스 while locked', M.membersOf(P.byId('alley'), st({ slot: '낮' })).length === 0);
{
  const ms = M.membersOf(P.byId('alley'), st({ slot: '낮', unlocks: { tertius: true } }));
  check('members: 골목길 shows 테르티우스 (as ?) after unlock', ms.length === 1 && ms[0].id === 'tertius' && ms[0].label === '?');
}

// ----- 3) 여기로 가기 가능 여부 -----
check('canGo: open place is allowed', M.canGo('bar', st()).ok === true);
{
  const r = M.canGo('fiegel', st({ affection: { d: 30 } }));
  check('canGo: 피겔 가 closed below 파시아 50 (with reason)', r.ok === false && r.reason.includes('파시아 호감도 50'));
  check('canGo: 피겔 가 open at 파시아 50', M.canGo('fiegel', st({ affection: { d: 50 } })).ok === true);
}
check('canGo: second choice in the same slot is refused', M.canGo('bar', st({ visit: { placeId: 'bar' } })).ok === false);
check('canGo: unknown place refused', M.canGo('nowhere', st()).ok === false);

// ----- 4) 여기로 가기 (방문 기록) -----
{
  const r = M.choose('small_lake', st({ day: 3, slot: '낮' }), fixed(0.5));
  check('choose: ok with a visit record', r.ok === true && r.visit.placeId === 'small_lake');
  check('choose: record keeps day and slot', r.visit.day === 3 && r.visit.slot === '낮');
  check('choose: 1 candidate (미윤) at roll 0.5', r.visit.members.map(m => m.id).join() === 'a');
}
{
  const r = M.choose('fiegel', st({ affection: { d: 10 } }), fixed(0.5));
  check('choose: closed place gives no visit', r.ok === false && r.visit === null);
}
{
  const r = M.choose('shabby_house', st({ slot: '밤' }), fixed(0.5));
  check('choose: empty slot gives an empty visit (시간 보내기 대상)', r.ok === true && r.visit.members.length === 0);
}

// ----- 5) 대화 상대 목록 (방문 → 대화에 들어갈 캐릭터) -----
check('talkers: keeps order and drops tertius (not talkable yet)', M.talkersOf({ members: [{ id: 'b' }, { id: 'tertius' }, { id: 'a' }] }).join() === 'b,a');
check('talkers: no visit → nobody', M.talkersOf(null).length === 0);
check('talkers: empty visit → nobody (skip)', M.talkersOf({ members: [] }).length === 0);

// ----- 6) 만남 기록: 대화를 시작하면 참여자는 만난 것으로 기록 (chat.js) -----
{
  const els = {};
  const el = id => (els[id] ||= { id, appendChild(){}, value: '', hidden: false, disabled: false, textContent: '', innerHTML: '', style: {}, classList: { toggle(){}, add(){}, remove(){} }, addEventListener(){}, setAttribute(){}, getAttribute(){ return null; } });
  const c2 = { document: { createElement: () => ({ className: '', textContent: '', remove(){}, style: {}, appendChild(){}, append(){}, classList: { add(){}, remove(){}, toggle(){} }, setAttribute(){} }), getElementById: el }, window: {}, console: { log(){}, error(){} },
    setTimeout: (fn, ms) => (ms >= 1000 ? fn() : setTimeout(fn, ms)), Promise, Date, Math, JSON, Number, String, Object, Array, Set, Map, TypeError, Error, Symbol };
  c2.window.Game = {};
  const GG = c2.window.Game;
  GG.UI = { $: el, showScreen(){}, toast(){} };
  GG.Prefs = { get: () => false };
  GG.Choices = { renderRich(node, t){ node.textContent = t; }, showChoices(){}, clear(){}, showRetry(){} };
  GG.Compress = { trigger(){}, idle: () => Promise.resolve() };
  GG.Day = { isRunning: () => false, run(){}, request(){}, confirm: () => Promise.resolve(false) };
  GG.Api = { call: async () => JSON.stringify({ speaker: 'b', emotion: 'neutral', text: '응', affectionDelta: 0, keyEvent: false, choices: [] }) };
  vm.createContext(c2);
  for (const f of ['config.js', 'state.js', 'storage.js', 'persona.js', 'stage.js', 'focus.js', 'prompt.js', 'chat.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), c2);
// 초상화 모듈은 가짜 DOM에서 돌리지 않는다 (이 테스트는 대화 흐름만 본다)
c2.window.Game.Cast = { logic: {}, reset() {}, render() {}, init() {}, layoutAll() {} };
  const S2 = GG.State;
  S2.update(d => { d.day = 1; d.slot = '낮'; });
  GG.Chat.init();
  S2.update(d => { d.visit = { placeId: 'bar', day: 1, slot: '낮', members: [] }; });
  GG.Chat.start('b', { participants: ['a'] });
  check('met: participants are recorded at the visited place', S2.get().metAt.bar.b === true && S2.get().metAt.bar.a === true);
  check('met: characters not in the talk stay unknown', !(S2.get().metAt.bar || {}).c);
  check('met: nothing recorded for other places', S2.get().metAt.library === undefined);
}

// ----- 7) 시간대가 끝나면 방문 기록이 비워진다 (day.js) -----
{
  const c3 = { window: {}, console, document: {} };
  c3.window.Game = { UI: { $: () => ({ hidden: true, textContent: '', innerHTML: '', addEventListener(){}, appendChild(){} }), toast(){} } };
  vm.createContext(c3);
  for (const f of ['config.js', 'state.js', 'memory.js', 'compress.js', 'day.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), c3);
  const G3 = c3.window.Game;
  G3.Day.setMinOverlayMs(0);
  G3.State.update(d => { d.visit = { placeId: 'bar', members: [] }; });
  G3.Day.commit(null);
  check('commit: 방문 기록은 시간대가 끝나면 비워진다', G3.State.get().visit === null);
}

console.log(`\n${ok} passed`);
if (ok < 31) process.exitCode = 1;
