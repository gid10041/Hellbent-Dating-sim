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
  let getRaceLabel = () => [];   // 종족 칩 (하나)
  let getKindLabel = () => [];   // 혼혈 구성 칩 (정확히 2개)
  let lastRace = null;           // 종족 칩이 바뀌었는지 확인용

  const fld = name => $('profileForm').querySelector(`[name="${name}"]`);

  // 아이디 <-> 칩 글자 변환 (칩에는 글자를 쓰고, 저장은 아이디로 한다)
  const idOf = (labels, text) => Object.keys(labels).find(k => labels[k] === text) || null;

  // 종족 데이터 정리: 혼혈이 아니면 구성은 비운다 (순수 함수)
  function cleanRace(race, kinds) {
    if (race !== 'half') return { race: race || null, halfKinds: [] };
    return { race, halfKinds: (kinds || []).slice() };
  }

  // 종족 검사 (순수 함수). 통과하면 ''.
  function validateRace(race, halfKinds) {
    if (!race || !C.raceLabels[race]) return '종족을 선택해 주세요.';
    if (race === 'half' && (halfKinds || []).length !== 2) return '혼혈은 구성 2가지를 골라 주세요.';
    return '';
  }

  // 필수 항목은 이름과 종족이다. 성격과 말투는 비어 있으면 기본값을 쓴다.
  function validate(p) {
    if (!p.name) return '이름을 입력해 주세요.';
    if (p.name.length > 20) return '이름은 20자 이하로 입력해 주세요.';
    if (p.age !== null && (!Number.isInteger(p.age) || p.age < 1 || p.age > 120)) {
      return '나이는 1~120 사이로 입력해 주세요.';
    }
    return validateRace(p.race, p.halfKinds);
  }

  function readForm() {
    const ageRaw = fld('age').value.trim();
    const traits = getTraits();
    const speech = getSpeech()[0] || '';
    const race = cleanRace(
      idOf(C.raceLabels, getRaceLabel()[0]),
      getKindLabel().map(l => idOf(C.halfKindLabels, l)).filter(Boolean)
    );
    return {
      name: fld('name').value.trim(),
      age: ageRaw ? Number(ageRaw) : null,
      race: race.race,
      halfKinds: race.halfKinds,
      traits: traits.length ? traits : [...C.profileDefaults.traits],
      speech: speech || C.profileDefaults.speech,
      likes: fld('likes').value.trim(),
      dislikes: fld('dislikes').value.trim(),
      intro: fld('intro').value.trim()
    };
  }

  // 혼혈 구성 칩 (정확히 2개). 인간(크리처)을 고르면 안내 문구를 보인다.
  function renderKinds(values) {
    getKindLabel = UI.chips($('kindChips'), Object.values(C.halfKindLabels), {
      multi: true,
      max: 2,
      value: values.map(id => C.halfKindLabels[id]),
      onFull: () => UI.toast('구성은 2가지까지만 고를 수 있어요.'),
      onChange: list => { $('creatureHint').hidden = !list.includes(C.halfKindLabels.creature); }
    });
    $('creatureHint').textContent = C.halfKindHint;
    $('creatureHint').hidden = !values.includes('creature');
  }

  // 종족 칩. 혼혈을 고르면 구성 칩을 옆에 띄운다. 다른 종족을 고르면 구성은 비운다.
  function renderRace(race, kinds) {
    lastRace = race || null;
    getRaceLabel = UI.chips($('raceChips'), Object.values(C.raceLabels), {
      value: race ? [C.raceLabels[race]] : [],
      onChange: list => {
        const next = idOf(C.raceLabels, list[0]);
        if (next === lastRace) return;
        lastRace = next;
        $('halfKinds').hidden = next !== 'half';
        renderKinds([]);
      }
    });
    $('halfKinds').hidden = race !== 'half';
    renderKinds(race === 'half' ? (kinds || []) : []);
  }

  function fillForm(p) {
    fld('name').value = p.name || '';
    fld('age').value = p.age ?? '';
    fld('likes').value = p.likes || '';
    fld('dislikes').value = p.dislikes || '';
    fld('intro').value = p.intro || '';
    renderRace(p.race, p.halfKinds);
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
      S.applyRaceStart(fresh);   // 종족에 따른 시작 호감도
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

  G.Profile = { init, open, logic: { cleanRace, validateRace } };
})(window.Game);
