/* Checks on the pros model's guard (web/engine.js guardMix, pokerlab/oppmodel.py GUARD): facing a bet, equity
   against random hands and the price of a call overrule the pros' frequencies where they are plainly wrong.
   Run by tests/test_engine.py; needs web/data/pluribus.json and web/data/pluribus-sim.json. */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const E = require(path.join(ROOT, 'web', 'engine.js'));
const main = JSON.parse(fs.readFileSync(path.join(ROOT, 'web', 'data', 'pluribus.json')));
const sim = JSON.parse(fs.readFileSync(path.join(ROOT, 'web', 'data', 'pluribus-sim.json')));
const lib = E.library(main, sim);
let failed = 0;
const fail = (msg) => { failed++; console.log(`FAIL ${msg}`); };
const near = (x, want, tol) => Math.abs(x - want) <= tol;

// 1. equity: known numbers, and the same answer every time
const eq = E._.equity;
// (exact: aces 85.2%, kings 82.4%, queens 79.9%, seven-deuce offsuit 34.6%)
for (const [hole, want] of [['AsAd', 0.852], ['KhKc', 0.824], ['QsQd', 0.799], ['7c2d', 0.346], ['2h7s', 0.346]]) {
  const x = eq(hole, [], 1, 6000);
  if (!near(x, want, 0.015)) fail(`${hole} against one random hand: ${x}`);
}
if (eq('AsKs', [], 2, 6000) !== eq('AhKh', [], 2, 6000)) fail('preflop equity differs between the suits of one class');
if (eq('AhKh', ['Qh', 'Jh', 'Th', '2c', '3d'], 1) !== 1) fail('a royal flush on the river wins every time');
if (eq('Ks9d', ['8c', '7h', '2s'], 2) !== eq('Ks9d', ['8c', '7h', '2s'], 2)) fail('equity is not deterministic');

// 1b. the preflop table (model.guard.pre, scripts/preflop_equity.js) is equity() itself: the guard must decide as
//     it would without it
const pre = lib.model.guard.pre;
if (!pre || pre.length !== 5 || pre.some((row) => row.length !== 169)) fail('model.guard.pre is not a 5 x 169 table');
else {
  let off = 0;
  for (let k = 1; k <= 5; k++) {
    E._.CLASSES.forEach((cls, i) => {
      if (k > 2 && i % 7) return; // every class against one and two hands, a sample against more
      if (pre[k - 1][i] !== eq(cls[0] + 's' + cls[1] + (cls[2] === 's' ? 's' : 'h'), [], k, lib.model.guard.samples[0])) off++;
    });
  }
  if (off) fail(`${off} preflop table entries differ from equity(): rerun node scripts/preflop_equity.js, then build_web.py`);
}

// 2. the guard on its own
const model = lib.model;
const g = E._.guardMix;
if (!model.guard || model.v < 2) fail('the current model has no guard');
const shove = { street: 0, toCall: 98.5 * 100, stack: 99 * 100, pot: 101.5 * 100, matched: 1, board: [] };
for (const hole of ['Td5c', '7c2d', '9c2c', '6c4c']) {
  const m = g(model, shove, hole, [0.2, 0.6, 0.2]);
  if (m[1] !== 0 || !near(m[0], 0.8, 1e-9)) fail(`${hole} calls a 98.5bb shove: ${m}`);
}
if (g(model, shove, 'AsAd', [0.2, 0.6, 0.2])[0] !== 0) fail('aces fold to a shove');
const riverBet = { street: 3, toCall: 50 * 100, stack: 50 * 100, pot: 150 * 100, matched: 1, board: ['Qh', 'Jh', 'Th', '2c', '3d'] };
const nuts = g(model, riverBet, 'AhKh', [0.5, 0.25, 0.25]);
if (nuts[0] !== 0 || !near(nuts[1] + nuts[2], 1, 1e-9) || !near(nuts[1], nuts[2], 1e-9)) fail(`the nuts fold on the river: ${nuts}`);
const checkable = { ...riverBet, toCall: 0 };
if (g(model, checkable, '7c2d', [0, 0.6, 0.4]).join() !== '0,0.6,0.4') fail('the guard touched a spot with nothing to call');
const v1 = lib.models[1];
if (v1.guard) fail('model version 1 has a guard');
if (g(v1, shove, '7c2d', [0.2, 0.6, 0.2]).join() !== '0.2,0.6,0.2') fail('the guard changed a version 1 hand');

// 3. in play: a player who shoves and overbets a lot never gets a call below the price, and no hand with the
//    guard's equity folds
const base = E.prosPolicy(model);
let calls = 0;
let bad = 0;
let bigFolds = 0;
const watched = (tb, s, rng) => {
  const L = tb.legal(s);
  const a = base(tb, s, rng);
  if (L.toCall > 0) {
    const sn = tb.snapshot(s);
    const e = eq(tb.holes[s], tb.board, Math.max(1, sn.matched), model.guard.samples[tb.street]);
    if (a[0] === 'c') { calls++; if (e < L.call / (tb.pot + L.call)) bad++; }
    if (a[0] === 'f' && e >= model.guard.fold[tb.street]) bigFolds++;
  }
  return a;
};
const wild = (tb, s, rng) => {
  const L = tb.legal(s);
  const u = rng();
  if (L.canRaise && u < 0.3) return [L.kind[0], L.maxTo];
  if (L.canRaise && u < 0.5) return [L.kind[0], Math.max(L.minTo, Math.min(L.maxTo, tb.level + 2 * (tb.pot + L.toCall)))];
  return [L.canCheck ? 'x' : 'c', 0];
};
const rng = E._.rngFrom(17);
const DECK = [];
for (const r of '23456789TJQKA') for (const s of 'shdc') DECK.push(r + s);
for (let k = 0; k < 600; k++) {
  const d = DECK.slice();
  for (let i = 0; i < 17; i++) { const j = i + Math.floor(rng() * (52 - i)); [d[i], d[j]] = [d[j], d[i]]; }
  const rec = { id: `guard/${k}`, p: ['a', 'b', 'c', 'd', 'e', 'f'], h: [0, 1, 2, 3, 4, 5].map((s) => d[2 * s] + d[2 * s + 1]),
    b: d.slice(12, 17).join(''), s: [100, 100, 100, 100, 100, 100], bl: [0.5, 1, 0, 0, 0, 0], a: [], hero: k % 6,
    net: [0, 0, 0, 0, 0, 0] };
  new E._.HandRun(lib, rec, { seed: 5000 + k, hero: wild, policy: watched, record: false });
}
if (calls < 300) fail(`only ${calls} calls against the shover: the check saw too little`);
if (bad) fail(`${bad} of ${calls} calls against the shover were below the price against random hands`);
if (bigFolds) fail(`${bigFolds} folds with the guard's equity`);
console.log(`guard: ${calls} calls against a player who shoves 30% and overbets 20%, none below the price; no strong hand folded`);
if (failed) process.exit(1);
