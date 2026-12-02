/* 무대와 턴 응답 검사 (난입 3-1단계).
   무대 = 대화 상대(항상 있음) + 난입 캐릭터(state.stage.cast).
   응답의 speaker, enter, leave를 읽고 검사한다.
   intruder.enabled가 false인 동안에는 등장 가능 목록이 비어 있어서 speaker는 항상 상대가 된다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;

  // 무대에 있는 캐릭터 id (상대가 먼저)
  function stageIds(s) {
    return [s.partnerId].concat(Object.keys(s.stage.cast));
  }

  // 이번 턴에 새로 등장시킬 수 있는 캐릭터 id
  //  - 난입이 꺼져 있으면 없다
  //  - 무대 동시 인원(상대 포함)이 maxPresent에 닿으면 없다
  //  - 하루 등장 인원(maxPerDay)에 닿으면 새 캐릭터는 못 들어오고, 오늘 이미 등장한 캐릭터만 다시 들어올 수 있다
  function enterableIds(s) {
    if (!C.intruder.enabled) return [];
    if (stageIds(s).length >= C.stage.maxPresent) return [];
    const cast = Object.keys(s.stage.cast);
    const seen = s.stage.appearedToday;
    const canNew = seen.length < C.intruder.maxPerDay;
    return C.characters
      .map(c => c.id)
      .filter(id => id !== s.partnerId && !cast.includes(id))
      .filter(id => seen.includes(id) || canNew);
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const isNone = v => v === null || v === undefined || v === '' || v === 'null';

  // 턴 응답 한 개를 해석하고 검사한다. 실패하면 kind 'parse' 오류를 던진다 (호출하는 쪽에서 재시도).
  //  ctx.state: 현재 상태, ctx.useChoices: 선택지 사용 여부, ctx.silent: 플레이어가 침묵한 진행인지
  //  ctx.lastSpeaker: 직전 AI 발언자 id, ctx.emotions: 허용 감정 목록
  function parseTurn(raw, ctx) {
    const fail = msg => { const e = new Error(msg); e.kind = 'parse'; return e; };
    const st = raw.indexOf('{');
    const en = raw.lastIndexOf('}');
    if (st < 0 || en < 0) throw fail('응답 형식이 올바르지 않습니다.');

    let o;
    try { o = JSON.parse(raw.slice(st, en + 1)); }
    catch (err) { throw fail('응답을 해석하지 못했습니다.'); }

    const s = ctx.state;
    const text = String(o.text || '').trim();
    if (!text) throw fail('빈 대사입니다.');

    // 등장: 등장 가능 목록 안에서만. 등장한 캐릭터는 이번 턴의 무대에 들어온다.
    const enter = isNone(o.enter) ? null : String(o.enter);
    if (enter !== null && !enterableIds(s).includes(enter)) throw fail('등장할 수 없는 캐릭터입니다.');

    // 발언자: 이번 턴 무대(기존 무대 + 등장 캐릭터)에 있어야 한다. 등장했다면 바로 그 캐릭터가 발언한다.
    const before = stageIds(s);
    const present = enter !== null ? before.concat([enter]) : before;
    if (isNone(o.speaker) || !present.includes(String(o.speaker))) throw fail('발언자가 무대에 없습니다.');
    const speaker = String(o.speaker);
    if (enter !== null && speaker !== enter) throw fail('등장한 캐릭터가 바로 발언해야 합니다.');

    // 퇴장: 무대의 난입 캐릭터만 (상대는 퇴장하지 않는다)
    const onStage = Object.keys(s.stage.cast).concat(enter !== null ? [enter] : []);
    const leave = isNone(o.leave) ? null : String(o.leave);
    if (leave !== null && !onStage.includes(leave)) throw fail('퇴장할 수 없는 캐릭터입니다.');

    // 같은 캐릭터 연속 발언 금지 (무대 인원이 2명 이상일 때만)
    if (present.length >= 2 && speaker === ctx.lastSpeaker) {
      throw fail('같은 캐릭터가 연속으로 발언했습니다.');
    }

    const emotion = (ctx.emotions || []).includes(o.emotion) ? o.emotion : 'neutral';

    // 호감도 변화: 플레이어가 침묵한 진행은 0으로 강제한다
    let delta = 0;
    if (!ctx.silent) {
      const n = Number(o.affectionDelta);
      const maxD = C.affection.maxDeltaPerTurn;
      delta = Number.isFinite(n) ? Math.max(-maxD, Math.min(maxD, Math.round(n))) : 0;
    }

    let choices = [];
    if (ctx.useChoices) {
      choices = (Array.isArray(o.choices) ? o.choices : [])
        .filter(c => c && typeof c.text === 'string' && c.text.trim()
          && ['good', 'neutral', 'bad'].includes(c.type))
        .map(c => ({ text: c.text.trim(), type: c.type }));
      if (!choices.length) throw fail('선택지가 없습니다.');
      shuffle(choices);   // 매번 good / neutral / bad 순서를 섞는다
    }

    return {
      speaker, enter, leave, text, emotion, choices, delta,
      keyEvent: o.keyEvent === true
    };
  }

  G.Stage = { stageIds, enterableIds, parseTurn, shuffle };
})(window.Game);
