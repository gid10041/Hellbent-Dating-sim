// 8-1 청소 로직 (26장): 설정, 먼지 배치, 탭, 문지르기, 배율, 보수, 끝내기.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'cleaning.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, K = G.Cleaning, CFG = C.minigames.clean;

// 항상 같은 값을 돌려주는 난수 / 순환하는 난수
const fixed = v => () => v;
const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };
// 여러 번 돌려도 0~1 사이를 고르게 도는 난수 (정수 연산, 결정적)
const spread = () => { let x = 12345; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };

// ----- 1) 설정 -----
const B = CFG.presets.brother, P = CFG.presets.primum;
check('config: 큰 저택 보수 50~80, 25초, 먼지 20개, 두꺼운 먼지 15%', B.reward[0] === 50 && B.reward[1] === 80 && B.timeLimit === 25 && B.dustCount === 20 && B.thickRatio === 0.15);
check('config: 피겔 가 보수 80~120, 25초, 먼지 28개, 두꺼운 먼지 40%', P.reward[0] === 80 && P.reward[1] === 120 && P.timeLimit === 25 && P.dustCount === 28 && P.thickRatio === 0.4);
check('config: 두꺼운 먼지 닳기는 2 또는 3번', CFG.rubTimes.length === 2 && CFG.rubTimes[0] === 2 && CFG.rubTimes[1] === 3);
check('config: 배율 0.1~1, 10 단위 반올림', CFG.rateMin === 0.1 && CFG.rateMax === 1 && CFG.unit === 10);
check('config: 청소 그림 경로가 있다', CFG.art.dust === 'minigame/cleaning/dust.png' && CFG.art.dustThick === 'minigame/cleaning/dust_thick.png');
check('config: 피겔 가가 큰 저택보다 어렵다 (먼지 많고 두꺼운 비율 높음)', P.dustCount > B.dustCount && P.thickRatio > B.thickRatio && P.reward[0] > B.reward[0]);

// ----- 2) 사물 설정 조회 -----
check('preset: 사물 id로 설정을 찾는다', K.preset('brother') === B && K.preset('primum') === P);
check('preset: 없는 사물은 null', K.preset('nope') === null);
check('session: 없는 사물이면 판을 만들지 않는다', K.makeSession({ preset: 'nope', rnd: spread() }) === null);

// ----- 3) 판 만들기 -----
const s1 = K.makeSession({ preset: 'brother', rnd: spread() });
const s2 = K.makeSession({ preset: 'primum', rnd: spread() });
check('session: 큰 저택 먼지 20개, 제한 시간 25초', s1.total === 20 && s1.timeLimit === 25 && s1.dust.length === 20);
check('session: 피겔 가 먼지 28개, 제한 시간 25초', s2.total === 28 && s2.timeLimit === 25 && s2.dust.length === 28);
check('session: 두꺼운 먼지 수 = 반올림(먼지 × 비율) (큰 저택 3, 피겔 가 11)', s1.thickTotal === 3 && s2.thickTotal === 11);
check('session: 실제 두꺼운 먼지 수가 맞다', s1.dust.filter(d => d.thick).length === 3 && s2.dust.filter(d => d.thick).length === 11);
check('session: 두꺼운 먼지는 2 또는 3번 닳는다', [s1, s2].every(s => s.dust.filter(d => d.thick).every(d => d.need === 2 || d.need === 3)));
check('session: 일반 먼지는 닳는 횟수가 없다', [s1, s2].every(s => s.dust.filter(d => !d.thick).every(d => d.need === 0)));
check('session: 먼지는 판 안에 있다 (0~100)', [s1, s2].every(s => s.dust.every(d => d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 100)));
check('session: 먼지끼리 최소 거리 이상 떨어져 있다', [s1, s2].every(s => {
  for (let i = 0; i < s.dust.length; i++) for (let j = i + 1; j < s.dust.length; j++) {
    const a = s.dust[i], b = s.dust[j];
    if (Math.hypot(a.x - b.x, a.y - b.y) < CFG.minGap - 1e-9) return false;
  }
  return true;
}));
check('session: 처음에는 털린 먼지가 없다', [s1, s2].every(s => s.dust.every(d => !d.cleaned && d.rubs === 0)));
check('session: 같은 난수면 같은 판이 나온다', JSON.stringify(K.makeSession({ preset: 'primum', rnd: seq([0.3, 0.7, 0.1]) }).dust) === JSON.stringify(K.makeSession({ preset: 'primum', rnd: seq([0.3, 0.7, 0.1]) }).dust));

// ----- 4) 탭 -----
const t = K.makeSession({ preset: 'brother', rnd: spread() });
const normalId = t.dust.find(d => !d.thick).id;
const thickId = t.dust.find(d => d.thick).id;
check('tap: 일반 먼지는 한 번에 털린다', K.tapDust(t, normalId).cleaned === true && t.dust[normalId].cleaned === true);
check('tap: 털린 먼지를 또 탭해도 아무 일 없다', K.tapDust(t, normalId).ok === false && K.cleanedCount(t) === 1);
check('tap: 두꺼운 먼지는 탭으로 털리지 않는다', K.tapDust(t, thickId).ok === false && K.tapDust(t, thickId).thick === true && t.dust[thickId].cleaned === false);
check('tap: 없는 먼지 id는 무시한다', K.tapDust(t, 999).ok === false);

// ----- 5) 문지르기 -----
const r = K.makeSession({ preset: 'primum', rnd: spread() });
const rt = r.dust.find(d => d.thick);
const rn = r.dust.find(d => !d.thick);
check('rub: 일반 먼지는 문질러도 닳지 않는다', K.rubDust(r, rn.id).ok === false && r.dust[rn.id].rubs === 0);
const need = rt.need;
for (let i = 1; i < need; i++) {
  const res = K.rubDust(r, rt.id);
  check('rub: ' + need + '번 중 ' + i + '번째는 아직 남아 있다', res.ok === true && res.cleaned === false);
}
check('rub: 마지막 문지르기에 없어진다', K.rubDust(r, rt.id).cleaned === true && r.dust[rt.id].cleaned === true);
check('rub: 없어진 뒤 더 문질러도 아무 일 없다', K.rubDust(r, rt.id).ok === false);
check('rub: 두꺼운 먼지 2번짜리는 2번이면 없어진다', (() => {
  const s = { dust: [{ id: 0, x: 0, y: 0, thick: true, need: 2, rubs: 0, cleaned: false }], total: 1 };
  K.rubDust(s, 0);
  return K.rubDust(s, 0).cleaned === true;
})());
check('rub: 두꺼운 먼지 3번짜리는 2번으로는 안 없어진다', (() => {
  const s = { dust: [{ id: 0, x: 0, y: 0, thick: true, need: 3, rubs: 0, cleaned: false }], total: 1 };
  K.rubDust(s, 0);
  return K.rubDust(s, 0).cleaned === false;
})());

// ----- 6) 비율과 배율 -----
const q = K.makeSession({ preset: 'brother', rnd: spread() });   // 20개
check('ratio: 아무것도 털지 않으면 0', K.ratio(q) === 0);
for (let i = 0; i < 5; i++) K.tapDust(q, q.dust.find(d => !d.thick && !d.cleaned).id);
check('ratio: 일반 먼지 5개 털면 5 ÷ 20 = 0.25', Math.abs(K.ratio(q) - 0.25) < 1e-9);
check('multiplier: p = 0이면 0.1배', Math.abs(K.multiplier(0) - 0.1) < 1e-9);
check('multiplier: p = 1이면 1배', Math.abs(K.multiplier(1) - 1) < 1e-9);
check('multiplier: p = 0.5이면 0.55배', Math.abs(K.multiplier(0.5) - 0.55) < 1e-9);
check('multiplier: 범위 밖 p는 0~1로 자른다', K.multiplier(-3) === K.multiplier(0) && K.multiplier(9) === K.multiplier(1));

// ----- 7) 보수 -----
const full = K.makeSession({ preset: 'brother', rnd: spread() });
full.dust.forEach(d => { d.cleaned = true; });
const none = K.makeSession({ preset: 'brother', rnd: spread() });
check('reward: 전부 털면 범위 상한 (80) × 1배 = 80', K.reward(full, fixed(0.999999)) === 80);
check('reward: 전부 털면 범위 하한 (50) × 1배 = 50', K.reward(full, fixed(0)) === 50);
check('reward: 하나도 못 털면 50 × 0.1 = 5 → 최소 10', K.reward(none, fixed(0)) === 10);
check('reward: 하나도 못 털고 상한이면 80 × 0.1 = 8 → 최소 10', K.reward(none, fixed(0.999999)) === 10);
check('reward: 결과는 항상 10 단위', (() => {
  const rnd = spread();
  for (let i = 0; i < 200; i++) if (K.reward(full, rnd) % 10 !== 0) return false;
  return true;
})());
check('reward: 피겔 가 전부 털면 최대 120', (() => {
  const p = K.makeSession({ preset: 'primum', rnd: spread() });
  p.dust.forEach(d => { d.cleaned = true; });
  return K.reward(p, fixed(0.999999)) === 120;
})());
check('reward: 털어낸 비율이 높을수록 보수가 크다 (같은 난수)', (() => {
  const half = K.makeSession({ preset: 'brother', rnd: spread() });
  half.dust.slice(0, 10).forEach(d => { d.cleaned = true; });
  return K.reward(half, fixed(0.5)) < K.reward(full, fixed(0.5));
})());
check('reward: 50 × (0.1 + 0.9 × 0.5) = 27.5 → 30', (() => {
  const half = K.makeSession({ preset: 'brother', rnd: spread() });
  half.dust.slice(0, 10).forEach(d => { d.cleaned = true; });
  return K.reward({ ...half, reward: [50, 50] }, fixed(0)) === 30;
})());
check('reward: 전부 털었을 때 보수는 범위 상한과 같다 (배율 1)', K.reward({ ...full, reward: [50, 80] }, fixed(0.999999)) === 80);

// ----- 8) 끝내기 (시간 초과와 정상 종료 같은 계산) -----
const fin = K.makeSession({ preset: 'brother', rnd: spread() });
K.tapDust(fin, fin.dust.find(d => !d.thick).id);
const res = K.finish(fin, fixed(0.5));
check('finish: 털어낸 수와 비율을 돌려준다', res.cleaned === 1 && res.total === 20 && Math.abs(res.ratio - 0.05) < 1e-9);
check('finish: 시간 초과여도 p 기준으로 보수를 준다 (0원 없음)', res.money >= 10);
check('finish: 보수는 10 단위', res.money % 10 === 0);

// ----- 9) 설계 문서 -----
const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 26장 확정 값 (배율 0.1~1, 피겔 가 25초)이 적혀 있다', design.includes('0.1 + 0.9p') && design.includes('피겔 가 25초'));

console.log(`\n${ok} passed`);
