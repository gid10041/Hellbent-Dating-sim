(async () => {
const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync('index.html', 'utf8');
const htmlIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));

// 1) JS가 찾는 id가 HTML에 모두 있는지
const used = new Set();
for (const f of fs.readdirSync('js')) {
  const s = fs.readFileSync('js/' + f, 'utf8');
  for (const m of s.matchAll(/\$\('([^']+)'\)/g)) used.add(m[1]);
  for (const m of s.matchAll(/getElementById\('([^']+)'\)/g)) used.add(m[1]);
}
const missing = [...used].filter(id => !htmlIds.has(id));
console.log('missing ids:', missing.length ? missing : 'none');

// 2) 하루 마감 흐름 (가짜 DOM)
const els = {};
const el = id => {
  if (!els[id]) els[id] = { id, hidden: false, disabled: false, textContent: '', innerHTML: '', listeners: {},
    addEventListener(ev, fn) { this.listeners[ev] = fn; },
    click() { this.listeners.click && this.listeners.click({ target: this }); } };
  return els[id];
};
const toasts = [];
const ctx = { window: {}, console: { log(){}, error(){} }, setTimeout, Promise };
ctx.window.Game = {};
ctx.window.Game.UI = { $: el, toast: m => toasts.push(m) };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'day.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, Day = G.Day;
Day.init();
Day.setMinOverlayMs(0);

let ok = 0; const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (c) ok++; };
const tick = () => new Promise(r => setTimeout(r, 5));
const seed = () => S.update(d => {
  d.partnerId = 'a'; d.turnsToday = 4; d.day = 3;
  d.stage.cast.b = { arrivedTurn: 1, stayTurns: 2 };
  S.pushMessage(d, 'a', { role: 'ai', turn: 1, text: 'hi', emotion: 'neutral', choices: [] });
  S.pushMessage(d, 'a', { role: 'player', turn: 1, text: 'yo', choiceType: null });
  d.memory.a.marks.push({ turn: 1, delta: 1, keyEvent: false });
  d.affection.a = 40;
});

// 성공 경로 (요약 호출 없이 성공하도록 가짜 요약 지정)
Day.setSummarizer(() => Promise.resolve({ summaries: null }));
seed();
let done = 0;
Day.run(() => done++);
check('running during summary', Day.isRunning() && S.get().phase === 'summarizing');
check('overlay shows loading', !el('dayOverlay').hidden && !el('dayOverlayLoading').hidden);
await tick(); await tick();
check('success: day advanced', S.get().day === 4);
check('success: turns reset', S.get().turnsToday === 0);
check('success: stage cleared', Object.keys(S.get().stage.cast).length === 0 && S.get().stage.appearedToday.length === 0);
check('success: partner unlocked', S.get().partnerId === null);
check('success: phase playing', S.get().phase === 'playing');
check('success: raw cleared', S.get().memory.a.raw.length === 0);
check('success: marks cleared', S.get().memory.a.marks.length === 0);
check('success: history kept', S.dayLog(S.get(), 3, 'a').length >= 2);
check('success: affectionDayStart snapshot', S.get().affectionDayStart.a === 40);
check('success: overlay hidden', el('dayOverlay').hidden === true);
check('success: onDone called once', done === 1);
check('success: not running after', !Day.isRunning());

// 최소 표시 시간: 요약이 즉시 끝나도 정리 화면이 잠시 보여야 한다
Day.setMinOverlayMs(300);
seed();
let minDone = 0;
Day.run(() => minDone++);
await tick(); await tick();
check('min time: overlay still visible early', !el('dayOverlay').hidden);
check('min time: day already advanced', S.get().day === 4);
check('min time: onDone not yet', minDone === 0);
await new Promise(r => setTimeout(r, 350));
check('min time: overlay hidden after wait', el('dayOverlay').hidden === true);
check('min time: onDone after wait', minDone === 1);
Day.setMinOverlayMs(0);

// 실패 경로
seed();
Day.setSummarizer(() => Promise.reject(new Error('네트워크 오류')));
Day.run(() => done++);
await tick(); await tick();
check('fail: phase summaryFailed', S.get().phase === 'summaryFailed');
check('fail: day NOT advanced', S.get().day === 3);
check('fail: raw kept (memory not lost)', S.get().memory.a.raw.length === 2);
check('fail: overlay fail mode', !el('dayOverlayFail').hidden && el('dayOverlayLoading').hidden);
check('fail: message shown', el('dayOverlayMsg').textContent === '네트워크 오류');

// 다시 시도 (성공으로 바뀜)
Day.setSummarizer(() => Promise.resolve({ summaries: null }));
el('btnDayRetry').click();
await tick(); await tick();
check('retry success: day advanced', S.get().day === 4);
check('retry success: phase playing', S.get().phase === 'playing');

// 요약 없이 넘기기 (확인 취소 → 진행 안 함)
seed();
Day.setSummarizer(() => Promise.reject(new Error('실패')));
Day.run(() => {});
await tick(); await tick();
const skipP = (async () => { el('btnDaySkip').click(); })();
await tick();
check('skip confirm shown', !el('confirmModal').hidden);
el('btnConfirmCancel').click();
await tick(); await tick();
check('skip cancelled: day unchanged', S.get().day === 3 && S.get().phase === 'summaryFailed');

// 요약 없이 넘기기 (확인 → 진행)
el('btnDaySkip').click();
await tick();
el('btnConfirmOk').click();
await tick(); await tick();
check('skip confirmed: day advanced', S.get().day === 4);
check('skip confirmed: raw cleared', S.get().memory.a.raw.length === 0);
check('skip confirmed: history kept', S.dayLog(S.get(), 3, 'a').length >= 2);

// 중단 이어받기 (새로고침 시나리오)
seed();
S.update(d => { d.phase = 'summarizing'; });
let resumedDone = 0;
Day.resume(() => resumedDone++);
check('resume: overlay fail mode', !el('dayOverlay').hidden && !el('dayOverlayFail').hidden);
check('resume: day unchanged', S.get().day === 3);

Day.setSummarizer(() => Promise.resolve({ summaries: null }));
// 요청 (수동 '다음 날로'): 취소
seed();
Day.resume(null);   // 정리 상태 해제 전 테스트용 초기화
S.update(d => { d.phase = 'playing'; });
el('dayOverlay').hidden = true;
const reqP = Day.request(() => {});
check('request shows confirm', !el('confirmModal').hidden);
el('btnConfirmCancel').click();
await reqP;
check('request cancel: no change', S.get().day === 3 && S.get().phase === 'playing');

// 요청: 확인
const reqP2 = Day.request(() => {});
el('btnConfirmOk').click();
await reqP2; await tick(); await tick();
check('request confirm: day advanced', S.get().day === 4);

// 중복 실행 방지
seed();
Day.run(() => {});
Day.run(() => {});
await tick(); await tick();
check('double run: advanced only once', S.get().day === 4);

console.log(`\n${ok} passed`);
})();
