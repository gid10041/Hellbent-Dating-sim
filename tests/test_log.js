const fs = require('fs'), vm = require('vm');
const els = {};
const mk = id => ({ id, hidden: true, textContent: '', innerHTML: '', children: [], scrollTop: 0, style: {}, listeners: {},
  addEventListener(ev, fn) { this.listeners[ev] = fn; },
  appendChild(c) { this.children.push(c); return c; },
  append(...cs) { cs.forEach(c => this.children.push(c)); } });
const el = id => els[id] || (els[id] = mk(id));
// createElement 흉내
const doc = { createElement: tag => { const e = mk(tag); e.tag = tag; return e; } };
const ctx = { window: {}, console, document: doc };
ctx.window.Game = { UI: { $: el }, Choices: { renderRich: (b, t) => { b.textContent = t; } } };
vm.createContext(ctx);
for (const f of ['config.js', 'state.js', 'log.js']) vm.runInContext(fs.readFileSync('js/' + f, 'utf8'), ctx);
const G = ctx.window.Game, S = G.State;
G.Log.init();
S.update(d => {
  S.pushMessage(d, 'a', { role: 'ai', turn: 1, text: 'a1', emotion: 'neutral' });
  S.pushMessage(d, 'a', { role: 'player', turn: 1, text: 'p1' });
  S.pushMessage(d, 'b', { role: 'ai', turn: 1, text: 'b1', emotion: 'happy' });
  d.day = 2;
  S.pushMessage(d, 'c', { role: 'ai', turn: 1, text: 'c1', emotion: 'neutral' });
});
G.Log.open();
console.log('modal open:', !el('logModal').hidden);
console.log('day rows:', el('logList').children.length, '(expect 2: Day 2, Day 1)');
console.log('first row title:', el('logList').children[0].children[0].textContent);
console.log('first row sub:', el('logList').children[0].children[1].textContent);
// 날짜 1 열기 (두 번째 행)
el('logList').children[1].listeners.click();
console.log('title:', el('logTitle').textContent, '| back visible:', !el('btnLogBack').hidden);
console.log('day1 entries:', el('logList').children.map(c => c.tag || c.className).join(', '));
// 기록이 없을 때
S.set(S.createState()); el('logList').children = [];
G.Log.open();
console.log('empty msg:', el('logList').children[0].textContent);
