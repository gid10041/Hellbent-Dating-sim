/* 앱 진입점. 타이틀 / 홈 화면을 연결하고 흐름을 제어한다. */
(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const St = G.Storage;
  const UI = G.UI;
  const $ = UI.$;

  let pendingSave = null; // 부팅 시 읽어 둔 세이브 (이어하기 전까지 상태에 올리지 않음)

  // ----- 타이틀 -----
  function renderTitle() {
    const has = !!pendingSave;
    $('btnContinue').hidden = !has;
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

  function continueGame() {
    if (!pendingSave) return;
    S.set(pendingSave);
    goHome();
  }

  function importSave(file) {
    St.importFile(file)
      .then(() => {
        UI.toast('세이브를 불러왔습니다.');
        goHome();
      })
      .catch(err => UI.toast(err.message, 3000));
  }

  // ----- 홈 -----
  function renderHome() {
    const s = S.get();
    $('homeDay').textContent = `Day ${s.day}`;
    $('homeSub').textContent =
      `${s.profile ? s.profile.name + '님' : ''} · 오늘 턴 ${s.turnsToday} / ${C.day.maxTurns}`;

    const list = $('affectionList');
    list.innerHTML = '';
    C.characters.forEach(ch => {
      const v = s.affection[ch.id];
      const row = document.createElement('div');
      row.className = 'affection-row';
      row.innerHTML = `
        <span class="dot" style="background:${ch.color}"></span>
        <div class="aff-info">
          <div class="aff-name"></div>
          <div class="bar"><i style="width:${v}%;background:${ch.color}"></i></div>
        </div>
        <span class="aff-value">${v}</span>`;
      row.querySelector('.aff-name').textContent = `${ch.name} (${ch.nameEn})`;
      list.appendChild(row);
    });
  }

  function goHome() {
    renderHome();
    UI.showScreen('home');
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

    $('btnHomeTitle').addEventListener('click', goTitle);
    $('btnHomeProfile').addEventListener('click', () => {
      G.Profile.open('edit', { onDone: goHome, onCancel: goHome });
    });
    $('btnExport').addEventListener('click', () => St.exportFile());
    // $('btnDayStart') 는 3단계(하루 흐름)에서 연결
  }

  document.addEventListener('DOMContentLoaded', () => {
    UI.initTheme();
    G.Profile.init();
    bind();
    goTitle();
  });
})(window.Game);
