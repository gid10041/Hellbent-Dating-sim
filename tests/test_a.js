const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}
const G = ctx.window.Game, S = G.State, C = G.CONFIG;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

check('version is 5', C.version === 5);
const s0 = S.createState();
check('new state valid', S.isValid(JSON.parse(JSON.stringify(s0))));
check('v2 save rejected', !S.isValid({ ...JSON.parse(JSON.stringify(s0)), version: 2 }));
check('memory has new fields', ['raw','marks','todayDigest','detailed','waiting','weekly','keyFacts'].every(k => k in s0.memory.a));
check('history/phase/profileChanged exist', s0.history && s0.phase === 'playing' && s0.profileChanged === false);

// 10턴 대화 시뮬레이션 (AI turn N, player turn N)
let d = JSON.parse(JSON.stringify(s0));
d.day = 2;
for (let t = 1; t <= 10; t++) {
  S.pushMessage(d, 'a', { role: 'ai', turn: t, text: 'ai' + t, emotion: 'neutral', choices: [] });
  S.pushMessage(d, 'a', { role: 'player', turn: t, text: 'p' + t, choiceType: null });
}
check('raw keeps all 20 messages before compression', d.memory.a.raw.length === 20);
const win = S.recentTurns(d.memory.a.raw, 8);
const turnsIn = [...new Set(win.map(m => m.turn))];
check('prompt window = 8 turns (16 messages)', win.length === 16 && turnsIn.length === 8);
check('window starts at turn 3', Math.min(...turnsIn) === 3 && Math.max(...turnsIn) === 10);
check('history for day 2 has all 20', S.dayLog(d, 2, 'a').length === 20);
check('history for other char empty', S.dayLog(d, 2, 'b').length === 0);
check('history for other day empty', S.dayLog(d, 1, 'a').length === 0);
check('history copy is independent of raw', d.history['2'].a !== d.memory.a.raw);

// raw를 비워도 기록은 남는다 (압축/하루 마감 시 기록은 유지)
d.memory.a.raw = [];
check('history survives raw clearing', S.dayLog(d, 2, 'a').length === 20);

// 짧은 대화 (턴 3개 이하)는 전부 포함
const short = S.recentTurns([{turn:1},{turn:1},{turn:2}], 8);
check('short conversation fully included', short.length === 3);
check('empty raw returns empty', S.recentTurns([], 8).length === 0);

console.log(`\n${ok} passed`);
