/* 수동 세이브 칸 화면 (저장과 불러오기). 타이틀, 홈, 대화 화면에서 같이 쓴다. */
(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const St = G.Storage;
  const UI = G.UI;
  const $ = UI.$;
  let opts = {};   // { mode: 'save' | 'load', allowAuto, fromChat, onLoaded }

  function open(o) {
    opts = o || {};
    $('slotTitle').textContent = opts.mode === 'save' ? '어느 칸에 저장할까요?' : '어떤 세이브를 불러올까요?';
    $('slotClose').onclick = close;
    render();
    $('slotModal').hidden = false;
  }

  function close() {
    $('slotModal').hidden = true;
  }

  // 칸 설명 한 줄: Day와 시간대, 턴, 대화 상대
  function infoOf(st) {
    const parts = [`Day ${st.day} ${st.slot || ''}`.trim()];
    if (st.partnerId) {
      const ch = G.State.getCharacter(st.partnerId);
      parts.push(`턴 ${st.turnsToday}/${C.day.maxTurns}`);
      if (ch) parts.push(ch.name);
    }
    return parts.join(' · ');
  }

  function fmt(ts) {
    return new Date(ts).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function makeRow(title, detail, label, onClick) {
    const row = document.createElement('div');
    row.className = 'slot-row';
    const info = document.createElement('div');
    const t = document.createElement('div');
    t.className = 'slot-title';
    t.textContent = title;
    const d = document.createElement('div');
    d.className = 'slot-detail';
    d.textContent = detail;
    info.append(t, d);
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.textContent = label;
    btn.disabled = !onClick;
    if (onClick) btn.addEventListener('click', onClick);
    row.append(info, btn);
    return row;
  }

  function render() {
    const box = $('slotList');
    box.innerHTML = '';
    if (opts.mode === 'load' && opts.allowAuto) {
      const auto = St.load();
      if (auto) box.appendChild(makeRow('자동저장', `${infoOf(auto)} · 최근 진행`, '불러오기', () => pickLoad(auto)));
    }
    for (let i = 1; i <= C.slotCount; i++) {
      const rec = St.readSlot(i);
      const detail = rec ? `${infoOf(rec.state)} · ${fmt(rec.savedAt)}` : '비어 있음';
      if (opts.mode === 'save') {
        box.appendChild(makeRow(`${i}번 칸`, detail, '저장', () => doSave(i, rec)));
      } else {
        box.appendChild(makeRow(`${i}번 칸`, detail, '불러오기', rec ? () => pickLoad(rec.state) : null));
      }
    }
  }

  function doSave(i, rec) {
    if (rec && !confirm(`${i}번 칸에 있는 세이브를 덮어쓸까요?`)) return;
    if (!St.writeSlot(i, S.get())) {
      UI.toast('저장에 실패했습니다.', 3000);
      return;
    }
    UI.toast(`${i}번 칸에 저장했습니다.`);
    render();
  }

  // 불러오기. 대화 중에는 현재 진행이 버려지므로 확인을 받는다. 응답 대기 중에는 막는다.
  function pickLoad(st) {
    if (G.Day.isRunning()) {
      UI.toast('하루 마감이 끝난 뒤에 불러올 수 있습니다.', 3000);
      return;
    }
    if (opts.fromChat) {
      if (G.Chat.isBusy()) {
        UI.toast('응답을 기다리는 중에는 불러올 수 없습니다.', 3000);
        return;
      }
      if (!confirm('지금 진행은 저장되지 않습니다. 이 세이브를 불러올까요?')) return;
    }
    S.set(st);
    close();
    UI.toast('세이브를 불러왔습니다.');
    if (opts.onLoaded) opts.onLoaded();
  }

  G.Slots = { open, close };
})(window.Game);
