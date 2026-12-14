// [임시 디버그] 테스트용 호감도 커맨드 검사. 디버그 기능을 지울 때 이 파일도 함께 지운다.
const fs = require('fs'), vm = require('vm');
const toasts = [];
const ctx = { window: {}, console };
ctx.window.Game = { UI: { toast: m => toasts.push(m) } };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'debug.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, D = G.Debug;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

check('non-command text is not handled', D.handle('안녕') === false && D.handle('/그냥') === false);

S.update(d => { d.affection.b = 30; d.affectionTalkStart = { b: 30 }; });
check('command by Korean name sets affection', D.handle('/호감 레이시 70') === true && S.get().affection.b === 70);
check('talk start follows when in conversation', S.get().affectionTalkStart.b === 70);
check('command by id works', D.handle('/호감 c 55') === true && S.get().affection.c === 55);
check('command by English name works', D.handle('/호감 Lacie 12') === true && S.get().affection.b === 12);
check('value clamped to 100', D.handle('/호감 듀크 150') === true && S.get().affection.c === 100);
check('value clamped to 0', D.handle('/호감 파시아 -5') === true && S.get().affection.d === 0);
check('no talk start: only affection changes', (S.update(d => { delete d.affectionTalkStart; }), D.handle('/호감 a 44') === true && S.get().affection.a === 44 && !S.get().affectionTalkStart));
const before = S.get().affection.a;
check('unknown name: usage toast, nothing changes', D.handle('/호감 없는이름 10') === true && S.get().affection.a === before);
check('usage toast shown', toasts.some(t => t.includes('사용법')));
check('missing value: usage toast', D.handle('/호감 레이시') === true && S.get().affection.b === 12);

const chatSrc = fs.readFileSync('js/chat.js', 'utf8');
check('chat.js hook present and marked for removal', chatSrc.includes('G.Debug.handle(t)') && chatSrc.includes('[임시 디버그]'));

console.log(`\n${ok} passed`);
if (ok < 12) process.exitCode = 1;
