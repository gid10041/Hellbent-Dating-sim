/* 기억 요약 (C단계). 하루 마감 때 쓰는 요약 요청 만들기, 응답 검사, 계층 승급을 담당한다.
   모두 상태를 직접 바꾸지 않는 함수로 두었다. 실제 호출은 day.js가 맡는다.

   계층: 상세 일별(최근 4일) → 대기 일별(한 줄씩) → 주간(대기 7개씩 묶음, 영구)
   상세 일별의 한 줄(line)은 요약 때 미리 만들어 두므로 대기로 내려갈 때 추가 호출이 없다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;

  // 응답 글자 수 상한 (넘으면 잘라서 저장한다)
  const LIMIT = { detail: 600, line: 80, weekly: 800, fact: 60, factCount: 12 };

  // 그날 대화 내용이 있는지 (대화하지 않은 캐릭터는 요약 대상이 아니다)
  function hasContent(m) {
    return m.raw.length > 0 || !!m.todayDigest;
  }

  // 오늘 요약을 상세에 넣었을 때 계층이 어떻게 바뀌는지 계산한다. 상태는 바꾸지 않는다.
  //   moved:       상세에서 대기로 내려갈 옛 날짜들 ({day, line})
  //   newDetailed: 오늘 항목을 뺀 상세 목록 (오늘 항목은 커밋 때 붙인다)
  //   weeklyGroup: 이번에 주간으로 묶을 대기 날짜들, 없으면 null
  //   newWaiting:  커밋 후 대기 목록
  // 요청을 만들 때와 커밋할 때 같은 함수를 쓰므로 결과가 어긋나지 않는다.
  function planPromotion(m) {
    const keep = C.memory.detailedDays;
    const size = C.memory.weeklyGroupSize;
    const over = Math.max(0, m.detailed.length + 1 - keep);
    const moved = m.detailed.slice(0, over).map(x => ({ day: x.day, slot: x.slot, line: x.line }));
    const waitingAfter = m.waiting.concat(moved);
    const due = waitingAfter.length >= size;
    return {
      moved,
      newDetailed: m.detailed.slice(over),
      weeklyGroup: due ? waitingAfter.slice(0, size) : null,
      newWaiting: due ? waitingAfter.slice(size) : waitingAfter
    };
  }

  // 핵심 사실 갱신 여부 (F단계). 하루 마감 요약에 함께 받을지 정한다.
  function keyFactDue(s, id) {
    if (s.profileChanged) return true;
    const m = s.memory[id];
    if (m.marks.some(x => x.keyEvent || Math.abs(x.delta) >= C.affection.maxDeltaPerTurn)) return true;
    const change = s.affection[id] - s.affectionDayStart[id];
    return Math.abs(change) >= C.affection.keyFactThreshold;
  }

  // ----- 요약 요청 -----

  function buildSystem() {
    return [
      '너는 연애 시뮬레이션 게임의 기억 정리 도우미다.',
      '오늘 있었던 대화를 캐릭터별로 정리한다. 각 캐릭터가 자기 입장에서 기억하는 것처럼 3인칭으로 쓴다. 모든 글은 한국어로 쓴다.',
      '',
      '[출력 형식]',
      '반드시 JSON 객체 하나만 출력한다. 설명, 머리말, 마크다운은 쓰지 않는다.',
      '키는 캐릭터 id(예: "a")이고, 값은 다음 세 항목을 가진 객체다.',
      '{"detail": "...", "line": "...", "weekly": "..." 또는 null, "keyFacts": ["...", ...] 또는 null}',
      '',
      '[항목 규칙]',
      '- detail: 오늘 대화의 흐름, 주고받은 감정, 약속이나 중요한 일, 플레이어에 대한 인상을 3~5문장으로 쓴다.',
      '- line: 한 문장(50자 안팎)으로 오늘을 요약한다.',
      '- weekly: 입력에 "주간 묶음 대상"이 있는 캐릭터에만 쓴다. 그 대기 일별 요약들을 한 주의 흐름으로 묶어 6문장 이내로 쓴다. 대상이 없으면 null.',
      '- keyFacts: "핵심 사실 갱신 대상: 예"인 캐릭터에만 쓴다. 이 캐릭터가 플레이어에 대해 새로 알게 된 것, 관계에서 바뀐 것, 지키기로 한 약속, 되돌릴 수 없는 일을 기존 목록에 더해 전체 목록을 쓴다. 기존 사실은 바뀌지 않는 한 그대로 둔다. 한 항목은 한 문장 60자 이내, 최대 12개. 대상이 아니면 null.',
      '- "오늘 요약 (앞부분)"이 있으면 그 내용을 이어받아 남은 원문과 합쳐서 정리한다.',
      '- 대화에 없던 사실은 쓰지 않는다.',
      '- 입력에 있는 캐릭터만 출력한다.'
    ].join('\n');
  }

  function buildUser(s, targets) {
    const parts = [
      `[날짜] Day ${s.day} ${s.slot}`,
      `[플레이어] ${(s.profile && s.profile.name) || '플레이어'}`
    ];
    targets.forEach(t => {
      const m = t.mem;
      const marks = m.marks
        .filter(x => x.keyEvent || Math.abs(x.delta) >= 3)
        .map(x => `${x.turn}턴(${x.delta >= 0 ? '+' : ''}${x.delta}${x.keyEvent ? ', 중요 사건' : ''})`);
      const lines = [
        `## ${t.name} (id: ${t.id})`,
        `호감도: ${s.affectionDayStart[t.id]} → ${s.affection[t.id]}`,
        `중요 표시: ${marks.length ? marks.join(', ') : '없음'}`,
        `오늘 요약 (앞부분): ${m.todayDigest || '(없음)'}`,
        '남은 원문:',
        m.raw.map(x => G.State.lineFor(x, t.name)).join('\n') || '(없음)'
      ];
      lines.push(t.needKeyFacts ? '핵심 사실 갱신 대상: 예' : '핵심 사실 갱신 대상: 아니오');
      if (t.needKeyFacts) {
        lines.push('기존 핵심 사실:');
        lines.push(m.keyFacts.length ? m.keyFacts.map(f => `- ${f}`).join('\n') : '(없음)');
      }
      if (t.plan.weeklyGroup) {
        lines.push('주간 묶음 대상 (대기 일별 요약, 오래된 순):');
        t.plan.weeklyGroup.forEach(w => lines.push(`- Day ${w.day} ${w.slot}: ${w.line}`));
      }
      parts.push(lines.join('\n'));
    });
    // 중계기는 입력(dynamic)에 'json'이 있어야 JSON 모드를 쓸 수 있으므로 입력 끝에 반드시 넣는다
    parts.push('위 내용을 정리해 JSON 객체 하나로 출력하라.');
    return parts.join('\n\n');
  }

  // 오늘 요약할 캐릭터가 없으면 null (호출하지 않는다)
  function buildRequest(s) {
    const targets = C.characters
      .filter(c => hasContent(s.memory[c.id]))
      .map(c => {
        const mem = s.memory[c.id];
        const plan = planPromotion(mem);
        return {
          id: c.id, name: c.name, mem, plan,
          needWeekly: !!plan.weeklyGroup,
          needKeyFacts: keyFactDue(s, c.id)
        };
      });
    if (!targets.length) return null;
    return { targets, system: buildSystem(), user: buildUser(s, targets) };
  }

  // ----- 응답 검사 -----

  function clip(v, max) {
    return typeof v === 'string' ? v.trim().slice(0, max) : '';
  }

  // 응답을 캐릭터별 {detail, line, weekly?}로 바꾼다. 형식이 틀리면 kind 'parse' 오류를 던진다.
  function parseSummary(text, targets) {
    const fail = msg => {
      const e = new Error(msg);
      e.kind = 'parse';
      return e;
    };
    const s = text.indexOf('{');
    const e = text.lastIndexOf('}');
    if (s < 0 || e < 0) throw fail('요약 응답 형식이 올바르지 않습니다.');

    let o;
    try {
      o = JSON.parse(text.slice(s, e + 1));
    } catch (err) {
      throw fail('요약 응답을 해석하지 못했습니다.');
    }

    const out = {};
    targets.forEach(t => {
      const v = o[t.id];
      if (!v || typeof v !== 'object') throw fail(`${t.name} 요약이 없습니다.`);
      const detail = clip(v.detail, LIMIT.detail);
      const line = clip(v.line, LIMIT.line);
      if (!detail || !line) throw fail(`${t.name} 요약이 비어 있습니다.`);
      const entry = { detail, line };
      if (t.needWeekly) {
        const weekly = clip(v.weekly, LIMIT.weekly);
        if (!weekly) throw fail(`${t.name} 주간 요약이 없습니다.`);
        entry.weekly = weekly;
      }
      if (t.needKeyFacts) {
        if (!Array.isArray(v.keyFacts)) throw fail(`${t.name} 핵심 사실이 없습니다.`);
        entry.keyFacts = v.keyFacts
          .filter(f => typeof f === 'string' && f.trim())
          .map(f => f.trim().slice(0, LIMIT.fact))
          .slice(0, LIMIT.factCount);
      }
      out[t.id] = entry;
    });
    return out;
  }

  // ----- 계층 반영 (커밋할 때만 호출. d는 상태 복사본이고 day는 아직 넘기기 전 값이다) -----

  function applySummaries(d, results) {
    Object.keys(results).forEach(id => {
      const m = d.memory[id];
      const r = results[id];
      const plan = planPromotion(m);
      m.detailed = plan.newDetailed.concat([{ day: d.day, slot: d.slot, text: r.detail, line: r.line }]);
      m.waiting = plan.newWaiting;
      if (Array.isArray(r.keyFacts)) m.keyFacts = r.keyFacts;
      if (plan.weeklyGroup) {
        const g = plan.weeklyGroup;
        m.weekly.push({ fromDay: g[0].day, toDay: g[g.length - 1].day, text: r.weekly });
      }
    });
    // 요약이 반영되었으면 프로필 변경 표시는 내린다 (대상이 된 캐릭터들이 이미 갱신했다)
    if (d.profileChanged && Object.keys(results).length) d.profileChanged = false;
  }

  // ----- 턴 중 압축 (D단계) -----

  const COMPRESS_SYSTEM = [
    '너는 연애 시뮬레이션 게임의 기억 정리 도우미다.',
    '[지금까지의 오늘 요약]에 [이어서 합칠 대화]의 내용을 더해, 오늘 있었던 일을 하나의 요약으로 다시 쓴다. 3인칭, 한국어, 4~6문장.',
    '대화에 없던 사실은 쓰지 않는다. 감정의 흐름, 약속, 중요한 일, 상대 태도의 변화는 빠뜨리지 않는다.',
    '',
    '[출력 형식]',
    '반드시 JSON 객체 하나만 출력한다. 설명이나 마크다운은 쓰지 않는다: {"digest": "..."}'
  ].join('\n');

  // 플레이어 응답까지 끝난 턴 번호 (오름차순)
  function completedTurns(raw) {
    return [...new Set(raw.filter(m => m.role === 'player').map(m => m.turn))].sort((a, b) => a - b);
  }

  // 시간대를 구분하는 키 (압축 결과는 같은 시간대에만 반영한다)
  function periodKey(s) { return `${s.day}-${s.slot}`; }

  // 완료된 턴이 compressTrigger 이상이면 앞 compressChunk턴을 합칠 요청을 만든다. 아니면 null.
  function buildCompressRequest(s, id) {
    const m = s.memory[id];
    const done = completedTurns(m.raw);
    if (done.length < C.dialogue.compressTrigger) return null;
    const chunk = done.slice(0, C.dialogue.compressChunk);
    const cutoff = chunk[chunk.length - 1];
    const ch = G.State.getCharacter(id);
    const lines = m.raw
      .filter(x => x.turn <= cutoff)
      .map(x => G.State.lineFor(x, ch.name))
      .join('\n');
    return {
      id,
      period: periodKey(s),
      cutoff,
      system: COMPRESS_SYSTEM,
      user: `[대화 상대] ${ch.name} (id: ${id})\n[지금까지의 오늘 요약]\n${m.todayDigest || '(없음)'}\n` +
        `[이어서 합칠 대화 (${chunk.length}턴)]\n${lines}\n\n` +
        '위 내용을 하나의 오늘 요약으로 합쳐 JSON 객체 하나로 출력하라.'
    };
  }

  // 압축 응답 {"digest": "..."}을 검사한다. 형식이 틀리면 kind 'parse' 오류.
  function parseDigest(text) {
    const fail = msg => {
      const e = new Error(msg);
      e.kind = 'parse';
      return e;
    };
    const s = text.indexOf('{');
    const e = text.lastIndexOf('}');
    if (s < 0 || e < 0) throw fail('압축 응답 형식이 올바르지 않습니다.');
    let o;
    try {
      o = JSON.parse(text.slice(s, e + 1));
    } catch (err) {
      throw fail('압축 응답을 해석하지 못했습니다.');
    }
    const digest = clip(o.digest, 1000);
    if (!digest) throw fail('압축 요약이 비어 있습니다.');
    return digest;
  }

  // 압축 결과 반영: 오늘 요약을 바꾸고, 합친 턴(cutoff 이하)만 원문에서 뺀다. 그 뒤의 대사는 그대로 둔다.
  function applyCompress(d, id, digest, cutoff) {
    const m = d.memory[id];
    m.todayDigest = digest;
    m.raw = m.raw.filter(x => x.turn > cutoff);
  }

  G.Memory = {
    planPromotion, buildRequest, parseSummary, applySummaries, hasContent, keyFactDue,
    buildCompressRequest, parseDigest, applyCompress, periodKey
  };
})(window.Game);
