/* A hand typed in (手动录入), for live hands and for apps that export none. First the table: how many players, your seat,
   the stakes and the stacks. Then the hand on the trainer's own table (app.js renderTable, renderHand), action by action
   with the challenge's buttons (tourney.js moveHtml), and the cards as they come. It grows as a record of
   web/handhistory.js (blank, where, settle), so once it is over it joins My hands and is graded, counted and shared like
   any other. A hand half typed stays in this browser (entryDraft) until it is saved or dropped.

   Amounts are typed in the stakes' own unit (chips, dollars) and shown in big blinds as well. No pot odds here: the hand
   may still be going on, and this site does not help with one that is. Once you have folded, the rest is not asked for. Straddles (the table cannot show them) and rake are never asked for.

   It loads before web/hands.js, which draws it in place of the report while EN.on (mhRender). */
'use strict';

Object.assign(T.zh, {
  enOpen: '手动录入一手牌', enResume: '继续录入没录完的那手牌',
  enIntro: '线下打的牌，或者平台不给导出的牌，在这里一步一步录进来，就能和导入的手牌一样评价、统计和分享。',
  enPlayers: '人数', enSeat: '你的位置', enSb: '小盲', enBb: '大盲', enAnte: '前注（每人）', enYou: '你',
  enStacks: '开始时的筹码（不填就是 100bb）',
  enNote: '金额都用盲注的单位填，筹码或者元都行，旁边会换算成 bb。不支持 straddle；结果不扣抽水。',
  enStart: '开始录入', enBack: '返回',
  enMeta: '手动录入 · 盲注 {sb}/{bb} · {n} 人桌',
  enHole: '你的手牌（{pos}）：选 {k} 张',
  enBoard: ['', '翻牌：选 {k} 张', '转牌：选 {k} 张', '河牌：选 {k} 张'],
  enRunout: '全下了，发完公共牌：按顺序再选 {k} 张',
  enActs: '轮到 {pos}',
  enSize: '到多少', enType: '或者输入：Ah Kd',
  enFoldTo: '都弃牌，轮到：', enCheckTo: '都过牌，轮到：', enFoldAll: '全都弃牌', enCheckAll: '全都过牌',
  enEndFold: '你弃牌了，录到这里就够了。', enEndWon: '其他人都弃牌了，{pos} 赢下底池。',
  enEndShow: '摊牌：对手亮了什么牌？没看到的不用填。', enNoCards: '没亮牌',
  enWho: '谁赢了？平分底池就选几个人。', enWins: '按牌面，赢家是 {pos}。',
  enSave: '保存，看分析', enUndo: '撤销一步', enDrop: '放弃这手牌', enDropAsk: '确定放弃？再点一次',
  enKeys: '快捷键：F 弃牌，C 过牌或跟注，1–9 选尺寸，Z 撤销一步。录到一半可以离开，下次接着录。',
  enSaved: '录好了，分析已经在下面打开',
  enErrBlinds: '小盲和大盲要大于 0，小盲不能比大盲大，前注不能是负数。',
  enErrStack: '{pos} 的筹码至少要够一个大盲加前注（{x}），单挑时要更多。',
  enErrCards: '看不懂。写成 Ah Kd 这样：先写点数（A K Q J T 9…2），再写花色（s 黑桃，h 红桃，d 方块，c 梅花），最多 {k} 张。',
  enErrUsed: '{c} 已经用过了。',
  enErrWho: '先选谁赢了。',
});
Object.assign(T.en, {
  enOpen: 'Type a hand in', enResume: 'Go on with the hand you were typing in',
  enIntro: 'For live hands, and for apps that export none: type the hand in step by step, and it is graded, counted and shared like an imported one.',
  enPlayers: 'Players', enSeat: 'Your seat', enSb: 'Small blind', enBb: 'Big blind', enAnte: 'Ante (each)', enYou: 'you',
  enStacks: 'Stacks at the start (empty: 100bb)',
  enNote: 'Type amounts in the blinds\' own unit, chips or dollars; they are shown in bb as well. No straddles; the result leaves rake out.',
  enStart: 'Start', enBack: 'Back',
  enMeta: 'Typed in · blinds {sb}/{bb} · {n}-handed',
  enHole: 'Your cards ({pos}): pick {k}',
  enBoard: ['', 'Flop: pick {k}', 'Turn: pick {k}', 'River: pick {k}'],
  enRunout: 'All in, the board is run out: pick {k} more, in order',
  enActs: '{pos} to act',
  enSize: 'to how much', enType: 'or type: Ah Kd',
  enFoldTo: 'Everyone folds to:', enCheckTo: 'Everyone checks to:', enFoldAll: 'all fold', enCheckAll: 'all check',
  enEndFold: 'You folded: that is all it needs.', enEndWon: 'Everyone else folded: {pos} wins the pot.',
  enEndShow: 'Showdown: what did the others show? Leave out what you did not see.', enNoCards: 'not shown',
  enWho: 'Who won? Pick several for a split pot.', enWins: 'By the cards, the winner is {pos}.',
  enSave: 'Save and see the analysis', enUndo: 'Undo a step', enDrop: 'Drop this hand', enDropAsk: 'Sure? Click again to drop',
  enKeys: 'Keys: F fold, C check or call, 1–9 sizes, Z undo a step. You can leave half way and go on later.',
  enSaved: 'Saved: its analysis is open below',
  enErrBlinds: 'The blinds must be above 0, the small blind no bigger than the big blind, the ante not negative.',
  enErrStack: '{pos} needs at least a big blind and the ante ({x}), heads-up more.',
  enErrCards: 'Not cards. Write them like Ah Kd: the rank (A K Q J T 9…2), then the suit (s, h, d, c), at most {k}.',
  enErrUsed: '{c} is out already.',
  enErrWho: 'Say who won first.',
});

const EN = {
  on: false, // on show
  rec: null, // the hand being typed in; null: the table's form
  set: { n: 6, seat: 'BTN', sb: '1', bb: '2', ante: '', ...load('entrySetup', {}) }, // the form, as last filled in
  stacks: {}, // the stacks typed in it, by position
  seat: null, // at the showdown, whose cards are being picked
  first: [], // and the seats said to have won, when somebody's cards were not seen
  err: null, val: '', // why the last thing typed cannot be (a message key and its values), and what it was
  armed: false, // 放弃 waits for its second click
};
const enNum = (x) => Math.round(parseFloat(x) * HandHistory.UNIT); // an amount typed, in a record's hundredths (NaN: none)
const enUnit = (c) => r2(c / HandHistory.UNIT); // and back
const enNames = (n) => HandHistory.seats(n).map(([nm]) => nm);
// An amount in the stakes' unit as the buttons write it: in big blinds too, unless the big blind is 1
const enAmount = (x) => (EN.rec.bb === HandHistory.UNIT ? bb(x) : `${prN(x)} · ${bb((x * HandHistory.UNIT) / EN.rec.bb)}`);
const enErr = () => (EN.err ? `<p class="err">${esc(t(...EN.err))}</p>` : '');

/* ---------- drawing ---------- */
const enHtml = () => (EN.rec ? enHandHtml() : enFormHtml());

function enFormHtml() {
  const F = EN.set;
  const names = enNames(Number(F.n));
  if (!names.includes(F.seat)) F.seat = names[names.length - 1];
  const order = names.length > 2 ? [...names.slice(2), names[0], names[1]] : names; // as they act before the flop
  const pick = (name, label, vals) => `<label>${label}<select name="${name}">${vals.map((v) => `<option${String(v) === String(F[name]) ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`;
  const box = (name, label, val, hint = '') => `<label>${label}<input name="${name}" type="number" inputmode="decimal" min="0" step="any" value="${esc(val ?? '')}" placeholder="${hint}"></label>`;
  return `<section class="card-box"><h2 tabindex="-1">${t('enOpen')}</h2><p class="note">${t('enIntro')}</p><form id="en-form" novalidate><div class="en-fields">`
    + pick('n', t('enPlayers'), [2, 3, 4, 5, 6, 7, 8, 9, 10]) + pick('seat', t('enSeat'), order)
    + box('sb', t('enSb'), F.sb) + box('bb', t('enBb'), F.bb) + box('ante', t('enAnte'), F.ante, '0')
    + `</div><p class="sizes-label">${t('enStacks')}</p><div class="en-fields">`
    + order.map((nm) => box(`s-${nm}`, nm === F.seat ? `${nm} (${t('enYou')})` : nm, EN.stacks[nm], enDeep())).join('')
    + `</div>${enErr()}<div class="followup"><button class="btn primary" type="submit">${t('enStart')}</button>`
    + `<button class="btn" type="button" data-eact="close">${t('enBack')}</button></div><p class="note">${t('enNote')}</p></form></section>`;
}
const enDeep = () => (enNum(EN.set.bb) > 0 ? enUnit(100 * enNum(EN.set.bb)) : ''); // 100bb, the stack an empty box stands for

function enHandHtml() {
  const R = EN.rec;
  const { tb, need, k } = HandHistory.where(R);
  const names = enNames(tb.n);
  const h = { ...HandHistory.toLibrary(R), p: names.map((_, s) => (s === R.hero ? t('tYouName') : '')) };
  const meta = t('enMeta', { sb: enUnit(R.sb), bb: enUnit(R.bb), n: tb.n });
  const opts = { pending: need === 'act', street: tb.street, toAct: tb.toAct, meta: '' };
  const panel = need === 'act' ? enMoveHtml(tb, names) : need === 'end' ? enEndHtml(tb, names)
    : `<h2 tabindex="-1">${need === 'hole' ? t('enHole', { pos: names[R.hero], k })
      : tb.over ? t('enRunout', { k }) : t('enBoard')[tb.street].replace('{k}', k)} ${cardsHtml(need === 'hole' ? R.h[R.hero] : R.b)}</h2>${enPickHtml()}`;
  return `<section class="card-box t-bar"><span>${meta}</span><button class="ghost" type="button" data-eact="close">${t('enBack')}</button></section>`
    + `<div class="play"><section class="card-box table-box">${renderTable(h, h.a.length, opts)}</section><div class="side">`
    + `<section id="en-panel" class="card-box panel">${panel}<div class="followup"><button class="btn" type="button" data-eact="undo">${t('enUndo')}</button>`
    + `<button class="btn" type="button" data-eact="drop">${t(EN.armed ? 'enDropAsk' : 'enDrop')}</button></div><p class="note">${t('enKeys')}</p></section>`
    + `<section class="card-box log">${renderHand(h, h.a.length, opts)}</section></div></div>`;
}

function enMoveHtml(tb, names) {
  const R = EN.rec;
  const s = tb.toAct;
  const L = tb.legal(s);
  for (const key of ['toCall', 'call', 'minTo', 'maxTo', 'pot', 'stack', 'streetBet']) L[key] = enUnit(L[key]);
  const whole = R.sb % HandHistory.UNIT === 0 && R.bb % HandHistory.UNIT === 0; // blinds of 1/3: no sizes like 6.51
  return `<h2 tabindex="-1">${s === R.hero ? `${t('tTurn', { pos: names[s] })} ${cardsHtml(R.h[s])}` : t('enActs', { pos: names[s] })}</h2>`
    + moveHtml(L, { on: 'eact', form: 'en-size', amount: enAmount, least: enUnit(R.bb), odds: false, step: whole ? 1 : 0.01, hint: t('enSize'), err: EN.err, val: EN.val })
    + enSkipHtml(tb, names, L.toCall > 0);
}
// "Everyone folds (or checks) to the CO" in one press: the seats still to act on this street, as far as yours
function enSkipHtml(tb, names, fold) {
  const { hero } = EN.rec;
  if (tb.toAct === hero) return '';
  const rest = Array.from({ length: tb.n - 1 }, (_, i) => (tb.toAct + 1 + i) % tb.n).filter((s) => tb.needs.has(s));
  const mine = rest.indexOf(hero);
  const btn = (s, label) => `<button class="ghost" type="button" data-eact="skip" data-s="${s}">${label}</button>`;
  return rest.length ? `<div class="en-row"><span class="muted small">${t(fold ? 'enFoldTo' : 'enCheckTo')}</span>`
    + (mine < 0 ? rest : rest.slice(0, mine + 1)).map((s) => btn(s, s === hero ? `${names[s]} (${t('enYou')})` : names[s])).join('')
    + `${mine < 0 ? btn('', t(fold ? 'enFoldAll' : 'enCheckAll')) : ''}</div>` : '';
}

// The hand is over: at a showdown, the cards the others showed, and who won when not all were seen
function enEndHtml(tb, names) {
  const R = EN.rec;
  const alive = tb.alive();
  const go = `${enErr()}<div class="followup"><button class="btn primary" type="button" data-eact="save">${t('enSave')}</button></div>`;
  if (tb.folded[R.hero]) return `<h2 tabindex="-1">${t('enEndFold')}</h2>${go}`;
  if (alive.length === 1) return `<h2 tabindex="-1">${t('enEndWon', { pos: names[alive[0]] })}</h2>${go}`;
  const at = enShowSeat(tb);
  const chip = (act, s, on, label) => `<button class="ghost${on ? ' on' : ''}" type="button" data-eact="${act}" data-s="${s}" aria-pressed="${on}">${label}</button>`;
  let html = `<h2 tabindex="-1">${t('enEndShow')}</h2><div class="en-row">${alive.filter((s) => s !== R.hero)
    .map((s) => chip('seat', s, s === at, `${names[s]} ${R.h[s] ? cardsHtml(R.h[s]) : `<span class="muted">${t('enNoCards')}</span>`}`)).join('')}</div>`;
  if (at != null) html += enPickHtml();
  if (alive.some((s) => R.h[s].length < 4)) {
    html += `<p class="sizes-label">${t('enWho')}</p><div class="en-row">${alive.map((s) => chip('won', s, EN.first.includes(s), s === R.hero ? `${names[s]} (${t('enYou')})` : names[s])).join('')}</div>`;
  } else {
    const { won } = HandHistory.settle({ ...R });
    html += `<p class="cmp">${t('enWins', { pos: names.filter((_, s) => won[s] > 0).join(lang === 'zh' ? '、' : ', ') })}</p>`;
  }
  return html + go;
}
// Whose cards the cards picked at a showdown are: the seat chosen, else the first one without
function enShowSeat(tb) {
  return EN.seat ?? tb.alive().find((s) => s !== EN.rec.hero && EN.rec.h[s].length < 4) ?? null;
}

// 52 cards to tap, those already out greyed, and a box to type them in
function enPickHtml() {
  const out = new Set(split(EN.rec.h.join('') + EN.rec.b));
  const card = (c) => `<button type="button" class="en-c ${c[1] === 'c' ? 'c_' : c[1]}" data-eact="card" data-c="${c}" aria-label="${cardText(c)}"${out.has(c) ? ' disabled' : ''}>`
    + `<b>${c[0] === 'T' ? '10' : c[0]}</b><i>${SUIT[c[1]]}</i></button>`;
  return `<div class="en-cards">${[...'shdc'].map((su) => [...RANKS].map((r) => card(r + su)).join('')).join('')}</div>`
    + `<form class="custom" id="en-type" novalidate><input id="en-type-box" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${t('enType')}" aria-label="${t('enType')}" value="${esc(EN.val)}">`
    + `<button class="btn" type="submit">${t('go')}</button></form>${enErr()}`;
}

/* ---------- what each step does ---------- */
// Draw again. The panel is drawn anew: the keyboard, if it was there, goes to its heading, or to `box` after a mistake.
function enDraw(box = null) {
  const had = document.activeElement && document.activeElement.closest('#en-panel, #en-form');
  save('entryDraft', EN.rec);
  mhRender();
  const el = (box && $(box)) || (had && $('myhands').querySelector('h2'));
  if (el) el.focus({ preventScroll: true });
}
function enRefuse(err, val, box) { EN.err = err; EN.val = val; enDraw(box); }
const enClean = () => { EN.err = null; EN.val = ''; };

// The hand half typed, if there is one: the one in hand first, as this browser may not keep any. Not one in the list
// already, whose draft was kept only because the database did not take it.
function enDraft() {
  const d = EN.rec || load('entryDraft', null);
  return d && !MH.recs.some((r) => r.id === d.id) ? d : null;
}
function enOpen() {
  EN.rec = enDraft(); MH.msg = null;
  try { if (EN.rec) HandHistory.where(EN.rec); } catch (e) { EN.rec = null; } // (a draft this page cannot follow)
  EN.on = true; EN.stacks = {}; EN.seat = null; EN.first = []; enClean();
  mhRender();
  window.scrollTo(0, 0);
  $('myhands').querySelector('h2').focus({ preventScroll: true });
}
function enClose() { EN.on = false; mhRefresh(); }

function enStart() {
  const F = EN.set;
  const names = enNames(Number(F.n));
  const [sb, big, ante] = [enNum(F.sb), enNum(F.bb), F.ante === '' ? 0 : enNum(F.ante)];
  if (!(sb > 0 && sb <= big && ante >= 0)) { enRefuse(['enErrBlinds'], '', null); return; }
  const s = names.map((nm) => (EN.stacks[nm] ? enNum(EN.stacks[nm]) : 100 * big));
  const low = s.findIndex((x) => !(x >= big + ante && x < 1e12));
  if (low >= 0) { enRefuse(['enErrStack', { pos: names[low], x: prN(enUnit(big + ante)) }], '', null); return; }
  EN.rec = HandHistory.blank({ hero: names.indexOf(F.seat), sb, bb: big, ante, s });
  if (HandHistory.where(EN.rec).tb.toAct == null) { // (heads-up, both all in with their blinds: nothing to type in)
    EN.rec = null;
    enRefuse(['enErrStack', { pos: names[0], x: prN(enUnit(big + ante)) }], '', null);
    return;
  }
  EN.seat = null; EN.first = []; enClean();
  enDraw();
}
function enAct(kind, to = 0, typed = '') {
  const { tb, need } = HandHistory.where(EN.rec);
  if (need !== 'act') return;
  const s = tb.toAct;
  const L = tb.legal(s);
  const k = { fold: 'f', check: 'x', call: 'c', bet: 'b', raise: 'r' }[kind];
  let x = k === 'c' ? L.call : 0;
  if (k === 'b' || k === 'r') {
    x = enNum(to);
    if (!Number.isFinite(x)) return;
    if (x > L.maxTo) { enRefuse(['tErrMax', { x: enAmount(enUnit(L.maxTo)) }], typed, 'en-size-bb'); return; }
    if (x < L.minTo) { enRefuse(['tErrMin', { x: enAmount(enUnit(L.minTo)) }], typed, 'en-size-bb'); return; }
  }
  EN.rec.a.push([s, tb.street, k, x]);
  enClean(); enDraw();
}
// Every seat up to `to` (null: to the end of the street) folds, or checks where it can
function enSkip(to) {
  const st = HandHistory.where(EN.rec).tb.street;
  for (;;) {
    const { tb, need } = HandHistory.where(EN.rec);
    if (need !== 'act' || tb.street !== st || tb.toAct === to) break;
    EN.rec.a.push([tb.toAct, st, tb.legal(tb.toAct).canCheck ? 'x' : 'f', 0]);
  }
  enClean(); enDraw();
}
// Cards picked or typed: yours, then the board's, then at the end those of the seat being shown
function enCards(list, typed = '') {
  const R = EN.rec;
  const { tb, need, k } = HandHistory.where(R);
  const at = need === 'hole' ? R.hero : need === 'end' ? enShowSeat(tb) : null;
  const room = need === 'end' ? (at == null ? 0 : 2 - R.h[at].length / 2) : k;
  if (!room) return;
  const out = split(R.h.join('') + R.b);
  const twice = list.find((c, i) => out.includes(c) || list.indexOf(c) !== i);
  if (!list.length || list.length > room) { enRefuse(['enErrCards', { k: room }], typed, 'en-type-box'); return; }
  if (twice) { enRefuse(['enErrUsed', { c: cardText(twice) }], typed, 'en-type-box'); return; }
  if (at == null) R.b += list.join(''); else R.h[at] += list.join('');
  if (need === 'end') {
    EN.seat = R.h[at].length < 4 ? at : null;
    if (tb.alive().every((s) => R.h[s].length === 4)) EN.first = []; // (the cards say who won)
  }
  enClean(); enDraw(typed ? 'en-type-box' : null);
}
// One step back: who won, the cards shown at the end, a card of the board, an action, a card of yours, then the table's form
function enUndo() {
  const R = EN.rec;
  const last = R.a[R.a.length - 1];
  const shown = R.h.some((c, s) => c && s !== R.hero);
  const picked = EN.first.length > 0;
  EN.seat = null; EN.first = []; enClean();
  if (picked) { enDraw(); return; }
  if (shown) R.h = R.h.map((c, s) => (s === R.hero ? c : ''));
  else if (R.b.length / 2 > (last ? [0, 3, 4, 5][last[1]] : 0)) R.b = R.b.slice(0, -2);
  else if (last) R.a.pop();
  else if (R.h[R.hero]) R.h[R.hero] = R.h[R.hero].slice(0, -2);
  else EN.rec = null;
  enDraw();
}
async function enSave() {
  const R = EN.rec;
  const { tb } = HandHistory.where(R);
  const alive = tb.alive();
  R.h = R.h.map((c) => (c.length === 4 ? c : '')); // (one card of two is not a hand shown)
  if (!tb.folded[R.hero] && alive.length > 1 && !EN.first.length && alive.some((s) => !R.h[s])) { enRefuse(['enErrWho'], '', null); return; }
  HandHistory.settle(R, EN.first);
  const d = new Date();
  R.hid = String(d.getTime()); R.id = `me:${R.hid}`;
  R.t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()); // (as a history's clock is read)
  R.date = `${ymd(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  EN.on = false; EN.rec = null;
  await mhAdd([R]);
  save('entryDraft', MH.db ? null : R); // (kept while the database does not take the hand: the page says so)
  MH.list = 'recent'; MH.page = MH_PAGE; MH.open.add(R.id);
  MH.msg = { parts: [['enSaved', {}]] };
  await mhRefresh();
  const at = MH.data ? mhListRows().findIndex((r) => r.rec.id === R.id) : -1; // (a history's clock may be ahead of this one)
  if (at >= MH.page) { MH.page = at + 1; mhRedrawList(); }
  const b = document.querySelector(`#mh-list [data-hact="open"][data-id="${R.id}"]`);
  if (b) { b.closest('.mh-hand').scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); }
}

/* ---------- events ---------- */
function enClick(e) {
  const el = e.target.closest('[data-eact]');
  const a = el ? el.dataset.eact : null;
  if (EN.armed && a !== 'drop') { // (only the button's words change: a size may be half typed)
    EN.armed = false;
    const b = $('myhands').querySelector('[data-eact="drop"]');
    if (b) b.textContent = t('enDrop');
  }
  if (!el) return;
  const s = el.dataset.s ? Number(el.dataset.s) : null;
  if (a === 'open') enOpen();
  else if (a === 'close') enClose();
  else if (!EN.rec) return; // (a second click on a button already done with)
  else if (a === 'card') enCards([el.dataset.c]);
  else if (a === 'skip') enSkip(s);
  else if (a === 'undo') enUndo();
  else if (a === 'seat') { if (EN.rec.h[s].length === 4) EN.rec.h[s] = ''; EN.seat = s; enClean(); enDraw(); } else if (a === 'won') {
    EN.first = EN.first.includes(s) ? EN.first.filter((x) => x !== s) : [...EN.first, s];
    enClean(); enDraw();
  } else if (a === 'save') enSave();
  else if (a === 'drop') { if (EN.armed) { EN.rec = null; EN.armed = false; enClean(); } else EN.armed = true; enDraw(); } else enAct(a, el.dataset.to);
}
function enSubmit(e) {
  if (!['en-form', 'en-size', 'en-type'].includes(e.target.id)) return;
  e.preventDefault();
  if (e.target.id === 'en-form') { enStart(); return; }
  const typed = e.target.querySelector('input').value;
  if (e.target.id === 'en-type') enCards(HandHistory.cards(typed), typed);
  else { const { tb } = HandHistory.where(EN.rec); enAct(tb.legal(tb.toAct).kind, typed, typed); }
}
// The table's form is kept as it is filled in. Another number of players or another seat draws it again (the seats
// change); a new big blind only changes the stack an empty box stands for, so that a click on 开始 is not lost to a redraw.
function enInput(e) {
  const form = e.target.closest('#en-form');
  if (!form || !e.target.name) return;
  const { name, value } = e.target;
  if (name.startsWith('s-')) { EN.stacks[name.slice(2)] = value; return; }
  EN.set[name] = value; save('entrySetup', EN.set);
  if (name === 'bb') form.querySelectorAll('[name^="s-"]').forEach((x) => { x.placeholder = enDeep(); });
  if (e.type === 'change' && (name === 'n' || name === 'seat')) { mhRender(); $('en-form').elements[name].focus(); }
}
function enKey(e) {
  if (TOUR.view !== 'hands' || !EN.on || !EN.rec || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target instanceof Element && e.target.matches('input, select, textarea')) return;
  if (e.key.toLowerCase() === 'z') enUndo(); else moveKey(e, $('en-panel'), 'eact');
}
document.addEventListener('click', enClick);
document.addEventListener('submit', enSubmit);
document.addEventListener('input', enInput);
document.addEventListener('change', enInput);
document.addEventListener('keydown', enKey);
