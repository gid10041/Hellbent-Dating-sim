// 맵 그림과 장소 좌표 검사: 그림 파일 이름과 크기, 설정 연결, 장소 좌표, 점에 이름을 쓰지 않는지
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

// PNG 파일의 가로, 세로 (IHDR 청크, 바이트 16~23)
function pngSize(path) {
  const b = fs.readFileSync(path);
  if (b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, C = G.CONFIG, P = G.Places;

// 1) 그림 파일 이름 규칙: map/{지역 영문}_{day|night}.png, 림보는 한 장. 크기 1600x1000
check('image exists: map/limbo.png', fs.existsSync('map/limbo.png'));
check('image size 1600x1000: limbo', (() => { const z = fs.existsSync('map/limbo.png') ? pngSize('map/limbo.png') : null; return !!z && z.w === 1600 && z.h === 1000; })());
check('config: 천상계 day/night names', C.map.images['천상계'].day === 'map/heaven_day.png' && C.map.images['천상계'].night === 'map/heaven_night.png');
check('config: 천악계 day/night names', C.map.images['천악계'].day === 'map/hell_day.png' && C.map.images['천악계'].night === 'map/hell_night.png');
check('config: 림보 is one picture', C.map.images['림보'] === 'map/limbo.png');
check('config: 천악계 flips day/night', C.map.flipSlots.includes('천악계') && !C.map.flipSlots.includes('천상계'));

// 1-2) 시간대별 그림 선택: 천상계는 낮=day, 밤=night / 천악계는 낮=night, 밤=day / 림보는 항상 한 장
const W = G.WorldMap;
check('image: 천상계 낮 → heaven_day', W.imageFor('천상계', '낮') === 'map/heaven_day.png');
check('image: 천상계 밤 → heaven_night', W.imageFor('천상계', '밤') === 'map/heaven_night.png');
check('image: 천악계 낮 → hell_night (game day shows the dark picture)', W.imageFor('천악계', '낮') === 'map/hell_night.png');
check('image: 천악계 밤 → hell_day', W.imageFor('천악계', '밤') === 'map/hell_day.png');
check('image: 림보 낮 → limbo', W.imageFor('림보', '낮') === 'map/limbo.png');
check('image: 림보 밤 → limbo', W.imageFor('림보', '밤') === 'map/limbo.png');
check('image: unknown region → null', W.imageFor('없음', '낮') === null);

// 2) 장소 좌표: 그림에서 읽은 점 위치 (퍼센트)
const expect = {
  fiegel: [36.4, 20.8], market: [60.2, 63.0], shabby_house: [86.2, 75.8], alley: [27.6, 88.5],
  dark_forest: [57.5, 69.0],
  small_lake: [11.1, 38.8], practice_room: [46.9, 24.8], big_house: [78.1, 23.0],
  concert_hall: [92.2, 53.8], clothes_shop: [60.2, 64.3], library: [35.9, 87.0], bar: [90.8, 94.2],
};
for (const [id, [x, y]] of Object.entries(expect)) {
  const p = P.byId(id);
  check(`pos ${id} = (${x}, ${y})`, !!p && p.pos.x === x && p.pos.y === y);
}
// 같은 지역의 점은 같은 그림 위에 있다 (지역 개수 확인)
check('천상계 dots: 4', P.all().filter(p => p.region === '천상계').length === 4);
check('림보 dots: 1', P.all().filter(p => p.region === '림보').length === 1);
check('천악계 dots: 7', P.all().filter(p => p.region === '천악계').length === 7);

// 3) 점에 장소 이름을 쓰지 않는다 (이름은 정보 칸에만)
const mapSrc = fs.readFileSync('js/map.js', 'utf8');
check('map: pin text is empty (no name on the map)', !mapSrc.includes('b.textContent = place.name'));
check('map: place name is still reachable (title and aria-label)', mapSrc.includes('b.title = place.name') && mapSrc.includes("b.setAttribute('aria-label', place.name)"));

// 4) 그림 칸은 배경으로 깐다 (지역별 그림)
check('map: background image chosen per region and time', mapSrc.includes("board.style.backgroundImage = src ? `url('${src}')` : '';") && mapSrc.includes('imageFor(region, s.slot)'));

console.log(`\n${ok} passed`);
if (ok < 24) process.exitCode = 1;
