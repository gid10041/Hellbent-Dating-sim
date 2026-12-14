// 발언권 (참여자 기준): 프로필은 참여자만, 이름을 부르면 그 캐릭터, 없으면 오늘 가장 오래 말하지 않은 참여자
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js', 'persona.js', 'prompt.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, P = G.Prompt;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
G.Prefs = { get: () => false };   // 선택지 설정 스텁 (buildSystem이 읽는다)
const partner = G.CONFIG.characters.find(c => c.id === 'c');   // 듀크를 대화 상대로
const base = (members = []) => { const s = S.createState(); s.partnerId = 'c'; s.participants = ['c', ...members]; s.day = 1; return s; };
const ai = (speaker, turn) => ({ role: 'ai', turn, speaker, text: 'x', emotion: 'neutral', choices: [] });
const pl = text => ({ role: 'player', turn: 1, text, choiceType: null, silent: false });

// 전역 상태를 바꿔 가며 프롬프트를 확인한다 (프롬프트는 전역 상태를 읽는다)
const setGlobal = (fn) => { S.update(d => { d.partnerId = 'c'; d.day = 1; d.participants = ['c']; d.history = {}; fn && fn(d); }); };

// 1) 프로필은 참여자만
setGlobal();
check('profile: only the partner when alone', P.buildSystem(partner).includes('## 듀크 (id: c)') && !P.buildSystem(partner).includes('## 레이시 (id:'));
setGlobal(d => { d.participants = ['c', 'b']; });
{
  const sys = P.buildSystem(partner);
  check('profile: members are included', sys.includes('## 레이시 (id: b)'));
  check('profile: a character outside the conversation is excluded', !sys.includes('## 미윤 (id: a)'));
  check('system prompt has the speaking-right rule', sys.includes('[발언권]'));
}

// 2) 이름을 부르면 그 캐릭터가 대답한다
{
  const s = base(['b']);
  s.memory.c.raw.push(ai('c', 1), pl('레이시 너 어디 있어?'));
  const h = P.speakerHint(s, partner);
  check('named character answers (레이시)', h && h.includes('레이시(id: b)') && h.includes('이번 발언은 이 캐릭터가 한다'));
  check('predictSpeaker: named character is predicted', P.predictSpeaker(s, partner) === 'b');
}

// 2-b) 여러 이름이 나오면 말에서 먼저 나온 이름이 우선
{
  const s = base(['b', 'a']);
  s.memory.c.raw.push(pl('미윤이랑 레이시 둘 다 와 봐'));
  const h = P.speakerHint(s, partner);
  check('two names: the one said first (미윤) answers', h && h.includes('미윤(id: a)') && !h.includes('레이시(id: b)'));
}

// 3) 이름이 없으면 오늘 가장 오래 말하지 않은 참여자 (한 번도 말하지 않은 레이시)
{
  const s = base(['b', 'a']);
  s.history['1'] = { c: [ai('c', 1), ai('c', 2)], a: [ai('a', 3)] };
  const h = P.speakerHint(s, partner);
  check('no name: picks the participant who has not spoken today (레이시)', h && h.includes('레이시(id: b)'));
}

// 3-b) 참여자가 돌아가며 말한다: 같은 캐릭터가 두 번 연달아 발언하지 않는다 (시뮬레이션)
{
  const s = base(['b', 'a']);
  const seq = [];
  for (let t = 1; t <= 12; t++) {
    const id = P.predictSpeaker(s, partner);
    seq.push(id);
    (s.history['1'] = s.history['1'] || {});
    (s.history['1'][id] = s.history['1'][id] || []).push(ai(id, t));
  }
  let run = 0, maxRun = 0;
  seq.forEach((x, i) => { run = i > 0 && seq[i - 1] === x ? run + 1 : 1; maxRun = Math.max(maxRun, run); });
  check('rotation: nobody speaks twice in a row (max run = 1)', maxRun === 1);
  check('rotation: all three participants speak', new Set(seq).size === 3);
}

// 4) 상대만 있으면 안내 없음
{
  const s = base();
  check('partner only: no hint', P.speakerHint(s, partner) === null);
}

console.log(`\n${ok} passed`);
if (ok < 10) process.exitCode = 1;
