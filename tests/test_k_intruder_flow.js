// 난입 3-4 흐름 테스트: 실제 chat.js로 등장, 교대 발언, 15턴 강제 퇴장, 퇴장 준비 지시를 돌려 본다 (가짜 DOM, 가짜 API)
const fs = require('fs'), vm = require('vm');
const els = {};
// 난수를 0.1로 고정: 이름이 나온 턴(확률 0.35)에는 첫 후보가 0턴 텀으로 바로 예약된다
let armed = 0;   // 이름을 부른 턴의 굴림 2번(당첨, 0턴 텀)만 0.1을 준다
const FIXED_MATH = Object.assign(Object.create(Math), { random: () => (armed > 0 ? (armed--, 0.1) : 0.9) });
const mkEl = id => ({ id, value: '', hidden: false, disabled: false, textContent: '', innerHTML: '', src: '', alt: '', style: {}, className: '',
  children: [], scrollTop: 0,
  appendChild(c) { this.children.push(c); return c; },
  append(...cs) { cs.forEach(c => this.children.push(c)); },
  remove() {}, setAttribute() {}, addEventListener() {},
  classList: { toggle() {}, add() {}, remove() {} } });
const el = id => (els[id] ||= mkEl(id));
const ctx = {
  document: { createElement: () => mkEl('x') },
  window: {},
  console: { log() {}, error(e) { const m = String((e && e.message) || e); if (!m.includes('저장')) console.log('ERR', m); } },
  setTimeout, Promise, Date, Math: FIXED_MATH, JSON, Number, String, Object, Array, Set, Map, TypeError, Error, Symbol
};
ctx.window.Game = {};
const G = ctx.window.Game;
G.UI = { $: el, showScreen() {}, toast() {} };
G.Prefs = { get: () => false };
G.Choices = { renderRich(node, t) { node.textContent = t; }, showChoices() {}, clear() {}, showRetry() {} };
G.Compress = { trigger() {}, idle: () => Promise.resolve() };
G.Day = { isRunning: () => false, run() {}, request() {} };

const prompts = [];
// 가짜 AI: 2턴에 b를 등장시키고, 이후 두 캐릭터가 번갈아 말한다. 퇴장 한도에 닿으면 그 캐릭터가 마지막 말과 함께 나간다.
function decide() {
  const s = G.State.get();
  const turnNo = s.turnsToday + 1;
  const forced = G.Stage.mustLeaveId(s);
  const enter = forced ? null : G.Stage.dueId(s);
  const present = [s.partnerId, ...Object.keys(s.stage.cast)];
  let speaker;
  if (enter) speaker = enter;
  else if (forced) speaker = forced;
  else {
    const lastAi = [...s.memory.a.raw].reverse().find(m => m.role === 'ai');
    const last = lastAi ? lastAi.speaker : null;
    speaker = present.find(id => id !== last) || present[0];
  }
  return { speaker, enter, leave: forced || null, emotion: 'neutral', text: `${turnNo}턴 ${speaker}`, affectionDelta: 0, keyEvent: false, choices: [] };
}
G.Api = { call: async (sys, user) => { prompts.push(user); return JSON.stringify(decide()); } };

vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'storage.js', 'persona.js', 'stage.js', 'prompt.js', 'chat.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}

const S = G.State;
const tick = () => new Promise(r => setTimeout(r, 2));
let ok = 0;
const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (c) ok++; };

let submitFn = null;
el('chatForm').addEventListener = (ev, fn) => { if (ev === 'submit') submitFn = fn; };
S.update(d => { d.day = 1; });
G.Chat.init();
G.Chat.start('a', {});

(async () => {
  for (let k = 0; k < 6; k++) await tick();   // 1턴 AI 대사를 기다린다
  armed = 2;
  el('chatInput').value = '레이시 어디 있어?';   // 플레이어가 이름을 부른다
  submitFn({ preventDefault() {} });
  for (let i = 0; i < 80; i++) {
    for (let k = 0; k < 6; k++) await tick();
    const s = S.get();
    if (s.turnsToday === 0 || s.turnsToday >= 30) break;
    el('chatInput').value = '';
    submitFn({ preventDefault() {} });   // 플레이어는 말없이 듣는다
  }
  const s = S.get();
  const bTurns = new Set(s.memory.b.raw.map(m => m.turn));
  check('mentioned name: b arrives at turn 2 (0-turn delay, fixed roll)', S.dayLog(s, 1, 'b').some(m => m.role === 'system' && m.kind === 'enter' && m.turn === 2));
  check('b entered: enter line at turn 2', S.dayLog(s, 1, 'b').some(m => m.role === 'system' && m.kind === 'enter' && m.turn === 2));
  check('b on stage exactly 15 turns (2..16)', bTurns.size === 15 && Math.min(...bTurns) === 2 && Math.max(...bTurns) === 16);
  check('b left after the 15th turn: leave line at turn 16', S.dayLog(s, 1, 'b').some(m => m.role === 'system' && m.kind === 'leave' && m.turn === 16));
  check('b no longer on stage', !('b' in s.stage.cast));
  check('forced exit turn: b spoke its last line', S.dayLog(s, 1, 'b').some(m => m.role === 'ai' && m.turn === 16));
  check('b raw gets nothing after leaving', Math.max(...bTurns) === 16);
  check('hint prompt appears from turn 13', (prompts[12] || '').includes('곧 자리를 뜬다') && !(prompts[10] || '').includes('곧 자리를 뜬다'));
  check('forced prompt on turn 16 says it is the last line', (prompts[15] || '').includes('이번 대사가 마지막이다'));
  check('turn 3 is the partner speaking (alternation with b)', S.dayLog(s, 1, 'a').some(m => m.role === 'ai' && m.turn === 3) && S.dayLog(s, 1, 'b').some(m => m.role === 'ai' && m.turn === 3) === false);
  console.log(`\n${ok} passed`);
  if (ok < 9) process.exitCode = 1;
})();
