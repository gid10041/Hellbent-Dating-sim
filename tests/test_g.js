// 턴 응답 검사: 발언자는 대화 참여자 안에서만, 등장/퇴장 값은 무시한다 (난입 제거 후)
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}
const G = ctx.window.Game, S = G.State, ST = G.Stage;
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

// 실패해야 하는 경우: kind 'parse' 오류가 나는지 확인
const parseFails = (raw, c) => {
  try { ST.parseTurn(raw, c); return false; }
  catch (e) { return e.kind === 'parse'; }
};

const EM = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'embarrassed', 'thinking'];
const base = () => {
  const s = S.createState();
  s.partnerId = 'a';
  s.participants = ['a', 'b'];
  return s;
};
const ctxOf = (s, extra = {}) => Object.assign({
  state: s, useChoices: false, silent: false, lastSpeaker: null, emotions: EM
}, extra);
const json = o => JSON.stringify(o);

// 1) 상태 구조: 참여자 목록이 있고, 난입용 stage는 없다
const s0 = base();
check('state has participants array', Array.isArray(s0.participants));
check('state has no stage object', s0.stage === undefined);
check('isValid rejects save without participants', !S.isValid({ ...JSON.parse(JSON.stringify(s0)), participants: undefined }));

// 2) 프롬프트용 원문 줄
const ai = { role: 'ai', turn: 1, text: '안녕', emotion: 'happy' };
const pl = { role: 'player', turn: 1, text: '응', choiceType: null };
const sil = { role: 'player', turn: 2, text: '', silent: true };
check('lineFor: ai line', S.lineFor(ai, '미윤') === '미윤(happy): 안녕');
check('lineFor: player line', S.lineFor(pl, '미윤') === '플레이어: 응');
check('lineFor: silent line is the placeholder', S.lineFor(sil, '미윤') === S.SILENT_TEXT);

// 3) 정상 응답
{
  const s = base();
  const r = ST.parseTurn(json({ speaker: 'a', emotion: 'happy', text: '왔어?', choices: [], affectionDelta: 1, keyEvent: false }), ctxOf(s));
  check('valid reply: speaker = partner', r.speaker === 'a');
  check('valid reply: text/emotion/delta kept', r.text === '왔어?' && r.emotion === 'happy' && r.delta === 1);
}

// 4) 발언자 검사: 참여자 안에서만
{
  const s = base();
  check('reject: missing speaker', parseFails(json({ text: 'x', emotion: 'happy' }), ctxOf(s)));
  check('reject: speaker not a participant', parseFails(json({ speaker: 'c', text: 'x' }), ctxOf(s)));
  check('accept: second participant can speak', ST.parseTurn(json({ speaker: 'b', text: 'x' }), ctxOf(s)).speaker === 'b');
}

// 5) 등장/퇴장 값은 무시한다 (AI가 보내도 상태를 바꾸지 않고, 결과에도 실리지 않는다)
{
  const s = base();
  const r = ST.parseTurn(json({ speaker: 'a', enter: 'c', leave: 'b', text: 'x' }), ctxOf(s));
  check('enter/leave values are ignored', r.enter === undefined && r.leave === undefined);
  check('ignored enter does not add a participant', S.participantsOf(s).join() === 'a,b');
}

// 6) 같은 캐릭터 연속 발언은 허용한다 (무한 로딩 방지)
{
  const s = base();
  check('accept: same speaker twice in a row', ST.parseTurn(json({ speaker: 'b', text: 'x' }), ctxOf(s, { lastSpeaker: 'b' })).speaker === 'b');
}

// 7) 침묵 진행: 호감도 변화는 0으로 강제한다
{
  const s = base();
  check('silent: delta forced to 0', ST.parseTurn(json({ speaker: 'a', text: 'x', affectionDelta: 2 }), ctxOf(s, { silent: true })).delta === 0);
  check('normal: delta kept', ST.parseTurn(json({ speaker: 'a', text: 'x', affectionDelta: 2 }), ctxOf(s)).delta === 2);
  check('delta clamped to +3', ST.parseTurn(json({ speaker: 'a', text: 'x', affectionDelta: 9 }), ctxOf(s)).delta === 3);
  check('delta clamped to -3', ST.parseTurn(json({ speaker: 'a', text: 'x', affectionDelta: -9 }), ctxOf(s)).delta === -3);
}

// 8) 기본 형식 검사
{
  const s = base();
  check('reject: no json braces', parseFails('그냥 말', ctxOf(s)));
  check('reject: empty text', parseFails(json({ speaker: 'a', text: '  ' }), ctxOf(s)));
  check('reject: broken json', parseFails('{"speaker":"a",', ctxOf(s)));
  check('json wrapped in extra text is parsed', ST.parseTurn('네 여기 있어요 {"speaker":"a","text":"응"} 끝', ctxOf(s)).text === '응');
  check('unknown emotion becomes neutral', ST.parseTurn(json({ speaker: 'a', text: 'x', emotion: 'xxx' }), ctxOf(s)).emotion === 'neutral');
  check('keyEvent only true when boolean true', ST.parseTurn(json({ speaker: 'a', text: 'x', keyEvent: 'true' }), ctxOf(s)).keyEvent === false);
}

// 9) 선택지 (사용할 때만 읽고, 3개 type만 인정)
{
  const s = base();
  const withCh = json({ speaker: 'a', text: 'x', choices: [
    { text: '좋아', type: 'good' }, { text: '응', type: 'neutral' }, { text: '싫어', type: 'bad' }, { text: '이상', type: 'weird' }] });
  const r = ST.parseTurn(withCh, ctxOf(s, { useChoices: true }));
  check('choices: unknown type dropped, 3 kept', r.choices.length === 3 && r.choices.every(c => ['good', 'neutral', 'bad'].includes(c.type)));
  check('choices: ignored when useChoices false', ST.parseTurn(withCh, ctxOf(s)).choices.length === 0);
  check('reject: useChoices true but no choices', parseFails(json({ speaker: 'a', text: 'x', choices: [] }), ctxOf(s, { useChoices: true })));
}

check('shuffle keeps all items', ST.shuffle([1, 2, 3, 4]).sort().join() === '1,2,3,4');

console.log(`\n${ok} passed`);
if (ok < 10) process.exitCode = 1;
