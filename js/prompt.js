/* 프롬프트 조립. system(고정, 캐시 대상)과 user(변동)를 나눠서 만든다.
   대화 참여자(state.participants)는 대화 시작 때 정해지고 대화 중에는 바뀌지 않는다 (난입 없음).
   기억 블록(핵심 사실, 주간/상세/대기 요약)은 system(고정)에, 오늘 요약은 user(변동)에 넣는다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;

  const EMOTIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'embarrassed', 'thinking'];

  // 종족 글자: 천사 / 악마 / 혼혈 (천사, 인간(크리처)). 없으면 ''.
  function raceText(p) {
    if (!p.race || !C.raceLabels[p.race]) return '';
    if (p.race !== 'half') return C.raceLabels[p.race];
    const kinds = (p.halfKinds || []).map(k => C.halfKindLabels[k]).filter(Boolean);
    return `혼혈${kinds.length ? ` (${kinds.join(', ')})` : ''}`;
  }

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
      raceText(p) ? `종족: ${raceText(p)}` : '',
      p.likes ? `좋아하는 것: ${p.likes}` : '',
      p.dislikes ? `싫어하는 것: ${p.dislikes}` : '',
      p.intro ? `자기소개 / 배경: ${p.intro}` : ''
    ].filter(Boolean).join('\n');
  }

  // 캐릭터별 호감도 수치에 맞는 구간 태도 (upTo 이하인 첫 구간). 없으면 null.
  function attitudeOf(id, v) {
    const tiers = C.attitudes[id] || [];
    return tiers.find(t => v <= t.upTo) || tiers[tiers.length - 1] || null;
  }

  function outputRule(useChoices) {
    const example = useChoices
      ? '{"speaker":"<id>","emotion":"<emotion>","text":"<대사>","choices":[{"text":"<선택지>","type":"good"},{"text":"<선택지>","type":"neutral"},{"text":"<선택지>","type":"bad"}],"affectionDelta":0,"keyEvent":false,"endTalk":false}'
      : '{"speaker":"<id>","emotion":"<emotion>","text":"<대사>","choices":[],"affectionDelta":0,"keyEvent":false,"endTalk":false}';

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
      '[발언자 speaker]\n' +
      'speaker: 이번 대사를 하는 캐릭터 id. [등장인물]에 있는 대화 참여자 중 하나만 쓴다.\n\n' +
      '[대화 종료 endTalk]\n' +
      '캐릭터가 이 대사로 먼저 대화를 끝낼 때만 true, 아니면 false로 쓴다. 끝낼 수 있는 상황은 [현재 상태]의 지시에 따른다. true이면 choices는 빈 배열로 쓴다.\n\n' +
      '[호감도 변화 affectionDelta]\n' +
      '플레이어의 마지막 말에 대한 상대 캐릭터의 호감도 변화를 정수로 쓴다. 범위는 -3~3이다.\n' +
      '- 대부분의 일상 대화: 0\n' +
      '- 호감을 주는 말 (공감, 칭찬, 배려): +1 (드물게 +2)\n' +
      '- 내림은 말의 상처 정도로 정한다. 작은 짜증이나 무시: -1 (실제로 3 깎인다). 상처가 되는 말: -2 (4 깎인다). 심한 상처를 주는 말: -3 (5 깎인다). -1이 가장 흔하고, -3은 정말 상처가 될 때만 쓴다.\n' +
      '- 고백, 사과, 중요한 약속처럼 큰 사건이 있을 때만 +3\n' +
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
      list(m.detailed, d => `- Day ${d.day} ${d.slot}: ${d.text}`),
      '',
      '[대기 중인 일별 한 줄 요약]',
      list(m.waiting, w => `- Day ${w.day} ${w.slot}: ${w.line}`)
    ].join('\n');
  }

  // 프롬프트에 넣을 캐릭터: 대화 상대가 먼저, 그 다음 나머지 참여자
  function memberIds(partner) {
    return [partner.id].concat(S.participantsOf(S.get()).filter(id => id !== partner.id));
  }

  function rosterBlock(partner) {
    const body = memberIds(partner).map(id => {
      const c = G.State.getCharacter(id);
      return `## ${c.name} (id: ${id})\n${G.Persona.profiles[id]}`;
    }).join('\n\n');
    return `[등장인물]\n대화 상대: ${partner.name} (id: ${partner.id}). 플레이어는 이 캐릭터들과 함께 대화하고 있다.\n\n${body}`;
  }

  // 발언자 결정 (19장). 호명 → 대화 상대 유지 → 연속 발언 상한. 결정은 G.Focus가 한다.
  function focusOf(s, partner) {
    return G.Focus.resolve({
      timeline: S.dayTimeline(s, s.day),
      slot: s.slot,
      participants: S.participantsOf(s),
      partnerId: partner.id,
      nameOf: id => G.State.getCharacter(id).name,
      cfg: C.dialogue.focus
    });
  }

  // 다음 발언자 예측. 발언 안내와 대화창 이름표가 이 함수 하나를 쓴다.
  function predictSpeaker(s, partner) {
    return focusOf(s, partner).speakerId;
  }

  // 발언 안내 문장 (19.3). 참여자가 상대 한 명뿐이면 안내하지 않는다 (null).
  function speakerHint(s, partner) {
    if (S.participantsOf(s).length < 2) return null;
    const f = focusOf(s, partner);
    const nm = id => G.State.getCharacter(id).name;
    const sp = nm(f.speakerId), id = f.speakerId;
    if (f.mode === 'named') {
      return `플레이어가 이름을 부른 캐릭터는 ${sp}(id: ${id})이다. 이번 발언은 이 캐릭터가 한다.`;
    }
    if (f.mode === 'forced') {
      return `${nm(f.focusId)}(id: ${f.focusId})이 연속으로 ${f.streak}턴 말했다. 이번에는 ${sp}(id: ${id})이 끼어든다.`;
    }
    if (f.mode === 'soft') {
      const others = S.participantsOf(s).filter(x => x !== f.focusId).map(x => `${nm(x)}(id: ${x})`).join(', ');
      return `${nm(f.focusId)}(id: ${f.focusId})이 연속으로 ${f.streak}턴 말했다. 다른 캐릭터(${others})가 지금 맥락에서 자연스럽게 끼어들 이유가 있으면 그 캐릭터가 말한다. 없으면 ${nm(f.focusId)}이 계속 말한다. 끼어들기를 억지로 만들지 않는다.`;
    }
    return `대화 상대 ${sp}(id: ${id})이 이번 발언을 한다. 플레이어가 이름을 부르지 않았으므로 다른 캐릭터는 이번에 말하지 않는다.`;
  }

  function buildSystem(partner) {
    const useChoices = !!G.Prefs.get('useChoices');
    return [
      G.Persona.commonGuide,
      '[말투]\n상대 캐릭터는 플레이어에게 항상 반말을 쓴다. 존댓말은 쓰지 않는다. 플레이어의 말투 설정은 선택지의 말투에만 반영한다.',
      '[언어]\n대사는 모두 한국어로 작성한다.',
      rosterBlock(partner),
      '[발언권]\n플레이어가 등장인물의 이름을 부르면 그 캐릭터가 대답한다. 이름을 부르지 않았으면 대화 상대가 대답한다. 대화 상대가 여러 번 연속으로 말하면 다른 캐릭터가 맥락에 맞을 때 끼어든다. [발언 안내]에 적힌 캐릭터를 따른다.',
      `[플레이어]\n${playerInfo()}`,
      ...memberIds(partner).map(id => memoryBlock(id)),
      outputRule(useChoices)
    ].join('\n\n');
  }

  // 무대: 대화 상대와 함께 있는 참여자 목록
  function stageBlock(partner) {
    const s = S.get();
    const members = memberIds(partner).map(id => {
      const c = G.State.getCharacter(id);
      return `${c.name} (id: ${id})`;
    });
    return `[무대]\n상대: ${partner.name} (id: ${partner.id})\n대화 참여자: ${members.join(', ')}`;
  }

  // 변동 부분: 하루 정보, 턴 정보, 호감도, 최근 원문(최대 8턴), 이번 턴 지시
  // closing: 이번 대사가 대화의 마무리 대사인지 (최대 턴이거나 플레이어가 대화 마치기를 눌렀을 때)
  function buildDynamic(partner, turnNo, closing) {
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
    const r = S.talkRange(partner.id);
    const attitude = attitudeOf(partner.id, s.affection[partner.id]);
    const notes = [];
    if (s.day === 1) {
      notes.push('오늘은 1일차다. 플레이어와 처음 만나는 사이이므로 일면식이 없는 것처럼 말한다. ' +
        '플레이어 프로필의 자기소개/배경에 이 캐릭터와의 관계가 적혀 있을 때만 그 관계를 따른다.');
    }
    if (!recent.length) notes.push('대화를 먼저 시작한다. 상황에 맞는 첫 말을 건다.');
    else if (closing && lastMsg.role === 'ai') {
      notes.push('플레이어가 이 대화를 마치려 한다. 자연스럽게 작별하는 말로 끝낸다.');
    } else if (lastMsg.role === 'player' && lastMsg.silent) {
      notes.push('플레이어는 이번에 말없이 듣고 있었다. 플레이어에게 억지로 질문하거나 떠넘기지 말고, 대화를 자연스럽게 이어 간다. affectionDelta는 0으로 쓴다.');
    } else {
      notes.push('플레이어의 마지막 말에 바로 반응하는 다음 대사를 하나 만든다. affectionDelta는 그 말에 대한 반응이다.');
    }
    const hint = speakerHint(s, partner);
    if (hint) notes.push(hint);
    const canEndHere = G.Stage.canEndTalkNow(s, partner.id);
    const canEverEnd = C.talkEnd.allowedUpTo[partner.id] !== undefined;
    if (!closing && canEndHere) {
      notes.push(`${partner.name}(id: ${partner.id})은 지금 태도상 먼저 대화를 끝낼 수 있다. 그럴 필요가 있다고 판단하면 이 대사에서 endTalk를 true로 쓰고 작별하는 말로 끝낸다. 그렇지 않으면 false로 쓴다.`);
    } else if (!closing && canEverEnd) {
      notes.push('endTalk는 false로 쓴다.');
    }
    if (closing) {
      notes.push('이번 대사는 이 대화의 마지막 대사다. 자연스럽게 마무리하는 말로 끝내고, choices는 빈 배열로 쓴다.');
    } else if (turnNo >= C.day.wrapUpFromTurn) {
      notes.push('슬슬 헤어질 분위기를 잡는다. 억지로 끊지 말고 자연스럽게 자리를 정리하는 쪽으로 이끈다.');
    }

    return `[현재 상태]\n하루: ${s.day}일차 ${s.slot}\n턴: ${turnNo} / ${max}\n호감도: ${s.affection[partner.id]} (이번 대화에서 가능한 범위 ${r.lo} ~ ${r.hi})\n\n` +
      (attitude ? `[호감도 태도]\n${attitude.text}\n\n` : '') +
      stageBlock(partner) + '\n\n' +
      digestBlock +
      `[최근 대화]\n${lines}\n\n` +
      `[지시]\n${notes.join('\n')}\n\n` +
      '위 지시에 따라 JSON 객체 하나를 출력하라.';
  }

  G.Prompt = { buildSystem, buildDynamic, speakerHint, predictSpeaker, EMOTIONS };
})(window.Game);
