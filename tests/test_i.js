// 난입 3-3단계: 무대 원문 분배, 체류 턴, 등장과 퇴장의 상태 반영, 발언자 이름
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
const ai = (turn, speaker, text) => ({ role: 'ai', turn, speaker, text, emotion: 'neutral', choices: [] });
const pl = (turn, text, silent = false) => ({ role: 'player', turn, text, choiceType: null, silent });
const fresh = () => {
  const s = S.createState();
  s.partnerId = 'a';
  s.day = 1;
  return s;
};

// 1) 무대 구성
{
  const s = fresh();
  check('stage ids: partner only at start', G.State.stageIdsOf(s).join() === 'a');
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 1 };
  check('stage ids: partner + intruder', G.State.stageIdsOf(s).join() === 'a,b');
}

// 2) 상대만 있을 때: 원문과 기록
{
  const d = fresh();
  G.State.pushStage(d, 'a', ai(1, 'a', '안녕'));
  G.State.pushStage(d, 'a', pl(1, '응'));
  check('partner-only: raw gets both lines', d.memory.a.raw.length === 2);
  check('partner-only: history bucket gets both lines', S.dayLog(d, 1, 'a').length === 2);
}

// 3) 난입 캐릭터가 있을 때: 모든 무대 캐릭터의 원문에 같은 줄, 기록은 발언자 버킷에만
{
  const d = fresh();
  G.State.pushStage(d, 'a', ai(1, 'a', '안녕'));
  G.State.enterStage(d, 'b', 2);
  G.State.pushStage(d, 'b', ai(2, 'b', '왔어'));
  G.State.pushStage(d, 'a', pl(2, '어서 와', false));
  check('intruder raw starts at arrival (no line from turn 1)', d.memory.b.raw.length === 2 && d.memory.b.raw[0].turn === 2);
  check('partner raw has all lines incl. intruder AI line', d.memory.a.raw.length === 3);
  check('intruder AI line is in intruder history only', S.dayLog(d, 1, 'b').some(m => m.role === 'ai') && !S.dayLog(d, 1, 'a').some(m => m.speaker === 'b'));
  check('system line not in raw', !d.memory.b.raw.some(m => m.role === 'system'));
}

// 4) 체류 턴: 등장한 턴은 1, 이후 AI 발언마다 +1
{
  const d = fresh();
  G.State.enterStage(d, 'b', 2);
  check('enter: stayTurns = 1', d.stage.cast.b.stayTurns === 1);
  G.State.tickStage(d);   // 등장 다음 AI 발언
  check('tick: stayTurns = 2 after one more AI turn', d.stage.cast.b.stayTurns === 2);
  G.State.enterStage(d, 'c', 3);
  G.State.tickStage(d);
  check('tick: existing +1, newcomer not ticked on arrival turn', d.stage.cast.b.stayTurns === 3 && d.stage.cast.c.stayTurns === 2);
}

// 5) 퇴장: 무대에서 빠지고, 이후 원문을 받지 않는다
{
  const d = fresh();
  G.State.enterStage(d, 'b', 1);
  G.State.pushStage(d, 'b', ai(1, 'b', '간다'));
  G.State.leaveStage(d, 'b', 1);
  check('leave: removed from cast', !('b' in d.stage.cast));
  check('leave: system line in intruder history', S.dayLog(d, 1, 'b').some(m => m.role === 'system' && m.kind === 'leave'));
  const before = d.memory.b.raw.length;
  G.State.pushStage(d, 'a', ai(2, 'a', '잘 가'));
  check('after leave: no more raw for the leaver', d.memory.b.raw.length === before && d.memory.a.raw.length === 2);
}

// 6) 다시 등장: 체류 턴은 1부터, 오늘 등장 목록은 중복 없음
{
  const d = fresh();
  G.State.enterStage(d, 'b', 1);
  G.State.tickStage(d);
  G.State.leaveStage(d, 'b', 2);
  G.State.enterStage(d, 'b', 5);
  check('re-entry: stayTurns restarts at 1', d.stage.cast.b.stayTurns === 1);
  check('re-entry: appearedToday has no duplicates', d.stage.appearedToday.filter(x => x === 'b').length === 1);
}

// 7) 발언자 이름: 무대 원문에 섞인 여러 캐릭터의 줄
{
  const m = ai(3, 'b', '응');
  check('lineFor uses speaker name even when partner name is passed', S.lineFor(m, '미윤') === '레이시(neutral): 응');
  check('lineFor falls back to the passed name for old lines without speaker', S.lineFor({ role: 'ai', text: 'x', emotion: 'happy' }, '미윤') === '미윤(happy): x');
  check('lineFor player line unchanged', S.lineFor(pl(3, '응'), '미윤') === '플레이어: 응');
}

console.log(`\n${ok} passed`);
if (ok < 16) process.exitCode = 1;
