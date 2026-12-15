/* 1:1 대화 진행. 대사는 한 화면에서 턴마다 바뀌고, 전체 대화는 대화 내역 모달에서 본다.
   턴 = AI 발언 하나 (플레이어 발언 유무와 무관). AI 첫 대사가 턴 1이다.
   진행 한 번 = 플레이어 입력(선택지, 자유 입력, 또는 빈 입력 = 침묵) + AI 발언 한 번.
   마지막 턴(maxTurns)의 AI 대사, 또는 '대화 마치기' 뒤의 AI 대사는 마무리 대사이며 플레이어 응답 없이 대화가 끝난다.
   대화 상대는 시간대가 끝날 때까지 바꿀 수 없고(state.partnerId), 대화 중에는 홈으로 나갈 수 없다.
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
  let session = 0;      // 대화를 새로 시작하거나 시간대가 끝나면 올라감 → 이전 응답은 무시
  let callbacks = {};
  let defaultPlaceholder = '';   // 입력 창의 기본 안내 문구 (캐릭터가 대화를 끝내면 바뀌었다가 돌아온다)

  const rawLog = () => S.get().memory[partner.id].raw;
  const turns = () => S.get().turnsToday;
  const maxTurns = () => C.day.maxTurns;
  const lastOf = role => [...rawLog()].reverse().find(m => m.role === role);
  // 무대에 있는 캐릭터 각자의 원문이 압축 기준을 넘었는지 본다 (한 번에 하나만 돈다)
  const triggerCompress = () => G.State.participantsOf(S.get()).forEach(id => G.Compress.trigger(id));

  // ----- 진입 -----
  function start(id, opts = {}) {
    if (!S.get().partnerId) S.update(d => {
      d.partnerId = id;
      d.participants = [id].concat((opts.participants || []).filter(x => x !== id));
      // 이번 대화의 호감도 변화 한도는 시작 시점 값을 기준으로 잡는다
      d.affectionTalkStart = {};
      d.participants.forEach(x => { d.affectionTalkStart[x] = d.affection[x]; });
      // 대화를 나눈 캐릭터는 만난 것으로 기록한다 (지도에서 이름이 드러난다)
      // 만남은 방문한 장소에 기록한다 (다른 장소에서는 다시 만나야 그 장소의 '?'가 풀린다)
      const at = d.visit ? d.visit.placeId : null;
      if (at) {
        d.metAt = d.metAt || {};
        d.metAt[at] = d.metAt[at] || {};
        d.participants.forEach(x => { d.metAt[at][x] = true; });
      }
      d.closeRequested = false;
      d.endedBy = null;
      d.talkSpoke = false;
    });
    partner = C.characters.find(c => c.id === S.get().partnerId);
    callbacks = opts;
    session++;
    busy = false;
    $('chatInput').value = '';
    UI.showScreen('chat');

    renderHeader();
    renderLine();
    const pAi = [...rawLog()].reverse().find(m => m.role === 'ai' && (!m.speaker || m.speaker === partner.id));
    setPortrait(pAi ? pAi.emotion : 'neutral');
    renderMembers();

    const list = rawLog();
    const last = list[list.length - 1];
    // 이미 마무리 대사가 나간 대화라면 입력을 열지 않고 시간대를 마감한다
    const ended = turns() >= maxTurns() || (last && last.role === 'ai' && last.closing);
    if (ended) return showDayEnd();
    // 캐릭터가 먼저 대화를 끝냈다면 입력을 막고, 대화 마치기만 남긴다
    if (S.get().endedBy) return showTalkEnded(S.get().endedBy);
    if (!last || last.role === 'player') return requestAi();
    showInputState(last);
    triggerCompress();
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
    // 대사 상자의 이름은 마지막으로 말한 캐릭터 (상대 또는 다른 참여자)
    const sp = busy ? nameOf(G.Prompt.predictSpeaker(S.get(), partner))
      : (ai && ai.speaker ? nameOf(ai.speaker) : partner);
    $('chatName').textContent = sp.name;
    $('chatName').style.color = sp.color;

    if (busy) {
      $('chatLine').innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
      return;
    }
    if (ai) G.Choices.renderRich($('chatLine'), ai.text);
    else $('chatLine').textContent = '';
  }

  // '대화 마치기' 버튼: AI 응답 대기 중, 마감 중, 이미 마치기를 누른 뒤에는 누를 수 없다
  function syncNextDay() {
    $('btnChatEnd').disabled = busy || G.Day.isRunning() || S.get().closeRequested;
  }

  // 캐릭터가 오늘 마지막으로 보인 표정 (없으면 neutral)
  function latestEmotion(id) {
    const tl = G.State.dayTimeline(S.get(), S.get().day);
    for (let i = tl.length - 1; i >= 0; i--) {
      if (tl[i].role === 'ai' && tl[i].charId === id) return tl[i].emotion || 'neutral';
    }
    return 'neutral';
  }

  // 상대 말고 다른 참여자의 작은 SD와 호감도 바 (화면 우측 상단).
  // 마지막으로 말한 캐릭터는 진하게, 나머지는 흐리게 보인다.
  // floatFor = { id, delta } 이면 그 캐릭터의 SD 왼쪽 상단에 호감도 변화 텍스트를 한 번 띄운다.
  function renderMembers(floatFor) {
    const box = $('chatMembers');
    box.innerHTML = '';
    const s = S.get();
    const last = lastOf('ai');
    const speakerId = last && last.speaker ? last.speaker : partner.id;
    G.State.participantsOf(s).filter(id => id !== partner.id).forEach(id => {
      const ch = nameOf(id);
      const wrap = document.createElement('div');
      wrap.className = 'chat-member' + (speakerId === id ? '' : ' dim');
      if (floatFor && floatFor.id === id) wrap.appendChild(makeFloat(floatFor.delta));

      const row = document.createElement('div');
      row.className = 'chat-member-row';
      const col = document.createElement('div');
      col.className = 'chat-member-col';
      const img = document.createElement('img');
      img.alt = ch.name;
      img.onerror = () => { img.hidden = true; };
      img.src = `${C.images.sdDir}/${C.images.sdFile.replace('{id}', id).replace('{emotion}', latestEmotion(id))}`;
      const tag = document.createElement('span');
      tag.textContent = ch.name;
      tag.style.background = ch.color;
      tag.style.color = ch.textColor;
      col.append(img, tag);

      const aff = s.affection[id];
      const bar = document.createElement('div');
      bar.className = 'chat-member-bar';
      bar.title = `${ch.name} 호감도 ${aff}`;
      const fill = document.createElement('div');
      fill.className = 'chat-member-fill';
      fill.style.height = aff + '%';
      fill.style.background = ch.color;
      bar.appendChild(fill);

      row.append(col, bar);
      wrap.appendChild(row);
      box.appendChild(wrap);
    });
  }

  // 호감도 변화 텍스트 한 개 (상승은 위로, 하락은 아래로 흐려진다)
  function makeFloat(delta) {
    const up = delta > 0;
    const el = document.createElement('div');
    el.className = 'chat-float chat-member-float ' + (up ? 'up' : 'down');
    el.textContent = `호감도 ${up ? '상승 +' : '하락 '}${delta}`;
    setTimeout(() => el.remove(), 1800);
    return el;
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
    $('chatInput').placeholder = defaultPlaceholder;
    if (last && last.role === 'ai' && last.choices && last.choices.length) {
      G.Choices.showChoices(last.choices, c => send(c.text, c.type));
    } else {
      G.Choices.clear();
    }
    setInput(true);
  }

  // 이름 뒤에 붙는 조사 (받침이 있으면 이, 없으면 가)
  function josaOf(name) {
    const code = name.charCodeAt(name.length - 1);
    return ((code - 0xac00) % 28) !== 0 ? '이' : '가';
  }

  // 캐릭터가 먼저 대화를 끝냈다: 입력 창에 알리고 막는다. 선택지는 없다. 대화 마치기로 시간대를 마감한다.
  function showTalkEnded(id) {
    G.Choices.clear();
    const name = nameOf(id).name;
    $('chatInput').value = '';
    $('chatInput').placeholder = `${name}${josaOf(name)} 대화를 종료했습니다.`;
    setInput(false);
    $('chatStatus').textContent = '';
    syncNextDay();
  }

  // 마지막 턴: 마무리 대사가 보인 뒤 잠깐 두었다가 하루 마감을 자동으로 시작한다
  function showDayEnd() {
    G.Choices.clear();
    setInput(false);
    $('chatStatus').textContent = '이번 대화가 끝났습니다. 기억을 정리합니다.';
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
    const closing = turnNo >= maxTurns() || !!S.get().closeRequested;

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
    const who = reply.speaker;
    // 호감도: AI가 제안한 값을 확률과 무작위 규칙으로 실제 변화로 바꾼 뒤, 이번 대화의 한도 안으로 자른다
    const range = S.talkRange(who);
    const change = G.Stage.resolveDelta(reply.delta, Math.random);
    // 캐릭터가 먼저 대화를 끝낸다 (마무리 턴이 아니고, 이 캐릭터가 이 호감도에서 끝낼 수 있을 때만)
    const endsTalk = !closing && reply.endTalk && G.Stage.canEndTalkNow(S.get(), who);
    let applied = 0;
    S.update(d => {
      const before = d.affection[who];
      const next = Math.min(range.hi, Math.max(range.lo, before + change));
      d.affection[who] = next;
      applied = next - before;

      G.State.pushLine(d, who, {
        role: 'ai',
        turn: turnNo,
        speaker: who,
        text: reply.text,
        emotion: reply.emotion,
        choices: (closing || endsTalk) ? [] : reply.choices,
        affDelta: applied,
        closing,
        talkEnd: !!endsTalk
      });
      // 하루 마감 요약과 핵심 사실 판정에 쓰도록 호감도 변화와 중요 사건 표시를 기록한다
      d.memory[who].marks.push({
        turn: turnNo,
        delta: applied,
        keyEvent: reply.keyEvent
      });
      d.turnsToday = turnNo;   // 턴 = AI 발언 수
      if (endsTalk) d.endedBy = who;
    });

    renderHeader();
    renderLine();
    // 초상화는 대화 상대의 표정만 바꾼다. 다른 참여자의 표정은 그 캐릭터의 SD가 보여 준다.
    if (who === partner.id) {
      setPortrait(reply.emotion);
      renderMembers(null);
      if (applied) showFloat(applied);
    } else {
      renderMembers(applied ? { id: who, delta: applied } : null);
    }
    if (closing) {
      showDayEnd();
    } else if (endsTalk) {
      triggerCompress();
      showTalkEnded(who);
    } else {
      showInputState(lastOf('ai'));
      triggerCompress();   // 압축은 백그라운드로 돌린다
    }
  }

  // 형식 오류(parse)는 한 번 더 시도한다.
  // 연결이 끊긴 경우(fetch 실패, TypeError)도 한 번 자동으로 다시 시도한다.
  // 서버가 오류 상태를 돌려준 경우는 그대로 실패로 본다.
  async function askWithRetry(turnNo, closing) {
    await G.Compress.idle();   // 압축이 끝난 뒤 원문을 읽는다
    const useChoices = !closing && !!P.get('useChoices');
    const system = G.Prompt.buildSystem(partner);
    const user = G.Prompt.buildDynamic(partner, turnNo, closing);
    const prev = rawLog()[rawLog().length - 1];
    const ctx = {
      state: S.get(),
      useChoices,
      silent: !!(prev && prev.role === 'player' && prev.silent),
      emotions: G.Prompt.EMOTIONS
    };
    let err = null;
    for (let i = 0; i < 2; i++) {
      try {
        const raw = await G.Api.call(system, user, C.api.turnMaxTokens);
        return G.Stage.parseTurn(raw, ctx);
      } catch (e) {
        err = e;
        const retryable = e.kind === 'parse' || e instanceof TypeError;
        if (!retryable || i === 1) break;
        if (e instanceof TypeError) await new Promise(r => setTimeout(r, 800));
      }
    }
    throw err;
  }

  // ----- 플레이어 턴 -----
  // 진행 한 번의 플레이어 몫. 빈 입력이면 침묵(silent)으로 기록하고 AI가 말하게 한다.
  // type: 고른 선택지의 내부 타입(good/neutral/bad). 자유 입력이면 null.
  function send(text, type) {
    const t = String(text || '').trim();
    if (busy || turns() >= maxTurns() || S.get().endedBy) return;
    if (G.Debug && G.Debug.handle(t)) { $('chatInput').value = ''; renderHeader(); renderMembers(); return; } // [임시 디버그]
    const silent = !t;

    S.update(d => {
      if (!silent) d.talkSpoke = true;   // 플레이어가 한마디 했다 (이제 캐릭터가 먼저 끝낼 수 있다)
      G.State.pushLine(d, partner.id, {
        role: 'player',
        turn: d.turnsToday,   // 직전 AI 발언의 턴 번호에 묶는다
        text: t,
        choiceType: silent ? null : (type || null),
        silent
      });
    });

    $('chatInput').value = '';
    renderHeader();
    requestAi();
  }

  // ----- 대화 마치기: 확인 후, 다음 AI 대사를 마무리 대사로 만든다 (그 뒤 시간대가 마감된다) -----
  async function endTalk() {
    // 캐릭터가 먼저 끝낸 대화: 확인 없이 바로 시간대를 마감한다
    if (S.get().endedBy) {
      if (busy || G.Day.isRunning()) return;
      G.Day.run(callbacks.onNextDay);
      return;
    }
    if (busy || G.Day.isRunning() || S.get().closeRequested) return;
    const my = session;
    const ok = await G.Day.confirm(
      '대화를 마칠까요?',
      '마치면 상대가 작별 인사를 하고, 이번 대화가 기억으로 정리된 뒤 다음 시간대로 넘어갑니다.',
      '마치기'
    );
    if (!ok || my !== session || busy) return;
    S.update(d => { d.closeRequested = true; });
    syncNextDay();
    requestAi();
  }

  // ----- 대화 내역 모달 (이번 날짜의 대화, 턴 순서 흐름) -----
  function nameOf(id) {
    return C.characters.find(c => c.id === id) || partner;
  }

  // 대화 한 줄. AI 대사는 발언자 색과 이름(상대가 아닐 때)을 쓴다.
  function makeMsg(m) {
    const isPlayer = m.role === 'player';
    const ch = isPlayer ? null : nameOf(m.charId);
    const wrap = document.createElement('div');
    wrap.className = 'chat-msg ' + (isPlayer ? 'player' : 'ai');
    if (!isPlayer && ch.id !== partner.id) {
      const label = document.createElement('div');
      label.className = 'chat-who';
      label.textContent = ch.name;
      wrap.appendChild(label);
    }
    const bub = document.createElement('div');
    bub.className = 'chat-bubble';
    if (!isPlayer) {
      bub.style.background = ch.color;
      bub.style.color = ch.textColor;
    }
    G.Choices.renderRich(bub, m.text);
    wrap.appendChild(bub);
    return wrap;
  }

  function openHistory() {
    const box = $('historyList');
    box.innerHTML = '';
    let lastSlot = null;
    G.State.dayTimeline(S.get(), S.get().day)
      .filter(m => !m.silent)   // 침묵 진행은 화면에 보이지 않는다
      .forEach(m => {
        if (m.slot !== lastSlot) {
          lastSlot = m.slot;
          const line = document.createElement('div');
          line.className = 'chat-slot-div';
          line.textContent = `— ${m.slot || '낮'} —`;
          box.appendChild(line);
        }
        box.appendChild(makeMsg(m));
      });
    $('historyModal').hidden = false;
    box.scrollTop = box.scrollHeight;
  }

  function closeHistory() {
    $('historyModal').hidden = true;
  }

  function init() {
    $('btnChatHistory').addEventListener('click', openHistory);
    $('btnChatSave').addEventListener('click', () => G.Slots.open({ mode: 'save' }));
    $('btnChatLoad').addEventListener('click', () => G.Slots.open({
      mode: 'load',
      fromChat: true,
      onLoaded: () => { if (!reloadChat()) G.Main.goHome(); }
    }));
    $('btnHistoryClose').addEventListener('click', closeHistory);
    $('historyModal').addEventListener('click', e => {
      if (e.target.id === 'historyModal') closeHistory();
    });
    $('btnChatSettings').addEventListener('click', () => {
      if (callbacks.onSettings) callbacks.onSettings();
    });
    defaultPlaceholder = $('chatInput').placeholder;
    $('btnChatEnd').addEventListener('click', endTalk);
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

  // 세이브를 불러온 뒤 같은 대화 화면에서 그 시점부터 이어 간다. 이어 갈 수 없으면 false (홈으로 보낸다).
  function reloadChat() {
    const s = S.get();
    if (!s.partnerId || s.phase !== 'playing') return false;
    start(s.partnerId, callbacks);
    return true;
  }

  function isBusy() { return busy; }

  G.Chat = { init, start, reloadChat, isBusy, josaOf };
})(window.Game);
