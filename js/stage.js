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

  // 이번 AI 발언이 끝나면 캐릭터의 체류 턴이 얼마가 되는지 (tickStage와 같은 규칙)
  const stayAfter = (s, id) => s.stage.cast[id].stayTurns + 1;

  // 이번 턴이 체류 한도(maxStayTurns)의 마지막 턴인 캐릭터. 없으면 null.
  // 여러 명이면 체류가 긴 쪽이 먼저다.
  function mustLeaveId(s) {
    const max = C.intruder.maxStayTurns;
    const ids = Object.keys(s.stage.cast).filter(id => stayAfter(s, id) >= max);
    if (!ids.length) return null;
    ids.sort((a, b) => s.stage.cast[b].stayTurns - s.stage.cast[a].stayTurns);
    return ids[0];
  }

  // 퇴장 준비를 시작할 캐릭터 (이번 발언이 leaveHintFrom번째 체류 턴 이후인 캐릭터)
  function leaveHintIds(s) {
    const from = C.intruder.leaveHintFrom;
    return Object.keys(s.stage.cast).filter(id => stayAfter(s, id) >= from);
  }

  // 이번 턴에 도착하도록 예약된 캐릭터 id. 없으면 null.
  //  - 도착 턴이 되기 전이면 null
  //  - 이번 턴에 퇴장해야 하는 캐릭터가 있으면 도착을 다음 턴으로 미룬다 (null)
  //  - 그 사이 들어올 수 없게 되었으면 null (예약 취소는 rollEntrance에서 한다)
  function dueId(s) {
    const p = s.stage.pending || null;
    if (!p) return null;
    if (p.arriveTurn > s.turnsToday + 1) return null;
    if (mustLeaveId(s) !== null) return null;
    if (!enterableIds(s).includes(p.id)) return null;
    return p.id;
  }

  // 턴마다 한 번 호출한다. 등장 예약을 굴린다 (mutates d.stage).
  //  - 예약이 있고 도착 턴이 지났으면: 들어올 수 없게 되었을 때만 예약을 취소한다.
  //  - 예약이 있고 아직 도착 전이면: 이름이 나온 다른 캐릭터가 확률에 당첨될 때만 예약을 바꾼다.
  //  - 예약이 없으면: 이름이 나온 캐릭터를 먼저, 그다음 나머지를 확률로 판정한다. 한 번에 하나만 예약한다.
  //    이름이 나오면 mentionChance, 아니면 baseChance. 도착 턴은 turnNo + (delayMin~delayMax) 무작위.
  //  rand: 0 이상 1 미만 난수 함수 (테스트에서 고정할 수 있게 주입한다)
  function rollEntrance(d, turnNo, mentionText, rand) {
    const pend = d.stage.pending || null;
    const ok = enterableIds(d);
    const named = id => !!mentionText && mentionText.includes(G.State.getCharacter(id).name);
    const mentioned = ok.filter(named);
    const others = ok.filter(id => !named(id));

    if (pend) {
      if (pend.arriveTurn <= turnNo) {
        if (!ok.includes(pend.id)) d.stage.pending = null;   // 도착 턴인데 들어올 수 없으면 취소
        return;
      }
      for (const id of mentioned.filter(x => x !== pend.id)) {
        if (rand() < C.intruder.mentionChance) { schedule(d, id, turnNo, rand); return; }
      }
      return;   // 이름이 안 나왔으면 기존 예약 유지
    }

    for (const id of mentioned) {
      if (rand() < C.intruder.mentionChance) { schedule(d, id, turnNo, rand); return; }
    }
    for (const id of others) {
      if (rand() < C.intruder.baseChance) { schedule(d, id, turnNo, rand); return; }
    }
  }

  // 도착 턴을 정해 예약한다 (delayMin~delayMax 턴 뒤, 무작위)
  function schedule(d, id, turnNo, rand) {
    const span = C.intruder.delayMax - C.intruder.delayMin + 1;
    const delay = C.intruder.delayMin + Math.floor(rand() * span);
    d.stage.pending = { id, arriveTurn: turnNo + delay };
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
    const forced = ctx.mustLeave || null;   // 체류 한도에 닿은 캐릭터 (있으면 이번 대사가 마지막)
    const text = String(o.text || '').trim();
    if (!text) throw fail('빈 대사입니다.');

    // 등장은 시스템이 정한다. 예약된 캐릭터가 도착하는 턴에만 그 id를 쓸 수 있고, 그 외에는 등장이 없다.
    const due = ctx.mustEnter || null;
    const enter = isNone(o.enter) ? null : String(o.enter);
    if (enter !== null && enter !== due) throw fail('이번 턴에는 등장시킬 수 없습니다.');
    if (due !== null && forced === null && enter !== due) throw fail('이번 턴에 도착하는 캐릭터를 등장시켜야 합니다.');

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

    // 체류 한도에 닿은 캐릭터: 이번 대사를 하고 바로 퇴장한다. 다른 등장이나 발언은 허용하지 않는다.
    if (forced !== null) {
      if (enter !== null) throw fail('퇴장할 캐릭터가 있는 턴에는 등장시킬 수 없습니다.');
      if (speaker !== forced) throw fail('체류 한도에 닿은 캐릭터가 이번 대사를 해야 합니다.');
      if (leave !== forced) throw fail('체류 한도에 닿은 캐릭터는 이번 대사 뒤 퇴장해야 합니다.');
    }

    // 최소 체류: 등장 후 minStayTurns를 채우기 전에는 자리를 뜨지 않는다 (강제 퇴장은 위에서 따로 처리)
    if (leave !== null && forced === null) {
      const after = s.stage.cast[leave] ? stayAfter(s, leave) : 1;   // 이번 턴에 막 들어온 캐릭터는 1턴째
      if (after < C.intruder.minStayTurns) throw fail('아직 자리를 뜰 때가 아닙니다.');
    }

    // 같은 캐릭터 연속 발언 금지 (무대 인원이 2명 이상일 때만)
    if (forced === null && present.length >= 2 && speaker === ctx.lastSpeaker) {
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

  G.Stage = { stageIds, enterableIds, parseTurn, shuffle, mustLeaveId, leaveHintIds, dueId, rollEntrance };
})(window.Game);
