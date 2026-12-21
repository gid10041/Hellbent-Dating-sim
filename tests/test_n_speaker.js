// 발언권 (참여자 기준): 프로필은 참여자만, 이름을 부르면 그 캐릭터, 없으면 오늘 가장 오래 말하지 않은 참여자
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js', 'persona.js', 'focus.js', 'prompt.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, P = G.Prompt;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };
G.Prefs = { get: () => false };   // 선택지 설정 스텁 (buildSystem이 읽는다)
const partner = G.CONFIG.characters.find(c => c.id === 'c');   // 듀크를 대화 상대로
const base = (members = []) => { const s = S.createState(); s.partnerId = 'c'; s.participants = ['c', ...members]; s.day = 1; return s; };
const ai = (speaker, turn) => ({ role: 'ai', turn, speaker, slot: '낮', text: 'x', emotion: 'neutral', choices: [] });
const pl = (text, turn = 1) => ({ role: 'player', turn, slot: '낮', text, choiceType: null, silent: false });
// 대화 한 줄을 raw와 history(발언자 버킷)에 함께 넣는다 (pushLine과 같은 방식)
const put = (s, m) => {
  s.memory.c.raw.push(m);
  s.history['1'] = s.history['1'] || {};
  const bucket = m.role === 'ai' ? m.speaker : 'c';
  (s.history['1'][bucket] = s.history['1'][bucket] || []).push(m);
};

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

// 2) 이름을 부르면 그 캐릭터가 대답한다 (19.2 1번)
{
  const s = base(['b']);
  put(s, ai('c', 1)); put(s, pl('레이시 너 어디 있어?', 2));
  const h = P.speakerHint(s, partner);
  check('named character answers (레이시)', h && h.includes('레이시(id: b)') && h.includes('이번 발언은 이 캐릭터가 한다'));
  check('predictSpeaker: named character is predicted', P.predictSpeaker(s, partner) === 'b');
}

// 2-b) 여러 이름이 나오면 말에서 먼저 나온 이름이 우선
{
  const s = base(['b', 'a']);
  put(s, pl('미윤이랑 레이시 둘 다 와 봐'));
  const h = P.speakerHint(s, partner);
  check('two names: the one said first (미윤) answers', h && h.includes('미윤(id: a)') && !h.includes('레이시(id: b)'));
}

// 3) 이름이 없으면 대화 상대(듀크)가 이어서 말한다 (19.2 2번). 다른 캐릭터는 이번에 말하지 않는다.
{
  const s = base(['b', 'a']);
  put(s, ai('c', 1)); put(s, ai('a', 2)); put(s, pl('그래서 어떻게 생각해?', 3));
  const h = P.speakerHint(s, partner);
  check('no name: the conversation partner (듀크) keeps talking', h && h.includes('듀크(id: c)') && h.includes('다른 캐릭터는 이번에 말하지 않는다'));
  check('no name: the partner is predicted', P.predictSpeaker(s, partner) === 'c');
}

// 2-c) 대화 상대는 플레이어가 마지막으로 이름을 부른 캐릭터다 (이름 없는 말이 이어져도 유지)
{
  const s = base(['b', 'a']);
  put(s, pl('레이시 너 어디 있어?', 1)); put(s, ai('b', 1)); put(s, pl('그냥 궁금해서.', 2));
  check('focus: a name called earlier keeps the focus (레이시 대화 상대)', P.predictSpeaker(s, partner) === 'b');
}

// 3-b) 대화 상대가 4턴 연속 말하면 연성 상한 (맥락에 맡김), 5턴 연속이면 다른 캐릭터가 반드시 끼어든다 (19.2 3번)
{
  const s = base(['b', 'a']);
  const seq = [];
  for (let t = 1; t <= 12; t++) {
    const id = P.predictSpeaker(s, partner);
    seq.push(id);
    put(s, ai(id, t));
  }
  check('streak: the partner speaks up to the hard cap (5 turns in a row)', seq.slice(0, 5).every(x => x === 'c'));
  check('streak: the 6th turn is an interjection (the 5-turn run is broken)', seq[5] !== 'c');
  let run = 0, maxRun = 0;
  seq.forEach((x, i) => { run = i > 0 && seq[i - 1] === x ? run + 1 : 1; maxRun = Math.max(maxRun, run); });
  check('streak: no one speaks more than 5 turns in a row', maxRun <= 5);
  check('streak: every participant speaks over 12 turns', new Set(seq).size === 3);
}

// 3-c) 연성 상한 구간 (4턴 연속): 발언 안내는 맥락에 맡긴다는 문장을 쓴다
{
  const s = base(['b', 'a']);
  for (let t = 1; t <= 4; t++) put(s, ai('c', t));
  const h = P.speakerHint(s, partner);
  check('soft: the hint lets others interject only when the context fits', h && h.includes('맥락에서 자연스럽게 끼어들 이유가 있으면') && h.includes('억지로 만들지 않는다'));
}

// 4) 상대만 있으면 안내 없음
{
  const s = base();
  check('partner only: no hint', P.speakerHint(s, partner) === null);
}

console.log(`\n${ok} passed`);
if (ok < 10) process.exitCode = 1;
