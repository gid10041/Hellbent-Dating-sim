// 호감도 수치와 변화 숫자: 수치 표시, 얼마나 올랐/내렸는지, 색과 테두리, 바 오른쪽 배치, 모바일 아래로, 글꼴.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'map.js', 'place.js', 'ui.js', 'cast.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const C = ctx.window.Game.CONFIG;
const castJs = fs.readFileSync('js/cast.js', 'utf8');
const css = fs.readFileSync('css/cast.css', 'utf8');
const fonts = fs.readFileSync('css/fonts.css', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');

// 설정
check('config: 변화 숫자는 바에서 오른쪽으로 띄운다 (dx)', C.cast.float && C.cast.float.dx > 0);
check('config: 모바일은 아래로 내린다 (dyMobile)', C.cast.float && C.cast.float.dyMobile > 0);

// 수치 표시 (바 아래)
check('value: 호감도 수치 요소를 만든다', castJs.includes("val.className = 'cast-bar-val'"));
check('value: 수치는 호감도 값으로 채운다', castJs.includes('n.val.textContent = String(aff);'));
check('value: 수치는 바 아래 가운데 (바 아래 6px)', castJs.includes('n.val.style.top = (barTopPx + barHPx + 6)') && castJs.includes('n.val.style.left = (barLeft + 5 - 20)'));
check('value: 수치도 바와 함께 나타난다', castJs.includes("n.val.classList.add('show')") && css.includes('.cast-bar-val.show { opacity: 1; }'));
check('value: 수치는 평소에는 숨는다', css.includes('.cast-bar-val { position: absolute;') && css.includes('opacity: 0;'));

// 변화 숫자 텍스트: 얼마나 올랐/내렸는지
check('text: 상승은 + 숫자로', castJs.includes("`호감도 ${up ? '+' : '-'}${Math.abs(delta)}`"));
check('text: 하락도 숫자로 (절댓값)', castJs.includes('Math.abs(delta)'));
check('text: 예전 문구 (상승/하락 글자)는 없다', !castJs.includes("'상승 +'") && !castJs.includes("'하락 '"));

// 크기와 색, 테두리
check('style: 변화 숫자는 16px, 굵게', css.includes('font-size: 16px; font-weight: 900;'));
check('style: 상승은 빨간 글씨에 검은 테두리', css.includes('.cast-float.up { color: #ff2a2a; -webkit-text-stroke: 4px #000000;'));
check('style: 하락은 파란 글씨에 검은 테두리', css.includes('.cast-float.down { color: #1f6bff; -webkit-text-stroke: 4px #000000;'));
check('style: 테두리는 바깥쪽으로 그린다 (paint-order)', (css.match(/paint-order: stroke fill/g) || []).length === 2);

// 위치: 바 오른쪽, 모바일은 아래로
check('place: 변화 숫자는 바 오른쪽에 붙는다', castJs.includes('const x = parseFloat(n.bar.style.left) + 10 + F.dx;'));
check('place: 모바일에서는 아래로 내린다', castJs.includes('(mobile ? F.dyMobile : 0)'));
check('place: 변화 숫자는 바 높이 가운데에 맞춘다', castJs.includes("parseFloat(n.bar.style.height) / 2"));
check('place: 변화 숫자는 배치가 정해진 뒤에 붙는다', castJs.indexOf('layoutAll();\n    if (o.floatFor') > 0 && castJs.indexOf('placeFloat(nodes.get(o.floatFor.id)') > castJs.indexOf('layoutAll();\n    if (o.floatFor'));
check('place: 변화 숫자는 초상화 밖(칸 위)에 뜬다', castJs.includes('castEl.appendChild(el)') && !castJs.includes('wrap.appendChild(makeFloat'));
check('style: 예전 위치(머리 위 가운데)는 없다', !css.includes('top: 28px; left: 50%'));

// 글꼴
check('font: 넥슨 Lv.2 고딕 파일 경로를 잡아 두었다', fonts.includes("font-family: 'NEXON Lv2 Gothic'") && fonts.includes('fonts/NEXON-Lv2-Gothic.woff2'));
check('font: 그리운 놀토서기탱구체 파일이 설치되어 있다', fs.existsSync('fonts/Griun_NoltoTAENGGU-Rg.ttf') && fonts.includes("font-family: '그리운 놀토서기탱구체'"));
check('font: 호감도 변화 숫자와 수치에 그리운 놀토서기탱구체', fonts.includes('.cast-float, .cast-bar-val { font-family: var(--font-affection) !important; }') && fonts.includes("--font-affection: '그리운 놀토서기탱구체'"));
check('anim: 상승은 아래에서 올라와 위로 사라진다 (원래 동작)', css.includes('@keyframes castFloatUp') && css.includes('translateY(calc(-50% - 40px))') && css.includes('.cast-float.up') && css.includes('castFloatUp 1.8s'));
check('anim: 하락은 위에서 내려와 아래로 사라진다 (원래 동작)', css.includes('@keyframes castFloatDown') && css.includes('translateY(calc(-50% + 40px))') && css.includes('castFloatDown 1.8s'));
check('font: 카페24 클래식타입 파일 경로를 잡아 두었다', fonts.includes("font-family: 'Cafe24 Classictype'") && fonts.includes('fonts/Cafe24-Classictype.woff2'));
check('font: 게임 전체에 일괄 적용한다', fonts.includes('*, *::before, *::after { font-family: var(--font-game) !important; }'));
check('font: 첫 화면 제목에 카페24 클래식타입', fonts.includes('#gameTitle { font-family: var(--font-title) !important; }') && html.includes('id="gameTitle"'));
check('font: 글꼴 파일이 없어도 시스템 글꼴로 보인다 (대체 목록)', fonts.includes("'Malgun Gothic'") && fonts.includes('sans-serif'));
check('font: 글꼴 css는 테마 뒤에 불러온다', html.indexOf('fonts.css') > html.indexOf('theme-dell96.css'));
check('font: fonts 폴더 안내 파일이 있다', fs.existsSync('fonts/README.txt'));

console.log(`\n${ok} passed`);
