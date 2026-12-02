/* 프롬프트 조립. system(고정, 캐시 대상)과 user(변동)를 나눠서 만든다.
   기억 블록(핵심 사실, 주간/상세/대기 요약)은 system(고정)에, 오늘 요약은 user(변동)에 넣는다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;

  const EMOTIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'embarrassed', 'thinking'];

  // 플레이어 프로필 요약 (선택지 성격·말투 반영, 배경 설정의 관계 정보 참고용)
  function playerInfo() {
    const p = S.get().profile || {};
    const traits = p.traits && p.traits.length ? p.traits : C.profileDefaults.traits;
    const speech = p.speech || C.profileDefaults.speech;
    return [
      `이름: ${p.name || '플레이어'}`,
      p.age ? `나이: ${p.age}` : '',
      `성격: ${traits.join(', ')}`,
      `말투: ${speech}`,
      p.likes ? `좋아하는 것: ${p.likes}` : '',
      p.dislikes ? `싫어하는 것: ${p.dislikes}` : '',
      p.intro ? `자기소개 / 배경: ${p.intro}` : ''
    ].filter(Boolean).join('\n');
  }

  function outputRule(useChoices) {
    const example = useChoices
      ? '{"speaker":"<id>","enter":null,"leave":null,"emotion":"<emotion>","text":"<대사>","choices":[{"text":"<선택지>","type":"good"},{"text":"<선택지>","type":"neutral"},{"text":"<선택지>","type":"bad"}],"affectionDelta":0,"keyEvent":false}'
      : '{"speaker":"<id>","enter":null,"leave":null,"emotion":"<emotion>","text":"<대사>","choices":[],"affectionDelta":0,"keyEvent":false}';

    const choiceRule = useChoices
      ? '선택지는 플레이어가 다음에 할 수 있는 말이다. 정확히 3개를 쓴다. 각 type의 역할은 다음과 같다.\n' +
        '- good: 상대 캐릭터가 좋아할 말 1개\n' +
        '- neutral: 애매한 말 1개\n' +
        '- bad: 상대 캐릭터가 안 좋아할 말 1개\n' +
        '선택지의 순서는 신경 쓰지 않는다. 선택지는 [플레이어] 항목의 성격과 말투를 반영해서 쓴다.'
      : '이번에는 선택지를 쓰지 않는다. choices는 항상 빈 배열 []로 쓴다.';

    return '[출력 형식]\n' +
      '반드시 JSON 객체 하나만 출력한다. 설명이나 마크다운을 붙이지 않는다. 플레이어의 대사는 쓰지 않는다.\n' +
      example + '\n' +
      'emotion은 다음 중 하나: ' + EMOTIONS.join(', ') + '\n\n' +
      '[발언자와 등장 speaker, enter, leave]\n' +
      'speaker: 이번 대사를 하는 캐릭터 id. [무대]에 있는 id 중 하나만 쓴다.\n' +
      'enter: [무대]의 "이번 턴 등장"에 캐릭터가 있을 때만 그 id를 쓰고, 그 캐릭터가 바로 speaker가 된다. 없으면 null. 등장 여부를 스스로 정하지 않는다.\n' +
      'leave: 이번 대사 뒤 퇴장할 난입 캐릭터 id, 없으면 null. 대화 상대는 퇴장하지 않는다.\n\n' +
      '[호감도 변화 affectionDelta]\n' +
      '플레이어의 마지막 말에 대한 상대 캐릭터의 호감도 변화를 정수로 쓴다. 범위는 -3~3이다.\n' +
      '- 대부분의 일상 대화: 0 또는 ±1\n' +
      '- 공감, 칭찬, 배려, 무시, 짜증처럼 감정이 실린 말: ±1 또는 ±2 (±2는 드물게)\n' +
      '- 고백, 사과, 큰 상처, 중요한 약속처럼 큰 사건이 있을 때만 ±3\n' +
      '같은 말이라도 캐릭터의 성격과 관계에 따라 다르게 받아들인다. 플레이어의 말이 없는 첫 대사는 0으로 쓴다.\n\n' +
      '[중요 사건 keyEvent]\n' +
      '이 대사가 플레이어와의 관계에서 전환점이면 true, 아니면 false로 쓴다.\n' +
      '전환점의 예: 고백, 거절, 사과, 오해 해소, 약속 성사, 큰 상처, 관계가 바뀌는 말. 평범한 대화는 false다.\n' +
      choiceRule;
  }

  // 기억 블록: 이 캐릭터가 아는 과거만 담는다 (다른 캐릭터의 기억은 들어가지 않는다)
  // 순서: 핵심 사실 → 지난 주간 요약 → 최근 상세 일별 → 대기 한 줄
  function memoryBlock(id) {
    const m = S.get().memory[id];
    const list = (arr, f) => arr.length ? arr.map(f).join('\n') : '(없음)';
    return [
      '[기억]',
      '아래는 이 캐릭터가 지난 날들에 대해 아는 것이다. 자연스럽게 떠올릴 수 있지만, 여기 없는 일을 지어내지 않는다. 오늘 요약과 최근 대화가 가장 우선이다.',
      '',
      '[핵심 사실]',
      list(m.keyFacts, f => `- ${f}`),
      '',
      '[지난 주간 요약]',
      list(m.weekly, w => `- Day ${w.fromDay}~${w.toDay}: ${w.text}`),
      '',
      '[최근 상세 일별 요약]',
      list(m.detailed, d => `- Day ${d.day}: ${d.text}`),
      '',
      '[대기 중인 일별 한 줄 요약]',
      list(m.waiting, w => `- Day ${w.day}: ${w.line}`)
    ].join('\n');
  }

  // 고정 부분: 공통 지침, 말투 규칙, 대화 상대 프로필, 플레이어 프로필, 기억, 출력 형식
  // 프로필을 넣을 캐릭터: 대화 상대, 등장이 예약된 캐릭터, 무대에 있는 캐릭터 (그 밖은 넣지 않는다)
  function profileIds(partner) {
    const s = S.get();
    const ids = [partner.id];
    if (s.stage.pending) ids.push(s.stage.pending.id);
    Object.keys(s.stage.cast).forEach(id => { if (!ids.includes(id)) ids.push(id); });
    return ids;
  }

  function rosterBlock(partner) {
    const body = profileIds(partner).map(id => {
      const c = G.State.getCharacter(id);
      return `## ${c.name} (id: ${id})\n${G.Persona.profiles[id]}`;
    }).join('\n\n');
    return `[등장인물]\n대화 상대: ${partner.name} (id: ${partner.id}). 플레이어는 이 캐릭터와 대화하고 있다. 아래 캐릭터는 지금 무대에 있거나 곧 들어온다.\n\n${body}`;
  }

  // 플레이어가 이름을 부른 무대 캐릭터 (말에서 먼저 나온 이름 순)
  function namedOnStage(s, partner) {
    const nameOf = id => G.State.getCharacter(id).name;
    const pl = [...s.memory[partner.id].raw].reverse().find(m => m.role === 'player');
    const said = pl && !pl.silent ? pl.text : '';
    return G.Stage.stageIds(s)
      .filter(id => said && said.includes(nameOf(id)))
      .sort((x, y) => said.indexOf(nameOf(x)) - said.indexOf(nameOf(y)));
  }

  // 다음 발언자 예측. 발언 안내와 대화창 이름표가 이 함수 하나를 쓴다.
  //  1) 강제 퇴장 캐릭터  2) 도착 예정 캐릭터  3) 플레이어가 이름을 부른 무대 캐릭터
  //  4) 오늘 가장 오래 말하지 않은 무대 캐릭터 (한 번도 말하지 않았으면 0, 같으면 무대 순서)
  function predictSpeaker(s, partner) {
    const forced = G.Stage.mustLeaveId(s);
    if (forced !== null) return forced;
    const due = G.Stage.dueId(s);
    if (due !== null) return due;
    const named = namedOnStage(s, partner);
    if (named.length) return named[0];
    const lastSpoke = id => {
      const ai = S.dayLog(s, s.day, id).filter(m => m.role === 'ai');
      return ai.length ? ai[ai.length - 1].turn : 0;
    };
    return G.Stage.stageIds(s).slice().sort((x, y) => lastSpoke(x) - lastSpoke(y))[0];
  }

  // 발언 안내 문장. 강제 퇴장이나 도착 예정이 있는 턴과 상대만 있는 턴에는 안내하지 않는다 (null).
  function speakerHint(s, partner) {
    if (G.Stage.mustLeaveId(s) !== null || G.Stage.dueId(s) !== null) return null;
    if (G.Stage.stageIds(s).length < 2) return null;
    const id = predictSpeaker(s, partner);
    const name = G.State.getCharacter(id).name;
    if (namedOnStage(s, partner).length) {
      return `플레이어가 이름을 부른 캐릭터는 ${name}(id: ${id})이다. 이번 발언은 이 캐릭터가 한다.`;
    }
    return `이름이 불리지 않았다. 오늘 가장 오래 말하지 않은 ${name}(id: ${id})이 이번 발언을 하는 것이 자연스럽다.`;
  }

  function buildSystem(partner) {
    const useChoices = !!G.Prefs.get('useChoices');
    return [
      G.Persona.commonGuide,
      '[말투]\n상대 캐릭터는 플레이어에게 항상 반말을 쓴다. 존댓말은 쓰지 않는다. 플레이어의 말투 설정은 선택지의 말투에만 반영한다.',
      '[언어]\n대사는 모두 한국어로 작성한다.',
      rosterBlock(partner),
      '[발언권]\n플레이어가 등장인물의 이름을 부르면 그 캐릭터가 대답한다. 이름을 부르지 않았으면 [발언 안내]에 적힌 캐릭터가 발언한다. 등장인물 모두가 고르게 말할 수 있도록 한 캐릭터만 계속 말하지 않는다.',
      `[플레이어]\n${playerInfo()}`,
      memoryBlock(partner.id),
      ...profileIds(partner).filter(id => id !== partner.id).map(id => memoryBlock(id)),
      outputRule(useChoices)
    ].join('\n\n');
  }

  // 무대: 대화 상대, 현재 등장 중인 난입 캐릭터(체류 턴), 이번 턴 등장 가능 캐릭터
  function stageBlock(partner) {
    const s = S.get();
    const nameOf = id => { const c = G.State.getCharacter(id); return c ? c.name : id; };
    const cast = Object.keys(s.stage.cast);
    const castLine = cast.length
      ? cast.map(id => `${nameOf(id)} (id: ${id}, 체류 ${s.stage.cast[id].stayTurns}턴)`).join(', ')
      : '없음';
    const due = G.Stage.dueId(s);
    const enterLine = due ? `${nameOf(due)} (id: ${due})` : '없음';
    return `[무대]\n상대: ${partner.name} (id: ${partner.id})\n등장 중인 난입 캐릭터: ${castLine}\n이번 턴 등장: ${enterLine}`;
  }

  // 변동 부분: 하루 정보, 턴 정보, 호감도, 최근 원문(최대 8턴), 이번 턴 지시
  function buildDynamic(partner, turnNo) {
    const s = S.get();
    const max = C.day.maxTurns;
    const recent = S.recentTurns(s.memory[partner.id].raw, C.dialogue.recentTurnLimit);
    const lines = recent.length
      ? recent.map(m => S.lineFor(m, partner.name)).join('\n')
      : '(아직 대화 없음)';
    const lastMsg = recent.length ? recent[recent.length - 1] : null;

    const mem = s.memory[partner.id];
    const digestBlock = mem.todayDigest
      ? `[오늘 요약 (앞부분)]\n${mem.todayDigest}\n\n`
      : '';
    const r = S.dayRange(partner.id);
    const notes = [];
    if (s.day === 1) {
      notes.push('오늘은 1일차다. 플레이어와 처음 만나는 사이이므로 일면식이 없는 것처럼 말한다. ' +
        '플레이어 프로필의 자기소개/배경에 이 캐릭터와의 관계가 적혀 있을 때만 그 관계를 따른다.');
    }
    if (!recent.length) notes.push('대화를 먼저 시작한다. 상황에 맞는 첫 말을 건다.');
    else if (lastMsg.role === 'player' && lastMsg.silent) {
      notes.push('플레이어는 이번에 말없이 듣고 있었다. 플레이어에게 억지로 질문하거나 떠넘기지 말고, 대화를 자연스럽게 이어 간다. affectionDelta는 0으로 쓴다.');
    } else {
      notes.push('플레이어의 마지막 말에 바로 반응하는 다음 대사를 하나 만든다. affectionDelta는 그 말에 대한 반응이다.');
    }
    // 난입 캐릭터: 체류 한도(강제 퇴장), 퇴장 준비, 등장 안내
    const forced = G.Stage.mustLeaveId(s);
    const hints = G.Stage.leaveHintIds(s).filter(id => id !== forced);
    const who = id => G.State.getCharacter(id).name;
    const early = Object.keys(s.stage.cast).filter(id => id !== forced && s.stage.cast[id].stayTurns + 1 < G.CONFIG.intruder.minStayTurns);
    if (early.length) notes.push(`${early.map(who).join(', ')}은 아직 자리를 뜨지 않는다. leave는 null로 쓴다.`);
    if (forced) {
      notes.push(`${who(forced)}(id: ${forced})은 체류 한도에 닿아 이번 대사가 마지막이다. speaker와 leave를 이 id로 쓰고, 자리를 뜨는 자연스러운 말로 끝낸다.`);
    } else if (hints.length) {
      notes.push(`${hints.map(who).join(', ')}은 곧 자리를 뜬다. 대화 흐름에 맞는 계기로 자리를 뜰 분위기를 잡고, 준비가 되면 leave에 그 id를 쓴다.`);
    }
    const due = G.Stage.dueId(s);
    if (due && !forced) {
      notes.push(`${who(due)}(id: ${due})은 이번 턴에 자리에 들어온다. enter와 speaker를 이 id로 쓰고, 들어오면서 하는 자연스러운 말로 시작한다.`);
    }
    const hint = speakerHint(s, partner);
    if (hint) notes.push(hint);
    if (turnNo >= max) {
      notes.push('이번 대사는 오늘의 마지막 대사다. 자연스럽게 마무리하는 말로 끝내고, choices는 빈 배열로 쓴다.');
    } else if (turnNo >= C.day.wrapUpFromTurn) {
      notes.push('슬슬 헤어질 분위기를 잡는다. 억지로 끊지 말고 자연스럽게 자리를 정리하는 쪽으로 이끈다.');
    }

    return `[현재 상태]\n하루: ${s.day}일차\n턴: ${turnNo} / ${max}\n호감도: ${s.affection[partner.id]} (오늘 가능한 범위 ${r.lo} ~ ${r.hi})\n\n` +
      stageBlock(partner) + '\n\n' +
      digestBlock +
      `[최근 대화]\n${lines}\n\n` +
      `[지시]\n${notes.join('\n')}\n\n` +
      '위 지시에 따라 JSON 객체 하나를 출력하라.';
  }

  G.Prompt = { buildSystem, buildDynamic, speakerHint, predictSpeaker, EMOTIONS };
})(window.Game);
