/* 1:1 대화 진행. 턴 관리, AI 호출, 로그와 선택지 표시를 맡는다.
   턴 = AI 대사 하나 + 플레이어 응답 하나. AI 첫 대사가 턴 1이고, 플레이어가 응답하면 턴 수가 올라간다.
   마지막 턴(maxTurns)의 AI 대사는 마무리 대사이며 플레이어 응답 없이 하루가 끝난다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const P = G.Prefs;
  const UI = G.UI;
  const $ = UI.$;

  let partner = null;   // 현재 대화 상대
  let busy = false;     // AI 응답 대기 중
  let session = 0;      // 화면을 떠나거나 다시 시작하면 올라감 → 이전 응답은 무시
  let callbacks = {};

  const log = () => S.get().memory[partner.id].recent;
  const turns = () => S.get().turnsToday;
  const maxTurns = () => C.day.maxTurns;

  // ----- 진입 -----
  function start(id, opts = {}) {
    partner = C.characters.find(c => c.id === id);
    callbacks = opts;
    session++;
    busy = false;
    $('chatInput').value = '';
    $('btnChatNextDay').hidden = true;
    UI.showScreen('chat');

    renderHeader();
    renderLog();
    setPortrait(lastEmotion());

    if (turns() >= maxTurns()) return showDayEnd();
    const last = log()[log().length - 1];
    if (!last || last.role === 'player') return requestAi();
    showInputState(last);
  }

  // ----- 화면 갱신 -----
  function renderHeader() {
    const aff = S.get().affection[partner.id];
    $('chatTurn').textContent = `${partner.name} · 턴 ${turns()} / ${maxTurns()}`;
    $('chatAff').textContent = `호감도 ${aff}`;
    const fill = $('chatAffFill');
    fill.style.height = aff + '%';
    fill.style.background = partner.color;
  }

  function renderLog() {
    const box = $('chatLog');
    box.innerHTML = '';
    log().forEach(m => box.appendChild(makeMsg(m)));
    box.scrollTop = box.scrollHeight;
  }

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

  function showTyping() {
    const box = $('chatLog');
    const wrap = document.createElement('div');
    wrap.className = 'chat-msg ai';
    wrap.innerHTML = '<div class="chat-bubble"><span class="dots"><i></i><i></i><i></i></span></div>';
    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;
  }

  function lastEmotion() {
    const ai = [...log()].reverse().find(m => m.role === 'ai');
    return ai ? ai.emotion : 'neutral';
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

  // 마지막 AI 대사 이후의 입력 상태: 선택지가 있으면 선택지 표시, 자유 입력은 항상 열려 있음
  function showInputState(last) {
    $('chatStatus').textContent = '';
    if (last.role === 'ai' && last.choices && last.choices.length) {
      G.Choices.showChoices(last.choices, c => send(c.text, c.type));
    } else {
      G.Choices.clear();
    }
    setInput(true);
  }

  function showDayEnd() {
    G.Choices.clear();
    setInput(false);
    $('chatStatus').textContent = '오늘의 대화가 끝났습니다.';
    $('btnChatNextDay').hidden = false;
  }

  // ----- AI 턴 -----
  async function requestAi() {
    const my = session;
    const turnNo = turns() + 1;
    const closing = turnNo >= maxTurns();

    busy = true;
    setInput(false);
    G.Choices.clear();
    $('chatStatus').textContent = `${partner.name}이(가) 생각하는 중...`;
    renderLog();
    showTyping();

    let reply;
    try {
      reply = await askWithRetry(turnNo, closing);
    } catch (err) {
      console.error(err);
      if (my !== session) return;
      busy = false;
      renderLog();
      $('chatStatus').textContent = '응답 오류: ' + err.message;
      G.Choices.showRetry(() => requestAi());
      return;
    }
    if (my !== session) return;

    busy = false;
    S.update(d => {
      d.memory[partner.id].recent.push({
        role: 'ai',
        turn: turnNo,
        text: reply.text,
        emotion: reply.emotion,
        choices: closing ? [] : reply.choices,
        closing
      });
      if (closing) d.turnsToday = maxTurns();
    });

    renderHeader();
    renderLog();
    setPortrait(reply.emotion);
    if (closing) showDayEnd();
    else showInputState(log()[log().length - 1]);
  }

  // 형식 오류(parse)만 한 번 더 시도한다. 통신 오류는 바로 실패로 본다.
  async function askWithRetry(turnNo, closing) {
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
        if (e.kind !== 'parse') break;
      }
    }
    throw err;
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

    let choices = [];
    if (useChoices) {
      choices = (Array.isArray(o.choices) ? o.choices : [])
        .filter(c => c && typeof c.text === 'string' && c.text.trim()
          && ['good', 'neutral', 'bad'].includes(c.type))
        .map(c => ({ text: c.text.trim(), type: c.type }));
      if (!choices.length) throw fail('선택지가 없습니다.');
    }
    return { text, emotion, choices };
  }

  // ----- 플레이어 턴 -----
  // type: 고른 선택지의 내부 타입(good/neutral/bad). 자유 입력이면 null.
  function send(text, type) {
    const t = String(text || '').trim();
    if (busy || !t || turns() >= maxTurns()) return;

    S.update(d => {
      d.memory[partner.id].recent.push({
        role: 'player',
        turn: d.turnsToday + 1,
        text: t,
        choiceType: type || null
      });
      d.turnsToday += 1;
    });

    $('chatInput').value = '';
    renderHeader();
    renderLog();
    requestAi();
  }

  // ----- 나가기 / 다음 날 -----
  // 다음 날 처리는 임시: 기억 요약(하루 마감)은 3단계에서 붙는다.
  function nextDay() {
    S.update(d => {
      d.day += 1;
      d.turnsToday = 0;
    });
    session++;
    busy = false;
    if (callbacks.onNextDay) callbacks.onNextDay();
  }

  function exit() {
    session++;
    busy = false;
    if (callbacks.onExit) callbacks.onExit();
  }

  function init() {
    $('btnChatBack').addEventListener('click', exit);
    $('btnChatNextDay').addEventListener('click', nextDay);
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
