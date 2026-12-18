/* 로컬 저장(localStorage), 자동 저장, 세이브 파일 내보내기/불러오기 */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;

  function save() {
    try {
      localStorage.setItem(C.saveKey, JSON.stringify(S.get()));
      return true;
    } catch (e) {
      console.error('저장 실패', e);
      return false;
    }
  }

  // 저장된 세이브를 읽는다. 없거나 구조가 맞지 않으면 null
  function load() {
    try {
      const raw = localStorage.getItem(C.saveKey);
      if (!raw) return null;
      const data = S.normalize(JSON.parse(raw));
      return S.isValid(data) ? data : null;
    } catch (e) {
      console.error('불러오기 실패', e);
      return null;
    }
  }

  function clear() {
    localStorage.removeItem(C.saveKey);
  }

  // 현재 상태를 JSON 파일로 내려받기
  function exportFile() {
    const s = S.get();
    const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' });
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const name = `미연시_세이브_Day${s.day}_${stamp}.json`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // JSON 세이브 파일을 읽어 현재 상태로 교체
  function importFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        let data;
        try {
          data = JSON.parse(reader.result);
        } catch (e) {
          return reject(new Error('파일을 읽을 수 없습니다.'));
        }
        S.normalize(data);
        if (!S.isValid(data)) {
          return reject(new Error('올바른 세이브 파일이 아닙니다.'));
        }
        S.set(data);
        resolve(data);
      };
      reader.onerror = () => reject(new Error('파일을 읽을 수 없습니다.'));
      reader.readAsText(file);
    });
  }

  // ----- 수동 세이브 칸 (C.slotCount 칸). 자동저장과 따로 보관한다. -----
  function slotKey(i) { return `${C.slotKeyPrefix}${i}`; }

  // 칸을 읽는다. 비어 있거나 구조가 맞지 않으면 null
  function readSlot(i) {
    try {
      const raw = localStorage.getItem(slotKey(i));
      if (!raw) return null;
      const rec = JSON.parse(raw);
      if (rec && rec.state) S.normalize(rec.state);
      return rec && S.isValid(rec.state) ? rec : null;
    } catch (e) {
      return null;
    }
  }

  // 상태를 칸에 쓴다 (덮어쓰기 확인은 호출하는 쪽에서 한다)
  function writeSlot(i, state) {
    try {
      localStorage.setItem(slotKey(i), JSON.stringify({ savedAt: Date.now(), state }));
      return true;
    } catch (e) {
      console.error('저장 실패', e);
      return false;
    }
  }

  // 저장된 칸이 하나라도 있는지 (타이틀의 이어하기 표시에 쓴다)
  function anySlot() {
    for (let i = 1; i <= C.slotCount; i++) {
      if (readSlot(i)) return true;
    }
    return false;
  }

  // 상태가 바뀔 때마다 자동 저장
  S.subscribe(() => save());

  G.Storage = { save, load, clear, exportFile, importFile, readSlot, writeSlot, anySlot };
})(window.Game);
