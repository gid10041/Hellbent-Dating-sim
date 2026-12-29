// 16장: 장소당 행동 하나, 행동 팝업, 미니게임 팝업, 거래 팝업 틀, 도서관(책장·펼치기·e북).
// 화면 없이 확인하려고 최소한의 가짜 DOM을 쓴다.
const fs = require('fs'), vm = require('vm');
let ok = 0;
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (cond) ok++; };

// ----- 가짜 DOM -----
class FakeEl {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.children = []; this.parentNode = null;
    this.className = ''; this.attrs = {}; this.style = {};
    this.listeners = {}; this.disabled = false; this.type = '';
    this._text = ''; this._html = '';
  }
  get textContent() {
    return this._text + this.children.map(c => c.textContent).join('');
  }
  set textContent(v) { this._text = String(v); this.children = []; this._html = ''; }
  set innerHTML(v) { this.children = []; this._text = ''; this._html = v; }
  get innerHTML() { return this._html; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  append(...cs) { cs.forEach(c => this.appendChild(c)); }
  removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  click() { (this.listeners.click || []).forEach(f => f({ target: this, stopPropagation() {} })); }
  get classList() {
    const self = this;
    const list = () => self.className.split(' ').filter(Boolean);
    return {
      add(c) { const l = list(); if (!l.includes(c)) l.push(c); self.className = l.join(' '); },
      remove(c) { self.className = list().filter(x => x !== c).join(' '); },
      contains(c) { return list().includes(c); }
    };
  }
  // 자손 중에서 클래스(.x)로 찾기
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => n.children.forEach(c => {
      const hit = sel.startsWith('.') ? c.className.split(' ').includes(sel.slice(1)) : c.tagName === sel.toUpperCase();
      if (hit) out.push(c);
      walk(c);
    });
    walk(this);
    return out;
  }
}
const byId = {};
const doc = {
  body: new FakeEl('body'),
  createElement: t => new FakeEl(t),
  getElementById: id => byId[id] || null
};

const ctx = { window: {}, console, document: doc, setTimeout: () => 0 };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'places.js', 'popup.js', 'library.js', 'actions.js', 'economy.js', 'trade.js', 'trade_view.js']) {
  vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
}
const G = ctx.window.Game, C = G.CONFIG, P = G.Places;
const A = G.Actions, L = G.Library, Pop = G.Popup;
const text = n => n.textContent;

// ----- 1) 설정 -----
const kinds = Object.fromEntries(Object.entries(C.actions).map(([k, v]) => [k, v.kind]));
check('config: 행동 5종 (낚시, 풀 수색, 청소, 거래, 읽기)', Object.keys(C.actions).sort().join() === 'clean,fish,gather,read,trade');
check('config: 행동 종류가 맞다', kinds.fish === 'minigame' && kinds.gather === 'minigame' && kinds.clean === 'minigame' && kinds.trade === 'trade' && kinds.read === 'library');
check('config: 읽기와 풀 수색, 낚시가 준비됨 (ready), 거래는 아직', C.actions.read.ready === true && C.actions.gather.ready === true && C.actions.fish.ready === true && !C.actions.trade.ready);
check('config: 도서관 자료 3권, 모두 쪽이 있다', C.library.length === 3 && C.library.every(b => b.pages.length >= 1));

// ----- 2) 장소당 행동 하나 -----
const all = P.all();
check('places: 행동이 2개 이상인 장소가 없다', all.every(p => p.actions.length <= 1));
check('places: 작은 호수는 낚시만 (풀 수색 없음)', P.byId('small_lake').actions.join() === 'fish');
check('places: 풀 수색은 한 곳만 (어두운 숲길)', all.filter(p => p.actions.includes('gather')).length === 1);
check('places: 상점가·옷가게·바는 거래 행동', ['market', 'clothes_shop', 'bar'].every(id => P.byId(id).actions.join() === 'trade'));
check('places: 바는 사기만 가능 (sellable false)', P.byId('bar').sellable === false);
check('places: 상점가와 옷가게는 사고팔기 모두 (sellable 없음)', P.byId('market').sellable === undefined && P.byId('clothes_shop').sellable === undefined);
check('places: 도서관은 읽기', P.byId('library').actions.join() === 'read');

// ----- 3) 행동 버튼 → 팝업 (화면 연결) -----
A.open(P.byId('small_lake'));
const ov = doc.body.children.find(c => c.className.includes('popup-overlay'));
check('action: 낚시 버튼을 누르면 팝업이 열린다', !!ov && Pop.isOpen());
check('action: 팝업에 이름과 설명이 있다', text(ov).includes('낚시') && text(ov).includes('바늘'));
const startBtn = ov.querySelectorAll('.btn').find(b => b.className.includes('primary'));
check('action: 준비되지 않은 미니게임은 "준비 중" (막힘)', startBtn && startBtn.textContent === '준비 중' && startBtn.disabled === true);
Pop.close();
check('popup: 닫으면 사라진다', !Pop.isOpen() && doc.body.children.every(c => !c.className.includes('popup-overlay')));

// 미니게임을 준비 상태로 바꾸고 등록하면 시작하기가 열린다
C.actions.fish.ready = true;
let started = null;
A.Minigames.register('fish', p => { started = p.id; });
A.open(P.byId('small_lake'));
const ov2 = doc.body.children.find(c => c.className.includes('popup-overlay'));
const go = ov2.querySelectorAll('.btn').find(b => b.className.includes('primary'));
check('minigame: 준비와 등록이 되면 시작하기가 열린다', go && go.textContent === '시작하기' && go.disabled === false);
go.click();
check('minigame: 시작하기를 누르면 팝업이 닫히고 미니게임이 시작된다', !Pop.isOpen() && started === 'small_lake');
C.actions.fish.ready = false;

// 거래 팝업 틀: 바는 사기만
A.open(P.byId('bar'));
const tr = doc.body.children.find(c => c.className.includes('popup-overlay'));
check('trade: 바 팝업은 "사기만" 안내', text(tr).includes('사기만'));
check('trade: 틀에는 준비 중 문구 (7-4에서 채움)', text(tr).includes('준비 중'));
Pop.close();
A.open(P.byId('market'));
const tm = doc.body.children.find(c => c.className.includes('popup-overlay'));
check('trade: 상점가 팝업은 사기만 안내가 없다', !text(tm).includes('사기만'));
Pop.close();

// 행동이 없는 장소는 팝업을 열지 않는다
check('action: 행동 없는 장소는 열지 않는다', A.open(P.byId('concert_hall')) === false && !Pop.isOpen());

// ----- 4) 도서관: 쪽 넘김 (순수 로직) -----
const book = C.library[0];   // 쪽 3장
const v = L.viewer(book);
check('viewer: 처음은 1쪽', v.index() === 0 && v.total() === 3);
check('viewer: 첫 쪽에서 이전은 무시', v.prev() === 0 && v.canPrev() === false);
check('viewer: 다음으로 넘긴다', v.next() === 1 && v.page() === book.pages[1]);
v.next(); v.next(); v.next();
check('viewer: 마지막 쪽에서 다음은 무시', v.index() === 2 && v.canNext() === false);
check('viewer: 쪽 내용이 책 쪽과 같다', v.page() === book.pages[2]);

// ----- 5) 도서관: 책장 (책등에 자료 이름) -----
const shelf = L.buildShelf();
const spines = shelf.querySelectorAll('.spine');
check('shelf: 책등이 자료 수만큼 있다', spines.length === C.library.length);
check('shelf: 책등에 자료 이름이 적혀 있다', spines.every((s, i) => s.textContent === C.library[i].title));
check('shelf: 책등 색이 자료 설정과 같다', spines.every((s, i) => s.style.background === C.library[i].spine));
check('shelf: 책장 선반이 있다', shelf.querySelectorAll('.shelf-board').length === 1);

// ----- 6) 도서관: 책 펼치기 → e북 보기 -----
L.open();
check('library: 읽기 버튼을 누르면 도서관 팝업이 열린다', Pop.isOpen());
const ov3 = doc.body.children.find(c => c.className.includes('popup-overlay'));
check('library: 팝업 제목은 도서관', ov3.querySelector('.modal-head').querySelector('h3').textContent === '도서관');
check('library: 처음엔 책장이 보인다', ov3.querySelectorAll('.shelf').length === 1);

const shown = L.showViewer(book);
const body = ov3.querySelector('.popup-body');
check('ebook: 첫 쪽 글이 보인다', body.querySelector('.ebook-page').textContent === book.pages[0]);
check('ebook: 쪽 번호 "1 / 3"', body.querySelector('.ebook-count').textContent === '1 / 3');
check('ebook: 처음엔 이전이 막혀 있다', body.querySelectorAll('.btn').find(b => b.textContent === '이전').disabled === true);
const nextBtn = body.querySelectorAll('.btn').find(b => b.textContent === '다음');
nextBtn.click();
check('ebook: 다음을 누르면 쪽이 넘어간다', body.querySelector('.ebook-page').textContent === book.pages[1] && body.querySelector('.ebook-count').textContent === '2 / 3');
nextBtn.click(); nextBtn.click();
check('ebook: 마지막 쪽에서 다음이 막힌다', nextBtn.disabled === true && body.querySelector('.ebook-count').textContent === '3 / 3');
const backBtn = body.querySelectorAll('.btn').find(b => b.textContent === '책장으로');
backBtn.click();
check('ebook: 책장으로 돌아가면 책장이 다시 보인다', ov3.querySelectorAll('.shelf').length === 1 && ov3.querySelector('.popup-body').querySelectorAll('.spine').length === 3);

// 펼치기 애니메이션: 표지가 펼쳐지는 자리 (책 스테이지)
L.openBook(book);
check('open: 책을 누르면 표지 자리(책 스테이지)가 먼저 보인다', ov3.querySelector('.popup-body').querySelector('.book-stage') !== null);
check('open: 표지에 책 제목이 있다', ov3.querySelector('.book-cover').textContent === book.title);
check('open: 표지 색이 책등 색과 같다', ov3.querySelector('.book-cover').style.background === book.spine);

Pop.close();
check('library: 팝업을 닫으면 자료 화면도 사라진다', !Pop.isOpen());

// ----- 7) 파일 연결 (index.html, CSS, 장소 화면) -----
const html = fs.readFileSync('index.html', 'utf8');
check('html: 아래 행동 목록(placeActList)이 없다', !html.includes('placeActList'));
check('html: 팝업 CSS를 연결했다', html.includes('css/popup.css'));
check('html: popup.js, library.js, actions.js를 로드한다', ['js/popup.js', 'js/library.js', 'js/actions.js'].every(s => html.includes(s)));
check('html: 스크립트 순서 (place.js 뒤에 팝업 모듈)', html.indexOf('js/place.js') < html.indexOf('js/actions.js'));
const placeJs = fs.readFileSync('js/place.js', 'utf8');
check('place.js: 사물을 누르면 장면 패널로 행동을 연다 (16.6)', placeJs.includes('G.Actions.open(current.place, G.ScenePanel)'));
check('place.js: 행동 라벨은 config에서 읽는다', placeJs.includes('C.actions[id]'));
check('place.js: 예전 행동 목록 함수가 없다', !placeJs.includes('renderActList') && !placeJs.includes('ACTION_LABELS'));
const css = fs.readFileSync('css/place.css', 'utf8');
check('place.css: 예전 행동 목록 스타일이 없다', !css.includes('place-act-list'));
const popcss = fs.readFileSync('css/popup.css', 'utf8');
check('popup.css: 책 펼치기 회전이 있다', popcss.includes('.book-cover.opening') && popcss.includes('rotateY(-160deg)'));
check('popup.css: 책등은 세로 글씨', popcss.includes('writing-mode: vertical-rl'));
check('popup.css: 모션 줄이기 설정을 따른다', popcss.includes('prefers-reduced-motion'));

console.log(`\n${ok} passed`);
