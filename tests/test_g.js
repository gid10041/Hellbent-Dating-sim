// 난입 3-1단계: 무대 구조, 발언자/등장/퇴장 검사, 침묵 처리, 프롬프트 줄 만들기
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'stage.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}
const G = ctx.window.Game, S = G.State, C = G.CONFIG, ST = G.Stage;
const CONFIG_ENABLED = C.intruder.enabled;
C.intruder.enabled = false;   // 이 파일의 단위 검사는 꺼진 상태를 기본으로 보고, 필요한 곳에서만 켠다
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
  return s;
};
const ctxOf = (s, extra = {}) => Object.assign({
  state: s, useChoices: false, silent: false, lastSpeaker: null, emotions: EM
}, extra);
const json = o => JSON.stringify(o);

// 1) 상태 구조
const s0 = base();
check('state has stage {cast, appearedToday}',
  s0.stage && typeof s0.stage.cast === 'object' && Array.isArray(s0.stage.appearedToday));
check('isValid rejects save without stage', !S.isValid({ ...JSON.parse(JSON.stringify(s0)), stage: undefined }));

// 2) 프롬프트용 원문 줄
const ai = { role: 'ai', turn: 1, text: '안녕', emotion: 'happy' };
const pl = { role: 'player', turn: 1, text: '응', choiceType: null };
const sil = { role: 'player', turn: 2, text: '', silent: true };
check('lineFor: ai line', S.lineFor(ai, '미윤') === '미윤(happy): 안녕');
check('lineFor: player line', S.lineFor(pl, '미윤') === '플레이어: 응');
check('lineFor: silent line is the placeholder', S.lineFor(sil, '미윤') === S.SILENT_TEXT);

// 3) 난입 꺼짐: 등장 가능 목록 비어 있음
check('intruder enabled in config (3-4)', CONFIG_ENABLED === true);
check('enterable empty while disabled', ST.enterableIds(s0).length === 0);

// 4) 등장 가능 목록 (난입을 잠깐 켠 상태에서 확인, 끝나면 되돌린다)
C.intruder.enabled = true;
{
  const s = base();
  check('enterable: all non-partner when empty', ST.enterableIds(s).join() === 'b,c,d');
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 1 };
  check('enterable: on-stage char excluded', ST.enterableIds(s).join() === 'c,d');
  s.stage.cast.c = { arrivedTurn: 2, stayTurns: 1 };
  check('enterable: maxPresent (3) blocks new entry', ST.enterableIds(s).length === 0);
  delete s.stage.cast.c;
  delete s.stage.cast.b;
  s.stage.appearedToday = ['b', 'c'];
  check('enterable: maxPerDay reached, only already-appeared return', ST.enterableIds(s).join() === 'b,c');
  delete s.stage.cast.b;
  check('enterable: re-entry of today\'s char allowed at daily cap', ST.enterableIds(s).includes('b'));
}
C.intruder.enabled = false;

// 5) 정상 응답 (난입 꺼짐 상태, 상대만 발언)
{
  const s = base();
  const r = ST.parseTurn(json({ speaker: 'a', enter: null, leave: null, emotion: 'happy', text: '왔어?', choices: [], affectionDelta: 1, keyEvent: false }), ctxOf(s));
  check('valid reply: speaker = partner', r.speaker === 'a');
  check('valid reply: enter/leave null', r.enter === null && r.leave === null);
  check('valid reply: text/emotion/delta kept', r.text === '왔어?' && r.emotion === 'happy' && r.delta === 1);
}

// 6) 발언자 검사
{
  const s = base();
  check('reject: missing speaker', parseFails(json({ text: 'x', emotion: 'happy' }), ctxOf(s)));
  check('reject: speaker not on stage', parseFails(json({ speaker: 'b', text: 'x' }), ctxOf(s)));
}

// 7) 등장 검사 (난입 꺼짐이면 어떤 등장도 거부)
{
  const s = base();
  check('reject: enter while intruder disabled', parseFails(json({ speaker: 'b', enter: 'b', text: 'x' }), ctxOf(s)));
}
C.intruder.enabled = true;
{
  const s = base();
  check('accept: enter with speaker = entrant (scheduled arrival)', ST.parseTurn(json({ speaker: 'b', enter: 'b', text: 'x', emotion: 'happy' }), ctxOf(s, { mustEnter: 'b' })).enter === 'b');
  check('reject: enter but speaker is someone else', parseFails(json({ speaker: 'a', enter: 'b', text: 'x' }), ctxOf(s)));
  check('reject: enter a char not allowed', parseFails(json({ speaker: 'b', enter: 'z', text: 'x' }), ctxOf(s)));
  check('reject: AI enters on its own (no scheduled arrival)', parseFails(json({ speaker: 'b', enter: 'b', text: 'x' }), ctxOf(s)));
}
C.intruder.enabled = false;

// 8) 퇴장 검사
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 3 };
  check('accept: leave an on-stage intruder', ST.parseTurn(json({ speaker: 'b', leave: 'b', text: '간다', emotion: 'neutral' }), ctxOf(s, { lastSpeaker: 'a' })).leave === 'b');
  check('reject: leave the partner', parseFails(json({ speaker: 'a', leave: 'a', text: 'x' }), ctxOf(s)));
  check('reject: leave someone not on stage', parseFails(json({ speaker: 'a', leave: 'c', text: 'x' }), ctxOf(s)));
}

// 9) 같은 캐릭터 연속 발언은 허용한다 (무한 로딩 방지)
{
  const s = base();
  s.stage.cast.b = { arrivedTurn: 1, stayTurns: 1 };
  check('accept: same speaker twice in a row (partner only)', ST.parseTurn(json({ speaker: 'a', text: 'x' }), ctxOf(s, { lastSpeaker: 'a' })).speaker === 'a');
  check('accept: same speaker twice in a row (2+ on stage)', ST.parseTurn(json({ speaker: 'b', text: 'x' }), ctxOf(s, { lastSpeaker: 'b' })).speaker === 'b');
}

// 10) 침묵 진행: 호감도 변화는 0으로 강제
{
  const s = base();
  check('silent: delta forced to 0', ST.parseTurn(json({ speaker: 'a', text: 'x', affectionDelta: 2 }), ctxOf(s, { silent: true })).delta === 0);
  check('normal: delta kept', ST.parseTurn(json({ speaker: 'a', text: 'x', affectionDelta: 2 }), ctxOf(s)).delta === 2);
  check('delta clamped to +3', ST.parseTurn(json({ speaker: 'a', text: 'x', affectionDelta: 9 }), ctxOf(s)).delta === 3);
  check('delta clamped to -3', ST.parseTurn(json({ speaker: 'a', text: 'x', affectionDelta: -9 }), ctxOf(s)).delta === -3);
}

// 11) 기본 형식 검사
{
  const s = base();
  check('reject: no json braces', parseFails('그냥 말', ctxOf(s)));
  check('reject: empty text', parseFails(json({ speaker: 'a', text: '  ' }), ctxOf(s)));
  check('reject: broken json', parseFails('{"speaker":"a",', ctxOf(s)));
  check('json wrapped in extra text is parsed', ST.parseTurn('네 여기 있어요 {"speaker":"a","text":"응"} 끝', ctxOf(s)).text === '응');
  check('unknown emotion becomes neutral', ST.parseTurn(json({ speaker: 'a', text: 'x', emotion: 'xxx' }), ctxOf(s)).emotion === 'neutral');
  check('keyEvent only true when boolean true', ST.parseTurn(json({ speaker: 'a', text: 'x', keyEvent: 'true' }), ctxOf(s)).keyEvent === false);
}

// 12) 선택지 (사용할 때만 읽고, 3개 type만 인정)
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
