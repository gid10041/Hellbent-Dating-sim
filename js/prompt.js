/* 프롬프트 조립. system(고정, 캐시 대상)과 user(변동)를 나눠서 만든다.
   기억 블록(핵심 사실, 주간/상세/대기 요약)은 3단계 memory.js 연결 시 여기에 추가한다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;

  const EMOTIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'embarrassed', 'thinking'];

  // 플레이어 프로필 요약 (선택지 성격·말투 반영을 위해 system에 포함)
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
      ? '{"emotion":"<emotion>","text":"<대사>","choices":[{"text":"<선택지>","type":"good"},{"text":"<선택지>","type":"neutral"},{"text":"<선택지>","type":"bad"}],"affectionDelta":0,"keyEvent":false}'
      : '{"emotion":"<emotion>","text":"<대사>","choices":[],"affectionDelta":0,"keyEvent":false}';

    const choiceRule = useChoices
      ? '선택지는 플레이어가 다음에 할 수 있는 말이다. 정확히 3개를 쓰고 순서는 good, neutral, bad로 한다.\n' +
        '- good: 상대 캐릭터가 좋아할 말 1개\n' +
        '- neutral: 애매한 말 1개\n' +
        '- bad: 상대 캐릭터가 안 좋아할 말 1개\n' +
        '선택지는 [플레이어] 항목의 성격과 말투를 반영해서 쓴다.'
      : '이번에는 선택지를 쓰지 않는다. choices는 항상 빈 배열 []로 쓴다.';

    return '[출력 형식]\n' +
      '반드시 JSON 객체 하나만 출력한다. 설명이나 마크다운을 붙이지 않는다. 플레이어의 대사는 쓰지 않는다.\n' +
      example + '\n' +
      'emotion은 다음 중 하나: ' + EMOTIONS.join(', ') + '\n' +
      'affectionDelta와 keyEvent는 이번 단계에서 쓰지 않으므로 항상 0과 false로 쓴다.\n' +
      choiceRule;
  }

  // 고정 부분: 공통 지침, 대화 상대 프로필, 플레이어 프로필, 출력 형식
  function buildSystem(partner) {
    const useChoices = !!G.Prefs.get('useChoices');
    return [
      G.Persona.commonGuide,
      '[언어]\n대사는 모두 한국어로 작성한다.',
      `[대화 상대]\n## ${partner.name} (id: ${partner.id})\n${G.Persona.profiles[partner.id]}`,
      `[플레이어]\n${playerInfo()}`,
      outputRule(useChoices)
    ].join('\n\n');
  }

  // 변동 부분: 턴 정보, 호감도, 최근 원문, 이번 턴 지시
  function buildDynamic(partner, turnNo) {
    const s = S.get();
    const max = C.day.maxTurns;
    const recent = s.memory[partner.id].recent.slice(-C.dialogue.recentTurnLimit);
    const lines = recent.length
      ? recent.map(m => m.role === 'player'
          ? `플레이어: ${m.text}`
          : `${partner.name}(${m.emotion}): ${m.text}`).join('\n')
      : '(아직 대화 없음)';

    const notes = [];
    if (!recent.length) notes.push('대화를 먼저 시작한다. 상황에 맞는 첫 말을 건다.');
    else notes.push('플레이어의 마지막 말에 바로 반응하는 다음 대사를 하나 만든다.');
    if (turnNo >= max) {
      notes.push('이번 대사는 오늘의 마지막 대사다. 자연스럽게 마무리하는 말로 끝내고, choices는 빈 배열로 쓴다.');
    } else if (turnNo >= C.day.wrapUpFromTurn) {
      notes.push('슬슬 헤어질 분위기를 잡는다. 억지로 끊지 말고 자연스럽게 자리를 정리하는 쪽으로 이끈다.');
    }

    return `[현재 상태]\n턴: ${turnNo} / ${max}\n호감도: ${s.affection[partner.id]} / ${C.affection.max}\n\n` +
      `[최근 대화]\n${lines}\n\n` +
      `[지시]\n${notes.join('\n')}\n\n` +
      '위 지시에 따라 JSON 객체 하나를 출력하라.';
  }

  G.Prompt = { buildSystem, buildDynamic, EMOTIONS };
})(window.Game);
