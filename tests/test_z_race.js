// 종족(프로필): 칩 규칙, 저장 검사, 시작 호감도, 프롬프트 반영, 화면 구조.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console, document: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js', 'persona.js', 'prefs.js', 'focus.js', 'prompt.js', 'ui.js', 'profile.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}
const G = ctx.window.Game, S = G.State, C = G.CONFIG, PR = G.Profile.logic;

// ----- 1) 종족 검사 -----
check('race: 아무것도 고르지 않으면 오류', PR.validateRace(null, []) !== '');
check('race: 천사는 구성 없이 통과', PR.validateRace('angel', []) === '');
check('race: 혼혈은 구성 1개면 오류', PR.validateRace('half', ['angel']) !== '');
check('race: 혼혈은 구성 3개여도 오류 (정확히 2개)', PR.validateRace('half', ['angel', 'demon', 'creature']) !== '');
check('race: 혼혈은 구성 2개면 통과', PR.validateRace('half', ['angel', 'creature']) === '');
check('race: 알 수 없는 종족은 오류', PR.validateRace('elf', []) !== '');

// ----- 2) 저장 데이터 정리 -----
check('clean: 혼혈이 아니면 구성은 비운다', (() => {
  const r = PR.cleanRace('demon', ['angel', 'creature']);
  return r.race === 'demon' && r.halfKinds.length === 0;
})());
check('clean: 혼혈이면 구성을 그대로 복사한다', (() => {
  const kinds = ['demon', 'creature'];
  const r = PR.cleanRace('half', kinds);
  return r.race === 'half' && r.halfKinds.join() === 'demon,creature' && r.halfKinds !== kinds;
})());

// ----- 3) 종족별 시작 호감도 -----
const idOrder = ['a', 'b', 'c', 'd'];   // 미윤, 레이시, 듀크, 파시아
function startFor(race) {
  const s = S.applyRaceStart({ profile: { race }, affection: {}, affectionDayStart: {} });
  return idOrder.map(id => s.affection[id]);
}
function dayStartFor(race) {
  const s = S.applyRaceStart({ profile: { race }, affection: {}, affectionDayStart: {} });
  return idOrder.map(id => s.affectionDayStart[id]);
}
check('start: 천사 → 미윤 20, 레이시 25, 듀크 20, 파시아 30', startFor('angel').join() === '20,25,20,30');
check('start: 악마 → 미윤 30, 레이시 30, 듀크 30, 파시아 30', startFor('demon').join() === '30,30,30,30');
check('start: 혼혈 → 미윤 40, 레이시 30, 듀크 30, 파시아 40', startFor('half').join() === '40,30,30,40');
check('start: 일일 시작값도 같이 맞춘다', dayStartFor('half').join() === '40,30,30,40');
check('start: 종족을 모르면 기본값 30', startFor(undefined).join() === '30,30,30,30');
check('start: 설정 표는 config.raceAffection에 있다', C.raceAffection.d.half === 40 && C.raceAffection.c.angel === 20);

// ----- 4) 프롬프트에 종족이 들어간다 -----
function sysWith(profile) {
  S.set(Object.assign(S.createState(), { profile }));
  return ctx.window.Game.Prompt.buildSystem({ id: 'c' });
}
const base = { name: '준호', traits: ['다정함'], speech: '존댓말', likes: '', dislikes: '', intro: '' };
check('prompt: 천사 → 종족: 천사', sysWith({ ...base, race: 'angel' }).includes('종족: 천사'));
check('prompt: 혼혈 → 구성 2개를 함께 넣는다', sysWith({ ...base, race: 'half', halfKinds: ['angel', 'creature'] }).includes('종족: 혼혈 (천사, 인간(크리처))'));
check('prompt: 종족이 없으면 종족 줄을 넣지 않는다', !sysWith(base).includes('종족:'));

// ----- 5) 화면 구조 -----
const html = fs.readFileSync('index.html', 'utf8');
check('html: 종족 칩 자리와 구성 칸이 있다', html.includes('id="raceChips"') && html.includes('id="halfKinds"') && html.includes('id="kindChips"'));
check('html: 혼혈 구성 라벨과 선택 수가 있다', html.includes('혼혈 구성 · <span id="kindCount">0/2</span>'));
check('html: 구성 칸은 들여쓴 세로선 그룹 안에 있다', html.includes('class="kind-group"') && fs.readFileSync('css/components.css', 'utf8').includes('.kind-group { border-left'));
check('css: 안내 문구는 떠서 보인다 (레이아웃을 밀지 않음)', fs.readFileSync('css/components.css', 'utf8').includes('.kind-note { position: absolute;'));
check('profile: 선택 수를 칸마다 갱신한다', fs.readFileSync('js/profile.js', 'utf8').includes('`${picked.size}/2`'));
check('config: 인간(크리처) 안내 문구가 있다', C.halfKindHint === '당신에게 동물적 특징이 섞입니다.');
check('profile: 안내 문구는 버튼 아래 텍스트 칸으로 만든다 (상자 없음)', fs.readFileSync('js/profile.js', 'utf8').includes('kind-note') && !html.includes('creatureHint'));
check('html: 입력창(혼혈 글자)은 없다', !html.includes('raceDetail'));
check('html: 자기소개 예시 문구가 바뀌었다', html.includes('혼혈일 시 나타나는 동물적 특징 등을 자유롭게 적어 주세요.'));
const ui = fs.readFileSync('js/ui.js', 'utf8');
check('ui: 칩에 최대 개수와 변경 콜백이 있다', ui.includes('opts.max') && ui.includes('opts.onChange') && ui.includes('opts.onFull'));
const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 14장 종족이 있다', design.includes('## 14. 플레이어 프로필: 종족'));

console.log(`\n${ok} passed`);
