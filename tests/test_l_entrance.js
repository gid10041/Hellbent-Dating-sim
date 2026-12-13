// 난입 등장 예약: 이름 언급 확률, 도착 텀, 예약 한 개, 취소, 퇴장과 겹칠 때 미루기, AI 임의 등장 금지
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, C = G.CONFIG, ST = G.Stage;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
const EM = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'embarrassed', 'thinking'];
const json = o => JSON.stringify(o);
const parseFails = (raw, c) => { try { ST.parseTurn(raw, c); return false; } catch (e) { return e.kind === 'parse'; } };
const seq = arr => () => { if (!arr.length) throw new Error('rand called too many times'); return arr.shift(); };
const base = () => { const s = S.createState(); s.partnerId = 'a'; s.day = 1; return s; };
const ctxOf = (s, extra = {}) => Object.assign({ state: s, useChoices: false, silent: false, lastSpeaker: null, emotions: EM, mustLeave: null, mustEnter: null }, extra);
C.intruder.enabled = true;

// 1) 이름이 나오면 확률 0.35: 0.2 < 0.35 이면 예약된다
{
  const d = base();
  S.update(x => x); // no-op
  ST.rollEntrance(d, 2, '레이시 어디 있어?', seq([0.2, 0.0]));
  check('mention raises the chance: 0.2 < 0.35 schedules the mentioned char', d.stage.pending && d.stage.pending.id === 'b');
}
// 2) 이름이 없으면 확률 0.08: 0.2 는 실패, 모든 후보가 실패하면 예약 없음
{
  const d = base();
  ST.rollEntrance(d, 2, '오늘 날씨 좋다', seq([0.2, 0.2, 0.2]));
  check('no mention: 0.2 >= 0.08 means nobody is scheduled', d.stage.pending === null);
}
// 3) 이름이 없어도 기본 확률로 들어올 수 있다 (0.05 < 0.08)
{
  const d = base();
  ST.rollEntrance(d, 2, '', seq([0.05, 0.0]));
  check('no mention but low roll: still scheduled (base chance)', d.stage.pending !== null);
}
// 4) 도착 텀: 난수로 0~3턴이 정해진다 (0.99 -> 3턴 뒤)
{
  const d = base();
  ST.rollEntrance(d, 5, '레이시', seq([0.0, 0.99]));
  check('named arrival delay is 0..1 turns (0.99 -> +1)', d.stage.pending.arriveTurn === 6);
}
{
  const d = base();
  ST.rollEntrance(d, 5, '레이시', seq([0.0, 0.0]));
  check('delay 0 means the same turn can arrive', d.stage.pending.arriveTurn === 5);
}
// 5) 예약은 한 번에 하나: 예약이 있으면 굴리지 않는다 (rand를 부르면 오류)
{
  const d = base();
  d.stage.pending = { id: 'c', arriveTurn: 9 };
  ST.rollEntrance(d, 3, '', () => { throw new Error('should not roll'); });
  check('one pending at a time: no new roll while pending (no name said)', d.stage.pending.id === 'c');
}
// 6) 도착 턴 판정: 도착 전에는 null, 도착 턴에 id
{
  const d = base();
  d.stage.pending = { id: 'b', arriveTurn: 4 };
  d.turnsToday = 2;   // 다음 턴 = 3
  check('dueId: before the arrival turn -> null', ST.dueId(d) === null);
  d.turnsToday = 3;   // 다음 턴 = 4
  check('dueId: on the arrival turn -> id', ST.dueId(d) === 'b');
}
// 7) 퇴장할 캐릭터가 있는 턴에는 도착을 미룬다
{
  const d = base();
  d.stage.cast.c = { arrivedTurn: 1, stayTurns: 14 };
  d.stage.pending = { id: 'b', arriveTurn: 3 };
  d.turnsToday = 2;
  check('arrival deferred when someone must leave this turn', ST.dueId(d) === null);
}
// 8) 들어올 수 없게 되면 예약 취소 (하루 인원 2명을 이미 채움)
{
  const d = base();
  d.stage.appearedToday = ['c', 'd'];
  d.stage.pending = { id: 'b', arriveTurn: 3 };
  ST.rollEntrance(d, 3, '레이시', () => { throw new Error('should not roll'); });
  check('pending cancelled when it can no longer arrive', d.stage.pending === null);
  d.stage.pending = { id: 'b', arriveTurn: 3 };
  d.turnsToday = 2;
  check('dueId ignores an impossible arrival', ST.dueId(d) === null);
}
// 9) 도착하면 예약이 비워진다
{
  const d = base();
  d.stage.pending = { id: 'b', arriveTurn: 3 };
  S.update(x => x);
  G.State.enterStage(d, 'b', 3);
  check('arrival clears the pending slot', d.stage.pending === null);
}
// 10) 예약이 없는 턴에 AI가 임의로 등장시키면 형식 오류
{
  const s = base();
  check('AI-initiated entrance without a schedule is rejected', parseFails(json({ speaker: 'b', enter: 'b', text: 'x' }), ctxOf(s)));
}
// 11) 예약된 턴에는 도착 캐릭터를 반드시 등장시킨다
{
  const s = base();
  check('scheduled turn: enter must be the arriving char', parseFails(json({ speaker: 'a', enter: null, text: 'x' }), ctxOf(s, { mustEnter: 'b' })));
  check('scheduled turn: entering the arriving char is accepted', ST.parseTurn(json({ speaker: 'b', enter: 'b', text: 'x' }), ctxOf(s, { mustEnter: 'b' })).enter === 'b');
}

// 0) 기본 확률 등장은 0턴 텀 (그 턴에 바로)
{
  const d = base();
  ST.rollEntrance(d, 5, '', seq([0.05, 0.99]));
  check('base-chance arrival is immediate (0-turn delay)', d.stage.pending && d.stage.pending.id === 'b' && d.stage.pending.arriveTurn === 5);
}
// 1-a) 이름이 나온 캐릭터가 먼저 판정된다 (기본 확률 0.15가 먼저 걸려도 레이시가 이긴다)
{
  const d = base();
  ST.rollEntrance(d, 2, '레이시 어디 있어?', seq([0.1, 0.0]));
  check('named char is judged first, not the earlier base-chance char', d.stage.pending && d.stage.pending.id === 'b');
}
// 1-b) 도착 전 예약도, 이름이 나온 다른 캐릭터가 당첨되면 바뀐다
{
  const d = base();
  d.stage.pending = { id: 'c', arriveTurn: 9 };
  ST.rollEntrance(d, 3, '레이시', seq([0.1, 0.0]));
  check('pending replaced when another char is named and wins', d.stage.pending.id === 'b' && d.stage.pending.arriveTurn === 3);
}
// 1-c) 도착 전 예약은 이름이 나오지 않으면 그대로 둔다
{
  const d = base();
  d.stage.pending = { id: 'c', arriveTurn: 4 };
  ST.rollEntrance(d, 2, '', () => { throw new Error('should not roll'); });
  check('pending kept when nobody is named', d.stage.pending.id === 'c');
}
console.log(`\n${ok} passed`);
if (ok < 18) process.exitCode = 1;
