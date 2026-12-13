// 난입 최소 체류: 등장 직후나 체류 초반에는 AI가 퇴장시키지 못한다 (강제 퇴장은 예외)
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, C = G.CONFIG, ST = G.Stage;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
const EM = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'embarrassed', 'thinking'];
const parseFails = (raw, c) => { try { ST.parseTurn(raw, c); return false; } catch (e) { return e.kind === 'parse'; } };
const ctxOf = (s, extra = {}) => Object.assign({ state: s, useChoices: false, silent: false, lastSpeaker: null, emotions: EM, mustLeave: null, mustEnter: null }, extra);
const base = () => { const s = S.createState(); s.partnerId = 'a'; s.day = 1; return s; };
C.intruder.enabled = true;

check('config: minStayTurns = 4', C.intruder.minStayTurns === 4);
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 2, stayTurns: 1 };   // 방금 들어옴 (이번 발언 후 2턴)
  check('early exit rejected right after arrival', parseFails(JSON.stringify({ speaker: 'b', leave: 'b', text: '안녕' }), ctxOf(s)));
}
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 2, stayTurns: 2 };   // 이번 발언 후 3턴
  check('still too early at 3 turns', parseFails(JSON.stringify({ speaker: 'b', leave: 'b', text: '안녕' }), ctxOf(s)));
}
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 2, stayTurns: 3 };   // 이번 발언 후 4턴
  check('may leave once minStayTurns is reached', ST.parseTurn(JSON.stringify({ speaker: 'b', leave: 'b', text: '이만' }), ctxOf(s)).leave === 'b');
}
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 2, stayTurns: 14 };
  check('forced exit ignores minStayTurns', ST.parseTurn(JSON.stringify({ speaker: 'b', leave: 'b', text: '이만' }), ctxOf(s, { mustLeave: 'b', lastSpeaker: 'a' })).leave === 'b');
}
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 2, stayTurns: 1 };
  check('staying early is fine (no leave)', ST.parseTurn(JSON.stringify({ speaker: 'a', leave: null, text: '응' }), ctxOf(s)).leave === null);
}

console.log(`\n${ok} passed`);
if (ok < 5) process.exitCode = 1;
