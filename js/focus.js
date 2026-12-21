/* 발언자 결정 (DESIGN.md 19장). 화면과 상태를 다루지 않는 순수 함수.
   입력: 하루 흐름(timeline: State.dayTimeline의 항목), 시간대, 참여자, 대화 상대, 이름 함수, 설정.
   결과: 발언자(speakerId), 이유(mode), 대화 상대(focusId), 연속 발언 수(streak).
     mode: 'named'  플레이어가 이름을 불러 그 캐릭터가 대답
           'focus'  대화 상대가 이어서 말함
           'soft'   대화 상대가 연속 발언 상한(연성)에 닿음. 끼어들지는 AI가 맥락으로 판단
           'forced' 대화 상대가 경성 상한에 닿아 다른 캐릭터가 반드시 끼어듦 */
window.Game = window.Game || {};

(function (G) {
  // 말 안에 나오는 참여자 이름 (말에서 먼저 나온 순서)
  function namesIn(text, participants, nameOf) {
    const t = String(text || '');
    return participants
      .filter(id => t.includes(nameOf(id)))
      .sort((x, y) => t.indexOf(nameOf(x)) - t.indexOf(nameOf(y)));
  }

  // 그 캐릭터가 마지막으로 말한 턴 (없으면 0)
  function lastTurnOf(tl, id) {
    let turn = 0;
    tl.forEach(m => { if (m.role === 'ai' && m.speaker === id) turn = Math.max(turn, m.turn || 0); });
    return turn;
  }

  function resolve(input) {
    const tl = (input.timeline || []).filter(m => !input.slot || m.slot === input.slot);
    const participants = input.participants || [];
    const nameOf = input.nameOf;
    const cfg = input.cfg || { softCap: 4, hardCap: 5 };

    // 1) 대화 상대: 같은 시간대에서 플레이어가 가장 최근에 이름을 부른 참여자 (없으면 대화를 시작한 상대)
    let focusId = participants.includes(input.partnerId) ? input.partnerId : participants[0];
    const players = tl.filter(m => m.role === 'player' && !m.silent);
    players.forEach(p => {
      const named = namesIn(p.text, participants, nameOf);
      if (named.length) focusId = named[0];
    });

    // 2) 이름 호명: 플레이어가 지금 막 말했고(AI 발언보다 뒤), 그 말에 이름이 나온다
    let calledNow = null;
    const lastIdx = tl.reduce((a, m, i) => (m.role === 'ai' ? i : a), -1);
    const lastPlayer = players.length ? players[players.length - 1] : null;
    if (lastPlayer && tl.indexOf(lastPlayer) > lastIdx) {
      const named = namesIn(lastPlayer.text, participants, nameOf);
      if (named.length) calledNow = named[0];
    }
    if (calledNow) {
      return { speakerId: calledNow, mode: 'named', focusId: calledNow, streak: 0 };
    }

    // 3) 대화 상대가 연속으로 말한 AI 발언 수 (플레이어 말은 건너뛰고, 다른 캐릭터가 말하면 끊긴다)
    let streak = 0;
    for (let i = tl.length - 1; i >= 0; i--) {
      const m = tl[i];
      if (m.role !== 'ai') continue;
      if (m.speaker === focusId) streak++;
      else break;
    }

    const others = participants.filter(id => id !== focusId);
    if (others.length && streak >= cfg.hardCap) {
      // 경성: 다른 캐릭터 중 가장 오래 말하지 않은 캐릭터가 반드시 끼어든다 (같으면 참여 순서)
      const pick = others.slice().sort((x, y) => lastTurnOf(tl, x) - lastTurnOf(tl, y))[0];
      return { speakerId: pick, mode: 'forced', focusId, streak };
    }
    if (streak >= cfg.softCap) {
      return { speakerId: focusId, mode: 'soft', focusId, streak };
    }
    return { speakerId: focusId, mode: 'focus', focusId, streak };
  }

  G.Focus = { resolve, namesIn };
})(window.Game);
