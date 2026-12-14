const fs = require('fs'), vm = require('vm');
(async () => {
const els = {};
const el = id => els[id] || (els[id] = { id, hidden: false, disabled: false, textContent: '', innerHTML: '', listeners: {},
  addEventListener(ev, fn) { this.listeners[ev] = fn; }, click() { this.listeners.click && this.listeners.click({ target: this }); } });
const ctx = { window: {}, console: { log(){}, error(){} }, setTimeout, Promise, JSON, Date, Math, Object, Array, Number, String, TypeError };
ctx.window.Game = { UI: { $: el, toast(){} } };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'memory.js', 'compress.js', 'day.js'])
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, M = G.Memory, Day = G.Day;
G.CONFIG.memory.detailedDays = 4;   // 이 파일은 보관 4칸 기준의 승급 규칙을 본다 (config.js 값은 8)
Day.init(); Day.setMinOverlayMs(0);
let ok = 0; const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (c) ok++; };
const tick = () => new Promise(r => setTimeout(r, 5));

// ---- 1) 계층 승급: 11일 동안 매일 대화 ----
let st = S.createState();
for (let day = 1; day <= 11; day++) {
  st = JSON.parse(JSON.stringify(st));
  st.day = day;
  // 오늘 요약이 있는 상태 (day 엔트리는 applySummaries가 만든다)
  st.memory.a.raw = [{ role: 'ai', turn: 1, text: 'x', emotion: 'neutral' }];
  const req = M.buildRequest(st);
  const res = M.parseSummary(JSON.stringify({ a: { detail: `d${day}`, line: `l${day}`, weekly: `w${day}` } }), req.targets);
  st = JSON.parse(JSON.stringify(st));
  M.applySummaries(st, res);
  st.memory.a.raw = [];
  // 주간이 생겼으면 그 날 대기 목록에서 빠진 것
}
const m = st.memory.a;
check('detailed keeps 4 days', m.detailed.length === 4);
check('detailed holds days 8-11', m.detailed.map(x => x.day).join() === '8,9,10,11');
check('weekly created once at day 11', m.weekly.length === 1);
check('weekly covers days 1-7', m.weekly[0].fromDay === 1 && m.weekly[0].toDay === 7);
check('weekly text from day 11 response', m.weekly[0].text === 'w11');
check('waiting empty after weekly group', m.waiting.length === 0);
check('untouched char has no entries', st.memory.b.detailed.length === 0 && st.memory.b.weekly.length === 0);

// 6일째까지는 대기가 생기지 않는다, 대기 한 줄은 내려간 날 것
let s2 = S.createState();
for (let day = 1; day <= 5; day++) {
  s2 = JSON.parse(JSON.stringify(s2)); s2.day = day; s2.slot = '밤';
  s2.memory.a.raw = [{ role: 'ai', turn: 1, text: 'x', emotion: 'neutral' }];
  const res = M.parseSummary(JSON.stringify({ a: { detail: 'd', line: 'l' + day } }), M.buildRequest(s2).targets);
  M.applySummaries(s2, res);
}
check('day 5: one day moved to waiting', s2.memory.a.waiting.length === 1 && s2.memory.a.waiting[0].line === 'l1');

// ---- 2) planPromotion 단독 ----
const p = M.planPromotion({ detailed: [{day:1,text:'',line:'l1'},{day:2,text:'',line:'l2'},{day:3,text:'',line:'l3'},{day:4,text:'',line:'l4'}], waiting: [], weekly: [] });
check('plan: overflow moves oldest', p.moved.length === 1 && p.moved[0].day === 1 && p.newDetailed.length === 3);
check('plan: no weekly yet', p.weeklyGroup === null);

// ---- 3) parseSummary ----
const T = [{ id: 'a', name: '미윤', needWeekly: false }];
const TW = [{ id: 'a', name: '미윤', needWeekly: true }];
const good = M.parseSummary('설명 글 {"a": {"detail": "좋았다", "line": "한 줄"}} 끝', T);
check('parse: prose around JSON accepted', good.a.line === '한 줄');
let e1 = null; try { M.parseSummary('그냥 글', T); } catch (e) { e1 = e; }
check('parse: no JSON → kind parse', e1 && e1.kind === 'parse');
let e2 = null; try { M.parseSummary('{"b": {"detail":"x","line":"y"}}', T); } catch (e) { e2 = e; }
check('parse: missing character → parse error', e2 && e2.kind === 'parse');
let e3 = null; try { M.parseSummary('{"a": {"detail":"","line":"y"}}', T); } catch (e) { e3 = e; }
check('parse: empty detail → parse error', e3 && e3.kind === 'parse');
let e4 = null; try { M.parseSummary('{"a": {"detail":"x","line":"y","weekly":null}}', TW); } catch (e) { e4 = e; }
check('parse: weekly required when due', e4 && e4.kind === 'parse');
const long = M.parseSummary('{"a": {"detail": "' + 'ㄱ'.repeat(900) + '", "line": "y"}}', T);
check('parse: long detail truncated to 600', long.a.detail.length === 600);

// ---- 4) buildRequest 내용 ----
let s3 = S.createState(); s3.day = 2; s3.slot = '밤'; s3.partnerId = 'b';
s3.affection.b = 44; s3.affectionDayStart.b = 40;
s3.memory.b.raw = [
  { role: 'ai', turn: 1, text: '안녕', emotion: 'happy' },
  { role: 'player', turn: 1, text: '반가워', choiceType: null }
];
s3.memory.b.marks = [{ turn: 1, delta: 3, keyEvent: false }, { turn: 2, delta: 0, keyEvent: true }];
const req = M.buildRequest(s3);
check('request: only chars with content', req.targets.length === 1 && req.targets[0].id === 'b');
check('request: system mentions JSON', req.system.includes('JSON'));
check('request: user input (dynamic) contains json word', /json/i.test(req.user));
check('request: user has affection change', req.user.includes('호감도: 40 → 44'));
check('request: user lists key marks', req.user.includes('1턴(+3)') && req.user.includes('2턴(+0, 중요 사건)'));
check('request: user has raw lines with names', req.user.includes('레이시(happy): 안녕') && req.user.includes('플레이어: 반가워'));
check('request: no weekly section when not due', !req.user.includes('주간 묶음 대상'));
check('request: null when no content', M.buildRequest(S.createState()) === null);

// ---- 5) 하루 마감 전체 흐름 (가짜 Api) ----
let calls = [];
G.Api = { call: async (system, user, maxTokens) => {
  calls.push({ maxTokens, hasJSON: system.includes('JSON') });
  return JSON.stringify({ b: { detail: '상세', line: '한줄' } });
} };
let st2 = S.createState();
st2.day = 2; st2.slot = '밤'; st2.partnerId = 'b';
st2.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy' }];
S.set(st2);
let done = 0;
Day.run(() => done++);
await tick(); await tick();
check('flow: one summary call', calls.length === 1);
check('flow: uses summaryMaxTokens', calls[0].maxTokens === G.CONFIG.api.summaryMaxTokens);
check('flow: day advanced after success', S.get().day === 3);
check('flow: summary stored in detailed', S.get().memory.b.detailed.length === 1 && S.get().memory.b.detailed[0].day === 2);
check('flow: raw cleared, partner unlocked', S.get().memory.b.raw.length === 0 && S.get().partnerId === null);
check('flow: onDone called', done === 1);

// 파싱 실패 → 자동 재시도 후 성공
calls = [];
G.Api.call = async (s, u, t) => {
  calls.push(1);
  return calls.length === 1 ? 'not json' : JSON.stringify({ b: { detail: '상세', line: '한줄' } });
};
let st3 = S.createState(); st3.day = 3; st3.slot = '밤'; st3.partnerId = 'b';
st3.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy' }];
S.set(st3);
Day.run(() => {});
await new Promise(r => setTimeout(r, 30));
check('retry: parse error retried once', calls.length === 2);
check('retry: success after retry', S.get().day === 4);

// 연결 끊김(TypeError) → 한 번 재시도 (800ms 대기 포함)
calls = [];
G.Api.call = async () => { calls.push(1); if (calls.length === 1) throw new TypeError('Failed to fetch'); return JSON.stringify({ b: { detail: 'd', line: 'l' } }); };
let st4 = S.createState(); st4.day = 4; st4.slot = '밤'; st4.partnerId = 'b';
st4.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy' }];
S.set(st4);
Day.run(() => {});
await new Promise(r => setTimeout(r, 1000));
check('network: retried after TypeError', calls.length === 2 && S.get().day === 5);

// 두 번 다 형식 오류 → 실패 화면, 날짜 유지, 기억 유지
calls = [];
G.Api.call = async () => { calls.push(1); return 'broken'; };
let st5 = S.createState(); st5.day = 5; st5.slot = '밤'; st5.partnerId = 'b';
st5.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy' }];
S.set(st5);
Day.run(() => {});
await new Promise(r => setTimeout(r, 30));
check('fail: day not advanced', S.get().day === 5);
check('fail: raw kept', S.get().memory.b.raw.length === 1);
check('fail: fail overlay shown', !el('dayOverlayFail').hidden);
check('fail: phase summaryFailed', S.get().phase === 'summaryFailed');

// API 키 없음 같은 api 오류 → 재시도 없이 실패
calls = [];
G.Api.call = async () => { calls.push(1); const e = new Error('키 없음'); e.kind = 'api'; throw e; };
Day.run(() => {});
await new Promise(r => setTimeout(r, 30));
check('api error: no retry', calls.length === 1);

// 다시 시도 성공 후 날짜 넘어감
G.Api.call = async () => JSON.stringify({ b: { detail: 'd', line: 'l' } });
el('btnDayRetry').click();
await new Promise(r => setTimeout(r, 30));
check('retry button: advances after success', S.get().day === 6);

// 대화 없음: 호출 없이 넘어감
let called = false;
G.Api.call = async () => { called = true; return ''; };
const emptyNight = S.createState(); emptyNight.slot = '밤'; S.set(emptyNight);
Day.run(() => {});
await new Promise(r => setTimeout(r, 30));
check('no content: no API call', called === false);
check('no content: day advanced', S.get().day === 2);

console.log(`\n${ok} passed`);
})();
