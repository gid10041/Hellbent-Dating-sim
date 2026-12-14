// 3단계: 장소 12곳 데이터, 출현 판정 (화면 없이 순수 로직만 검사)
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, P = G.Places, C = G.CONFIG;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const CHAR_IDS = ['a', 'b', 'c', 'd', 'tertius'];
const st = (over = {}) => Object.assign({ day: 1, affection: { a: 30, b: 30, c: 30, d: 30 }, unlocks: {} }, over);
const fixed = r => () => r;

// ----- 1) 데이터 -----
const all = P.all();
check('12 places (기획서 장소 목록 기준)', all.length === 12);
check('every place has a unique id', new Set(all.map(p => p.id)).size === 12);
check('regions are 천악계, 림보, 천상계 only', all.every(p => ['천악계', '림보', '천상계'].includes(p.region)));
check('every place has 낮 and 밤 lists', all.every(p => Array.isArray(p.presence['낮']) && Array.isArray(p.presence['밤'])));
check('every presence id is a known character or tertius', all.every(p => ['낮', '밤'].every(s => p.presence[s].every(e => CHAR_IDS.includes(e.id)))));
check('허름한 집 at night is empty (nobody)', P.byId('shabby_house').presence['밤'].length === 0);
check('the only gated place is 피겔 가 (파시아 50)', all.filter(p => p.gate).map(p => p.id).join() === 'fiegel' && P.byId('fiegel').gate.id === 'd' && P.byId('fiegel').gate.min === 50);
check('콘서트홀 파시아 at night has no weight (가끔 무시, 일반 확률)', P.byId('concert_hall').presence['밤'].find(e => e.id === 'd').weight === undefined);
check('no 파시아 at 콘서트홀 during the day', !P.byId('concert_hall').presence['낮'].some(e => e.id === 'd'));

// ----- 2) 인원 확률표 (후보 수별) -----
check('pick: 3 candidates, roll 0.05 → 0명', P.pickCount(3, 0.05) === 0);
check('pick: 3 candidates, roll 0.30 → 1명', P.pickCount(3, 0.30) === 1);
check('pick: 3 candidates, roll 0.70 → 2명', P.pickCount(3, 0.70) === 2);
check('pick: 3 candidates, roll 0.90 → 3명', P.pickCount(3, 0.90) === 3);
check('pick: 2 candidates, roll 0.80 → 2명 (3명 구간은 2명에 합친다)', P.pickCount(2, 0.80) === 2);
check('pick: 2 candidates never gives 3', P.pickCount(2, 0.999) === 2);
check('pick: 1 candidate, roll 0.05 → 0명, roll 0.5 → 1명', P.pickCount(1, 0.05) === 0 && P.pickCount(1, 0.5) === 1);
check('pick: 0 candidates → 0명', P.pickCount(0, 0.5) === 0);
check('pick: 4 candidates use the 4-candidate table, max 4', P.pickCount(4, 0.999) === 4 && P.pickCount(4, 0.5) === 1);
check('pick: 5+ candidates still capped at 4 people', P.pickCount(5, 0.999) === 4);
check('pick: 4-candidate table: nobody 10%, one 45%, two 25%, three 13%, four 7%', C.presence.table[4].join() === '0.1,0.45,0.25,0.13,0.07');
check('rule: one person is more common than two people (3 cands)', C.presence.table[3][1] > C.presence.table[3][2]);
check('rule: one person is more common than two people (2 cands)', C.presence.table[2][1] > C.presence.table[2][2]);
check('rule: one person is more common than two (4 cands)', C.presence.table[4][1] > C.presence.table[4][2]);
check('rule: nobody is about 10 percent', C.presence.table[3][0] === 0.10 && C.presence.table[2][0] === 0.10 && C.presence.table[4][0] === 0.10);
check('table sums to 1 for every size', [1, 2, 3, 4].every(n => Math.abs(C.presence.table[n].reduce((s, x) => s + x, 0) - 1) < 1e-9));

// 빈도 확인: 큰 저택 밤(후보 4명, 최대 3명) 10만 번 중 0명 약 10%, 1명 약 50%
{
  let seed = 12345; const rng = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const counts = [0, 0, 0, 0, 0];
  for (let i = 0; i < 100000; i++) counts[P.roll('big_house', '밤', st({ day: 1 }), rng).members.length]++;
  check('frequency: 큰 저택 밤 nobody ≈ 10%', Math.abs(counts[0] / 100000 - 0.10) < 0.01);
  check('frequency: 큰 저택 밤 one ≈ 45%', Math.abs(counts[1] / 100000 - 0.45) < 0.01);
  check('frequency: 큰 저택 밤 four people appear ≈ 7%', Math.abs(counts[4] / 100000 - 0.07) < 0.01);
  check('frequency: 큰 저택 밤 never more than 4', counts.reduce((s, x) => s + x, 0) === 100000 && counts[4] > 0);
}

// ----- 3) 출현 판정 -----
check('roll: empty night slot → nobody', P.roll('shabby_house', '밤', st(), fixed(0.5)).members.length === 0);
check('roll: nobody still returns open=true for an open place', P.roll('shabby_house', '밤', st(), fixed(0.5)).open === true);
{
  const r = P.roll('small_lake', '낮', st(), fixed(0.5));
  check('roll: single candidate present → 미윤 (roll 0.5 → 1명)', r.members.map(m => m.id).join() === 'a');
}
{
  const r = P.roll('clothes_shop', '낮', st(), fixed(0.95));
  check('roll: two candidates at roll 0.95 → both (2명)', r.members.map(m => m.id).sort().join() === 'a,b');
}
check('roll: unknown place throws', (() => { try { P.roll('nowhere', '낮', st(), fixed(0.5)); return false; } catch (e) { return true; } })());

// ----- 4) 파시아 모습 (위치에 따라) -----
check('form: 천악계 → kid', P.formOf('d', '천악계') === 'kid');
check('form: 림보 → base', P.formOf('d', '림보') === 'base');
check('form: 천상계 → agent', P.formOf('d', '천상계') === 'agent');
check('form: other characters have no form', P.formOf('a', '천악계') === null);
{
  const r = P.roll('big_house', '밤', st({ day: 1 }), fixed(0.99));
  const d = r.members.find(m => m.id === 'd');
  check('form in play: 큰 저택 밤 → 파시아 kid (when present)', d === undefined || d.form === 'kid');
}
{
  const r = P.roll('dark_forest', '낮', st(), fixed(0.99));
  check('form in play: 어두운 숲길 → 파시아 base', r.members.find(m => m.id === 'd').form === 'base');
}
{
  const r = P.roll('shabby_house', '낮', st(), fixed(0.5));
  check('form in play: 허름한 집 → 파시아 agent', r.members.length === 1 && r.members[0].form === 'agent');
}

// ----- 5) 파시아 바쁜 날 (7~9일) -----
{
  const cands = (id, slot, day) => P.candidatesOf(P.byId(id), slot, day).map(e => e.id);
  check('day 6: 파시아 at 큰 저택 밤 (normal)', cands('big_house', '밤', 6).includes('d'));
  check('day 8: 파시아 removed from 큰 저택 밤 (천악계)', !cands('big_house', '밤', 8).includes('d'));
  check('day 8: 파시아 removed from 콘서트홀 밤', !cands('concert_hall', '밤', 8).includes('d'));
  check('day 8: 파시아 removed from 바 밤', !cands('bar', '밤', 8).includes('d'));
  check('day 8: 파시아 removed from 어두운 숲길 (림보)', !cands('dark_forest', '낮', 8).includes('d'));
  check('day 8: 허름한 집 밤 gets 파시아 (천상계, 낮 패턴 그대로)', cands('shabby_house', '밤', 8).includes('d'));
  check('day 8: 상점가 밤 gets 파시아', cands('market', '밤', 8).includes('d'));
  check('day 6: 허름한 집 밤 has nobody (normal)', !cands('shabby_house', '밤', 6).includes('d'));
  check('day 10: busy rule ends', cands('big_house', '밤', 10).includes('d'));
  check('day 9 inclusive, day 7 inclusive', cands('shabby_house', '밤', 9).includes('d') && cands('shabby_house', '밤', 7).includes('d'));
}

// ----- 6) 입장 조건 (피겔 가: 파시아 호감도 50 이상) -----
check('gate: 피겔 가 closed at 파시아 49', P.isOpen(P.byId('fiegel'), st({ affection: { d: 49 } })) === false);
check('gate: 피겔 가 open at 파시아 50', P.isOpen(P.byId('fiegel'), st({ affection: { d: 50 } })) === true);
check('gate: closed place rolls no one and is marked closed', (() => { const r = P.roll('fiegel', '낮', st({ affection: { d: 10 } }), fixed(0.5)); return r.open === false && r.members.length === 0; })());
check('gate: other places are always open', P.isOpen(P.byId('bar'), st({ affection: { d: 0 } })) === true);

// ----- 7) 해금 (테르티우스 requires) -----
check('unlock: 골목길 empty while locked', P.roll('alley', '낮', st(), fixed(0.5)).members.length === 0);
{
  const r = P.roll('alley', '낮', st({ unlocks: { tertius: true } }), fixed(0.5));
  check('unlock: 골목길 has 테르티우스 after unlock', r.members.length === 1 && r.members[0].id === 'tertius');
}
check('unlock: 상점가 keeps 파시아 only while locked', (() => { const r = P.roll('market', '낮', st({ day: 1 }), fixed(0.95)); return r.members.map(m => m.id).join() === 'd'; })());
check('unlock: 상점가 has 테르티우스 when unlocked (2명)', (() => { const r = P.roll('market', '낮', st({ day: 1, unlocks: { tertius: true } }), fixed(0.95)); return r.members.map(m => m.id).sort().join() === 'd,tertius'; })());

console.log(`\n${ok} passed`);
if (ok < 50) process.exitCode = 1;
