// 난입 3-4단계: 체류 한도, 퇴장 준비, 강제 퇴장 검사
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
const base = () => { const s = S.createState(); s.partnerId = 'a'; return s; };
const ctxOf = (s, extra = {}) => Object.assign({ state: s, useChoices: false, silent: false, lastSpeaker: null, emotions: EM, mustLeave: null }, extra);

C.intruder.enabled = true;
const maxStay = C.intruder.maxStayTurns, hintFrom = C.intruder.leaveHintFrom;

// 1) 설정값
check('config: maxStayTurns = 15', maxStay === 15);
check('config: leaveHintFrom = 12', hintFrom === 12);

// 2) 체류 한도: 이번 발언이 15번째 턴이 되면 그 캐릭터가 강제 퇴장 대상
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 13 };   // 이번 발언 후 14턴
  check('no forced leave at 14 turns', ST.mustLeaveId(s) === null);
  s.stage.cast.b.stayTurns = 14;                        // 이번 발언 후 15턴
  check('forced leave when this turn is the 15th', ST.mustLeaveId(s) === 'b');
}
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 14 };
  s.stage.cast.c = { arrivedTurn: 1, stayTurns: 10 };
  check('two at the limit: the longer stay goes first', ST.mustLeaveId(s) === 'b');
}

// 3) 퇴장 준비: 12턴부터
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 10 };   // 이번 발언 후 11턴
  check('no hint at 11 turns', ST.leaveHintIds(s).length === 0);
  s.stage.cast.b.stayTurns = 11;                         // 이번 발언 후 12턴
  check('hint starts at 12 turns', ST.leaveHintIds(s).join() === 'b');
}

// 4) 강제 퇴장 턴: 발언자와 퇴장자는 반드시 그 캐릭터
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 14 };
  const c = ctxOf(s, { mustLeave: 'b', lastSpeaker: 'a' });
  const r = ST.parseTurn(json({ speaker: 'b', leave: 'b', text: '이만 간다', emotion: 'sad' }), c);
  check('forced: accepts speaker = leave = forced char', r.speaker === 'b' && r.leave === 'b');
  check('forced: reject when the partner speaks', parseFails(json({ speaker: 'a', leave: 'b', text: 'x' }), c));
  check('forced: reject when leave is missing', parseFails(json({ speaker: 'b', leave: null, text: 'x' }), c));
  check('forced: reject an entrance on the same turn', parseFails(json({ speaker: 'c', enter: 'c', leave: 'b', text: 'x' }), ctxOf(s, { mustLeave: 'b' })));
  check('forced: repeat-speaker rule does not block the forced char', ST.parseTurn(json({ speaker: 'b', leave: 'b', text: 'x' }), ctxOf(s, { mustLeave: 'b', lastSpeaker: 'b' })).speaker === 'b');
}

// 5) 강제 퇴장이 없을 때는 평소 규칙 그대로
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 3 };
  check('no forced: leave is optional', ST.parseTurn(json({ speaker: 'a', leave: null, text: 'x' }), ctxOf(s)).leave === null);
  check('no forced: a non-forced leave is still allowed', ST.parseTurn(json({ speaker: 'b', leave: 'b', text: 'x' }), ctxOf(s)).leave === 'b');
}

// 6) 체류 턴 시뮬레이션: 등장 후 강제 퇴장까지 무대에 있는 턴 수는 정확히 15
{
  const s = base();
  s.day = 1;
  S.update(d => { d.day = 1; d.partnerId = 'a'; });
  const d = S.get();
  // 2턴에 b 등장 (등장 턴 = 1턴째 체류)
  let st = JSON.parse(JSON.stringify(d));
  G.State.enterStage(st, 'b', 2);
  let onStage = 1;
  let turnNow = 2;
  for (let guard = 0; guard < 40; guard++) {
    const forced = ST.mustLeaveId(st);
    turnNow += 1;
    if (forced) { onStage += 1; G.State.leaveStage(st, forced, turnNow); break; }
    G.State.tickStage(st);
    onStage += 1;
  }
  check('simulation: intruder is on stage exactly 15 turns', onStage === maxStay);
  check('simulation: intruder removed after the 15th turn', !('b' in st.stage.cast));
}

console.log(`\n${ok} passed`);
if (ok < 16) process.exitCode = 1;
