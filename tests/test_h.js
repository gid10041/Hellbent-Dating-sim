// 하루 흐름: 턴 순서대로 보이고, 같은 턴 안에서는 AI 발언이 플레이어 응답보다 앞선다 (등장/퇴장 줄은 없다)
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const s = S.createState();
s.partnerId = 'a';
s.participants = ['a', 'b'];
S.update(d => {
  d.day = 2;
  S.pushMessage(d, 'a', { role: 'ai', turn: 1, speaker: 'a', text: '안녕', emotion: 'neutral', choices: [] });
  S.pushMessage(d, 'a', { role: 'player', turn: 1, text: '응', choiceType: null });
  S.pushMessage(d, 'b', { role: 'ai', turn: 2, speaker: 'b', text: '왔어', emotion: 'happy', choices: [] });
  S.pushMessage(d, 'a', { role: 'ai', turn: 2, speaker: 'a', text: '응', emotion: 'neutral', choices: [] });
  S.pushMessage(d, 'a', { role: 'player', turn: 2, text: '잘 가', choiceType: null });
  S.pushMessage(d, 'a', { role: 'player', turn: 3, text: '', choiceType: null, silent: true });
});
const cur = S.get();

// 1) 기록은 발언자 버킷에만 남고, 원문은 참여자 전원에게 들어간다
check('line stored in speaker bucket', S.dayLog(cur, 2, 'b').length === 1 && S.dayLog(cur, 2, 'b')[0].role === 'ai');
check('pushMessage keeps raw in the speaker only (b raw has only its line)', cur.memory.b.raw.length === 1 && cur.memory.b.raw[0].role === 'ai');

// 2) 하루 흐름: 턴 순서, 같은 턴에서는 AI가 플레이어보다 먼저
const tl = S.dayTimeline(cur, 2).map(m => m.role + m.turn);
check('timeline sequence = ai1 player1 ai2 ai2 player2 player3', tl.join(' ') === 'ai1 player1 ai2 ai2 player2 player3');
check('AI line comes before the player reply of the same turn', tl.indexOf('ai2') < tl.indexOf('player2'));

// 3) 항목마다 charId가 붙고, 침묵 항목은 그대로 남는다 (거르는 일은 화면 쪽)
const full = S.dayTimeline(cur, 2);
check('timeline items carry charId', full.every(m => m.charId === 'a' || m.charId === 'b'));
check('timeline keeps silent items (caller filters)', full.some(m => m.silent === true));

// 4) 빈 날짜
check('timeline empty for a day with no log', S.dayTimeline(cur, 9).length === 0);

console.log(`\n${ok} passed`);
if (ok < 7) process.exitCode = 1;
