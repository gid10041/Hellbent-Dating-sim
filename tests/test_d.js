const fs = require('fs'), vm = require('vm');
(async () => {
const els = {};
const el = id => els[id] || (els[id] = { id, hidden: false, disabled: false, textContent: '', innerHTML: '', listeners: {},
  addEventListener(ev, fn) { this.listeners[ev] = fn; }, click() { this.listeners.click && this.listeners.click({ target: this }); } });
const ctx = { window: {}, console: { log(){}, error(){} }, setTimeout, Promise, JSON, Date, Math, Object, Array, Number, String, TypeError, Set };
ctx.window.Game = { UI: { $: el, toast(){} } };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'memory.js', 'compress.js', 'day.js'])
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, M = G.Memory, Day = G.Day, Comp = G.Compress;
Day.init(); Day.setMinOverlayMs(0);
let ok = 0; const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (c) ok++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 설정 확인
check('config: trigger is 8', G.CONFIG.dialogue.compressTrigger === 8);
check('config: chunk is 4', G.CONFIG.dialogue.compressChunk === 4);

// 가짜 API: 압축 요청(digest 포함)과 요약 요청(detail 포함)을 구분해 응답
let compressCalls = [], summaryCalls = [], compressDelay = 0, compressMode = 'ok';
G.Api = { call: async (system, user, maxTokens) => {
  if (system.includes('digest')) {
    compressCalls.push({ user, maxTokens });
    if (compressDelay) await sleep(compressDelay);
    if (compressMode === 'broken') return 'broken';
    return JSON.stringify({ digest: '요약#' + compressCalls.length });
  }
  summaryCalls.push({ user });
  return JSON.stringify({ b: { detail: '상세', line: '한줄' } });
} };

// ---- 1) 타이밍과 원문 줄이기: AI 대사를 하나씩 쌓으며 압축 판정 ----
let st = S.createState();
st.day = 2; st.slot = '밤'; st.partnerId = 'b';
S.set(st);

async function aiLine(t) {
  S.update(d => { S.pushMessage(d, 'b', { role: 'ai', turn: t, text: 'ai' + t, emotion: 'neutral', choices: [] }); });
  Comp.trigger('b');
  await Comp.idle();
}
async function playerLine(t) {
  S.update(d => { S.pushMessage(d, 'b', { role: 'player', turn: t, text: 'p' + t, choiceType: null }); d.turnsToday = t; });
}

const triggerAt = [];
for (let t = 1; t <= 13; t++) {
  const before = compressCalls.length;
  await aiLine(t);
  if (compressCalls.length > before) triggerAt.push(t);
  if (t < 13) await playerLine(t);
}
check('timing: compression fires at AI turns 9 and 13', triggerAt.join() === '9,13');
check('timing: compression called exactly twice', compressCalls.length === 2);
check('digest updated by first compression', S.get().memory.b.todayDigest === '요약#2' || S.get().memory.b.todayDigest.startsWith('요약#'));
const raw = S.get().memory.b.raw;
const turnsLeft = [...new Set(raw.map(x => x.turn))].sort((a, b) => a - b);
check('raw after two compressions keeps turns 9-13 only', turnsLeft.join() === '9,10,11,12,13');
check('history keeps every message', S.dayLog(S.get(), 2, 'b').length === 25);

// 두 번째 압축 요청에는 1-4턴이 아니라 5-8턴 원문이 들어 있다 (이미 합친 턴은 빠짐)
const second = compressCalls[1].user;
check('second request contains turn 5-8 lines', second.includes('p8') && second.includes('ai5') && !second.includes('ai4'));
check('second request carries previous digest', second.includes('요약#1'));
check('compression maxTokens is 800', compressCalls[0].maxTokens === 800);
check('compression user input contains json word', /json/i.test(compressCalls[0].user));

// ---- 2) 압축 중 들어온 새 대사는 사라지지 않는다 ----
let st2 = S.createState(); st2.day = 3; st2.slot = '밤'; st2.partnerId = 'b';
for (let t = 1; t <= 8; t++) {
  st2.memory.b.raw.push({ role: 'ai', turn: t, text: 'a' + t, emotion: 'neutral', choices: [] });
  st2.memory.b.raw.push({ role: 'player', turn: t, text: 'p' + t, choiceType: null });
}
st2.turnsToday = 8;
S.set(st2);
compressDelay = 60; compressMode = 'ok';
const before2 = compressCalls.length;
Comp.trigger('b');          // 완료 턴 8개 → 압축 시작 (느리게)
await sleep(10);
S.update(d => { S.pushMessage(d, 'b', { role: 'ai', turn: 9, text: 'a9', emotion: 'neutral', choices: [] }); });
S.update(d => { S.pushMessage(d, 'b', { role: 'player', turn: 9, text: 'p9', choiceType: null }); });
await Comp.idle();
compressDelay = 0;
const r2 = S.get().memory.b.raw.map(x => x.turn + x.role[0]);
check('race: new turn 9 survives compression', S.get().memory.b.raw.some(x => x.turn === 9 && x.role === 'player'));
check('race: compressed turns 1-4 removed', !S.get().memory.b.raw.some(x => x.turn <= 4));
check('race: one compression call only', compressCalls.length === before2 + 1);

// ---- 3) 실패: 원문 유지, 다음 대사에서 다시 시도 ----
let st3 = S.createState(); st3.day = 4; st3.slot = '밤'; st3.partnerId = 'b';
for (let t = 1; t <= 8; t++) {
  st3.memory.b.raw.push({ role: 'ai', turn: t, text: 'a' + t, emotion: 'neutral', choices: [] });
  st3.memory.b.raw.push({ role: 'player', turn: t, text: 'p' + t, choiceType: null });
}
S.set(st3);
compressMode = 'broken';
const before3 = compressCalls.length;
Comp.trigger('b');
await Comp.idle();
check('failure: raw kept intact (8 turns)', S.get().memory.b.raw.length === 16);
check('failure: digest unchanged (empty)', S.get().memory.b.todayDigest === '');
check('failure: retried once on parse error', compressCalls.length === before3 + 2);
compressMode = 'ok';
Comp.trigger('b');   // 다음 대사에서 다시 시도
await Comp.idle();
console.log('raw len after recovery:', S.get().memory.b.raw.length, 'turns:', [...new Set(S.get().memory.b.raw.map(x=>x.turn))].join());
check('recovery: compression succeeds on next trigger', S.get().memory.b.raw.length === 8 && S.get().memory.b.todayDigest.startsWith('요약#'));

// ---- 4) 하루 마감은 진행 중인 압축을 기다린다 ----
let st4 = S.createState(); st4.day = 5; st4.slot = '밤'; st4.partnerId = 'b';
for (let t = 1; t <= 8; t++) {
  st4.memory.b.raw.push({ role: 'ai', turn: t, text: 'a' + t, emotion: 'neutral', choices: [] });
  st4.memory.b.raw.push({ role: 'player', turn: t, text: 'p' + t, choiceType: null });
}
S.set(st4);
compressMode = 'ok'; compressDelay = 80;
summaryCalls = [];
Comp.trigger('b');             // 압축 시작 (느림)
let dayDone = 0;
Day.run(() => dayDone++);      // 마감: 압축이 끝난 뒤 요약해야 한다
await sleep(20);
check('day end waits: summary not called while compressing', summaryCalls.length === 0);
await sleep(300);
compressDelay = 0;
check('day end: summary called after compression', summaryCalls.length === 1);
check('day end: summary input has the compressed digest', summaryCalls[0].user.includes('요약#'));
check('day end: day advanced', S.get().day === 6);
check('day end: onDone not required here (no callback)', dayDone === 1);

console.log(`\n${ok} passed`);
})();
