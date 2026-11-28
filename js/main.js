/* 앱 진입점. 타이틀 / 홈 화면을 연결하고 흐름을 제어한다. */
(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const St = G.Storage;
  const UI = G.UI;
  const P = G.Prefs;
  const $ = UI.$;

  let pendingSave = null; // 부팅 시 읽어 둔 세이브 (이어하기 전까지 상태에 올리지 않음)
  const sdTimers = {};    // 캐릭터별 SD 클릭 복귀 타이머

  function sdSrc(id, emotion) {
    const file = C.images.sdFile.replace('{id}', id).replace('{emotion}', emotion);
    return `${C.images.sdDir}/${file}`;
  }

  // 호감도에 따른 SD 기본 표정
  function moodOf(v) {
    if (v <= C.mood.angryMax) return 'angry';
    if (v >= C.mood.happyMin) return 'happy';
    return 'neutral';
  }

  // ----- 타이틀 -----
  function renderTitle() {
    $('btnContinue').hidden = !pendingSave;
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

  // ----- 홈: SD 가로 일렬 + 옆 세로 호감도 -----
  function renderLineup() {
    const s = S.get();
    const wrap = $('sdLineup');
    wrap.innerHTML = '';

    const row = document.createElement('div');
    row.className = 'sd-row';

    C.characters.forEach(ch => {
      const v = s.affection[ch.id];
      const base = moodOf(v);   // 이 캐릭터의 기본 표정

      const card = document.createElement('div');
      card.className = 'sd-card';

      const stage = document.createElement('div');
      stage.className = 'sd-stage';

      // 그림 옆 세로 게이지 열 (숫자 + 바)
      const col = document.createElement('div');
      col.className = 'aff-col';
      const num = document.createElement('span');
      num.className = 'aff-num';
      num.textContent = v;
      const gauge = document.createElement('div');
      gauge.className = 'aff-gauge';
      gauge.innerHTML = `<div class="aff-fill" style="height:${v}%;background:${ch.color}"></div>`;
      col.append(num, gauge);

      // SD 그림 (기본 표정, 클릭 시 click 이미지로 잠깐 전환)
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sd-btn';
      btn.setAttribute('aria-label', ch.name);

      const img = document.createElement('img');
      img.alt = ch.name;
      img.src = sdSrc(ch.id, base);
      img.onerror = () => { img.style.visibility = 'hidden'; btn.classList.add('missing'); };
      btn.appendChild(img);

      stage.append(col, btn);

      const name = document.createElement('div');
      name.className = 'sd-name';
      name.textContent = ch.name;

      card.append(stage, name);
      row.appendChild(card);

      btn.addEventListener('click', () => {
        img.src = sdSrc(ch.id, 'click');
        clearTimeout(sdTimers[ch.id]);
        sdTimers[ch.id] = setTimeout(() => {
          img.src = sdSrc(ch.id, base);
        }, C.images.sdClickMs);
      });
    });

    wrap.appendChild(row);
  }

  function renderHome() {
    const s = S.get();
    $('homeDay').textContent = `Day ${s.day}`;
    $('homeSub').textContent =
      `${s.profile ? s.profile.name + '님' : ''} · 오늘 턴 ${s.turnsToday} / ${C.day.maxTurns}`;
    renderLineup();
  }

  function goHome() {
    renderHome();
    UI.showScreen('home');
  }

  // ----- 대화 상대 고르기 (2단계 임시 진입점: 3단계에서 하루 흐름으로 바뀜) -----
  function openPartner() {
    const list = $('partnerList');
    list.innerHTML = '';
    C.characters.forEach(ch => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn partner-btn';
      b.textContent = ch.name;
      b.style.setProperty('--c', ch.color);
      b.addEventListener('click', () => {
        closePartner();
        G.Chat.start(ch.id, { onExit: goHome, onNextDay: goHome });
      });
      list.appendChild(b);
    });
    $('partnerModal').hidden = false;
  }

  function closePartner() {
    $('partnerModal').hidden = true;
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

  function openSettings() {
    renderSettings();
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

    $('btnHomeTitle').addEventListener('click', goTitle);
    $('btnHomeProfile').addEventListener('click', () => {
      G.Profile.open('edit', { onDone: goHome, onCancel: goHome });
    });

    $('btnSettings').addEventListener('click', openSettings);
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
    $('btnDayStart').addEventListener('click', openPartner);
    $('btnPartnerClose').addEventListener('click', closePartner);
    $('partnerModal').addEventListener('click', e => {
      if (e.target.id === 'partnerModal') closePartner();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.title = C.title;
    $('gameTitle').textContent = C.title;
    UI.initTheme();
    G.Profile.init();
    G.ApiSettings.init();
    G.Chat.init();
    bind();
    goTitle();
  });
})(window.Game);
