// 18장: 초상화 폭 (인원에 따른 완화, 간격 상한, 겹침 허용), 모바일 높이 채우기, 호감도 바 설정.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js', 'place.js', 'ui.js', 'cast.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, L = G.Cast.logic;
const D = Object.assign({}, C.cast, C.cast.desktop);

// ----- 설정 (18.1~18.3) -----
check('config: 데스크톱 폭 기본 0.96 (이전 0.64의 1.5배)', C.cast.desktop.span === 0.96);
check('config: 인원이 늘 때 더 넓히는 값이 있다', C.cast.desktop.extraSpan > 0);
check('config: 폭 최대는 화면 전체 (1)', C.cast.desktop.maxSpan === 1);
check('config: 이상적인 간격 상한 300px', C.cast.desktop.idealPitch === 300);
check('config: 모바일은 칸 높이에 꽉 채운다 (heightRatio 1)', C.cast.mobile.heightRatio === 1);
check('config: 호감도 바 위치와 길이 값이 있다', C.cast.barTop > 0 && C.cast.barHeight > 0);

// ----- 18.1: 인원이 늘수록 폭 제한이 넓어진다 (간격 상한을 없애고 확인) -----
const wide = Object.assign({}, D, { idealPitch: 1e9 });
const used = n => {
  const lay = L.portraitSpread(1000, 1000, Array(n).fill(0.05), wide);   // 폭 작은 캐릭터: 칸 제한이 그대로 보인다
  return lay.lefts[n - 1] + lay.widths[n - 1] - lay.lefts[0];
};
check('limit: 세 명은 두 명보다 넓게 펼친다 (extraSpan)', used(3) > used(2));
check('limit: 네 명은 세 명보다 넓게 펼친다', used(4) > used(3));
check('limit: 폭은 화면을 넘지 않는다', used(4) <= 1000 + 1e-6);

// ----- 18.1: 간격은 이상적인 상한(300px)을 넘지 않는다 -----
check('pitch: 두 명은 300px을 넘지 않는다', (() => {
  const lay = L.portraitSpread(1000, 1000, [0.05, 0.05], D);
  return lay.lefts[1] - lay.lefts[0] <= 300 + 1e-6;
})());

// ----- 18.1: 칸이 부족하면 더 겹친다 (간격이 200 아래로 줄어도 된다) -----
check('overlap: 넓은 캐릭터 네 명은 겹친다', (() => {
  const lay = L.portraitSpread(600, 1000, [0.8, 0.8, 0.8, 0.8], D);
  return lay.lefts[1] < lay.lefts[0] + lay.widths[0];
})());
check('overlap: 칸이 아무리 좁아도 간격은 음수가 되지 않는다', (() => {
  const lay = L.portraitSpread(100, 1000, [3, 3, 3, 3], D);
  return lay.lefts.every((x, i) => i === 0 || x >= lay.lefts[i - 1] - 1e-9);
})());

// ----- 18.2: 모바일 높이 꽉 채우기 -----
check('mobile: 높이는 칸 높이와 같다', Math.abs(L.portraitFill(390, 600, [0.8], C.cast.mobile).h - 600) < 1e-9);
check('mobile: 넓은 그림은 옆이 잘려도 된다 (칸보다 넓다)', L.portraitFill(390, 600, [1.5], C.cast.mobile).widths[0] > 390);

// ----- 18.3: 호감도 바 코드 -----
const castJs = fs.readFileSync('js/cast.js', 'utf8');
const css = fs.readFileSync('css/cast.css', 'utf8');
check('bar: 바는 캐릭터 칸 안이 아니라 칸 위에 붙는다', castJs.includes('castEl.appendChild(n.bar)'));
check('bar: 호감도가 바뀔 때만 보인다 (show 클래스)', castJs.includes("n.bar.classList.add('show')") && css.includes('.cast-bar.show'));
check('bar: 예전 바깥쪽 배치 코드가 없다', !castJs.includes('barSide') && !css.includes('bar-left') && !css.includes('bar-right'));

const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 18장 수정 규칙이 있다', design.includes('## 18. 초상화 폭과 호감도 바'));

console.log(`\n${ok} passed`);
