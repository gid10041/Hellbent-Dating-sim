const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console: { log(){}, error(){} }, JSON, Date, Math, Object, Array, Number, String, Set };
ctx.window.Game = { Prefs: { get: k => (k === 'useChoices' ? true : null) }, Choices: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js', 'persona.js', 'focus.js', 'prompt.js'])
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, P = G.Prompt;
let ok = 0; const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (c) ok++; };
const partnerB = G.CONFIG.characters.find(c => c.id === 'b');
const partnerA = G.CONFIG.characters.find(c => c.id === 'a');

// 1) 빈 기억: 블록은 있고 항목은 (없음)
S.set(S.createState());
let sys = P.buildSystem(partnerB);
check('empty: memory block present', sys.includes('[기억]'));
check('empty: four sections marked none', (sys.match(/\(없음\)/g) || []).length >= 4);
check('empty: dynamic has no digest block', !P.buildDynamic(partnerB, 1).includes('[오늘 요약'));

// 2) 기억이 채워진 상태
let st = S.createState();
st.memory.b.keyFacts = ['플레이어가 레이시에게 비밀을 털어놓았다'];
st.memory.b.weekly = [{ fromDay: 1, toDay: 7, text: 'WEEK_TEXT' }];
st.memory.b.detailed = [{ day: 8, slot: '낮', text: 'DETAIL_TEXT', line: 'l8' }, { day: 9, slot: '밤', text: 'DETAIL_9', line: 'l9' }];
st.memory.b.waiting = [{ day: 1, slot: '밤', line: 'WAIT_LINE' }];
st.memory.b.todayDigest = 'DIGEST_TEXT';
st.memory.b.raw = [{ role: 'ai', turn: 1, text: '안녕', emotion: 'happy', choices: [] }];
st.memory.a.detailed = [{ day: 8, slot: '낮', text: 'SECRET_A', line: 'sa' }];
st.memory.a.keyFacts = ['SECRET_A_FACT'];
S.set(st);
sys = P.buildSystem(partnerB);
const dyn = P.buildDynamic(partnerB, 2);
check('filled: key fact included', sys.includes('플레이어가 레이시에게 비밀을 털어놓았다'));
check('filled: weekly included with range', sys.includes('Day 1~7: WEEK_TEXT'));
check('filled: detailed included with slot', sys.includes('Day 8 낮: DETAIL_TEXT') && sys.includes('Day 9 밤: DETAIL_9'));
check('filled: waiting line included with slot', sys.includes('Day 1 밤: WAIT_LINE'));
check('filled: digest in user input, not system', dyn.includes('DIGEST_TEXT') && !sys.includes('DIGEST_TEXT'));
check('isolation: other character memory absent', !sys.includes('SECRET_A') && !dyn.includes('SECRET_A'));

// 3) 순서: 핵심 사실 → 주간 → 상세 → 대기
const i1 = sys.indexOf('[핵심 사실]'), i2 = sys.indexOf('[지난 주간 요약]'),
      i3 = sys.indexOf('[최근 상세 일별 요약]'), i4 = sys.indexOf('[대기 중인 일별 한 줄 요약]');
check('order: fact < weekly < detailed < waiting', i1 > 0 && i1 < i2 && i2 < i3 && i3 < i4);
check('order: memory block before output format', sys.indexOf('[기억]') < sys.indexOf('[출력 형식]'));

// 4) 기억 사용 지침과 우선순위 문구
check('guide: do not invent unseen events', sys.includes('여기 없는 일을 지어내지 않는다'));

// 5) 기억 블록은 캐릭터별로 달라진다
const sysA = P.buildSystem(partnerA);
check('per-character: A system has A memory only', sysA.includes('SECRET_A') && !sysA.includes('DETAIL_TEXT'));

// 6) 기존 구조 유지: 최근 대화가 턴 기준 8턴까지 들어간다
let st2 = S.createState();
for (let t = 1; t <= 10; t++) {
  st2.memory.b.raw.push({ role: 'ai', turn: t, text: 'T' + t, emotion: 'neutral', choices: [] });
  st2.memory.b.raw.push({ role: 'player', turn: t, text: 'P' + t, choiceType: null });
}
S.set(st2);
const dyn2 = P.buildDynamic(partnerB, 11);
check('recent: turn 2 excluded (window 8 turns: 3-10)', !dyn2.includes('T2') && dyn2.includes('T3') && dyn2.includes('P10'));

// 7) JSON 단어 유지 (중계기 요구사항)
check('json word still in system and user', /JSON/.test(sys) && /json/i.test(dyn));

console.log(`\n${ok} passed`);
