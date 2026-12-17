/* 앱 진입점. 타이틀 / 홈 화면을 연결하고 흐름을 제어한다. */
(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const St = G.Storage;
  const UI = G.UI;
  const P = G.Prefs;
  const $ = UI.$;

  let pendingSave = null; // 부팅 시 읽어 둔 세이브 (이어하기 전까지 상태에 올리지 않음)

  // ----- 타이틀 -----
  function renderTitle() {
    $('btnContinue').hidden = !(pendingSave || St.anySlot());
    $('btnTheme').textContent = UI.isDark() ? '라이트 모드' : '다크 모드';
  }

  function goTitle() {
    pendingSave = St.load();
    renderTitle();
    UI.showScreen('title');
  }

  function startNew() {
    if (pendingSave && !confirm('기존 세이브가 삭제됩니다. 새로 시작할까요?\n(필요하면 먼저 세이브를 내보내 두세요.)')) {
      return;
    }
    // 아직 상태를 덮어쓰지 않는다. 프로필 저장 시점에 교체된다.
    G.Profile.open('new', {
      onDone: goHome,
      onCancel: goTitle
    });
  }

  // 타이틀의 이어하기: 자동저장과 수동 칸 목록에서 고른다
  function continueGame() {
    G.Slots.open({ mode: 'load', allowAuto: true, onLoaded: goHome });
  }

  function importSave(file) {
    St.importFile(file)
      .then(() => {
        UI.toast('세이브를 불러왔습니다.');
        goHome();
      })
      .catch(err => UI.toast(err.message, 3000));
  }

  // ----- 홈: 지도 -----
  function renderHome() {
    const s = S.get();
    $('homeDay').textContent = `Day ${s.day} · ${s.slot} ${s.slot === '낮' ? '☀' : '☾'}`;
    $('homeSub').textContent =
      `${s.profile ? s.profile.name + '님' : ''} · 이번 대화 턴 ${s.turnsToday} / ${C.day.maxTurns}`;
    G.WorldMap.render();
  }

  function goHome() {
    G.Place.leave();
    renderHome();
    UI.showScreen('home');
    // 하루 마감이 끝나지 않은 채 멈췄다면(새로고침 등) 홈에서 이어받는다
    if (S.get().phase !== 'playing') { G.Day.resume(goHome); return; }
    // 끝내지 않은 대화가 있으면 이어하기 창을 띄운다
    if (S.get().partnerId) { showResume(); return; }
    // 장소를 정했는데 대화를 시작하지 않은 채 멈췄다면 장소 화면으로 돌아간다
    if (S.get().visit) G.Place.enter();
  }

  // 한국어 받침에 따라 '와/과'
  function waWith(name) {
    const code = name.charCodeAt(name.length - 1);
    return ((code - 0xac00) % 28) !== 0 ? '과' : '와';
  }

  // 참여자 전원의 이름을 쓴다 (예: 아직 미윤, 레이시, 듀크와 끝내지 않은 대화가 있습니다.)
  function showResume() {
    const s = S.get();
    const names = G.State.participantsOf(s)
      .map(id => C.characters.find(c => c.id === id))
      .filter(Boolean)
      .map(c => c.name);
    if (!names.length) return;
    const last = names[names.length - 1];
    $('resumeText').textContent = `아직 ${names.join(', ')}${waWith(last)} 끝내지 않은 대화가 있습니다.`;
    $('resumeModal').hidden = false;
  }

  function hideResume() {
    $('resumeModal').hidden = true;
  }

  // 여기로 가기: 출현 판정 → 이번 시간대의 방문 기록 저장 → 장소 화면 (대화하기 / 시간 보내기 / 행동은 장소 화면에서)
  function goPlace(placeId) {
    const res = G.WorldMap.choose(placeId, S.get());
    if (!res.ok) { UI.toast(res.reason, 2600); return; }
    S.update(d => { d.visit = res.visit; });
    G.Place.enter();
  }

  // 대화 없이 이번 시간대를 넘긴다 (요약 없음). 장소 화면의 '시간 보내기'에서 부른다.
  function skipSlot() {
    G.Place.leave();
    G.Day.commit(null);
    UI.toast(`Day ${S.get().day} ${S.get().slot}이 시작되었습니다.`);
    goHome();
  }

  // 장소 화면의 '대화하기': 방문한 출현 인원과 대화를 시작한다. 시작한 뒤로는 행동을 할 수 없다.
  function talkFromPlace() {
    const ids = G.WorldMap.talkersOf(S.get().visit);
    if (!ids.length) return;
    S.update(d => { d.visit.talkStarted = true; });
    startTalk(ids[0], ids.slice(1));
  }

  function startTalk(id, others) {
    G.Chat.start(id, { participants: others, onNextDay: goHome, onSettings: openSettings });
  }

  function resumeTalk() {
    const s = S.get();
    if (!s.partnerId) return;
    hideResume();
    startTalk(s.partnerId, s.participants.filter(x => x !== s.partnerId));
  }

  // ----- 설정 창 (홈) -----
  function syncSwitch(el, on) {
    el.setAttribute('aria-checked', String(on));
    el.classList.toggle('on', on);
  }

  function renderSettings() {
    syncSwitch($('btnDarkSwitch'), UI.isDark());
    syncSwitch($('btnChoiceSwitch'), P.get('useChoices'));
  }

  // opts.fromHome: 홈에서 열었을 때만 '타이틀 화면으로' 버튼을 보인다 (대화 중에는 숨긴다)
  function openSettings(opts) {
    renderSettings();
    $('btnSettingsTitle').hidden = !(opts && opts.fromHome);
    $('settingsModal').hidden = false;
  }

  function closeSettings() {
    $('settingsModal').hidden = true;
  }

  // 설정 창을 닫고 API 설정 모달을 연다
  function openApiSettings() {
    closeSettings();
    G.ApiSettings.open();
  }

  // ----- 바인딩 -----
  function bind() {
    $('btnNew').addEventListener('click', startNew);
    $('btnContinue').addEventListener('click', continueGame);
    $('importFile').addEventListener('change', e => {
      const file = e.target.files[0];
      if (file) importSave(file);
      e.target.value = '';
    });
    $('btnTheme').addEventListener('click', () => {
      UI.setDark(!UI.isDark());
      renderTitle();
    });

    $('btnHomeLog').addEventListener('click', () => G.Log.open());
    $('btnHomeSave').addEventListener('click', () => G.Slots.open({ mode: 'save' }));
    $('btnHomeLoad').addEventListener('click', () => G.Slots.open({ mode: 'load', onLoaded: goHome }));
    $('btnHomeProfile').addEventListener('click', () => {
      G.Profile.open('edit', { onDone: goHome, onCancel: goHome });
    });

    $('btnSettings').addEventListener('click', () => openSettings({ fromHome: true }));
    $('btnSettingsTitle').addEventListener('click', () => { closeSettings(); goTitle(); });
    $('btnResumeGo').addEventListener('click', resumeTalk);
    $('btnSettingsClose').addEventListener('click', closeSettings);
    $('settingsModal').addEventListener('click', e => {
      if (e.target.id === 'settingsModal') closeSettings();
    });
    $('btnDarkSwitch').addEventListener('click', () => {
      UI.setDark(!UI.isDark());
      renderSettings();
      renderTitle();
    });
    $('btnChoiceSwitch').addEventListener('click', () => {
      P.set('useChoices', !P.get('useChoices'));
      renderSettings();
    });
    $('btnOpenApi').addEventListener('click', openApiSettings);
    $('btnExport').addEventListener('click', () => St.exportFile());
    G.WorldMap.bind(goPlace);
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.title = C.title;
    $('gameTitle').textContent = C.title;
    UI.initTheme();
    G.Profile.init();
    G.ApiSettings.init();
    G.Chat.init();
    G.Day.init();
    G.Log.init();
    G.Place.init({
      onTalk: talkFromPlace,
      onSkip: skipSlot,
      onLog: () => G.Log.open(),
      onSave: () => G.Slots.open({ mode: 'save' }),
      onLoad: () => G.Slots.open({ mode: 'load', onLoaded: goHome }),
      onProfile: () => G.Profile.open('edit', { onDone: goHome, onCancel: goHome }),
      onSettings: () => openSettings({ fromHome: true })
    });
    bind();
    goTitle();
  });
  G.Main = { goHome, goTitle };
})(window.Game);
