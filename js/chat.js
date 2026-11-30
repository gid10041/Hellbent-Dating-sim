/* 1:1 대화 진행. 대사는 한 화면에서 턴마다 바뀌고, 전체 대화는 대화 내역 모달에서 본다.
   턴 = AI 대사 하나 + 플레이어 응답 하나. AI 첫 대사가 턴 1이다.
   마지막 턴(maxTurns)의 AI 대사는 마무리 대사이며 플레이어 응답 없이 하루가 끝난다.
   대화 상대는 하루 동안 바꿀 수 없고(state.partnerId), 대화 중에는 홈으로 나갈 수 없다.
   대화는 두 곳에 저장된다: memory.raw (프롬프트용, 압축 대상) / history (날짜별 기록, 보기용). */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const P = G.Prefs;
  const UI = G.UI;
  const $ = UI.$;

  // 마지막 턴의 마무리 대사가 보인 뒤 자동 마감까지 기다리는 시간 (ms)
  const AUTO_END_DELAY_MS = 3000;

  let partner = null;   // 오늘 대화 상대
  let busy = false;     // AI 응답 대기 중
  let session = 0;      // 다시 시작/다음 날로 가면 올라감 → 이전 응답은 무시
  let callbacks = {};

  const rawLog = () => S.get().memory[partner.id].raw;
  const turns = () => S.get().turnsToday;
  const maxTurns = () => C.day.maxTurns;
  const lastOf = role => [...rawLog()].reverse().find(m => m.role === role);

  // ----- 진입 -----
  function start(id, opts = {}) {
    if (!S.get().partnerId) S.update(d => { d.partnerId = id; });
    partner = C.characters.find(c => c.id === S.get().partnerId);
    callbacks = opts;
    session++;
    busy = false;
    $('chatInput').value = '';
    UI.showScreen('chat');

    renderHeader();
    renderLine();
    const ai = lastOf('ai');
    setPortrait(ai ? ai.emotion : 'neutral');

    if (turns() >= maxTurns()) return showDayEnd();
    const list = rawLog();
    const last = list[list.length - 1];
    if (!last || last.role === 'player') return requestAi();
    showInputState(last);
    G.Compress.trigger(partner.id);
  }

  // ----- 화면 갱신 -----
  function renderHeader() {
    const aff = S.get().affection[partner.id];
    $('chatName').textContent = partner.name;
    $('chatName').style.color = partner.color;
    $('chatTurn').textContent = `턴 ${turns()} / ${maxTurns()}`;
    $('chatAff').textContent = aff;
    const fill = $('chatAffFill');
    fill.style.height = aff + '%';
    fill.style.background = partner.color;
  }

  // 대화창: 최근 AI 대사 한 줄, AI가 생각하는 동안은 로딩 점
  function renderLine() {
    syncNextDay();
    const ai = lastOf('ai');
    $('chatPrev').textContent = '';   // 대답을 기다리는 동안 플레이어 말은 보이지 않는다

    if (busy) {
      $('chatLine').innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
      return;
    }
    if (ai) G.Choices.renderRich($('chatLine'), ai.text);
    else $('chatLine').textContent = '';
  }

  // '다음 날로' 버튼: 항상 보이고, AI 응답 대기 중이거나 하루 마감 중에는 누를 수 없다
  function syncNextDay() {
    $('btnChatNextDay').disabled = busy || G.Day.isRunning();
  }

  function setPortrait(emotion) {
    const img = $('chatPortrait');
    const file = C.images.portraitFile
      .replace('{id}', partner.id)
      .replace('{emotion}', emotion || 'neutral');
    img.alt = partner.name;
    img.onerror = () => { img.hidden = true; };
    img.hidden = false;
    img.src = `${C.images.portraitDir}/${file}`;
  }

  function setInput(on) {
    $('chatInput').disabled = !on;
    $('chatSend').disabled = !on;
  }

  // 마지막 AI 대사 이후 상태: 선택지가 있으면 표시하고, 자유 입력은 항상 열려 있다
  function showInputState(last) {
    $('chatStatus').textContent = '';
    if (last && last.role === 'ai' && last.choices && last.choices.length) {
      G.Choices.showChoices(last.choices, c => send(c.text, c.type));
    } else {
      G.Choices.clear();
    }
    setInput(true);
  }

  // 마지막 턴: 마무리 대사가 보인 뒤 잠깐 두었다가 하루 마감을 자동으로 시작한다
  function showDayEnd() {
    G.Choices.clear();
    setInput(false);
    $('chatStatus').textContent = '오늘의 대화가 끝났습니다. 기억을 정리합니다.';
    syncNextDay();
    setTimeout(() => G.Day.run(callbacks.onNextDay), AUTO_END_DELAY_MS);
  }

  // 호감도 변화 텍스트: 호감도 바 옆에 떠올랐다가 아래로 떨어지며 사라진다
  function showFloat(delta) {
    const wrap = $('chatFloatWrap');
    const el = document.createElement('div');
    const up = delta > 0;
    el.className = 'chat-float ' + (up ? 'up' : 'down');
    el.textContent = `호감도 ${up ? '상승 +' : '하락 '}${delta}`;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  }

  // ----- AI 턴 -----
  async function requestAi() {
    const my = session;
    const turnNo = turns() + 1;
    const closing = turnNo >= maxTurns();

    busy = true;
    setInput(false);
    G.Choices.clear();
    $('chatStatus').textContent = '';
    renderLine();

    let reply;
    try {
      reply = await askWithRetry(turnNo, closing);
    } catch (err) {
      console.error(err);
      if (my !== session) return;
      busy = false;
      renderLine();
      $('chatStatus').textContent = '응답 오류: ' + err.message;
      G.Choices.showRetry(() => requestAi());
      return;
    }
    if (my !== session) return;

    busy = false;
    const range = S.dayRange(partner.id);
    let applied = 0;
    S.update(d => {
      const before = d.affection[partner.id];
      const next = Math.min(range.hi, Math.max(range.lo, before + reply.delta));
      d.affection[partner.id] = next;
      applied = next - before;

      G.State.pushMessage(d, partner.id, {
        role: 'ai',
        turn: turnNo,
        text: reply.text,
        emotion: reply.emotion,
        choices: closing ? [] : reply.choices,
        affDelta: applied,
        closing
      });
      // 하루 마감 요약과 핵심 사실 판정에 쓰도록 호감도 변화와 중요 사건 표시를 기록한다
      d.memory[partner.id].marks.push({
        turn: turnNo,
        delta: applied,
        keyEvent: reply.keyEvent
      });
      if (closing) d.turnsToday = maxTurns();
    });

    renderHeader();
    renderLine();
    setPortrait(reply.emotion);
    if (applied) showFloat(applied);
    if (closing) {
      showDayEnd();
    } else {
      showInputState(lastOf('ai'));
      G.Compress.trigger(partner.id);   // 압축은 백그라운드로 돌린다
    }
  }

  // 형식 오류(parse)는 한 번 더 시도한다.
  // 연결이 끊긴 경우(fetch 실패, TypeError)도 한 번 자동으로 다시 시도한다.
  // 서버가 오류 상태를 돌려준 경우는 그대로 실패로 본다.
  async function askWithRetry(turnNo, closing) {
    await G.Compress.idle();   // 압축이 끝난 뒤 원문을 읽는다
    const useChoices = !closing && !!P.get('useChoices');
    const system = G.Prompt.buildSystem(partner);
    const user = G.Prompt.buildDynamic(partner, turnNo);
    let err = null;
    for (let i = 0; i < 2; i++) {
      try {
        const raw = await G.Api.call(system, user, C.api.turnMaxTokens);
        return parseReply(raw, useChoices);
      } catch (e) {
        err = e;
        const retryable = e.kind === 'parse' || e instanceof TypeError;
        if (!retryable || i === 1) break;
        if (e instanceof TypeError) await new Promise(r => setTimeout(r, 800));
      }
    }
    throw err;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function parseReply(raw, useChoices) {
    const fail = msg => {
      const e = new Error(msg);
      e.kind = 'parse';
      return e;
    };
    const s = raw.indexOf('{');
    const e = raw.lastIndexOf('}');
    if (s < 0 || e < 0) throw fail('응답 형식이 올바르지 않습니다.');

    let o;
    try {
      o = JSON.parse(raw.slice(s, e + 1));
    } catch (err) {
      throw fail('응답을 해석하지 못했습니다.');
    }

    const text = String(o.text || '').trim();
    if (!text) throw fail('빈 대사입니다.');
    const emotion = G.Prompt.EMOTIONS.includes(o.emotion) ? o.emotion : 'neutral';

    const maxD = C.affection.maxDeltaPerTurn;
    const n = Number(o.affectionDelta);
    const delta = Number.isFinite(n) ? Math.max(-maxD, Math.min(maxD, Math.round(n))) : 0;

    const keyEvent = o.keyEvent === true;

    let choices = [];
    if (useChoices) {
      choices = (Array.isArray(o.choices) ? o.choices : [])
        .filter(c => c && typeof c.text === 'string' && c.text.trim()
          && ['good', 'neutral', 'bad'].includes(c.type))
        .map(c => ({ text: c.text.trim(), type: c.type }));
      if (!choices.length) throw fail('선택지가 없습니다.');
      shuffle(choices);   // 매번 good / neutral / bad 순서를 섞는다
    }
    return { text, emotion, choices, delta, keyEvent };
  }

  // ----- 플레이어 턴 -----
  // type: 고른 선택지의 내부 타입(good/neutral/bad). 자유 입력이면 null.
  function send(text, type) {
    const t = String(text || '').trim();
    if (busy || !t || turns() >= maxTurns()) return;

    S.update(d => {
      G.State.pushMessage(d, partner.id, {
        role: 'player',
        turn: d.turnsToday + 1,
        text: t,
        choiceType: type || null
      });
      d.turnsToday += 1;
    });

    $('chatInput').value = '';
    renderHeader();
    requestAi();
  }

  // ----- 대화 내역 모달 (오늘 대화) -----
  function makeMsg(m) {
    const isPlayer = m.role === 'player';
    const wrap = document.createElement('div');
    wrap.className = 'chat-msg ' + (isPlayer ? 'player' : 'ai');
    const bub = document.createElement('div');
    bub.className = 'chat-bubble';
    if (!isPlayer) {
      bub.style.background = partner.color;
      bub.style.color = partner.textColor;
    }
    G.Choices.renderRich(bub, m.text);
    wrap.appendChild(bub);
    return wrap;
  }

  function openHistory() {
    const box = $('historyList');
    box.innerHTML = '';
    G.State.dayLog(S.get(), S.get().day, partner.id).forEach(m => box.appendChild(makeMsg(m)));
    $('historyModal').hidden = false;
    box.scrollTop = box.scrollHeight;
  }

  function closeHistory() {
    $('historyModal').hidden = true;
  }

  function init() {
    $('btnChatHistory').addEventListener('click', openHistory);
    $('btnHistoryClose').addEventListener('click', closeHistory);
    $('historyModal').addEventListener('click', e => {
      if (e.target.id === 'historyModal') closeHistory();
    });
    $('btnChatSettings').addEventListener('click', () => {
      if (callbacks.onSettings) callbacks.onSettings();
    });
    $('btnChatNextDay').addEventListener('click', () => G.Day.request(callbacks.onNextDay));
    $('chatForm').addEventListener('submit', e => {
      e.preventDefault();
      send($('chatInput').value, null);
    });
    $('chatInput').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        $('chatForm').requestSubmit();
      }
    });
  }

  G.Chat = { init, start };
})(window.Game);
