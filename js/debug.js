/* [임시 디버그] 테스트용 호감도 조작 커맨드. 테스트가 끝나면 이 파일을 지운다.
   지울 때 함께 지울 곳: index.html의 [임시 디버그] 줄, js/chat.js의 [임시 디버그] 줄, tests/test_r_debug.js.
   사용법 (대화 입력 창에 입력하면 AI에게 가지 않고 바로 적용된다):
     /호감 레이시 70   /호감 b 70   /호감 Lacie 70
   대화 중이면 이번 대화의 호감도 변화 한도 기준값도 함께 맞춘다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;

  // 캐릭터 이름(한국어·영어)이나 id로 찾는다
  function resolveId(key) {
    const k = key.trim();
    const lower = k.toLowerCase();
    const ch = C.characters.find(c =>
      c.id === lower || c.name === k || c.nameEn.toLowerCase() === lower);
    return ch ? ch.id : null;
  }

  // 입력이 호감 커맨드이면 처리하고 true를 돌려준다. 아니면 false (그대로 대사로 보낸다).
  function handle(text) {
    const t = String(text || '').trim();
    if (!t.startsWith('/호감')) return false;

    const m = /^\/호감\s+(\S+)\s+(-?\d+)$/.exec(t);
    const id = m ? resolveId(m[1]) : null;
    if (!id) {
      G.UI.toast('사용법: /호감 레이시 70 (값은 0~100)');
      return true;
    }
    const value = S.clamp(Number(m[2]));
    S.update(d => {
      d.affection[id] = value;
      if (d.affectionTalkStart && d.affectionTalkStart[id] != null) d.affectionTalkStart[id] = value;
    });
    const ch = S.getCharacter(id);
    G.UI.toast(`${ch.name} 호감도 ${value}`);
    return true;
  }

  G.Debug = { handle, resolveId };
})(window.Game);
