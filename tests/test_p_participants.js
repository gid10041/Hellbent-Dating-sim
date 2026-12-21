// 대화 참여자 구조 (난입 제거 1단계): 참여자 목록, 원문 분배, 프롬프트에 난입 흔적이 없는지
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js', 'persona.js', 'focus.js', 'prompt.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, C = G.CONFIG, P = G.Prompt;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
G.Prefs = { get: () => false };

// 1) 난입 흔적 제거
check('config: no intruder block', C.intruder === undefined);
check('config: no stage block', C.stage === undefined);
check('config: version 5', C.version === 5);
check('stage.js: no entrance functions left', G.Stage.enterableIds === undefined && G.Stage.rollEntrance === undefined && G.Stage.mustLeaveId === undefined);
check('state: no pushSystem / systemText / enterStage', S.pushSystem === undefined && S.systemText === undefined && S.enterStage === undefined);

// 2) 새 상태: 참여자 목록은 비어 있고 stage는 없다
const s0 = S.createState();
check('new state: participants empty', Array.isArray(s0.participants) && s0.participants.length === 0);
check('new state: no stage object', s0.stage === undefined);
check('isValid needs participants array', !S.isValid({ ...JSON.parse(JSON.stringify(s0)), participants: 'a' }) && S.isValid(s0));

// 3) participantsOf: 참여자 목록, 없으면 상대 한 명, 둘 다 없으면 빈 목록
check('participantsOf: list when set', S.participantsOf({ partnerId: 'a', participants: ['a', 'b'] }).join() === 'a,b');
check('participantsOf: falls back to partner', S.participantsOf({ partnerId: 'a', participants: [] }).join() === 'a');
check('participantsOf: empty when no partner', S.participantsOf({ partnerId: null, participants: [] }).length === 0);
{
  const cp = S.participantsOf({ partnerId: 'a', participants: ['a', 'b'] });
  cp.push('z');
  check('participantsOf returns a copy', S.participantsOf({ partnerId: 'a', participants: ['a', 'b'] }).length === 2);
}

// 4) pushLine: 원문은 참여자 전원에게, 기록은 발언자 버킷에만
{
  const s = S.createState();
  s.partnerId = 'a'; s.participants = ['a', 'b']; s.day = 1;
  S.update(d => { d.partnerId = 'a'; d.participants = ['a', 'b']; d.day = 1; });
  S.update(d => { S.pushLine(d, 'b', { role: 'ai', turn: 1, speaker: 'b', text: '왔어', emotion: 'happy', choices: [] }); });
  const cur = S.get();
  check('pushLine: both participants get the raw line', cur.memory.a.raw.length === 1 && cur.memory.b.raw.length === 1);
  check('pushLine: history only in the speaker bucket', S.dayLog(cur, 1, 'b').length === 1 && S.dayLog(cur, 1, 'a').length === 0);
  check('pushLine: raw copies are independent objects', cur.memory.a.raw[0] !== cur.memory.b.raw[0]);
}

// 5) 프롬프트에 난입 흔적이 없다
S.update(d => { d.partnerId = 'c'; d.participants = ['c', 'b']; d.day = 1; d.history = {}; });
const partner = C.characters.find(c => c.id === 'c');
const user = P.buildDynamic(partner, 1);
const sys = P.buildSystem(partner);
check('dynamic prompt: no 등장/체류 wording', !user.includes('등장') && !user.includes('체류') && !user.includes('퇴장'));
check('dynamic prompt: lists the participants in [무대]', user.includes('대화 참여자: 듀크 (id: c), 레이시 (id: b)'));
check('system prompt: output rule has no enter/leave fields', !sys.includes('"enter"') && !sys.includes('"leave"'));

console.log(`\n${ok} passed`);
if (ok < 15) process.exitCode = 1;
