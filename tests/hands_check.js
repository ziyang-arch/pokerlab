/* Checks web/handhistory.js (your own hands: reading PokerStars-format text and replaying it).
   Run by tests/test_hands.py, or directly: node tests/hands_check.js [folder of .txt hand histories]
   Needs web/data/pluribus.json and web/data/pluribus-sim.json (python3 scripts/build_web.py).

   1. Round trip: every Pluribus hand in the trainer's data, written out as PokerStars text, reads back as the same
      hand (seats, stacks, blinds, cards, board, every action) with the same result for every seat, and replays
      with the same decisions, kinds of spot and stats as the record itself.
   2. Hands written by hand for what the round trip never has: antes and side pots, a 9-handed table with a player
      sitting out and a returning player's dead blind, heads-up, run it twice, chat lines, names with spaces, and the
      hands that are left out (Omaha, a straddle, a hand you only watched, another site's format), each with the
      numbers worked out by hand.
   3. With a folder argument: every .txt in it is read, with counts by reason for the hands left out, and every hand
      read must replay with the history's own pot and rake. */
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../web/engine.js');
const HH = require('../web/handhistory.js');

const WEB = path.join(__dirname, '..', 'web', 'data');
const lib = E.library(JSON.parse(fs.readFileSync(path.join(WEB, 'pluribus.json'))), JSON.parse(fs.readFileSync(path.join(WEB, 'pluribus-sim.json'))));
const { Table, toChips } = E._;
const fails = [];
const fail = (msg) => { if (fails.length < 30) console.error(`FAIL ${msg}`); fails.push(msg); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- 1. the round trip ---------- */
const money = (chips) => { const x = chips / 100; return `$${Number.isInteger(x) ? x : x.toFixed(2)}`; };
const spaced = (cs) => (cs.match(/../g) || []).join(' ');
// A recorded hand as PokerStars would write it, at $0.50/$1 (1bb = $1): seats 1-6 from the small blind.
function writePS(h, hid) {
  const n = h.p.length;
  const L = [`PokerStars Hand #${hid}:  Hold'em No Limit ($0.50/$1 USD) - 2019/07/11 12:${String(hid % 60).padStart(2, '0')}:00 ET`,
    `Table 'Pluribus' 6-max Seat #${n} is the button`];
  h.p.forEach((nm, i) => L.push(`Seat ${i + 1}: ${nm} (${money(toChips(h.s[i]))} in chips)`));
  L.push(`${h.p[0]}: posts small blind ${money(toChips(h.bl[0]))}`, `${h.p[1]}: posts big blind ${money(toChips(h.bl[1]))}`, '*** HOLE CARDS ***',
    `Dealt to ${h.p[h.hero]} [${spaced(h.h[h.hero])}]`);
  const b = h.b.match(/../g) || [];
  const tb = new Table(h.s.map(toChips), h.bl.map(toChips), h.h, (st) => (st === 1 ? b.slice(0, 3) : b.slice(st + 1, st + 2)));
  let street = 0;
  const heads = ['', `*** FLOP *** [${b.slice(0, 3).join(' ')}]`, `*** TURN *** [${b.slice(0, 3).join(' ')}] [${b[3]}]`,
    `*** RIVER *** [${b.slice(0, 4).join(' ')}] [${b[4]}]`];
  const toStreet = (st) => { while (street < st) { street += 1; L.push(heads[street]); } };
  for (const [s, st, k, add, to, , allin] of h.a) {
    toStreet(st);
    const tail = allin ? ' and is all-in' : '';
    if (k === 'f') L.push(`${h.p[s]}: folds`);
    else if (k === 'x') L.push(`${h.p[s]}: checks`);
    else if (k === 'c') L.push(`${h.p[s]}: calls ${money(toChips(add))}${tail}`);
    else if (k === 'b') L.push(`${h.p[s]}: bets ${money(toChips(to))}${tail}`);
    else L.push(`${h.p[s]}: raises ${money(toChips(to) - tb.level)} to ${money(toChips(to))}${tail}`);
    tb.act(s, k === 'b' ? 'r' : k, k === 'b' || k === 'r' ? toChips(to) : 0);
  }
  if (tb.runoutFrom != null) toStreet(3);
  const alive = tb.alive();
  const top = Math.max(...tb.total);
  const second = Math.max(...tb.total.filter((_, i) => i !== tb.total.indexOf(top)));
  const giver = tb.total.indexOf(top);
  const back = top - second;
  const pay = tb.payouts();
  if (alive.length > 1) { L.push('*** SHOW DOWN ***'); alive.forEach((s) => L.push(`${h.p[s]}: shows [${spaced(h.h[s])}] (a hand)`)); }
  if (back > 0) L.push(`Uncalled bet (${money(back)}) returned to ${h.p[giver]}`);
  pay.forEach((x, s) => { const c = x - (s === giver ? back : 0); if (c > 0) L.push(`${h.p[s]} collected ${money(c)} from pot`); });
  L.push('*** SUMMARY ***', `Total pot ${money(tb.pot - back)} | Rake $0`);
  if (b.length) L.push(`Board [${b.join(' ')}]`);
  h.p.forEach((nm, i) => L.push(`Seat ${i + 1}: ${nm}${alive.includes(i) && alive.length > 1 ? ` showed [${spaced(h.h[i])}] and won (${money(pay[i])})` : ' folded'}`));
  return L.join('\n');
}

let trips = 0;
const t0 = Date.now();
const texts = [];
lib.hands.forEach((h, k) => {
  const hid = 1000 + k;
  const text = writePS(h, hid);
  texts.push(text);
  const r = HH.read(text);
  if (r.hands.length !== 1) { fail(`${h.id}: read ${r.hands.length} hands, skipped ${JSON.stringify(r.skipped)}`); return; }
  const got = r.hands[0];
  const lr = HH.fromLibrary(h);
  for (const key of ['p', 's', 'bl', 'a', 'b', 'hero']) if (!eq(got[key], lr[key])) { fail(`${h.id}: ${key} ${JSON.stringify(got[key])} vs ${JSON.stringify(lr[key])}`); return; }
  if (got.h[got.hero] !== h.h[h.hero]) fail(`${h.id}: hole cards`);
  const a = HH.replay(got, { lib });
  const b = HH.replay(lr, { lib });
  if (!a.ok || !b.ok) { fail(`${h.id}: replay ${a.err || ''} ${b.err || ''}`); return; }
  // (the record's results are rounded to 0.01bb: an odd chip in a split pot can differ by one)
  if (Math.abs(a.net - toChips(h.net[h.hero])) > 1) fail(`${h.id}: net ${a.net} vs ${toChips(h.net[h.hero])}`);
  if (a.check.pot !== 0) fail(`${h.id}: pot off by ${a.check.pot}`);
  if (!eq(a.stats, b.stats)) fail(`${h.id}: stats differ`);
  if (!eq(a.decisions.map((d) => [d.i, d.k, d.cat, d.pre, d.plu && d.plu.n]), b.decisions.map((d) => [d.i, d.k, d.cat, d.pre, d.plu && d.plu.n]))) fail(`${h.id}: decisions differ`);
  // each decision's spot is the quiz's own (PokerEngine.spotSnapshot): same kind of spot, chart and pros model mix
  for (const d of a.decisions) {
    const ref = E.spotRefs(lib, h, [d.i]);
    const pm = (m) => [m.f, m.c, m.r].map((x) => Math.round(x * 1000));
    if (ref.category !== d.cat || !eq(pm(ref.pros), pm(d.pros)) || (ref.plu ? !d.plu || ref.plu.n !== d.plu.n : !!d.plu)) {
      fail(`${h.id} action ${d.i}: refs ${JSON.stringify(ref)} vs ${d.cat} ${JSON.stringify(d.pros)} ${JSON.stringify(d.plu)}`);
      break;
    }
  }
  trips += 1;
});
// All of them in one text, as a tracker's export would be: the same hands come back.
const all = HH.read(texts.join('\n\n\n'));
if (all.hands.length !== lib.hands.length) fail(`one text: ${all.hands.length} of ${lib.hands.length} hands`);
console.log(`round trip: ${trips} of ${lib.hands.length} hands read back and replayed alike (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

/* ---------- 2. hands written by hand ---------- */
const one = (text, what) => {
  const r = HH.read(text);
  if (r.hands.length !== 1) { fail(`${what}: ${r.hands.length} hands, skipped ${JSON.stringify(r.skipped)}, other ${JSON.stringify(r.other)}`); return null; }
  return r.hands[0];
};
const near = (x, y, what) => { if (x !== y) fail(`${what}: ${x}, expected ${y}`); };

// A 9-seat table, 8 dealt in: seat 4 sits out, seat 6 comes back posting the small and big blinds. You (seat 5, a
// space in your name) open from UTG+1, the CO 3-bets, you call, check the flop and fold to its bet.
const nineMax = `\uFEFFPokerStars Hand #200000001:  Hold'em No Limit ($0.25/$0.50 USD) - 2026/12/20 21:05:11 ET\r
Table 'Kleopatra III' 9-max Seat #9 is the button\r
Seat 1: alpha ($50 in chips)\r
Seat 2: beta ($61.25 in chips)\r
Seat 3: gamma ($48 in chips)\r
Seat 4: delta ($50 in chips) is sitting out\r
Seat 5: Big Fish 77 ($50 in chips)\r
Seat 6: epsilon ($30 in chips)\r
Seat 7: zeta ($50 in chips)\r
Seat 8: eta ($75.50 in chips)\r
Seat 9: theta ($50 in chips)\r
alpha: posts small blind $0.25\r
beta: posts big blind $0.50\r
epsilon: posts small & big blinds $0.75\r
*** HOLE CARDS ***\r
Dealt to Big Fish 77 [Qs Qh]\r
gamma: folds\r
Big Fish 77: raises $1 to $1.50\r
epsilon: calls $1\r
zeta: folds\r
eta said, "gamma: raises $9 to $10"\r
eta: raises $3.50 to $5\r
theta: folds\r
alpha: folds\r
beta: folds\r
Big Fish 77: calls $3.50\r
epsilon: folds\r
*** FLOP *** [Ah 7d 2c]\r
Big Fish 77: checks\r
eta: bets $6\r
Big Fish 77: folds\r
Uncalled bet ($6) returned to eta\r
eta collected $11.90 from pot\r
eta: doesn't show hand\r
*** SUMMARY ***\r
Total pot $12.50 | Rake $0.60\r
Board [Ah 7d 2c]\r
Seat 1: alpha (small blind) folded before Flop\r
Seat 5: Big Fish 77 folded on the Flop\r
Seat 8: eta collected ($11.90)\r
`;
let r = one(nineMax, 'nine-max');
if (r) {
  const a = HH.replay(r, { lib });
  if (!a.ok) fail(`nine-max: replay ${a.err} at ${a.at}`);
  else {
    near(r.p.join(','), 'alpha,beta,gamma,Big Fish 77,epsilon,zeta,eta,theta', 'nine-max seats');
    near(r.dead.join(','), '0,0,0,0,25,0,0,0', 'nine-max dead blind');
    near(`${a.pos}/${a.as}/${a.scope}`, 'UTG+1/EP/approx', 'nine-max seat');
    near(a.net, -500, 'nine-max net');
    near(a.check.pot, 0, 'nine-max pot');
    near(JSON.stringify([a.stats.vpip, a.stats.pfr, a.stats.open, a.stats.foldTo3, a.stats.foldToCbet, a.stats.wtsd, a.stats.threeBet]),
      JSON.stringify([[1, 1], [1, 1], [1, 1], [1, 0], [1, 1], [1, 0], [0, 0]]), 'nine-max stats');
    near(a.decisions.map((d) => `${d.k}:${d.cat}`).join(' '), 'r:pre-open-early c:pre-vs-3bet x:lead-flop f:vsbet-flop', 'nine-max decisions');
    near(a.decisions[0].plu, null, 'nine-max: no chart for an early full-ring seat');
  }
}

// A tournament with antes, 4 of 6 seats taken: you (CO) open, the button and the big blind go all in, you call
// with aces against kings and 8-7 suited and win the main pot and the side pot: 3925 won, 1500 put in.
const antes = `PokerStars Hand #200000002: Tournament #3000001, $10+$1 USD Hold'em No Limit - Level V (100/200) - 2026/12/21 1:02:03 ET
Table '3000001 7' 6-max Seat #6 is the button
Seat 1: one (3000 in chips)
Seat 3: three (1500 in chips)
Seat 4: Hero (5000 in chips)
Seat 6: six (800 in chips, $5 bounty)
one: posts the ante 25
three: posts the ante 25
Hero: posts the ante 25
six: posts the ante 25
one: posts small blind 100
three: posts big blind 200
*** HOLE CARDS ***
Dealt to Hero [Ah Ad]
Hero: raises 300 to 500
six: raises 275 to 775 and is all-in
one: folds
three: raises 700 to 1475 and is all-in
Hero: calls 975
*** FLOP *** [2c 9h Jd]
*** TURN *** [2c 9h Jd] [3s]
*** RIVER *** [2c 9h Jd 3s] [4h]
*** SHOW DOWN ***
three: shows [Kc Kd] (a pair of Kings)
Hero: shows [Ah Ad] (a pair of Aces)
Hero collected 1400 from side pot
six: shows [7s 8s] (high card Jack)
Hero collected 2525 from main pot
*** SUMMARY ***
Total pot 3925 Main pot 2525. Side pot 1400. | Rake 0
Board [2c 9h Jd 3s 4h]
Seat 1: one (small blind) folded before Flop
Seat 3: three (big blind) showed [Kc Kd] and lost with a pair of Kings
Seat 4: Hero showed [Ah Ad] and won (3925) with a pair of Aces
Seat 6: six (button) showed [7s 8s] and lost with high card Jack
`;
r = one(antes, 'antes');
if (r) {
  const a = HH.replay(r, { lib });
  if (!a.ok) fail(`antes: replay ${a.err} at ${a.at}`);
  else {
    near(`${r.fmt}/${r.bb}/${r.dead.join(',')}`, 'mtt/20000/2500,2500,2500,2500', 'antes record');
    near(`${a.pos}/${a.scope}`, 'CO/none', 'antes seat and scope (15bb)');
    near(a.net, 242500, 'antes net (3925 won less 1500 put in, ante included)');
    near(a.check.pot, 0, 'antes pot');
    if (!(a.allin && a.adj < a.net && a.adj > 0)) fail(`antes: all-in adjusted ${a.adj} vs net ${a.net}`);
    near(a.decisions.map((d) => `${d.k}:${d.cat}`).join(' '), 'r:pre-open-late c:pre-other', 'antes decisions');
  }
}

// Heads-up: the button posts the small blind and acts first before the flop, last after it.
const hu = `PokerStars Hand #200000003:  Hold'em No Limit ($1/$2 USD) - 2026/12/22 10:00:00 ET
Table 'Duo' 2-max Seat #2 is the button
Seat 1: Hero ($200 in chips)
Seat 2: villain ($350.40 in chips)
villain: posts small blind $1
Hero: posts big blind $2
*** HOLE CARDS ***
Dealt to Hero [7c 7d]
villain: raises $4 to $6
Hero: calls $4
*** FLOP *** [Kh 7s 2d]
Hero: checks
villain: bets $4
Hero: raises $10 to $14
villain: calls $10
*** TURN *** [Kh 7s 2d] [3c]
Hero: bets $25
villain: folds
Uncalled bet ($25) returned to Hero
Hero collected $39 from pot
*** SUMMARY ***
Total pot $40 | Rake $1
Board [Kh 7s 2d 3c]
`;
r = one(hu, 'heads-up');
if (r) {
  const a = HH.replay(r, { lib });
  if (!a.ok) fail(`heads-up: replay ${a.err} at ${a.at}`);
  else {
    near(`${r.p.join(',')}/${a.pos}/${a.scope}`, 'villain,Hero/BB/none', 'heads-up seats');
    near(a.net, 1900, 'heads-up net (+$19)');
    near(a.check.pot, 0, 'heads-up pot');
    // (the turn bet follows your flop raise: the engine calls it a continuation bet, as the quiz does)
    near(a.decisions.map((d) => d.cat).join(' '), 'pre-vs-open-bb lead-flop vsbet-flop cbet-turn', 'heads-up decisions');
  }
}

// Run it twice after an all-in on the turn: read, but no all-in adjustment (the result is the two boards').
const twice = `PokerStars Hand #200000004:  Hold'em No Limit ($0.50/$1 USD) - 2026/12/22 11:00:00 ET
Table 'Twice' 6-max Seat #3 is the button
Seat 1: a1 ($100 in chips)
Seat 2: Hero ($100 in chips)
Seat 3: c3 ($100 in chips)
a1: posts small blind $0.50
Hero: posts big blind $1
*** HOLE CARDS ***
Dealt to Hero [Ah Kh]
c3: raises $2 to $3
a1: folds
Hero: calls $2
*** FLOP *** [Qh Jh 2c]
Hero: checks
c3: bets $4
Hero: raises $93 to $97 and is all-in
c3: calls $93
*** FIRST TURN *** [Qh Jh 2c] [2s]
*** FIRST RIVER *** [Qh Jh 2c 2s] [Td]
*** SECOND TURN *** [Qh Jh 2c] [5d]
*** SECOND RIVER *** [Qh Jh 2c 5d] [8c]
*** FIRST SHOW DOWN ***
Hero: shows [Ah Kh] (a straight, Ten to Ace)
c3: shows [Qd Qs] (a full house, Queens full of Deuces)
c3 collected $98.75 from pot
*** SECOND SHOW DOWN ***
c3 collected $98.75 from pot
*** SUMMARY ***
Hand was run twice
Total pot $200.50 | Rake $3
`;
r = one(twice, 'run twice');
if (r) {
  const a = HH.replay(r, { lib });
  if (!a.ok) fail(`run twice: replay ${a.err} at ${a.at}`);
  else {
    near(`${r.rit}/${a.allin}/${a.net}/${a.adj}`, 'true/false/-10000/-10000', 'run twice');
    near(a.check.pot, 0, 'run twice pot');
  }
}

// Left out, each for its reason; another site's file is named.
const omaha = 'PokerStars Hand #200000005:  Omaha Pot Limit ($0.10/$0.25 USD) - 2026/11/30 15:42:16 ET\nTable \'X\' 6-max Seat #1 is the button\n';
const straddle = hu.replace('#200000003', '#200000006').replace('Hero: posts big blind $2\n', 'Hero: posts big blind $2\nvillain: posts straddle $4\n');
const watched = hu.replace('#200000003', '#200000007').replace('Dealt to Hero [7c 7d]\n', '');
const gg = 'Poker Hand #RC100000001: Hold\'em No Limit ($0.05/$0.1) - 2026/11/06 22:11:30\nTable \'RushAndCash1\' 6-max Seat #1 is the button\n';
r = HH.read([omaha, straddle, watched, gg, nineMax].join('\n'));
near(JSON.stringify([r.hands.length, r.skipped, r.other]), JSON.stringify([1, { game: 1, straddle: 1, noHero: 1 }, { gg: 1 }]), 'left out');
near(JSON.stringify(r.heroes), JSON.stringify({ 'Big Fish 77': 1 }), 'heroes');

// A file's records (My hands' JSON): every record read passes HandHistory.valid, a JSON round trip too, and one
// with text that is not what read() writes (a name too long, markup for cards or a date) does not.
{
  const recs = [...HH.read(nineMax).hands, ...HH.read(antes).hands, ...HH.read(hu).hands, ...HH.read(twice).hands, ...all.hands.slice(0, 200)];
  const bad = recs.filter((x) => !HH.valid(JSON.parse(JSON.stringify(x))));
  if (bad.length) fail(`valid: ${bad.length} records read are not valid, e.g. ${bad[0].id}`);
  const tamper = [(x) => { x.h[x.hero] = '<img'; }, (x) => { x.date = '<b>'; }, (x) => { x.b = 'AhKd"x'; }, (x) => { x.cur = '<'; },
    (x) => { x.p[0] = 'x'.repeat(61); }, (x) => { x.a[0][2] = 'z'; }, (x) => { x.net = [0]; }, (x) => { x.id = 'ps:1<'; }];
  tamper.forEach((f, k) => { const x = JSON.parse(JSON.stringify(recs[0])); f(x); if (HH.valid(x)) fail(`valid: tampered record ${k} passed`); });
}

// Days in a row (web/app.js streakOf, taken out of the page's script): today counts once, yesterday's run still stands
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');
  const streakOf = new Function(`${src.match(/const dayNo = [^\n]*\n/)[0]}${src.match(/function streakOf[\s\S]*?\n}\n/)[0]}return streakOf;`)();
  const now = new Date(2026, 10, 3, 9).getTime(); // (3 November; the clocks go back on the 1st in the US)
  const at = (...days) => days.map((d) => [new Date(2026, 9, 31 + d, 12).getTime()]); // day 0 is 31 October, 3 is today
  const run = (list) => { const x = streakOf(list, now); return x.streak + (x.today ? 't' : ''); };
  near([[], at(3), at(2), at(1), at(-1, 0, 0, 1, 2, 3, 3), at(-2, 0, 1, 2), at(2, 4), [null], [['x']]].map(run).join(' '), '0 1t 1 0 5t 3 1 0 0', 'days in a row');
}

/* ---------- 3. a folder of real histories ---------- */
const dir = process.argv[2];
if (dir) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.txt'));
  const tot = { hands: 0, skipped: {}, other: {}, potOff: 0, scope: {}, replayFail: 0 };
  for (const f of files) {
    let buf = fs.readFileSync(path.join(dir, f));
    let text = buf.toString('utf8');
    if (text.includes('\uFFFD')) text = buf.toString('latin1');
    const res = HH.read(text);
    tot.hands += res.hands.length;
    for (const [k, v] of Object.entries(res.skipped)) tot.skipped[k] = (tot.skipped[k] || 0) + v;
    for (const [k, v] of Object.entries(res.other)) tot.other[k] = (tot.other[k] || 0) + v;
    for (const h of res.hands) {
      const a = HH.replay(h, { lib });
      if (!a.ok) { tot.replayFail += 1; continue; }
      tot.scope[a.scope] = (tot.scope[a.scope] || 0) + 1;
      if (a.check.pot != null && a.check.pot !== 0 && !h.cash) { tot.potOff += 1; if (tot.potOff <= 5) console.log(`  pot off by ${a.check.pot}: ${f} ${h.id}`); }
    }
  }
  console.log(`folder: ${files.length} files, ${tot.hands} hands read; left out ${JSON.stringify(tot.skipped)}; other sites ${JSON.stringify(tot.other)}; scope ${JSON.stringify(tot.scope)}; pot mismatches ${tot.potOff}`);
  if (tot.replayFail) fail(`folder: ${tot.replayFail} hands read but not replayed`);
}

if (fails.length) { console.error(`${fails.length} failures`); process.exit(1); }
console.log('hands_check: all good');
