/* 턴 응답 검사.
   발언자는 대화 참여자(state.participants) 안에서만 받는다.
   등장과 퇴장은 없다 (난입 제거): 참여자는 대화 시작 때 정해지고 대화 중에는 바뀌지 않는다.
   AI가 보낸 enter, leave 값은 무시한다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // AI가 제안한 호감도 변화를 실제 변화로 바꾼다 (2단계).
  //  올림(d > 0): 확률 C.affection.upChance[d]로 d만큼 반영하고, 아니면 0
  //  내림(d < 0): 확률 그대로 반영하고, 크기는 downMin~downMax 사이에서 무작위로 정한다
  //  rand: 0 이상 1 미만의 난수 함수 (테스트에서 고정할 수 있게 주입한다)
  function resolveDelta(d, rand) {
    if (!d) return 0;
    if (d > 0) {
      const p = C.affection.upChance[d] || 0;
      return rand() < p ? d : 0;
    }
    const span = C.affection.downMax - C.affection.downMin + 1;
    return -(C.affection.downMin + Math.floor(rand() * span));
  }

  const isNone = v => v === null || v === undefined || v === '' || v === 'null';

  // 턴 응답 한 개를 해석하고 검사한다. 실패하면 kind 'parse' 오류를 던진다 (호출하는 쪽에서 재시도).
  //  ctx.state: 현재 상태, ctx.useChoices: 선택지 사용 여부, ctx.silent: 플레이어가 침묵한 진행인지
  //  ctx.emotions: 허용 감정 목록 (같은 캐릭터의 연속 발언은 허용한다)
  function parseTurn(raw, ctx) {
    const fail = msg => { const e = new Error(msg); e.kind = 'parse'; return e; };
    const st = raw.indexOf('{');
    const en = raw.lastIndexOf('}');
    if (st < 0 || en < 0) throw fail('응답 형식이 올바르지 않습니다.');

    let o;
    try { o = JSON.parse(raw.slice(st, en + 1)); }
    catch (err) { throw fail('응답을 해석하지 못했습니다.'); }

    const text = String(o.text || '').trim();
    if (!text) throw fail('빈 대사입니다.');

    // 발언자: 대화 참여자 중 한 명이어야 한다
    const members = G.State.participantsOf(ctx.state);
    if (isNone(o.speaker) || !members.includes(String(o.speaker))) throw fail('발언자가 대화 참여자가 아닙니다.');
    const speaker = String(o.speaker);

    const emotion = (ctx.emotions || []).includes(o.emotion) ? o.emotion : 'neutral';

    // 호감도 변화: 플레이어가 침묵한 진행은 0으로 강제한다
    let delta = 0;
    if (!ctx.silent) {
      const n = Number(o.affectionDelta);
      const maxD = C.affection.maxDeltaPerTurn;
      delta = Number.isFinite(n) ? Math.max(-maxD, Math.min(maxD, Math.round(n))) : 0;
    }

    // 캐릭터가 먼저 대화를 끝내는 대사는 선택지가 없다
    const endTalk = o.endTalk === true;
    let choices = [];
    if (ctx.useChoices && !endTalk) {
      choices = (Array.isArray(o.choices) ? o.choices : [])
        .filter(c => c && typeof c.text === 'string' && c.text.trim()
          && ['good', 'neutral', 'bad'].includes(c.type))
        .map(c => ({ text: c.text.trim(), type: c.type }));
      if (!choices.length) throw fail('선택지가 없습니다.');
      shuffle(choices);   // 매번 good / neutral / bad 순서를 섞는다
    }

    return {
      speaker, text, emotion, choices, delta,
      keyEvent: o.keyEvent === true,
      endTalk
    };
  }

  // 이 캐릭터가 이 호감도에서 먼저 대화를 끝낼 수 있는지
  function canEndTalk(id, value) {
    const lim = C.talkEnd.allowedUpTo[id];
    return lim !== undefined && value <= lim;
  }

  G.Stage = { parseTurn, shuffle, resolveDelta, canEndTalk };
})(window.Game);
