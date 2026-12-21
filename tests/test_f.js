const fs = require('fs'), vm = require('vm');
(async () => {
const els = {};
const el = id => els[id] || (els[id] = { id, hidden: false, disabled: false, textContent: '', innerHTML: '', listeners: {},
  addEventListener(ev, fn) { this.listeners[ev] = fn; }, click() { this.listeners.click && this.listeners.click({ target: this }); } });
const ctx = { window: {}, console: { log(){}, error(){} }, setTimeout, Promise, JSON, Date, Math, Object, Array, Number, String, TypeError, Set };
ctx.window.Game = { UI: { $: el, toast(){} }, Prefs: { get: k => (k === 'useChoices' ? true : null) }, Choices: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'memory.js', 'compress.js', 'stage.js', 'persona.js', 'focus.js', 'prompt.js', 'day.js'])
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, M = G.Memory, Day = G.Day;
Day.init(); Day.setMinOverlayMs(0);
let ok = 0; const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (c) ok++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

check('config: keyFactThreshold is 6', G.CONFIG.affection.keyFactThreshold === 6);

// ---- 1) 갱신 조건 ----
const base = () => { const s = S.createState(); s.day = 2; s.partnerId = 'b'; return s; };
let s0 = base();
check('due: nothing happened → no', M.keyFactDue(s0, 'b') === false);
let s1 = base(); s1.memory.b.marks = [{ turn: 3, delta: 0, keyEvent: true }];
check('due: keyEvent true → yes', M.keyFactDue(s1, 'b') === true);
let s2 = base(); s2.memory.b.marks = [{ turn: 3, delta: -3, keyEvent: false }];
check('due: single turn ±3 → yes', M.keyFactDue(s2, 'b') === true);
let s3 = base(); s3.memory.b.marks = [{ turn: 3, delta: 2, keyEvent: false }];
check('due: ±2 turn alone → no', M.keyFactDue(s3, 'b') === false);
let s4 = base(); s4.affectionDayStart.b = 30; s4.affection.b = 36;
check('due: day change +6 → yes', M.keyFactDue(s4, 'b') === true);
let s5 = base(); s5.affectionDayStart.b = 30; s5.affection.b = 25;
check('due: day change -5 → no', M.keyFactDue(s5, 'b') === false);
let s6 = base(); s6.affectionDayStart.b = 30; s6.affection.b = 24;
check('due: day change -6 → yes', M.keyFactDue(s6, 'b') === true);
let s7 = base(); s7.profileChanged = true;
check('due: profile changed → yes for any character', M.keyFactDue(s7, 'c') === true);

// ---- 2) 요청 내용 ----
let r1 = base(); r1.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy' }];
r1.memory.b.keyFacts = ['기존 사실 하나'];
let req1 = M.buildRequest(r1);
check('request: not due → 아니오, no existing list', req1.user.includes('핵심 사실 갱신 대상: 아니오') && !req1.user.includes('기존 핵심 사실:'));
let r2 = base(); r2.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy' }];
r2.memory.b.keyFacts = ['기존 사실 하나'];
r2.memory.b.marks = [{ turn: 1, delta: 3, keyEvent: false }];
let req2 = M.buildRequest(r2);
check('request: due → 예 and existing facts listed', req2.user.includes('핵심 사실 갱신 대상: 예') && req2.user.includes('- 기존 사실 하나'));
check('request: system describes keyFacts rule', req2.system.includes('keyFacts'));
check('request: target flagged needKeyFacts', req2.targets[0].needKeyFacts === true);

// ---- 3) 응답 검사 ----
const TF = [{ id: 'b', name: '레이시', needWeekly: false, needKeyFacts: true }];
const TN = [{ id: 'b', name: '레이시', needWeekly: false, needKeyFacts: false }];
let e1 = null; try { M.parseSummary('{"b":{"detail":"d","line":"l"}}', TF); } catch (e) { e1 = e; }
check('parse: due but keyFacts missing → parse error', e1 && e1.kind === 'parse');
let e2 = null; try { M.parseSummary('{"b":{"detail":"d","line":"l","keyFacts":"not array"}}', TF); } catch (e) { e2 = e; }
check('parse: keyFacts not array → parse error', e2 && e2.kind === 'parse');
const many = Array.from({ length: 20 }, (_, i) => `사실${i}`);
const ok1 = M.parseSummary(JSON.stringify({ b: { detail: 'd', line: 'l', keyFacts: many } }), TF);
check('parse: capped to 12 facts', ok1.b.keyFacts.length === 12);
const long1 = M.parseSummary(JSON.stringify({ b: { detail: 'd', line: 'l', keyFacts: ['가'.repeat(100), '  ', '짧음'] } }), TF);
check('parse: fact clipped to 60 chars and blanks dropped', long1.b.keyFacts.length === 2 && long1.b.keyFacts[0].length === 60);
const ok2 = M.parseSummary(JSON.stringify({ b: { detail: 'd', line: 'l', keyFacts: [] } }), TF);
check('parse: empty list allowed (fact removed or none)', Array.isArray(ok2.b.keyFacts) && ok2.b.keyFacts.length === 0);
const ok3 = M.parseSummary(JSON.stringify({ b: { detail: 'd', line: 'l', keyFacts: ['x'] } }), TN);
check('parse: keyFacts ignored when not due', ok3.b.keyFacts === undefined);

// ---- 4) 반영 ----
let a1 = base(); a1.memory.b.keyFacts = ['옛 사실']; a1.profileChanged = true;
M.applySummaries(a1, { b: { detail: 'd', line: 'l', keyFacts: ['새 사실'] } });
check('apply: keyFacts replaced with new full list', a1.memory.b.keyFacts.join() === '새 사실');
check('apply: profileChanged cleared after applied', a1.profileChanged === false);
let a2 = base(); a2.memory.b.keyFacts = ['유지'];
M.applySummaries(a2, { b: { detail: 'd', line: 'l' } });
check('apply: no keyFacts in result → old facts kept', a2.memory.b.keyFacts.join() === '유지');
let a3 = base(); a3.profileChanged = true;
M.applySummaries(a3, {});
check('apply: no results → profileChanged kept', a3.profileChanged === true);

// ---- 5) 하루 흐름: 중요 사건 → 갱신 → 다음 날 프롬프트에 반영 ----
G.Api = { call: async (system, user) => {
  if (system.includes('digest')) return JSON.stringify({ digest: 'x' });
  return JSON.stringify({ b: { detail: '고백을 받았다', line: '고백', keyFacts: ['플레이어가 레이시에게 고백했다'] } });
} };
let f = base();
f.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy' }, { role: 'player', turn: 1, text: '좋아해', choiceType: null }];
f.memory.b.marks = [{ turn: 1, delta: 3, keyEvent: true }];
f.affection.b = 33; f.affectionDayStart.b = 30; f.slot = '밤';
S.set(f);
Day.run(() => {});
await sleep(20);
check('flow: day advanced', S.get().day === 3);
check('flow: key fact stored after day end', S.get().memory.b.keyFacts.join() === '플레이어가 레이시에게 고백했다');
const sysNext = G.Prompt.buildSystem(G.CONFIG.characters.find(c => c.id === 'b'));
check('flow: key fact appears in next day system prompt', sysNext.includes('플레이어가 레이시에게 고백했다'));
check('flow: marks cleared for next day (no re-trigger)', !M.keyFactDue(S.get(), 'b'));

// 다음 날은 아무 일 없으면 기존 사실이 유지되고, 요청에는 "아니오"
G.Api.call = async (system, user) => {
  if (!system.includes('digest')) {
    if (user.includes('핵심 사실 갱신 대상: 아니오') && user.includes('- 플레이어가 레이시에게 고백했다')) {
      return JSON.stringify({ b: { detail: '평범한 날', line: '평범' } });
    }
    return JSON.stringify({ b: { detail: '평범한 날', line: '평범', keyFacts: null } });
  }
  return JSON.stringify({ digest: 'x' });
};
let f2 = S.get();
f2.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy' }, { role: 'player', turn: 1, text: '날씨 좋다', choiceType: null }];
f2.partnerId = 'b'; S.set(f2);
let seen = null;
G.Api.call = async (system, user) => {
  if (!system.includes('digest')) seen = user;
  return JSON.stringify({ b: { detail: '평범', line: '평범' } });
};
Day.run(() => {});
await sleep(20);
check('flow2: ordinary day → 아니오 in request', seen && seen.includes('핵심 사실 갱신 대상: 아니오'));
check('flow2: existing fact kept after ordinary day', S.get().memory.b.keyFacts.join() === '플레이어가 레이시에게 고백했다');

console.log(`\n${ok} passed`);
})();
