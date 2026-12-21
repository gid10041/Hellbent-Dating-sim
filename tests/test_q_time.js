// 2단계: 시간대(낮/밤), 대화 턴 제한, 대화 마치기, 호감도 규칙(확률·한도), 구간별 태도
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));

// ----- 1) 설정값 -----
const ctx0 = { window: {}, console };
vm.createContext(ctx0);
vm.runInContext(fs.readFileSync('js/config.js', 'utf8'), ctx0);
const C = ctx0.window.Game.CONFIG;
check('config: 20 turns per conversation', C.day.maxTurns === 20);
check('config: wrap-up from turn 16', C.day.wrapUpFromTurn === 16);
check('config: slots are 낮 then 밤', C.slots.join() === '낮,밤');
check('config: talk limits +5 / -10', C.affection.talkMaxUp === 5 && C.affection.talkMaxDown === 10);
check('config: no daily cap left', C.affection.dailyMaxChange === undefined);
check('config: up chances 50% / 25% / 25%', C.affection.upChance[1] === 0.5 && C.affection.upChance[2] === 0.25 && C.affection.upChance[3] === 0.25);
check('config: down by intensity 1→3, 2→4, 3→5', C.affection.downByIntensity[1] === 3 && C.affection.downByIntensity[2] === 4 && C.affection.downByIntensity[3] === 5);
check('config: 5 attitude tiers per character, ending at 100', ['a','b','c','d'].every(id => C.attitudes[id].length === 5 && C.attitudes[id][4].upTo === 100));
check('config: 파시아 대리인 note exists', typeof C.attitudeFormNotes.d.agent === 'string');
check('config: 8 detailed summaries (4 days x 2)', C.memory.detailedDays === 8);
check('config: version 5', C.version === 5);
check('config: 레이시, 듀크 may end talk at 10 tier only', C.talkEnd.allowedUpTo.b === 19 && C.talkEnd.allowedUpTo.c === 19 && C.talkEnd.allowedUpTo.a === undefined);
check('config: 미윤 90구간 typo fixed', C.attitudes.a[4].text.includes('눈에 띄게 아쉬운 감정이 눈에 어린다') && !C.attitudes.a[4].text.includes('아린다'));

// ----- 2) 전체 로드 (규칙 검사) -----
const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js', 'persona.js', 'focus.js', 'prompt.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, ST = G.Stage, P = G.Prompt;
G.Prefs = { get: () => false };

// 호감도 반영 규칙 (난수 주입)
const at = r => () => r;
check('resolve: 0 stays 0', ST.resolveDelta(0, at(0)) === 0);
check('resolve: +1 applied when roll < 50%', ST.resolveDelta(1, at(0.4)) === 1);
check('resolve: +1 dropped when roll >= 50%', ST.resolveDelta(1, at(0.6)) === 0);
check('resolve: +2 applied when roll < 25%', ST.resolveDelta(2, at(0.2)) === 2);
check('resolve: +2 dropped when roll >= 25%', ST.resolveDelta(2, at(0.3)) === 0);
check('resolve: +3 applied when roll < 25%', ST.resolveDelta(3, at(0.1)) === 3);
check('resolve: slight hurt (-1) always takes 3 (any roll)', ST.resolveDelta(-1, at(0.99)) === -3 && ST.resolveDelta(-1, at(0)) === -3);
check('resolve: hurt (-2) takes 4', ST.resolveDelta(-2, at(0.5)) === -4);
check('resolve: severe (-3) takes 5', ST.resolveDelta(-3, at(0.999)) === -5);

// 대화 한 번의 한도: 대화 시작 값 기준 +5 / -10, 0~100
{
  const s = S.createState();
  s.affection.a = 50; s.affectionTalkStart = { a: 40 };
  S.set(s);
  check('talk range: from talk start (40): 30 ~ 45', S.talkRange('a').lo === 30 && S.talkRange('a').hi === 45);
  s.affectionTalkStart = {}; S.set(s);
  check('talk range: falls back to current value when no start', S.talkRange('a').lo === 40 && S.talkRange('a').hi === 55);
  s.affection.a = 98; s.affectionTalkStart = { a: 98 }; S.set(s);
  check('talk range: capped at 100', S.talkRange('a').hi === 100);
  s.affection.a = 4; s.affectionTalkStart = { a: 4 }; S.set(s);
  check('talk range: floored at 0', S.talkRange('a').lo === 0);
}

// 대화 종료 판정 (캐릭터별 호감도 상한)
check('endTalk: 레이시 at 10 can end', ST.canEndTalk('b', 10) === true);
check('endTalk: 레이시 at 30 cannot end', ST.canEndTalk('b', 30) === false);
check('endTalk: 듀크 at 19 can end (edge)', ST.canEndTalk('c', 19) === true);
check('endTalk: 미윤 can never end', ST.canEndTalk('a', 0) === false);
{
  const st = S.createState(); st.partnerId = 'b'; st.participants = ['b'];
  const ctxE = { state: st, useChoices: true, silent: false, emotions: ['neutral'] };
  const r = ST.parseTurn(JSON.stringify({ speaker: 'b', text: '꺼져', endTalk: true }), ctxE);
  check('parse: endTalk true accepted without choices (choices on)', r.endTalk === true && r.choices.length === 0);
  const ctxN = { state: st, useChoices: false, silent: false, emotions: ['neutral'] };
  check('parse: endTalk false by default', ST.parseTurn(JSON.stringify({ speaker: 'b', text: 'x' }), ctxN).endTalk === false);
}

// 캐릭터별 구간별 태도 (호감도 수치에 맞는 구간이 프롬프트에 들어간다). 기본 파트너는 미윤(a)
function talkWith(value, id = 'a') {
  S.update(d => { d.partnerId = id; d.participants = [id]; d.day = 1; d.slot = '낮'; d.history = {}; d.affection[id] = value; d.affectionTalkStart = { [id]: value }; });
  return P.buildDynamic(G.CONFIG.characters.find(c => c.id === id), 1, false);
}
check('attitude: 미윤 15 → 두려워하며 (10 구간)', talkWith(15).includes('당신을 두려워하며'));
check('attitude: 미윤 19 → 10 구간 (edge)', talkWith(19).includes('당신을 두려워하며'));
check('attitude: 미윤 20 → 30 구간', talkWith(20).includes('소극적이게 굴고'));
check('attitude: 미윤 50 → 50 구간', talkWith(50).includes('조용히 곁에 머물려고'));
check('attitude: 미윤 70 → 70 구간', talkWith(70).includes('반가워하고'));
check('attitude: 미윤 95 → 90 구간', talkWith(95).includes('밀착해'));
check('attitude: 레이시 70 uses 레이시 text', talkWith(70, 'b').includes('물리적 거리감'));
check('attitude: 듀크 10 uses 듀크 text', talkWith(10, 'c').includes('꺼지라고'));
check('attitude: 파시아 60 uses 파시아 text', talkWith(60, 'd').includes('형식적이던 예의'));
check('attitude: only one tier is inserted (no other character text)', !talkWith(70).includes('물리적 거리감'));
check('status line shows slot', talkWith(30).includes('하루: 1일차 낮'));
check('range text uses talk range', talkWith(30).includes('(이번 대화에서 가능한 범위 20 ~ 35)'));

// 마무리 지시: closing 인자 또는 최대 턴
{
  S.update(d => { d.partnerId = 'a'; d.participants = ['a']; d.history = {}; });
  const partner = G.CONFIG.characters[0];
  const closing = P.buildDynamic(partner, 5, true);
  check('closing: final-line note present', closing.includes('이 대화의 마지막 대사다'));
  const normal = P.buildDynamic(partner, 5, false);
  check('normal turn: no final-line note', !normal.includes('이 대화의 마지막 대사다'));
  const wrap = P.buildDynamic(partner, 16, false);
  check('turn 16: wrap-up note', wrap.includes('헤어질 분위기'));
}

// ----- 3) 시간대 전환 (commit) -----
const ctx2 = { window: {}, console, document: {} };
ctx2.window.Game = {};
ctx2.window.Game.UI = { $: () => ({ hidden: true, textContent: '', innerHTML: '', addEventListener(){}, appendChild(){} }), toast(){} };
vm.createContext(ctx2);
for (const f of ['config.js', 'state.js', 'memory.js', 'compress.js', 'day.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx2);
const G2 = ctx2.window.Game, S2 = G2.State, Day = G2.Day;
Day.setMinOverlayMs(0);
{
  S2.update(d => { d.day = 2; d.slot = '낮'; d.partnerId = 'a'; d.participants = ['a']; d.turnsToday = 20; d.closeRequested = true; d.affectionTalkStart = { a: 30 }; });
  Day.commit(null);
  const s = S2.get();
  check('commit: 낮 → 밤 on the same day', s.day === 2 && s.slot === '밤');
  check('commit: partner unlocked for the next slot', s.partnerId === null && s.participants.length === 0);
  check('commit: close flag and talk start cleared', s.closeRequested === false && Object.keys(s.affectionTalkStart).length === 0);
  check('commit: turn counter reset', s.turnsToday === 0);
}
{
  S2.update(d => { d.day = 2; d.slot = '밤'; });
  Day.commit(null);
  check('commit: 밤 → next day 낮', S2.get().day === 3 && S2.get().slot === '낮');
}

// 기록 순서: 낮의 마지막 턴이 밤의 첫 턴보다 앞선다 (턴 번호는 시간대마다 다시 센다)
{
  const s = S.createState(); s.partnerId = 'a'; s.participants = ['a'];
  S.update(d => {
    d.day = 1; d.slot = '낮';
    S.pushMessage(d, 'a', { role: 'ai', turn: 5, speaker: 'a', text: '낮 끝', emotion: 'neutral', choices: [] });
    d.slot = '밤';
    S.pushMessage(d, 'a', { role: 'ai', turn: 1, speaker: 'a', text: '밤 시작', emotion: 'neutral', choices: [] });
  });
  const tl = S.dayTimeline(S.get(), 1).map(m => m.text);
  check('timeline: 낮 before 밤 even with smaller turn number', tl.join() === '낮 끝,밤 시작');
  check('timeline: messages carry their slot', S.get().history['1'].a[0].slot === '낮' && S.get().history['1'].a[1].slot === '밤');
}

// 시간대 키 (압축 결과는 같은 시간대에만 반영)
check('periodKey: day and slot', G2.Memory.periodKey({ day: 2, slot: '낮' }) === '2-낮' && G2.Memory.periodKey({ day: 2, slot: '밤' }) === '2-밤');

// ----- 4) 대화 마치기 흐름 (chat.js) -----
const els = {};
const el = id => (els[id] ||= { id, appendChild(){}, value: '', hidden: false, disabled: false, textContent: '', innerHTML: '', style: {}, classList: { toggle(){}, add(){}, remove(){} }, addEventListener(ev, fn) { this.listeners = this.listeners || {}; this.listeners[ev] = fn; }, setAttribute(){}, getAttribute(){ return null; } });
const ctx3 = { document: { createElement: () => ({ className: '', textContent: '', remove(){}, style: {}, appendChild(){}, append(){}, classList: { add(){}, remove(){}, toggle(){} }, setAttribute(){} }), getElementById: el }, window: {}, console: { log(){}, error(){} },
  setTimeout: (fn, ms) => (ms >= 1000 ? fn() : setTimeout(fn, ms)), Promise, Date, Math: Object.assign(Object.create(Math), { random: () => 0.1 }), JSON, Number, String, Object, Array, Set, Map, TypeError, Error, Symbol };
ctx3.window.Game = {};
const GG = ctx3.window.Game;
GG.UI = { $: el, showScreen(){}, toast(){} };
GG.Prefs = { get: k => (k === 'useChoices' ? false : null) };
let choiceShows = 0;
GG.Choices = { renderRich(node, t){ node.textContent = t; }, showChoices(){ choiceShows++; }, clear(){}, showRetry(){} };
GG.Compress = { trigger(){}, idle: () => Promise.resolve() };
const dayRuns = []; let confirmAnswer = true;
GG.Day = { isRunning: () => false, run(cb){ dayRuns.push(cb); }, request(){}, confirm: () => Promise.resolve(confirmAnswer) };
const prompts = [];
let reply = { speaker: 'a', emotion: 'neutral', text: '응', affectionDelta: 0, keyEvent: false, choices: [] };
GG.Api = { call: async (sys, user) => { prompts.push(user); return JSON.stringify(reply); } };
vm.createContext(ctx3);
for (const f of ['config.js', 'state.js', 'storage.js', 'persona.js', 'stage.js', 'focus.js', 'prompt.js', 'chat.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx3);
// 초상화 모듈은 가짜 DOM에서 돌리지 않는다 (이 테스트는 대화 흐름만 본다)
ctx3.window.Game.Cast = { logic: {}, reset() {}, render() {}, init() {}, layoutAll() {} };
const S3 = GG.State;
S3.update(d => { d.day = 1; d.slot = '낮'; });
GG.Chat.init();
GG.Chat.start('a', {});
(async () => {
  await tick(); await tick();
  check('chat: first AI line recorded (not closing)', S3.get().memory.a.raw.length === 1 && !S3.get().memory.a.raw[0].closing);
  check('chat: end button is enabled before pressing', el('btnChatEnd').disabled === false);

  // 대화 마치기 → 확인 → 마무리 대사 → 시간대 마감
  await el('btnChatEnd').listeners.click();
  await tick(); await tick(); await tick();
  const s = S3.get();
  check('end talk: close flag set', s.closeRequested === true);
  check('end talk: closing prompt asked for a farewell', prompts[prompts.length - 1].includes('이 대화의 마지막 대사다'));
  const lastAi = [...s.memory.a.raw].reverse().find(m => m.role === 'ai');
  check('end talk: closing line is marked closing', lastAi && lastAi.closing === true);
  check('end talk: slot ends (day end runs once)', dayRuns.length === 1);
  check('end talk: button disabled after pressing', el('btnChatEnd').disabled === true);

  // 확인을 취소하면 아무 일도 없다
  S3.update(d => { d.closeRequested = false; d.partnerId = null; d.participants = []; d.slot = '밤'; d.memory.a.raw = []; });
  dayRuns.length = 0;
  confirmAnswer = false;
  GG.Chat.start('a', {});
  await tick(); await tick();
  const before = prompts.length;
  await el('btnChatEnd').listeners.click();
  await tick(); await tick();
  check('end talk cancelled: no closing request', prompts.length === before && S3.get().closeRequested === false && dayRuns.length === 0);

  // ----- 5) 캐릭터가 먼저 대화를 끝내는 흐름 -----
  S3.set(S3.createState());
  S3.update(d => { d.day = 1; d.slot = '낮'; d.affection.b = 10; });
  dayRuns.length = 0; confirmAnswer = true; choiceShows = 0;
  const confirmCalls = { n: 0 };
  GG.Day.confirm = () => { confirmCalls.n++; return Promise.resolve(true); };
  reply = { speaker: 'b', emotion: 'angry', text: '꺼져', affectionDelta: 0, keyEvent: false, choices: [{ text: 'x', type: 'good' }], endTalk: true };
  GG.Chat.init();
  GG.Chat.start('b', {});
  await tick(); await tick(); await tick();
  check('grace: no 먼저 종료 before the player says anything', S3.get().endedBy === null && el('chatInput').disabled === false);
  // 플레이어가 한마디 한다 (폼 제출 = 전송)
  el('chatInput').value = '안녕';
  el('chatForm').listeners.submit({ preventDefault(){} });
  await tick(); await tick(); await tick();
  check('ended by character: after one line from the player, 레이시 can end', S3.get().endedBy === 'b');
  check('ended by character: input disabled', el('chatInput').disabled === true && el('chatSend').disabled === true);
  check('ended by character: input shows 레이시가 대화를 종료했습니다.', el('chatInput').placeholder === '레이시가 대화를 종료했습니다.');
  check('ended by character: no choices shown', choiceShows === 0);
  check('ended by character: no auto day end', dayRuns.length === 0);
  check('ended by character: 대화 마치기 enabled', el('btnChatEnd').disabled === false);
  check('ended by character: message stored with talkEnd flag', [...S3.get().memory.b.raw].reverse().find(m => m.role === 'ai').talkEnd === true);

  // 종료된 대화에서 보내기는 막힌다
  const beforeSend = S3.get().memory.b.raw.length;
  GG.Chat.start('b', {});
  await tick();
  check('ended by character: restart does not request a new line', S3.get().memory.b.raw.length === beforeSend);

  // 대화 마치기 → 확인 없이 바로 시간대 마감
  await el('btnChatEnd').listeners.click();
  await tick();
  check('ended by character: 대화 마치기 runs slot end directly', dayRuns.length === 1);
  check('ended by character: no confirm asked', confirmCalls.n === 0);

  // 높은 호감도에서는 같은 endTalk가 무시된다
  S3.update(d => { d.endedBy = null; d.partnerId = null; d.participants = []; d.memory.b.raw = []; d.affection.b = 30; });
  dayRuns.length = 0; choiceShows = 0;
  reply = { speaker: 'b', emotion: 'neutral', text: '왔어', affectionDelta: 0, keyEvent: false, choices: [], endTalk: true };
  GG.Chat.start('b', {});
  await tick(); await tick(); await tick();
  check('endTalk ignored at 30: conversation continues', S3.get().endedBy === null && el('chatInput').disabled === false);

  // 조사
  check('josa: 레이시 → 가', GG.Chat.josaOf('레이시') === '가');
  check('josa: 듀크 → 가', GG.Chat.josaOf('듀크') === '가');
  check('josa: 미윤 → 이', GG.Chat.josaOf('미윤') === '이');

  console.log(`\n${ok} passed`);
  if (ok < 30) process.exitCode = 1;
})();
