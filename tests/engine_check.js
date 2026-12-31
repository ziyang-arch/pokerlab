/* Checks web/engine.js (the challenge mode's table engine) against the recorded hands.
   Run by tests/test_engine.py, or directly: node tests/engine_check.js
   Needs web/data/pluribus.json and web/data/pluribus-sim.json (python3 scripts/build_web.py).

   1. Every recorded hand replays on the engine's table: same order of play, every action legal, and
      every seat's result equal to the record (side pots, split pots, uncalled bets).
   2. The engine's hand evaluator gives the showdown hands the Python evaluator gave.
   3. The port of pokerlab/handtype.py gives the made hand and draws of every quiz spot.
   4. The pros model, playing all six seats on random deals, lands near the pros' real stats, and
      every action it takes is legal.
   5. A challenge hand replays identically from the saved actions.
   (and more below, numbered as they were added: up to 9, the opponent styles) */
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../web/engine.js');

const WEB = path.join(__dirname, '..', 'web', 'data');
const main = JSON.parse(fs.readFileSync(path.join(WEB, 'pluribus.json')));
const sim = JSON.parse(fs.readFileSync(path.join(WEB, 'pluribus-sim.json')));
const lib = E.library(main, sim);
const { HandRun, recordPolicy, made, draws, evalCards, category, topRanks, split, categoryOf } = E._;
const fails = [];
const fail = (msg) => { if (fails.length < 30) console.error(`FAIL ${msg}`); fails.push(msg); };

// 1. replay the record
let showdowns = 0;
let allins = 0;
const t0 = Date.now();
for (const h of lib.hands) {
  let run;
  try {
    run = new HandRun(lib, h, { seed: 1, hero: recordPolicy(h) });
  } catch (err) {
    fail(`${h.id}: ${err.message}`);
    continue;
  }
  if (!run.done || !run.onRecord || run.ri !== h.a.length) { fail(`${h.id}: left the record (${run.ri}/${h.a.length})`); continue; }
  const res = run.result();
  res.netAll.forEach((v, s) => { if (Math.abs(v - h.net[s]) > 0.015) fail(`${h.id} seat ${s}: engine ${v}, record ${h.net[s]}`); });
  if (run.table.board.join('') !== h.b.slice(0, 2 * run.table.board.length)) fail(`${h.id}: board ${run.table.board.join('')} vs ${h.b}`);
  if (run.table.log.length !== h.a.length) fail(`${h.id}: ${run.table.log.length} actions, record ${h.a.length}`);
  run.table.log.forEach((a, i) => {
    const r = h.a[i];
    if (a[0] !== r[0] || a[1] !== r[1] || a[2] !== r[2] || Math.abs(a[3] - r[3]) > 0.006 || a[6] !== r[6]) {
      fail(`${h.id} action ${i}: engine ${JSON.stringify(a)} vs record ${JSON.stringify(r)}`);
    }
  });
  // 2. showdown hands as the Python evaluator described them
  for (const [s, cat, top] of h.sd) {
    const sc = evalCards([...split(h.h[s]), ...split(h.b)]);
    if (category(sc) !== cat || topRanks(sc) !== top) fail(`${h.id} seat ${s}: ${category(sc)} ${topRanks(sc)} vs ${cat} ${top}`);
    showdowns++;
  }
  if (res.allinEV) allins++;
}
console.log(`replayed ${lib.hands.length} hands in ${Date.now() - t0} ms; ${showdowns} showdown hands checked; ${allins} all-in run-outs`);

// 3. handtype port, and categories of quiz spots
let labels = 0;
const cats = {};
for (const h of main.hands) {
  for (const q of h.q) {
    const st = h.a[q[0]][1];
    const lab = q[6];
    if (st > 0 && lab) {
      const board = split(h.b).slice(0, [0, 3, 4, 5][st]);
      const m = made(h.h[h.hero], board);
      const d = draws(h.h[h.hero], board).join('+');
      if (m !== lab[1] || d !== lab[3]) fail(`${h.id} action ${q[0]}: made ${m}/${d} vs ${lab[1]}/${lab[3]}`);
      labels++;
    }
    const c = E.spotCategory(h, q);
    if (!E.CATEGORIES.includes(c)) fail(`${h.id}: unknown category ${c}`);
    cats[c] = (cats[c] || 0) + 1;
  }
}
console.log(`${labels} hand labels match pokerlab/handtype.py; quiz spots by category: ${JSON.stringify(cats)}`);

// 3b. optional: the model's keys for recorded decisions, as pokerlab/oppmodel.py computed them
// (tests/test_engine.py writes the file): {hand id: [[action index, preflop keys | postflop key], ...]}
if (process.argv[2]) {
  const want = JSON.parse(fs.readFileSync(process.argv[2]));
  let n = 0;
  for (const [id, rows] of Object.entries(want)) {
    const h = lib.byId.get(id);
    const at = new Map(rows.map(([i, k]) => [i, k]));
    const b = split(h.b);
    const tb = new E._.Table(h.s.map(E._.toChips), h.bl.map(E._.toChips), h.h,
      (st) => (st === 1 ? b.slice(0, 3) : b.slice(st + 1, st + 2)));
    h.a.forEach((a, i) => {
      if (at.has(i)) {
        const sn = tb.snapshot(a[0]);
        const got = sn.street === 0 ? E._.preflopKeys(sn).join(',')
          : E._.postKey(sn, E._.modelGroup(h.h[a[0]], sn.board, lib.model.v), lib.model.odds);
        if (got !== at.get(i)) fail(`${id} action ${i}: key ${got}, oppmodel.py ${at.get(i)}`);
        n++;
      }
      tb.act(a[0], a[2], a[2] === 'b' || a[2] === 'r' ? E._.toChips(a[4]) : 0);
    });
  }
  console.log(`${n} model keys match pokerlab/oppmodel.py`);
}

// 4. the pros model on random deals
const rng = E._.rngFrom(7);
const DECK = [];
for (const r of '23456789TJQKA') for (const s of 'shdc') DECK.push(r + s);
const st = { hands: 0, vpip: 0, pfr: 0, cbetChances: 0, cbets: 0, vsBetFlop: 0, foldFlop: 0, vsBetRiver: 0, foldRiver: 0, showdowns: 0, sawFlop: 0 };
const policy = lib.policy;
for (let g = 0; g < 6000; g++) {
  const d = DECK.slice();
  for (let i = 0; i < 17; i++) { const j = i + Math.floor(rng() * (d.length - i)); [d[i], d[j]] = [d[j], d[i]]; }
  const rec = { id: `sim/${g}`, p: ['a', 'b', 'c', 'd', 'e', 'f'], h: [0, 1, 2, 3, 4, 5].map((s) => d[2 * s] + d[2 * s + 1]),
    b: d.slice(12, 17).join(''), s: [100, 100, 100, 100, 100, 100], bl: [0.5, 1, 0, 0, 0, 0], hero: 0, a: [], net: [] };
  let run;
  try {
    run = new HandRun(lib, rec, { seed: g, hero: policy, policy, record: false });
  } catch (err) { fail(`model self-play ${g}: ${err.message}`); continue; }
  // stats for every seat, from the table's log
  const tb = run.table;
  const log = tb.log;
  for (let s = 0; s < 6; s++) {
    const pre = log.filter((a) => a[0] === s && a[1] === 0);
    if (!pre.length) continue;
    st.hands++;
    if (pre.some((a) => a[2] === 'c' || a[2] === 'r')) st.vpip++;
    if (pre.some((a) => a[2] === 'r')) st.pfr++;
  }
  // flop c-bet: the last preflop raiser's first flop action when nobody bet before
  const pfa = log.filter((a) => a[1] === 0 && a[2] === 'r').map((a) => a[0]).pop();
  const flop = log.filter((a) => a[1] === 1);
  if (flop.length) st.sawFlop++;
  if (pfa != null) {
    const i = flop.findIndex((a) => a[0] === pfa);
    if (i >= 0 && !flop.slice(0, i).some((a) => a[2] === 'b' || a[2] === 'r')) { st.cbetChances++; if (flop[i][2] === 'b') st.cbets++; }
  }
  for (const [street, key, fk] of [[1, 'vsBetFlop', 'foldFlop'], [3, 'vsBetRiver', 'foldRiver']]) {
    const acts = log.filter((a) => a[1] === street);
    let bets = 0;
    for (const a of acts) {
      if (bets === 1 && a[2] !== 'b') { st[key]++; if (a[2] === 'f') st[fk]++; }
      if (a[2] === 'b' || a[2] === 'r') bets++;
    }
  }
  if (run.result().reason === 'showdown') st.showdowns++;
}
const pct = (a, b) => (b ? (100 * a) / b : NaN);
const ref = sim.ref.pros;
const refPct = (spot, ...keys) => { const f = ref[spot]; const n = Object.values(f).reduce((x, y) => x + y, 0); return pct(keys.reduce((x, k) => x + (f[k] || 0), 0), n); };
const rows = [
  ['VPIP', pct(st.vpip, st.hands), refPct('VPIP', 'yes'), 6],
  ['PFR', pct(st.pfr, st.hands), refPct('PFR', 'yes'), 5],
  ['flop c-bet', pct(st.cbets, st.cbetChances), refPct('flop c-bet', 'bet'), 12],
  ['fold vs flop bet', pct(st.foldFlop, st.vsBetFlop), refPct('vs bet flop', 'fold'), 12],
  ['fold vs river bet', pct(st.foldRiver, st.vsBetRiver), refPct('vs bet river', 'fold'), 15],
];
console.log('pros model playing all six seats, 6,000 random deals (model vs the pros\' real stats):');
for (const [name, got, want, tol] of rows) {
  console.log(`  ${name.padEnd(18)} ${got.toFixed(1).padStart(5)}%  pros ${want.toFixed(1)}%`);
  if (!(Math.abs(got - want) <= tol)) fail(`model ${name}: ${got.toFixed(1)}% vs pros ${want.toFixed(1)}% (tolerance ${tol})`);
}

// 5. a challenge replays the same way from its saved actions, and finishes with scores
const T = E.newTourney(lib, { length: 20, number: 3 });
let played = 0;
const chooser = E._.rngFrom(11);
while (!E.isOver(T)) {
  const run = E.playHand(lib, T);
  while (!run.done) {
    const L = run.view().legal;
    const u = chooser();
    let r;
    if (u < 0.25 && !L.canCheck) r = run.act({ kind: 'fold' });
    else if (u < 0.75 || !L.kind) r = run.act({ kind: L.canCheck ? 'check' : 'call' });
    else r = run.act({ kind: L.kind, to: Math.min(L.maxTo, Math.max(L.minTo, Math.round(L.pot * 70) / 100 + L.streetBet)) });
    if (!r.ok) { fail(`challenge ${run.rec.id}: ${r.err}`); break; }
    if (chooser() < 0.3 && !run.done) { // reload in the middle of the hand
      const before = JSON.stringify(run.view());
      const again = E.playHand(lib, JSON.parse(JSON.stringify(T)));
      if (JSON.stringify(again.view()) !== before) fail(`challenge ${run.rec.id}: resumed hand differs`);
    }
  }
  if (!E.finishHand(T, run)) { fail('finishHand refused'); break; }
  played++;
}
const tot = (k) => T.hands.reduce((x, h) => x + h[k], 0).toFixed(2);
console.log(`challenge #3 of 20 hands, random play: you ${tot('net')}bb (EV ${tot('netEV')}), Pluribus ${tot('bot')}bb, pros model ${tot('base')}bb`);
const R = E.report(lib, T);
if (R.hands !== 20 || R.review.length !== 20 || !R.stats.length || !R.freq.length) fail('report of the random challenge is incomplete');
JSON.stringify(R); // plain data

// 6. playing exactly like Pluribus: never off the record, the duplicate score is exactly zero
const P = E.newTourney(lib, { length: 50, number: 40 });
while (!E.isOver(P)) {
  const run = E.playHand(lib, P);
  while (!run.done) {
    const a = run.rec.a[run.ri];
    const r = run.act({ kind: { f: 'fold', x: 'check', c: 'call', b: 'bet', r: 'raise' }[a[2]], to: a[4] });
    if (!r.ok || r.snapped != null) { fail(`copying Pluribus in ${run.rec.id}: ${JSON.stringify(r)}`); break; }
  }
  E.finishHand(P, run);
}
const RP = E.report(lib, P);
const d = RP.scores.duplicate;
if (RP.offRecord || d.diff !== 0 || d.se !== 0 || RP.leaks.some((l) => l.kind === 'ev') || RP.scores.gto.evLoss !== RP.scores.gto.pluribus) {
  fail(`copying Pluribus: ${JSON.stringify({ off: RP.offRecord, dup: d, gto: RP.scores.gto })}`);
}
if (Math.abs(RP.scores.chips.you - RP.scores.chips.pluribus) > 1e-6) fail('copying Pluribus: chips differ');
if (RP.style.label !== 'balanced-balanced') fail(`copying Pluribus is labelled ${RP.style.label}`);
console.log(`copying Pluribus for 50 hands: duplicate ${d.diff} ± ${d.se}, match ${RP.style.vsPluribus.match}, style ${RP.style.label}`);
void categoryOf;

// 7. carried chips: short stacks leave the record without errors, chips are conserved, and a
// challenge ends with a disqualification when your chips reach 0
const followOrShove = (rec) => (tb, s) => { // the record while it fits your stack, else shove or call
  const L = tb.legal(s);
  const a = rec.a[tb.log.length];
  if (a && a[0] === s) {
    if (a[2] === 'f' || (a[2] === 'x' && L.canCheck) || (a[2] === 'c' && !L.canCheck)) return [a[2], 0];
    if ((a[2] === 'b' || a[2] === 'r') && L.canRaise) return [a[2], Math.max(L.minTo, Math.min(L.maxTo, E._.toChips(a[4])))];
  }
  return [L.canCheck ? 'x' : 'c', 0];
};
let shortRuns = 0;
for (const stack of [7, 30, 160]) {
  for (const h of lib.hands.slice(0, 3000)) {
    try {
      const run = new HandRun(lib, h, { seed: 3, hero: followOrShove(h), heroStack: E._.toChips(stack) });
      const res = run.result();
      if (res.netAll && Math.abs(res.netAll.reduce((x, y) => x + y, 0)) > 0.011) fail(`${h.id} at ${stack}bb: chips not conserved`);
      if (res.net < -stack - 1e-9 || res.net > 500.01) fail(`${h.id} at ${stack}bb: net ${res.net}`);
      shortRuns++;
    } catch (err) { fail(`${h.id} at ${stack}bb: ${err.message}`); }
  }
}
const B = E.newTourney(lib, { length: 100, number: 2, stack: 100 });
while (!E.isOver(B)) {
  if (E.needsRebuy(B)) { // out of chips: buy in again twice, then stop
    if (E.playHand(lib, B) !== null) fail('a hand was dealt while out of chips');
    if (B.rebuys.length < 2) E.rebuy(B); else E.disqualify(B);
    continue;
  }
  const run = E.playHand(lib, B);
  while (!run.done) {
    const L = run.view().legal;
    const r = L.kind ? run.act({ kind: L.kind, to: L.maxTo }) : run.act({ kind: L.canCheck ? 'check' : 'call' });
    if (!r.ok) { fail(`shoving: ${r.err}`); break; }
  }
  if (run.view().stacks[run.hero] > B.stack + 100) fail('stack in view does not match T.stack');
  E.finishHand(B, run);
}
const RB = E.report(lib, B);
const chipsWon = B.hands.reduce((x, h) => x + h.net, 0);
if (!B.busted || B.stack !== 0 || B.bustedAt !== B.hands.length || !RB.busted || RB.hands !== B.bustedAt
  || B.rebuys.length !== 2 || RB.buyins !== 3 || Math.abs(chipsWon - (RB.stackEnd - RB.invested)) > 0.02) {
  fail(`shoving every hand: ${JSON.stringify({ busted: B.busted, stack: B.stack, at: B.bustedAt, played: B.hands.length, rebuys: B.rebuys, chipsWon })}`);
}
console.log(`${shortRuns} hands played with 7/30/160bb; shoving every hand runs out at hands ${B.rebuys.join(', ')} `
  + `(rebuys) and ${B.bustedAt} (DQ); Pluribus's record over that run would run out at ${RB.scores.chips.pluribusBustAt}`);

// 8. practice spots (web/practice.js): PokerEngine.spotRefs gives a quiz spot the references a challenge decision
// at that spot gets in the report. At every quiz spot: the mixes sum to 1, the category is spotCategory's, and
// Pluribus's chart (plu) is there only preflop, for the seats the chart is made from (pokerlab/stats.py): the quiz's
// 'vs open: all' less the big blind's own chart (which stats.py counts in it too), and 'vs 3-bet: as opener' only
// for the opener (spots.py names the spot of a seat that limped or called first after it as well). Each chart is
// Pluribus's record, so over the quiz spots it is used at, its average mix must be what Pluribus did there (the quiz
// leaves out only hands the chart always folds, every one of them); the chart with the big blind's hands in it was
// off by 13 points of folds. At every decision of the challenges above that was still on the record: spotRefs at
// the same action equals the report's decision.
const sum3 = (m) => m.r + m.c + m.f;
const GRP = { f: 'f', x: 'c', c: 'c', b: 'r', r: 'r', fold: 'f', check: 'c', call: 'c', bet: 'r', raise: 'r' };
let refSpots = 0;
let refCharts = 0;
let notOpener = 0;
const chartUse = {}; // chart name -> { n, chart: summed mix, rec: Pluribus's actions by group }
const allG = main.grids['vs open: all'];
const bbG = main.grids['vs open: BB'];
for (const [cls, cell] of Object.entries(bbG)) { // the big blind's chart is a part of 'vs open: all'
  for (const [k, v] of Object.entries(cell)) if (!allG[cls] || !(allG[cls][k] >= v)) fail(`vs open: BB ${cls} ${k} ${v} is not in vs open: all`);
}
for (const h of main.hands) {
  for (const q of h.q) {
    const r = E.spotRefs(lib, h, q);
    const at = `${h.id} action ${q[0]}`;
    refSpots++;
    if (!['r', 'c', 'f'].every((k) => r.pros[k] >= 0) || Math.abs(sum3(r.pros) - 1) > 0.012) fail(`${at}: pros mix ${JSON.stringify(r.pros)}`);
    if (r.category !== E.spotCategory(h, q)) fail(`${at}: category ${r.category} vs ${E.spotCategory(h, q)}`);
    if (h.a[q[0]][1] > 0) {
      if (r.plu !== null) fail(`${at}: a chart postflop`);
      continue;
    }
    const sn = E._.spotSnapshot(h, q);
    const spot = q[5] === 'vs 3-bet: as opener' && sn.opener !== sn.seat ? null : q[5] || null;
    if (spot !== (q[5] || null)) notOpener++;
    if (E._.preflopSpot(sn) !== spot) fail(`${at}: engine spot ${E._.preflopSpot(sn)} vs quiz ${q[5]}`);
    const cls = E._.handClass(h.h[h.hero]);
    let cell = spot && main.grids[spot] ? main.grids[spot][cls] : null;
    let chart = spot;
    // facing an open: the small blind's chart; HJ, CO and BTN each their own for a hand it saw 5 times, else the three
    // seats' together (the big blind has its own spot)
    if (spot === 'vs open: all') {
      const seatCell = main.grids[`vs open: ${sn.pos}`] ? main.grids[`vs open: ${sn.pos}`][cls] : null;
      chart = sn.pos === 'SB' ? 'vs open: SB' : seatCell && Object.values(seatCell).reduce((x, y) => x + y, 0) >= 5 ? `vs open: ${sn.pos}` : 'vs open: IP';
      cell = main.grids[chart] ? main.grids[chart][cls] || null : null;
    }
    const n = cell ? Object.values(cell).reduce((x, y) => x + y, 0) : 0;
    if (!n !== !r.plu) fail(`${at}: chart ${spot} cell ${JSON.stringify(cell)}, plu ${JSON.stringify(r.plu)}`);
    if (r.plu && r.plu.chart !== chart) fail(`${at}: chart ${r.plu.chart}, expected ${chart}`);
    if (r.plu) {
      refCharts++;
      const off = (k) => Math.abs(r.plu[k] - Object.entries(cell).filter(([a]) => GRP[a] === k).reduce((x, [, v]) => x + v, 0) / n) > 0.0006;
      if (r.plu.n !== n || ['r', 'c', 'f'].some(off)) fail(`${at}: chart mix ${JSON.stringify(r.plu)} from ${JSON.stringify(cell)}`);
      const U = chartUse[chart] || (chartUse[chart] = { n: 0, chart: { r: 0, c: 0, f: 0 }, rec: { r: 0, c: 0, f: 0 } });
      U.n++;
      for (const k of 'rcf') U.chart[k] += r.plu[k];
      U.rec[GRP[h.a[q[0]][2]]]++;
    }
  }
}
const pc3 = (m, n) => ['r', 'c', 'f'].map((k) => (100 * m[k] / n).toFixed(1)).join('/');
/* A chart read for every hand it covers is, averaged over those quiz spots, what Pluribus did there. The three in-position
   seats' chart is read only for hands one seat saw fewer than 5 times, so there it averages the other two seats in too:
   it is held to 3 points. */
for (const [spot, U] of Object.entries(chartUse)) {
  const gap = Math.max(...['r', 'c', 'f'].map((k) => Math.abs(U.chart[k] - U.rec[k]) / U.n));
  if (gap > (spot === 'vs open: IP' ? 0.03 : 0.005)) fail(`chart ${spot} at its ${U.n} quiz spots: average r/c/f ${pc3(U.chart, U.n)}, Pluribus did ${pc3(U.rec, U.n)}`);
}
if (!chartUse['vs open: SB'] || !chartUse['vs open: IP'] || !chartUse['vs open: BTN'] || !chartUse['vs 3-bet: as opener'] || notOpener < 1) fail('no spots to check the charts at');
console.log(`charts at the quiz spots they are used at, average r/c/f against what Pluribus did there: ${Object.entries(chartUse)
  .map(([s, U]) => `${s} (${U.n}) ${pc3(U.chart, U.n)} vs ${pc3(U.rec, U.n)}`).join('; ')}; ${notOpener} spots named 'vs 3-bet: as opener' for a seat that did not open get no chart`);
let refDecisions = 0;
for (const RR of [R, RP]) {
  for (const rv of RR.review) {
    const rec = lib.byId.get(rv.id);
    const heroActs = rec.a.map((a, i) => (a[0] === rec.hero ? i : -1)).filter((i) => i >= 0);
    rv.decisions.forEach((d, k) => {
      if (!d.onRecord) return; // (off the record, the table is not the record's)
      const got = JSON.stringify(E.spotRefs(lib, rec, [heroActs[k]]));
      const want = JSON.stringify({ category: d.category, pros: d.pros, plu: d.plu });
      if (got !== want) fail(`${rv.id} decision ${k}: spotRefs ${got} vs report ${want}`);
      refDecisions++;
    });
  }
}
if (refDecisions < 100) fail(`only ${refDecisions} challenge decisions to compare spotRefs with`);
console.log(`spotRefs at ${refSpots} quiz spots (${refCharts} with Pluribus's chart) and at ${refDecisions} challenge decisions on the record`);

// 7. The practical layer (PokerEngine.practical) at the first 300 heads-up postflop quiz spots facing a bet: an equity
// and a range that add up, the price of a call, and on the river this time's result as the cards say; one spot fixed.
{
  let n = 0;
  let river = 0;
  for (const h of main.hands) {
    for (const q of h.q) {
      if (n >= 300) break;
      const a = h.a[q[0]];
      if (a[1] === 0 || !(q[2] > 0)) continue;
      const P = E.practical(lib, h, q[0]);
      if (!P || P.multiway) continue;
      n++;
      const at = `${h.id} action ${q[0]}`;
      const tot = Object.values(P.groups).reduce((x, y) => x + y, 0);
      if (!(P.eq >= 0 && P.eq <= 1) || Math.abs(tot - 1) > 0.01) fail(`${at}: practical eq ${P.eq}, groups sum ${tot}`);
      if (Math.abs(P.need - P.call / (P.pot + P.call)) > 0.001) fail(`${at}: practical need ${P.need} vs ${P.call}/(${P.pot}+${P.call})`);
      if (P.street === 3 && P.actual) {
        river++;
        const board = split(h.b);
        const me = evalCards([...split(h.h[h.hero]), ...board]);
        const him = evalCards([...split(P.actual.hole), ...board]);
        const win = me > him ? 1 : me === him ? 0.5 : 0;
        if (P.actual.win !== win) fail(`${at}: practical says a call ${P.actual.win}, the cards ${win}`);
      }
    }
  }
  const P = E.practical(lib, lib.byId.get('100/37'), 12);
  if (!P || P.eq !== 0.341 || P.need !== 0.25 || P.ev !== 1.82 || !P.actual || P.actual.win !== 1) fail(`practical 100/37 action 12: ${JSON.stringify(P)}`);
  if (E.practicalVerdict(P, 'call') !== 'right' || E.practicalVerdict(P, 'fold') !== 'wrong') fail('practicalVerdict 100/37');
  console.log(`practical layer at ${n} heads-up spots facing a bet (${river} on the river) adds up`);
}

// 9. Opponent styles (web/data/styles.json): a challenge against every table plays to the end with legal actions, every
//    other seat holds a kind of the table's mix (each kind alone at its own table), nothing follows the record, Pluribus's
//    result is left out of the report, and the report replays the same from a copy of the saved challenge. A challenge
//    against the pros is the same object as before (no style fields).
const stylesPath = path.join(WEB, 'styles.json');
if (fs.existsSync(stylesPath)) {
  const styles = JSON.parse(fs.readFileSync(stylesPath));
  const slib = E.library(main, sim, styles);
  const plain = E.newTourney(slib, { length: 50, number: 1 });
  if ('style' in plain || 'sv' in plain) fail('a challenge against the pros has style fields');
  const heroMove = (v, k) => { const L = v.legal; return k % 7 === 3 && L.kind ? { kind: L.kind, to: Math.min(L.maxTo, Math.max(L.minTo, 3 * L.toCall || 2.5)) }
    : L.canCheck ? { kind: 'check' } : L.toCall <= 3 ? { kind: 'call' } : { kind: 'fold' }; };
  const lines = [];
  for (const [key, tab] of Object.entries(styles.tables)) {
    const T = E.newTourney(slib, { length: 50, number: 3, style: key });
    if (T.style !== key || T.sv !== styles.v) { fail(`${key}: the challenge does not name its table`); continue; }
    const kinds = new Set();
    let k = 0;
    try {
      while (!E.isOver(T)) {
        if (E.needsRebuy(T)) { E.rebuy(T); continue; }
        const run = E.playHand(slib, T);
        let v = run.view();
        if (run.offAt !== 0) fail(`${key} ${v.id}: the hand follows the record`);
        v.styles.forEach((x, s) => { if (s === v.hero ? x !== null : !(tab.mix[x] > 0)) fail(`${key} ${v.id}: seat ${s} is ${x}`); if (x) kinds.add(x); });
        while (!v.done) { const r = run.act(heroMove(v, k++)); if (!r.ok) { fail(`${key}: illegal ${JSON.stringify(heroMove(v, k))}`); break; } v = run.view(); }
        E.finishHand(T, run);
      }
    } catch (err) { fail(`${key}: ${err.message}`); continue; }
    const R = E.report(slib, T);
    const R2 = E.report(slib, JSON.parse(JSON.stringify(T)));
    if (JSON.stringify(R.review) !== JSON.stringify(R2.review)) fail(`${key}: the report does not replay the same`);
    if (R.scores.duplicate !== null || R.scores.chips.pluribus !== null) fail(`${key}: the report compares with Pluribus's record`);
    if (!R.table || R.table.id !== key || R.stats.some((x) => !('table' in x))) fail(`${key}: the report misses the table`);
    if (T.hands.some((h) => h.bot !== null)) fail(`${key}: a hand keeps Pluribus's recorded result`);
    lines.push(`${key} ${[...kinds].sort().join('+')} ${R.scores.baseline.diff >= 0 ? '+' : ''}${R.scores.baseline.diff}`);
  }
  console.log(`style tables, 50 hands each (kinds seen, you minus the pros model): ${lines.join('; ')}`);
}

if (fails.length) {
  console.error(`${fails.length} failures`);
  process.exit(1);
}
console.log('engine checks passed');
