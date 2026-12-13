// 수동 세이브 칸: 저장, 읽기, 덮어쓰기 가능 구조, 깨진 데이터 처리, 칸 수
const fs = require('fs'), vm = require('vm');
const store = new Map();
const localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
const ctx = { window: {}, console: { log() {}, error() {} }, localStorage, Date, JSON, Object, Array, Map, Math };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'storage.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State, C = G.CONFIG, St = G.Storage;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

check('10 manual slots', C.slotCount === 10);
check('slot keys use the prefix', C.slotKeyPrefix === 'mi-game-slot-');
check('no slot saved at first', St.readSlot(1) === null && St.anySlot() === false);

const st = S.createState();
st.day = 2; st.turnsToday = 7;
check('write slot 3 succeeds', St.writeSlot(3, st) === true);
check('stored under mi-game-slot-3', store.has('mi-game-slot-3'));
const rec = St.readSlot(3);
check('read back: state and savedAt', rec && rec.state.day === 2 && rec.state.turnsToday === 7 && typeof rec.savedAt === 'number');
check('other slots stay empty', St.readSlot(4) === null);
check('anySlot is true after one save', St.anySlot() === true);

store.set('mi-game-slot-5', 'not json');
check('broken JSON reads as empty', St.readSlot(5) === null);
store.set('mi-game-slot-6', JSON.stringify({ savedAt: 1, state: { day: 1 } }));
check('wrong structure reads as empty', St.readSlot(6) === null);

// 덮어쓰기: 같은 칸에 다시 쓰면 새 상태가 남는다
const st2 = S.createState();
st2.day = 4;
St.writeSlot(3, st2);
check('overwrite replaces the slot', St.readSlot(3).state.day === 4);

console.log(`\n${ok} passed`);
if (ok < 9) process.exitCode = 1;
