// 난입 3-1단계 흐름 테스트: chat.js의 침묵 진행, 턴 계산, 호감도 0 강제, 프롬프트 침묵 안내 (가짜 DOM과 가짜 API)
const fs = require('fs'), vm = require('vm');
// 난수를 0.5로 고정: 이 흐름 테스트는 등장이 없는 상황(일반 대화)을 본다
const els = {};
const el = id => (els[id] ||= { appendChild(){}, id, value: '', hidden: false, disabled: false, textContent: '', innerHTML: '', style: {}, classList: { toggle(){}, add(){}, remove(){} }, addEventListener(){}, setAttribute(){}, getAttribute(){ return null; } });
const ctx = { document: { createElement: () => ({ className: '', textContent: '', remove(){}, style: {} }) }, window: {}, console: { log(){}, error(e){ const m = String((e && e.message) || e); if (!m.includes('저장')) console.log('ERR', m); } }, setTimeout, Promise, Date, Math: Object.assign(Object.create(Math), { random: () => 0.1 }), JSON, Number, String, Object, Array, Set, Map, TypeError, Error, Symbol };
ctx.window.Game = {};
const G = ctx.window.Game;
G.UI = { $: el, showScreen(){}, toast(){} };
G.Prefs = { get: k => (k === 'useChoices' ? false : null) };
G.Choices = { renderRich(node, t){ node.textContent = t; }, showChoices(){}, clear(){}, showRetry(){} };
G.Compress = { trigger(){}, idle: () => Promise.resolve() };
G.Day = { isRunning: () => false, run(){}, request(){} };
const prompts = [];
let reply = { speaker: 'a', emotion: 'happy', text: '응', affectionDelta: 2, keyEvent: false, choices: [] };
G.Api = { call: async (sys, user) => { prompts.push({ sys, user }); return JSON.stringify(reply); } };
vm.createContext(ctx);
for (const f of ['config.js','state.js','storage.js','persona.js','stage.js','focus.js', 'prompt.js','chat.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}

// 초상화 모듈은 가짜 DOM에서 돌리지 않는다 (이 테스트는 대화 흐름만 본다)
ctx.window.Game.Cast = { logic: {}, reset() {}, render() {}, init() {}, layoutAll() {} };const S = G.State, tick = () => new Promise(r => setTimeout(r, 5));
let ok = 0; const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (c) ok++; };

S.update(d => { d.day = 1; });
G.Chat.start('a', {});
(async () => {
  await tick(); await tick();
  let s = S.get();
  check('AI opens: turn 1', s.turnsToday === 1);
  check('AI line stored, speaker recorded', s.memory.a.raw.length === 1 && s.memory.a.raw[0].speaker === 'a');
  check('first AI delta applied (2)', s.affection.a === 32);
  check('first AI prompt has [무대] block', prompts[0].user.includes('[무대]'));
  check('json word in dynamic', /json/i.test(prompts[0].user));

  // 침묵 전송
  reply = { speaker: 'a', emotion: 'neutral', text: '…그래', affectionDelta: 2, keyEvent: false, choices: [] };
  G.Chat.start('a', {});   // 재진입은 요청을 만들지 않는다 (마지막이 AI)
  await tick();
  const sendSilent = () => {
    // chat.js의 send는 export되지 않으므로 입력창 경로를 흉내 낸다
    els.chatInput.value = '';
    els.chatForm && els.chatForm.submit && els.chatForm.submit();
  };
  // 직접 send 접근이 없으니 submit 핸들러를 등록해 호출
  const handlers = {};
  // 재등록 없이 send를 얻기 위해 init 경로의 submit을 흉내: G.Chat.init을 쓰면 리스너가 el에 붙는다
  const formEl = el('chatForm');
  let submitFn = null;
  el('chatForm').addEventListener = (ev, fn) => { if (ev === 'submit') submitFn = fn; };
  G.Chat.init();
  el('chatInput').value = '';
  submitFn({ preventDefault(){} });
  await tick(); await tick();
  s = S.get();
  const last = s.memory.a.raw[s.memory.a.raw.length - 1];
  check('silent: player message stored with silent flag', s.memory.a.raw.some(m => m.role === 'player' && m.silent === true && m.text === ''));
  check('silent: turn count +1 from AI reply only', s.turnsToday === 2);
  check('silent: affection delta forced to 0 (32 -> 32)', s.affection.a === 32);
  check('silent: user prompt notes silence', prompts[prompts.length - 1].user.includes('말없이 듣고 있었다'));
  check('silent: player line hidden text in recent lines', prompts[prompts.length - 1].user.includes('(플레이어는 말없이 듣고 있었다)'));
  check('AI after silence: last message is AI turn 2', last && last.role === 'ai' && last.turn === 2);
  check('silent message sits on turn 1 (the AI turn it answered)', s.memory.a.raw.some(m => m.silent && m.turn === 1));

  // 빈 입력에서 Enter를 누르면 전송 버튼과 같게 침묵 진행이 된다
  let keyFn = null; el('chatInput').addEventListener = (ev, fn) => { if (ev === 'keydown') keyFn = fn; };
  el('chatForm').requestSubmit = () => submitFn({ preventDefault(){} });
  G.Chat.init();
  const before = S.get().memory.a.raw.length;
  const turnBefore = S.get().turnsToday;
  el('chatInput').value = '   ';
  keyFn({ key: 'Enter', shiftKey: false, isComposing: false, preventDefault(){} });
  await tick(); await tick();
  const addedPl = S.get().memory.a.raw.slice(before).find(m => m.role === 'player');
  check('Enter on empty input makes a silent turn', !!addedPl && addedPl.silent === true);
  check('Enter silence: AI answered, turn +1', S.get().turnsToday === turnBefore + 1);

  // 자유 입력은 침묵이 아님
  el('chatInput').value = '나 여기 있어';
  submitFn({ preventDefault(){} });
  await tick(); await tick();
  s = S.get();
  const lastPl = [...s.memory.a.raw].reverse().find(m => m.role === 'player');
  check('free text: not silent', lastPl.text === '나 여기 있어' && !lastPl.silent);
  console.log(`\n${ok} passed`);
if (ok < 15) process.exitCode = 1;
})();
