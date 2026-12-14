// 5차 수정 검사: 종료 유예, 하락 강도, 화면 요소 ID 누락 여부
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, ST = G.Stage, C = G.CONFIG;
const at = r => () => r;

// 1) 종료 유예: 플레이어가 한마디 하기 전에는 먼저 끝낼 수 없다
{
  const s = S.createState();
  s.affection.b = 10; s.affection.c = 10; s.affection.a = 10;
  check('grace: 레이시 at 10 but no player line yet → cannot end', ST.canEndTalkNow(s, 'b') === false);
  s.talkSpoke = true;
  check('grace: after one player line → 레이시 at 10 can end', ST.canEndTalkNow(s, 'b') === true);
  check('grace: 듀크 at 10 after one line → can end', ST.canEndTalkNow(s, 'c') === true);
  s.affection.b = 30;
  check('grace: 레이시 at 30 → cannot end even after a line', ST.canEndTalkNow(s, 'b') === false);
  check('grace: 미윤 never ends the talk', ST.canEndTalkNow(s, 'a') === false);
}

// 2) 하락: 강도(1~3)에 따라 3, 4, 5 (무작위 없음)
check('down: -1 → -3 at any roll', ST.resolveDelta(-1, at(0)) === -3 && ST.resolveDelta(-1, at(0.99)) === -3);
check('down: -2 → -4', ST.resolveDelta(-2, at(0.3)) === -4);
check('down: -3 → -5', ST.resolveDelta(-3, at(0.7)) === -5);
check('down: no downMin/downMax left in config', C.affection.downMin === undefined && C.affection.downMax === undefined);
check('up: unchanged (+1 gated 50%)', ST.resolveDelta(1, at(0.4)) === 1 && ST.resolveDelta(1, at(0.6)) === 0);

// 3) 화면 요소 ID: 자바스크립트가 찾는 id가 index.html에 모두 있어야 한다
{
  const html = fs.readFileSync('index.html', 'utf8');
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  const files = fs.readdirSync('js').filter(f => f.endsWith('.js'));
  const used = new Set();
  for (const f of files) {
    const src = fs.readFileSync('js/' + f, 'utf8');
    for (const m of src.matchAll(/\$\('([^']+)'\)/g)) used.add(m[1]);
  }
  const missing = [...used].filter(id => !ids.has(id));
  check('ids: every $(\'id\') used in js exists in index.html', missing.length === 0);
  if (missing.length) console.log('   missing:', missing.join(', '));
  check('ids: 타이틀 버튼은 설정 안으로 옮겨졌다 (홈 헤더에는 없다)', !ids.has('btnHomeTitle') && ids.has('btnSettingsTitle'));
  check('ids: 이어하기 창 요소가 있다', ids.has('resumeModal') && ids.has('btnResumeGo') && ids.has('resumeText'));
  check('ids: 홈 헤더에 대화기록, 저장, 불러오기 아이콘 버튼', ['btnHomeLog', 'btnHomeSave', 'btnHomeLoad'].every(x => ids.has(x)));
}

console.log(`\n${ok} passed`);
if (ok < 14) process.exitCode = 1;
