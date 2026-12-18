// 반응형 홈: 말풍선 위치 계산(맵 칸 밖으로 나가지 않음, 위 공간 부족 시 아래), 화살표가 맵 칸 안에 있는지, 맵 비율 16:10
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const L = ctx.window.Game.WorldMap.bubbleLayout;

// 말풍선은 점 위에 놓인다 (위 공간이 충분할 때)
{
  const r = L({ x: 50, y: 50 }, 400, 250, 200, 80);
  check('bubble: above the point when there is room', r.below === false && r.top + 80 < 125);
  check('bubble: centered on the point horizontally', r.left === 100);
}
// 위 공간이 모자라면 점 아래
{
  const r = L({ x: 50, y: 10 }, 400, 250, 200, 80);
  check('bubble: flips below when no room above', r.below === true && r.top > 25);
  check('bubble: stays inside the board when flipped', r.top + 80 <= 250);
}
// 좌우 끝에서는 맵 칸 안으로 민다
check('bubble: clamped at the left edge', L({ x: 2, y: 50 }, 400, 250, 200, 80).left === 8);
check('bubble: clamped at the right edge', L({ x: 98, y: 50 }, 400, 250, 200, 80).left === 400 - 200 - 8);
// 칸보다 큰 말풍선이라도 위쪽 끝을 넘지 않는다
check('bubble: never above the top edge', L({ x: 50, y: 5 }, 400, 60, 200, 80).top >= 8);
check('tail: centered on the bubble when the bubble is not clamped', L({ x: 50, y: 50 }, 400, 250, 200, 80).tailX === 100);
check('tail: follows the point when the bubble is pushed to the left edge', L({ x: 2, y: 50 }, 400, 250, 200, 80).tailX === 18);
check('tail: stays inside the bubble side edges', (() => { const r = L({ x: 98, y: 50 }, 400, 250, 200, 80); return r.tailX >= 18 && r.tailX <= 200 - 18; })());
// 모든 장소에서 말풍선이 칸 안에 들어간다 (1000x625 기준, 300x140 말풍선)
{
  const places = ctx.window.Game.Places.all();
  const inside = places.every(p => {
    const r = L(p.pos, 1000, 625, 300, 140);
    return r.left >= 8 && r.left + 300 <= 1000 - 8 + 0.001 && r.top >= 8 && r.top + 140 <= 625 - 8 + 0.001;
  });
  check('bubble: every place keeps its bubble inside the map (desktop size)', inside);
}

// 좌우 화살표 영역(sideZone)은 말풍선이 침범하지 않는다
{
  const Z = 60;
  check('arrow zone: bubble pushed right at the left edge', L({ x: 2, y: 50 }, 980, 612, 300, 140, 18, Z).left === Z);
  check('arrow zone: bubble pushed left at the right edge', L({ x: 98, y: 50 }, 980, 612, 300, 140, 18, Z).left === 980 - 300 - Z);
  const allOk = P_all().every(p => {
    const r = L(p.pos, 980, 612, 300, 140, 18, Z);
    return r.left >= Z && r.left + 300 <= 980 - Z + 0.001;
  });
  check('arrow zone: every place keeps the bubble out of the arrow zone (desktop 980x612)', allOk);
}
function P_all() { return ctx.window.Game.Places.all(); }

// 화면 구조: 화살표는 맵 칸 안, 맵 비율 16:10 고정, 모바일 정보 칸은 가로 전체
{
  const html = fs.readFileSync('index.html', 'utf8');
  const boardStart = html.indexOf('id="mapBoard"');
  const boardEnd = html.indexOf('id="mapInfo"');
  const inside = html.slice(boardStart, boardEnd);
  check('layout: 화살표 두 개가 맵 칸 안에 있다 (맵 위에 겹침)', inside.includes('id="btnMapPrev"') && inside.includes('id="btnMapNext"'));
  const css = fs.readFileSync('css/screens.css', 'utf8');
  check('layout: map keeps 16:10 aspect ratio', css.includes('aspect-ratio: 16 / 10'));
  check('layout: no fixed-height map on mobile (ratio kept)', !/\.map-board \{ aspect-ratio: auto; height: 4\dvh/.test(css));
  check('layout: mobile info panel full width', /\.map-info \{\s*position: static; width: 100%/.test(css));
  check('layout: mobile map edge-to-edge (no side borders)', css.includes('.map-board { border-left: 0; border-right: 0; border-radius: 0; }'));
  check('layout: desktop header: money left, buttons right (7-1)', css.includes('justify-content: space-between;'));
}

console.log(`\n${ok} passed`);
if (ok < 20) process.exitCode = 1;
