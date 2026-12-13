// 난입 3-2단계: 등장/퇴장 시스템 줄, 하루 흐름(턴 순서), 시스템 줄의 원문 제외
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const s = S.createState();
s.partnerId = 'a';
S.update(d => {
  d.day = 2;
  S.pushMessage(d, 'a', { role: 'ai', turn: 1, speaker: 'a', text: '안녕', emotion: 'neutral', choices: [] });
  S.pushMessage(d, 'a', { role: 'player', turn: 1, text: '응', choiceType: null });
  S.pushSystem(d, 'b', 'enter', 2);
  S.pushMessage(d, 'b', { role: 'ai', turn: 2, speaker: 'b', text: '왔어', emotion: 'happy', choices: [] });
  S.pushMessage(d, 'a', { role: 'ai', turn: 2, speaker: 'a', text: '응', emotion: 'neutral', choices: [] });
  S.pushSystem(d, 'b', 'leave', 2);
  S.pushMessage(d, 'a', { role: 'player', turn: 2, text: '잘 가', choiceType: null });
  S.pushMessage(d, 'a', { role: 'player', turn: 3, text: '', choiceType: null, silent: true });
});
const cur = S.get();

// 1) 시스템 줄은 기록에만 남고, 원문에는 들어가지 않는다
check('system line stored in history bucket', S.dayLog(cur, 2, 'b').some(m => m.role === 'system' && m.kind === 'enter'));
check('system line not in raw (b raw has only its AI line)', cur.memory.b.raw.length === 1 && cur.memory.b.raw[0].role === 'ai');

// 2) 하루 흐름: 턴 순서와 같은 턴 안의 순서
const tl = S.dayTimeline(cur, 2).map(m => (m.role === 'system' ? m.kind : m.role + m.turn));
check('timeline sequence = ai1 player1 enter ai2 ai2 leave player2 player3',
  tl.join(' ') === 'ai1 player1 enter ai2 ai2 leave player2 player3');
check('enter comes before the AI line of its turn', tl.indexOf('enter') < tl.indexOf('ai2'));
check('leave comes after the AI lines of its turn', tl.indexOf('leave') > tl.lastIndexOf('ai2'));

// 3) 항목마다 charId가 붙고, 침묵 항목은 그대로 남는다 (거르는 일은 화면 쪽)
const full = S.dayTimeline(cur, 2);
check('timeline items carry charId', full.every(m => m.charId === 'a' || m.charId === 'b'));
check('timeline keeps silent items (caller filters)', full.some(m => m.silent === true));

// 4) 빈 날짜, 시스템 줄 글자
check('timeline empty for a day with no log', S.dayTimeline(cur, 9).length === 0);
check('systemText enter', S.systemText({ kind: 'enter' }, '레이시') === '— 레이시 등장 —');
check('systemText leave', S.systemText({ kind: 'leave' }, '레이시') === '— 레이시 퇴장 —');

console.log(`\n${ok} passed`);
if (ok < 10) process.exitCode = 1;
