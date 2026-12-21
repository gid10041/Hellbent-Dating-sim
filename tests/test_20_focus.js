// 19장: 발언자 결정 (호명 → 대화 상대 유지 → 연속 발언 상한). 순수 함수 G.Focus.resolve 를 직접 검사한다.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('js/config.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('js/focus.js', 'utf8'), ctx);
const F = ctx.window.Game.Focus, C = ctx.window.Game.CONFIG;
const NAMES = { a: '미윤', b: '레이시', c: '듀크', d: '파시아' };
const nameOf = id => NAMES[id];
const PART = ['c', 'b', 'a'];
const cfg = C.dialogue.focus;
const ai = (speaker, turn, slot = '낮') => ({ role: 'ai', speaker, turn, slot, text: 'x' });
const pl = (text, turn = 1, slot = '낮', silent = false) => ({ role: 'player', text, turn, slot, silent });
const run = (timeline, extra = {}) => F.resolve(Object.assign({ timeline, slot: '낮', participants: PART, partnerId: 'c', nameOf, cfg }, extra));

// 1) 기본
check('no talk yet: the partner speaks', run([]).speakerId === 'c' && run([]).mode === 'focus');
check('the partner keeps talking without a name', run([ai('c', 1), pl('응?', 2)]).speakerId === 'c');

// 2) 호명
check('named now: the named character answers', (() => { const r = run([ai('c', 1), pl('레이시 어디야?', 2)]); return r.speakerId === 'b' && r.mode === 'named'; })());
check('named now: the named character becomes the focus', (() => { const r = run([ai('c', 1), pl('레이시 어디야?', 2), ai('b', 2), pl('그냥 물어본 거야', 3)]); return r.focusId === 'b' && r.speakerId === 'b'; })());
check('two names in one line: the first one said', run([pl('미윤이랑 레이시 와')]).speakerId === 'a');
check('a name that was called before the last AI line does not count as now', (() => {
  const r = run([pl('레이시 어디야?', 1), ai('b', 1), ai('c', 2)]);
  return r.mode !== 'named' && r.speakerId === 'b';   // 레이시가 말한 뒤 대화 상대는 레이시
})());
check('silent player lines are ignored: the earlier call (레이시) keeps the focus', run([pl('레이시', 1), ai('b', 1), pl('', 2, '낮', true)]).speakerId === 'b');

// 3) 시간대 경계: 다른 시간대의 흐름은 세지 않는다
check('streak counts only the current slot', (() => {
  const tl = [ai('c', 1, '밤'), ai('c', 2, '밤'), ai('c', 3, '밤'), ai('c', 4, '밤'), ai('c', 5, '밤')];
  return run(tl, { slot: '낮' }).mode === 'focus';
})());

// 4) 연속 발언 상한 (대화 상대가 연속으로 말한 AI 발언 수, 플레이어 말은 건너뜀)
const chain = n => Array.from({ length: n }, (_, i) => ai('c', i + 1));
check('streak 3: still the focus', run(chain(3)).mode === 'focus');
check('streak 4 (soft): the focus, but the reply depends on context', (() => { const r = run(chain(4)); return r.mode === 'soft' && r.speakerId === 'c' && r.streak === 4; })());
check('streak 5 (hard): someone else must interject', (() => { const r = run(chain(5)); return r.mode === 'forced' && r.speakerId !== 'c' && r.streak === 5; })());
check('player lines do not break the streak', run([ai('c', 1), pl('응', 2), ai('c', 2), pl('음', 3), ai('c', 3), ai('c', 4), pl('그래', 5)]).streak === 4);
check('another AI speaker breaks the streak', run([ai('c', 1), ai('c', 2), ai('c', 3), ai('c', 4), ai('b', 5), ai('c', 6)]).mode === 'focus');

// 5) 경성 상한: 가장 오래 말하지 않은 캐릭터가 끼어든다 (같으면 참여 순서)
check('forced: the one who has not spoken today (레이시 has never) interjects', (() => {
  const tl = [ai('a', 1), ...chain(5).map((m, i) => Object.assign({}, m, { turn: i + 2 }))];
  return run(tl).speakerId === 'b';
})());
check('forced: the longest silent one among others is picked (b spoke at turn 1)', (() => {
  const tl = [ai('b', 1), ai('a', 2), ...chain(5).map((m, i) => Object.assign({}, m, { turn: i + 3 }))];
  return run(tl).speakerId === 'b';
})());
check('forced: the order follows the turn numbers, not the list order', (() => {
  const tl = [ai('a', 1), ai('b', 2), ...chain(5).map((m, i) => Object.assign({}, m, { turn: i + 3 }))];
  return run(tl).speakerId === 'a';
})());

// 6) 끼어든 뒤에는 대화 상대가 다시 말한다 (끼어들기가 대화 상대를 바꾸지 않는다)
check('after an interjection the partner speaks again', (() => {
  const tl = [...chain(5), ai('b', 6), pl('응?', 7)];
  const r = run(tl);
  return r.speakerId === 'c' && r.focusId === 'c' && r.streak === 0;
})());

// 7) 참여자가 한 명뿐이면 끼어들 사람이 없다
check('one participant: never forced', (() => {
  const r = run(chain(9), { participants: ['c'] });
  return r.speakerId === 'c' && r.mode !== 'forced';
})());

// 8) 설정값
check('config: softCap 4, hardCap 5 (4~5턴)', cfg.softCap === 4 && cfg.hardCap === 5);

// 9) 발언자 결정은 화면과 상태를 건드리지 않는다 (입력을 바꾸지 않는다)
check('pure: the input timeline is not changed', (() => {
  const tl = chain(5); const before = JSON.stringify(tl);
  run(tl);
  return JSON.stringify(tl) === before;
})());

const design = fs.readFileSync('DESIGN.md', 'utf8');
check('design: 19장 발언권 규칙이 있다', design.includes('## 19. 발언권: 대화 상대 유지'));

console.log(`\n${ok} passed`);
