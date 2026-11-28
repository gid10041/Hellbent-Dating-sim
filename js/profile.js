/* 플레이어 프로필 입력 화면. 신규 작성과 수정에 같이 쓴다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;
  const UI = G.UI;
  const $ = UI.$;

  let mode = 'new';          // 'new' | 'edit'
  let callbacks = {};        // { onDone, onCancel }
  let getTraits = () => [];
  let getSpeech = () => [];

  const fld = name => $('profileForm').querySelector(`[name="${name}"]`);

  function validate(p) {
    if (!p.name) return '이름을 입력해 주세요.';
    if (p.name.length > 20) return '이름은 20자 이하로 입력해 주세요.';
    if (!p.callName) return '캐릭터가 부를 호칭을 입력해 주세요.';
    if (p.callName.length > 20) return '호칭은 20자 이하로 입력해 주세요.';
    if (!p.speech) return '말투를 선택해 주세요.';
    if (p.age !== null && (!Number.isInteger(p.age) || p.age < 1 || p.age > 120)) {
      return '나이는 1~120 사이로 입력해 주세요.';
    }
    return '';
  }

  function readForm() {
    const ageRaw = fld('age').value.trim();
    return {
      name: fld('name').value.trim(),
      callName: fld('callName').value.trim(),
      age: ageRaw ? Number(ageRaw) : null,
      traits: getTraits(),
      speech: getSpeech()[0] || '',
      likes: fld('likes').value.trim(),
      dislikes: fld('dislikes').value.trim(),
      intro: fld('intro').value.trim()
    };
  }

  function fillForm(p) {
    fld('name').value = p.name || '';
    fld('callName').value = p.callName || '';
    fld('age').value = p.age ?? '';
    fld('likes').value = p.likes || '';
    fld('dislikes').value = p.dislikes || '';
    fld('intro').value = p.intro || '';
    getTraits = UI.chips($('traitChips'), C.profileOptions.traits, {
      multi: true,
      value: p.traits || []
    });
    getSpeech = UI.chips($('speechChips'), C.profileOptions.speech, {
      value: p.speech ? [p.speech] : []
    });
  }

  // mode: 'new' | 'edit'
  // opts: { onDone(), onCancel() }
  function open(m, opts = {}) {
    mode = m;
    callbacks = opts;
    const existing = m === 'edit' ? S.get().profile : null;
    fillForm(existing || {});
    $('profileError').hidden = true;
    $('profileTitle').textContent = m === 'new' ? '플레이어 프로필' : '프로필 수정';
    $('btnProfileSave').textContent = m === 'new' ? '저장하고 시작' : '저장';
    UI.showScreen('profile');
  }

  function onSubmit(e) {
    e.preventDefault();
    const profile = readForm();
    const err = validate(profile);
    if (err) {
      const box = $('profileError');
      box.textContent = err;
      box.hidden = false;
      return;
    }

    if (mode === 'new') {
      // 신규: 새 상태를 만들고 프로필을 넣은 뒤에야 저장 (취소 시 기존 세이브 보존)
      const fresh = S.createState();
      fresh.profile = profile;
      S.set(fresh);
    } else {
      S.update(d => { d.profile = profile; });
    }
    if (callbacks.onDone) callbacks.onDone();
  }

  function init() {
    $('profileForm').addEventListener('submit', onSubmit);
    $('btnProfileBack').addEventListener('click', () => {
      if (callbacks.onCancel) callbacks.onCancel();
    });
  }

  G.Profile = { init, open };
})(window.Game);
