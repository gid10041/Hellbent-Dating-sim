/* 시간대 마감. 대화가 끝나면(마지막 턴 또는 대화 마치기) 자동으로 시작한다.
   흐름: phase 'summarizing' 저장 → 요약 → 성공 시 커밋(기억 정리, 시간대 넘김, 대화 상대 잠금 해제) → 홈.
   시간대 순서: 낮 → 밤 → 다음 날 낮 (날짜는 밤이 끝날 때 +1).
   요약이 실패하면 phase 'summaryFailed': 다시 시도 / 요약 없이 넘기기.
   날짜는 요약이 끝난 뒤에만 올린다. 요약 중 새로고침하면 같은 자리에서 이어받는다.
   C단계: 요약은 G.Memory로 요청을 만들고 응답을 검사한 뒤 커밋할 때 기억 계층에 반영한다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const UI = G.UI;
  const $ = UI.$;

  let busy = false;       // 하루 마감 진행 중 (요약 호출 포함)
  let startedAt = 0;      // 정리 시작 시각
  // 요약이 아주 빨리 끝나도 정리 화면이 이 시간만큼은 보이게 한다 (C단계 이후 실제 요약 시간에는 영향 없음)
  let minOverlayMs = 1200;
  let onDoneFn = null;    // 마감 후 호출할 함수 (보통 홈으로 이동)
  let confirmResolve = null;

  // 오늘 대화한 캐릭터들의 요약을 한 번의 호출로 받는다.
  // 형식 오류(parse)와 연결 끊김(TypeError)은 한 번 더 시도한다. 그 밖의 오류는 바로 실패로 본다.
  async function summarizeDay() {
    await G.Compress.idle();   // 진행 중인 턴 중 압축이 끝난 뒤 원문을 읽는다
    const req = G.Memory.buildRequest(S.get());
    if (!req) return { summaries: {} };   // 대화 내용이 없으면 호출하지 않는다
    let err = null;
    for (let i = 0; i < 2; i++) {
      try {
        const text = await G.Api.call(req.system, req.user, C.api.summaryMaxTokens);
        return { summaries: G.Memory.parseSummary(text, req.targets) };
      } catch (e) {
        err = e;
        const retryable = e.kind === 'parse' || e instanceof TypeError;
        if (!retryable || i === 1) break;
        if (e instanceof TypeError) await new Promise(r => setTimeout(r, 800));
      }
    }
    throw err;
  }

  let summarizer = summarizeDay;

  // ----- 확인 창 -----
  function ask(title, body, okText) {
    return new Promise(resolve => {
      confirmResolve = resolve;
      $('confirmTitle').textContent = title;
      $('confirmBody').textContent = body;
      $('btnConfirmOk').textContent = okText;
      $('confirmModal').hidden = false;
    });
  }

  function answer(ok) {
    $('confirmModal').hidden = true;
    const r = confirmResolve;
    confirmResolve = null;
    if (r) r(ok);
  }

  // ----- 정리 오버레이 -----
  function showOverlay(mode, msg) {
    $('dayOverlay').hidden = false;
    $('dayOverlayLoading').hidden = mode !== 'loading';
    $('dayOverlayFail').hidden = mode !== 'fail';
    $('dayOverlayTitle').textContent = mode === 'loading'
      ? '이번 대화를 기억으로 정리하고 있습니다'
      : '기억을 정리하지 못했습니다';
    $('dayOverlayMsg').textContent = msg || '';
  }

  function hideOverlay() {
    $('dayOverlay').hidden = true;
  }

  // ----- 커밋: 기억 정리 + 시간대 넘김 (한 번의 상태 변경으로 처리) -----
  // result.summaries: C단계에서 계층 승급에 쓸 요약 결과. null이면 요약 없이 넘긴다.
  function commit(result) {
    S.update(d => {
      // 요약을 먼저 기억 계층에 반영한다 (날짜가 넘어가기 전 값을 쓴다)
      if (result && result.summaries) G.Memory.applySummaries(d, result.summaries);
      C.characters.forEach(c => {
        const m = d.memory[c.id];
        m.raw = [];
        m.marks = [];
        m.todayDigest = '';
      });
      // 낮 → 밤, 밤 → 다음 날 낮
      const slots = C.slots;
      const next = slots.indexOf(d.slot) + 1;
      if (next < slots.length) {
        d.slot = slots[next];
      } else {
        d.day += 1;
        d.slot = slots[0];
      }
      d.turnsToday = 0;
      d.partnerId = null;
      d.participants = [];
      d.closeRequested = false;
      d.endedBy = null;
      d.visit = null;
      d.talkSpoke = false;
      d.affectionTalkStart = {};
      d.phase = 'playing';
      d.affectionDayStart = {};
      C.characters.forEach(c => { d.affectionDayStart[c.id] = d.affection[c.id]; });
    });
  }

  // 상태는 바로 확정하고(날짜 넘김), 화면은 최소 시간만큼 정리 중 상태를 보여 준 뒤 넘어간다
  function finish(result) {
    commit(result);
    showOverlay('loading');
    const wait = Math.max(0, minOverlayMs - (Date.now() - startedAt));
    setTimeout(() => {
      busy = false;
      hideOverlay();
      UI.toast(`Day ${S.get().day} ${S.get().slot}이 시작되었습니다.`);
      const done = onDoneFn;
      onDoneFn = null;
      if (done) done();
    }, wait);
  }

  function fail(msg) {
    busy = false;
    S.update(d => { d.phase = 'summaryFailed'; });
    showOverlay('fail', msg);
  }

  // 요약 시도 (성공하면 finish, 실패하면 fail)
  function attempt() {
    summarizer().then(
      result => finish(result),
      err => {
        console.error(err);
        fail(err && err.message ? err.message : '알 수 없는 오류가 발생했습니다.');
      }
    );
  }

  // 요약을 시작한다. phase를 먼저 저장해 두어야 새로고침해도 중단 상태를 알 수 있다.
  function start() {
    busy = true;
    startedAt = Date.now();
    S.update(d => { d.phase = 'summarizing'; });
    showOverlay('loading');
    attempt();
  }

  // ----- 외부에서 쓰는 진입점 -----

  // 대화가 끝나면 마감한다 (마지막 턴의 마무리 대사, 또는 대화 마치기 뒤)
  function run(onDone) {
    if (busy) return;
    onDoneFn = onDone || null;
    start();
  }

  // 다시 시도 (실패 오버레이의 버튼)
  function retry() {
    if (busy) return;
    start();
  }

  // 요약 없이 넘기기 (실패 오버레이의 버튼, 확인 후 진행)
  async function skip() {
    if (busy) return;
    const ok = await ask(
      '요약 없이 넘길까요?',
      '이번 대화의 기억이 정리되지 않고 버려집니다. 대화 기록은 그대로 남습니다.',
      '넘기기'
    );
    if (!ok) return;
    busy = true;
    startedAt = Date.now();
    finish(null);
  }

  // 새로고침 등으로 마감이 끝나지 않은 상태를 이어받는다. 날짜는 아직 그대로다.
  function resume(onDone) {
    onDoneFn = onDone || null;
    busy = false;
    showOverlay('fail', '오늘의 기억 정리가 끝나지 않았습니다. 다시 시도하거나 요약 없이 넘길 수 있습니다.');
  }

  // 마감 중인지 (대화 화면의 '대화 마치기' 버튼 상태에 쓴다)
  function isRunning() {
    return busy || S.get().phase !== 'playing';
  }

  // 테스트용: 요약 함수를 바꾼다. 함수는 {summaries} 를 담은 Promise를 돌려주고, 실패하면 reject 한다.
  function setSummarizer(fn) {
    summarizer = fn;
  }

  // 정리 화면 최소 표시 시간 (ms). 테스트에서는 0으로 둔다
  function setMinOverlayMs(ms) {
    minOverlayMs = ms;
  }

  function init() {
    $('btnDayRetry').addEventListener('click', retry);
    $('btnDaySkip').addEventListener('click', skip);
    $('btnConfirmOk').addEventListener('click', () => answer(true));
    $('btnConfirmCancel').addEventListener('click', () => answer(false));
    $('confirmModal').addEventListener('click', e => {
      if (e.target.id === 'confirmModal') answer(false);
    });
  }

  G.Day = { init, run, resume, isRunning, commit, setSummarizer, setMinOverlayMs, confirm: ask };
})(window.Game);
