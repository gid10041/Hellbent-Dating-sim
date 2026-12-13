// 발언권: 등장인물 전원 프로필, 이름을 부르면 그 캐릭터, 없으면 최근 발언이 적은 캐릭터
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js', 'persona.js', 'prompt.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, C = G.CONFIG, P = G.Prompt;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
G.Prefs = { get: () => false };   // 선택지 설정 스텁 (buildSystem이 읽는다)
C.intruder.enabled = true;
const partner = C.characters.find(c => c.id === 'c');   // 듀크를 대화 상대로
const base = () => { const s = S.createState(); s.partnerId = 'c'; s.day = 1; return s; };
const ai = (speaker, turn) => ({ role: 'ai', turn, speaker, text: 'x', emotion: 'neutral', choices: [] });
const pl = text => ({ role: 'player', turn: 1, text, choiceType: null, silent: false });

// 1) 프로필은 필요한 캐릭터만 (프롬프트는 전역 상태를 읽으므로 전역 상태를 바꿔 가며 확인한다)
const resetGlobal = (fn) => { S.update(d => { d.partnerId = 'c'; d.day = 1; d.stage = { cast: {}, appearedToday: [], pending: null }; fn && fn(d); }); };
resetGlobal();
check('profile: only the partner before any entrance', !P.buildSystem(partner).includes('## 레이시 (id:') && P.buildSystem(partner).includes('## 듀크 (id: c)'));
check('system prompt has the speaking-right rule', P.buildSystem(partner).includes('[발언권]'));
resetGlobal(d => { d.stage.pending = { id: 'b', arriveTurn: 3 }; });
{
  const sys = P.buildSystem(partner);
  check('profile: pending arrival is included at reservation', sys.includes('## 레이시 (id: b)'));
  check('profile: a character not on stage and not scheduled is excluded', !sys.includes('## 미윤 (id: a)'));
  check('memory block of the arriving character is included', sys.includes('[기억]'));
}
resetGlobal(d => { d.stage.cast.b = { arrivedTurn: 1, stayTurns: 2 }; });
check('profile: on stage while present', P.buildSystem(partner).includes('## 레이시 (id: b)'));
resetGlobal();
check('profile: removed after the character leaves the stage', !P.buildSystem(partner).includes('## 레이시 (id: b)'));

// 2) 이름을 부르면 그 캐릭터가 대답한다
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 2 };
  s.memory.c.raw.push(ai('c', 1), pl('레이시 너 어디 있어?'));
  const h = P.speakerHint(s, partner);
  check('named character answers (레이시)', h && h.includes('레이시(id: b)') && h.includes('이번 발언은 이 캐릭터가 한다'));
}
// 2-b) 무대 캐릭터 이름이 여러 개 나오면 말에서 먼저 나온 이름이 우선
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 2 };
  s.stage.cast.a = { arrivedTurn: 1, stayTurns: 2 };
  s.memory.c.raw.push(pl('미윤이랑 레이시 둘 다 와 봐'));
  const h = P.speakerHint(s, partner);
  check('two names: the one said first (미윤) answers', h && h.includes('미윤(id: a)') && !h.includes('레이시(id: b)'));
}
// 2-c) 예측 함수: 이름을 부른 캐릭터, 그리고 발언 안내와 같은 답
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 2 };
  s.memory.c.raw.push(pl('레이시 어디 있어?'));
  check('predictSpeaker: named character is predicted (레이시)', P.predictSpeaker(s, partner) === 'b');
  check('predictSpeaker agrees with the hint', P.speakerHint(s, partner).includes('레이시(id: b)'));
}
// 3) 이름이 없으면 오늘 가장 오래 말하지 않은 캐릭터 (한 번도 말하지 않은 레이시)
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 2 };
  s.stage.cast.a = { arrivedTurn: 1, stayTurns: 2 };
  s.history['1'] = { c: [ai('c', 1), ai('c', 2)], a: [ai('a', 3)] };
  const h = P.speakerHint(s, partner);
  check('no name: picks the character who has not spoken today (레이시)', h && h.includes('레이시(id: b)'));
}
// 3-b) 난입 뒤에도 같은 캐릭터가 연속으로 말하지 않는다 (시뮬레이션)
{
  const s = base();
  s.history['1'] = { c: [] };
  for (let t = 1; t <= 15; t++) { s.history['1'].c.push(ai('c', t)); }
  s.turnsToday = 15;
  s.stage.cast.b = { arrivedTurn: 16, stayTurns: 1 };
  const seq = [];
  for (let t = 16; t < 28; t++) {
    const h = P.speakerHint(s, partner);
    const id = h.includes('레이시(id: b)') ? 'b' : 'c';
    seq.push(id);
    (s.history['1'][id] = s.history['1'][id] || []).push(ai(id, t));
    s.turnsToday = t;
    Object.keys(s.stage.cast).forEach(k => { s.stage.cast[k].stayTurns += 1; });
  }
  let run = 0, maxRun = 0;
  seq.forEach((x, i) => { run = i > 0 && seq[i - 1] === x ? run + 1 : 1; maxRun = Math.max(maxRun, run); });
  check('after an arrival nobody speaks twice in a row (max run = 1)', maxRun === 1);
}
// 4) 상대만 있으면 안내 없음
{
  const s = base();
  check('partner only: no hint', P.speakerHint(s, partner) === null);
}
// 5) 도착 예정이 있으면 안내 없음 (그 지시가 우선)
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 2 };
  s.stage.pending = { id: 'd', arriveTurn: 0 };
  check('scheduled arrival turn: no speaker hint', P.speakerHint(s, partner) === null);
}

console.log(`\n${ok} passed`);
if (ok < 10) process.exitCode = 1;
