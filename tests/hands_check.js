/* Checks web/handhistory.js (your own hands: reading PokerStars-format text and replaying it) and web/formats.js (the
   other sites' formats).
   Run by tests/test_hands.py, or directly: node tests/hands_check.js [folder of .txt hand histories]
   Needs web/data/pluribus.json and web/data/pluribus-sim.json (python3 scripts/build_web.py).

   1. Round trip: every Pluribus hand in the trainer's data, written out as PokerStars text, reads back as the same
      hand (seats, stacks, blinds, cards, board, every action) with the same result for every seat, and replays
      with the same decisions, kinds of spot and stats as the record itself.
   2. Hands written by hand for what the round trip never has: antes and side pots, a 9-handed table with a player
      sitting out and a returning player's dead blind, heads-up, run it twice, chat lines, names with spaces, and the
      hands that are left out (Omaha, a straddle, a hand you only watched, another site's format), each with the
      numbers worked out by hand.
   3. The same 10,000 hands typed in (web/entry.js's way: blank, where, settle), as the trainer's own record again
      (toLibrary) and as links (toLink, fromLink): the same hand and the same result for every seat each time. Showdowns
      with cards nobody saw, worked out by hand; links cut short or changed are refused.
   4. The same 10,000 hands written as Winamax, ACR (WPN), Open Hand History and PokerNow write them, each read back as
      the same hand; and what those formats have besides: seats not dealt in, a raise into an all-in, dead blinds, a pot
      nobody contested, run it twice, PokerNow's unnamed "you", GGPoker's hands refused in any of them.
   5. With a folder argument: every hand history in it (.txt, .ohh, .csv) is read, with counts by reason for the hands left out, and every hand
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

/* ---------- 3. typed in, drawn, and shared as a link ---------- */
const nets = (rec) => rec.p.map((_, seat) => HH.replay(rec, { seat, ev: false }).net);
// Hand h (its record rec) typed in by seat `hero` as web/entry.js does it: your cards, then an action or the street's
// cards, whichever where() asks for, until it says the hand is over or you have folded; then the cards shown down
function typeIn(rec, h, hero) {
  const R = HH.blank({ hero, sb: rec.sb, bb: rec.bb, s: rec.s.slice() });
  let i = 0;
  for (let guard = 0; guard < 400; guard++) {
    const w = HH.where(R);
    if (w.need === 'hole') R.h[hero] = h.h[hero];
    else if (w.need === 'board') R.b += h.b.slice(R.b.length, R.b.length + 2 * w.k);
    else if (w.need === 'act') {
      const [s, st, k, x] = rec.a[i++];
      if (w.tb.toAct !== s || w.tb.street !== st) return null;
      R.a.push([s, st, k, k === 'c' ? w.tb.legal(s).call : x]);
    } else {
      if (w.tb.over && w.tb.alive().length > 1) for (const s of w.tb.alive()) R.h[s] = h.h[s];
      return HH.settle(R);
    }
  }
  return null;
}
{
  const t1 = Date.now();
  // what a link keeps of a record: everything the replay reads, in the record's own terms
  const kept = (x) => ['s', 'bl', 'dead', 'h', 'hero', 'b', 'a', 'won', 'ret', 'rake', 'sb', 'bb', 'fmt', 'cur', 'play', 'rit', 'cash'].map((k) => x[k]);
  let longest = 0;
  let total = 0;
  const link = (rec, what) => {
    const text = HH.toLink(rec);
    longest = Math.max(longest, text.length); total += text.length;
    const back = HH.fromLink(text);
    if (!/^[\w.-]+$/.test(text)) fail(`${what}: a link with characters a URL would escape: ${text}`);
    if (!back || !eq(kept(back), kept(rec))) { fail(`${what}: link ${text} reads back as ${JSON.stringify(back)}`); return null; }
    const a = HH.replay(rec, { lib });
    const c = HH.replay(back, { lib });
    if (!eq([a.net, a.adj, a.sd, a.scope, a.stats, a.decisions], [c.net, c.adj, c.sd, c.scope, c.stats, c.decisions])) fail(`${what}: the link's hand replays differently`);
    return text;
  };
  all.hands.forEach((rec, k) => {
    const h = lib.hands[k];
    // typed in by Pluribus, who often folds before the end: the same decisions and the same result; and by a seat that
    // stays to the end: the whole hand, and every seat's result
    // (the record's results are rounded to 0.01bb: an odd chip in a split pot can differ by one)
    const near1 = (x, s) => Math.abs(x - toChips(h.net[s])) <= 1;
    const R = typeIn(rec, h, h.hero);
    const stayed = h.p.findIndex((_, s) => !h.a.some((x) => x[0] === s && x[2] === 'f'));
    const W = typeIn(rec, h, stayed);
    if (!R || !W) fail(`${h.id}: typed in, asked for something else than the record has`);
    else {
      const [x, y] = [HH.replay(R, { lib }), HH.replay(rec, { lib })];
      if (!HH.valid(R) || !near1(x.net, h.hero) || !eq([x.decisions, x.stats, x.sd], [y.decisions, y.stats, y.sd])) fail(`${h.id}: typed in, net ${x.net} vs ${h.net[h.hero]}`);
      if (!HH.valid(W) || !eq(W.a, rec.a) || !nets(W).every(near1)) fail(`${h.id}: typed in to the end, results ${nets(W)} vs ${h.net}`);
      const cut = HH.toLibrary(R);
      if (Math.abs(cut.net[h.hero] - h.net[h.hero]) > 0.011 || cut.net.some((v, s) => v == null && s === h.hero)) fail(`${h.id}: typed in, drawn with net ${cut.net}`);
    }
    const d = HH.toLibrary(rec);
    const bare = (a) => a.map((x) => x.filter((_, i) => i !== 5)); // (the size, a share of the pot: Python rounds 0.625 down)
    if (!eq([d.p, d.h[d.hero], d.b, d.s, d.bl, d.hero, bare(d.a), d.sd], [h.p, h.h[h.hero], h.b, h.s, h.bl, h.hero, bare(h.a), h.sd])
      || d.a.some((x, i) => Math.abs(x[5] - h.a[i][5]) > 0.011) || d.net.some((x, s) => Math.abs(x - h.net[s]) > 0.011)) {
      fail(`${h.id}: toLibrary gives another hand`);
    }
    link(rec, h.id);
  });
  console.log(`typed in, drawn and linked: ${all.hands.length} hands; a link has ${Math.round(total / all.hands.length)} characters on average, ${longest} at most (${((Date.now() - t1) / 1000).toFixed(1)} s)`);

  // antes and a tournament, cents, a dead blind, run twice, heads-up: links too, and no name or number in them
  for (const [text, what] of [[nineMax, 'nine-max'], [antes, 'antes'], [hu, 'heads-up'], [twice, 'run twice']]) {
    const rec = one(text, what);
    const l = link(rec, what);
    if (l && rec.p.concat(rec.hid, rec.date.slice(0, 10), rec.tid || []).some((x) => l.includes(x))) fail(`${what}: the link ${l} names somebody`);
  }
  // cut anywhere or with any one character changed, a link is refused, or (one time in 1.7 million) another whole hand
  const l = HH.toLink(one(antes, 'antes'));
  for (let i = 0; i < l.length; i++) {
    if (HH.fromLink(l.slice(0, i))) fail(`a link cut at ${i} reads`);
    if (HH.fromLink(`${l.slice(0, i)}${l[i] === 'z' ? 'y' : 'z'}${l.slice(i + 1)}`)) fail(`a link changed at ${i} reads`);
  }
  for (const x of ['', '1', '2' + l.slice(1), `${l}.`, 'x'.repeat(5000), null, undefined]) if (HH.fromLink(x)) fail(`not a link, but reads: ${x}`);

  // Cards nobody saw. Blinds 1/2: you (UTG, 200) go all in, the BTN (40) and the BB (100) call all in: a main pot of 121
  // (3 x 40 and the SB's 1), a side pot of 120 (you and the BB) and 100 of yours back.
  const three = () => {
    const R = HH.blank({ hero: 2, sb: 100, bb: 200, s: [20000, 10000, 20000, 4000] });
    R.h[2] = 'AhAd'; R.b = '2c7d9hTsJc';
    R.a = [[2, 0, 'r', 20000], [3, 0, 'c', 4000], [0, 0, 'f', 0], [1, 0, 'c', 9800]];
    return R;
  };
  const res = (R, first) => { HH.settle(R, first); const v = HH.valid(R); return `${nets(R).map((x) => x / 100).join(',')} ${v}`; };
  near(res(three()), '-1,-100,141,-40 true', 'nobody else shows: you win both pots');
  near(res(three(), [3]), '-1,-100,20,81 true', 'the BTN said to win: the main pot; you the side pot');
  near(res(three(), [1]), '-1,141,-100,-40 true', 'the BB said to win: both pots');
  near(res(three(), [2, 3]), '-1,-100,80.5,20.5 true', 'a split with the BTN: half the main pot each, the side pot yours');
  const seen = three(); seen.h[1] = 'KhQd'; // a straight
  near(res(seen), '-1,141,-100,-40 true', 'the BB shows a straight');
  const both = three(); both.h[1] = 'KhQd'; both.h[3] = '3c3d';
  near(res(both, [3]), '-1,141,-100,-40 true', 'every hand seen: the cards decide, whoever was said to win before');
  near(HH.where(three()).need, 'end', 'three all in, the whole board: over');
  // a file's or a link's record: no card twice, nothing won by a hand that folded; a link leaves folded hands out
  const odd = (f) => { const x = JSON.parse(JSON.stringify(HH.settle(both, []))); f(x); return HH.valid(x); };
  near([odd(() => 0), odd((x) => { x.h[1] = 'AhQd'; }), odd((x) => { x.won[0] = 5; })].join(), 'true,false,false', 'valid: a card twice, a folded winner');
  const known = three(); known.h[0] = '7c7s';
  near(HH.fromLink(HH.toLink(HH.settle(known))).h.join(), ',,AhAd,', 'a link: not the cards of a folded hand');
  const short = three(); short.b = '2c7d9h';
  near(`${HH.where(short).need} ${HH.where(short).k}`, 'board 2', 'three all in: the turn and the river still to come');
}

/* ---------- 4. the other formats ---------- */
// What happens in a recorded hand, for each format to write its own way, in bb: ['street', street, the board so far],
// ['act', seat, kind, put in, raised to, had in on the street, all in], ['show', seat], ['back', seat, x], ['win', seat, x]
function events(h) {
  const b = h.b.match(/../g) || [];
  const tb = new Table(h.s.map(toChips), h.bl.map(toChips), h.h, (st) => (st === 1 ? b.slice(0, 3) : b.slice(st + 1, st + 2)));
  const ev = [];
  let street = 0;
  const upTo = (st) => { while (street < st) { street += 1; ev.push(['street', street, b.slice(0, street + 2)]); } };
  for (const [s, st, k, add, to, , allin] of h.a) {
    upTo(st);
    ev.push(['act', s, k, add, to, tb.commit[s] / 100, allin]);
    tb.act(s, k === 'b' ? 'r' : k, k === 'b' || k === 'r' ? toChips(to) : 0);
  }
  if (tb.runoutFrom != null) upTo(3);
  const alive = tb.alive();
  if (alive.length > 1) alive.forEach((s) => ev.push(['show', s]));
  const top = Math.max(...tb.total);
  const giver = tb.total.indexOf(top);
  const back = top - Math.max(...tb.total.filter((_, i) => i !== giver));
  if (back > 0) ev.push(['back', giver, back / 100]);
  tb.payouts().forEach((x, s) => { const c = x - (s === giver ? back : 0); if (c > 0) ev.push(['win', s, c / 100]); });
  return ev;
}
const STREET = ['', 'FLOP', 'TURN', 'RIVER'];
const n2 = (x) => String(Math.round(x * 100) / 100);
const WRITE = {
  wx(h, hid) { // an uncalled bet is collected with the pot, unsaid
    const L = [`Winamax Poker - CashGame - HandId: #${hid}-1-15 - Holdem no limit (0.50€/1€) - 2019/07/11 12:00:00 UTC`,
      `Table: 'Pluribus' 6-max (real money) Seat #${h.p.length} is the button`, ...h.p.map((nm, i) => `Seat ${i + 1}: ${nm} (${h.s[i]}€)`),
      '*** ANTE/BLINDS ***', `${h.p[0]} posts small blind 0.50€`, `${h.p[1]} posts big blind 1€`, `Dealt to ${h.p[h.hero]} [${spaced(h.h[h.hero])}]`, '*** PRE-FLOP *** '];
    let back = [];
    for (const [t, s, x, add, to, was, allin] of events(h)) {
      const end = allin ? ' and is all-in' : '';
      if (t === 'street') L.push(`*** ${STREET[s]} *** [${x.slice(0, s === 1 ? 3 : -1).join(' ')}]${s > 1 ? `[${x[x.length - 1]}]` : ''}`);
      else if (t === 'act') L.push(`${h.p[s]} ${{ f: 'folds', x: 'checks', c: `calls ${n2(add)}€${end}`, b: `bets ${n2(add)}€${end}`, r: `raises ${n2(to - was)}€ to ${n2(to)}€${end}` }[x]}`);
      else if (t === 'show') L.push(`${h.p[s]} shows [${spaced(h.h[s])}] (One pair : 2)`);
      else if (t === 'back') back = [s, x];
      else { L.push(`${h.p[s]} collected ${n2(x + (back[0] === s ? back[1] : 0))}€ from pot`); if (back[0] === s) back = []; }
    }
    if (back.length) L.push(`${h.p[back[0]]} collected ${n2(back[1])}€ from side pot 1`);
    return [...L, '*** SUMMARY ***', 'Total pot 1€ | No rake', `Board: [${spaced(h.b)}]`, `Seat 1: ${h.p[0]} (small blind) won 1€`, '', ''].join('\n');
  },
  wp(h, hid) {
    const L = [`Hand #${hid} - Holdem(No Limit) - $0.50/$1.00 - 2019/11/08 04:43:23 UTC`, `Fort Lupton 6-max Seat #${h.p.length} is the button`,
      ...h.p.map((nm, i) => `Seat ${i + 1}: ${nm} ($${h.s[i].toFixed(2)})`), `${h.p[0]} posts the small blind $0.50`, `${h.p[1]} posts the big blind $1.00`,
      '*** HOLE CARDS ***', `Dealt to ${h.p[h.hero]} [${spaced(h.h[h.hero])}]`];
    const won = [];
    for (const [t, s, x, add, to, was, allin] of events(h)) {
      const end = allin ? ' and is all-in' : '';
      if (t === 'street') L.push(`*** ${STREET[s]} *** [${x.slice(0, s === 1 ? 3 : -1).join(' ')}]${s > 1 ? ` [${x[x.length - 1]}]` : ''}`, 'Main pot $1.00 | Rake $0.00');
      else if (t === 'act') L.push(`${h.p[s]} ${{ f: 'folds', x: 'checks', c: `calls $${add.toFixed(2)}${end}`, b: `bets $${add.toFixed(2)}${end}`, r: `raises $${(to - was).toFixed(2)} to $${to.toFixed(2)}${end}` }[x]}`);
      else if (t === 'show') L.push(`${h.p[s]} shows [${spaced(h.h[s])}] (a pair of Sixs [6d 6c As Qh 7d])`);
      else if (t === 'back') L.push(`Uncalled bet ($${x.toFixed(2)}) returned to ${h.p[s]}`);
      else won.push([s, x]);
    }
    const shown = L.some((x) => / shows \[/.test(x));
    if (shown) won.forEach(([s, x]) => L.push(`${h.p[s]} collected $${x.toFixed(2)} from main pot`));
    return [...L, '*** SUMMARY ***', 'Total pot $1.00', ...(shown ? [] : won.map(([s, x]) => `Seat ${s + 1}: ${h.p[s]}${s < 2 ? ' (blind)' : ''} did not show and won $${x.toFixed(2)}`)), '', ''].join('\n');
  },
  oh(h, hid) {
    const act = (id, action, amount = 0, cards = undefined) => ({ action_number: 1, player_id: 10 + id, action, amount, is_allin: false, cards });
    const rounds = [{ id: 0, street: 'Preflop', actions: [act(0, 'Post SB', 0.5), act(1, 'Post BB', 1), act(h.hero, 'Dealt Cards', 0, h.h[h.hero].match(/../g))] }];
    const wins = [];
    for (const [t, s, x, add] of events(h)) {
      const cur = rounds[rounds.length - 1];
      if (t === 'street') rounds.push({ id: rounds.length, street: ['', 'Flop', 'Turn', 'River'][s], cards: x.slice(s === 1 ? 0 : -1), actions: [] });
      else if (t === 'act') cur.actions.push(act(s, { f: 'Fold', x: 'Check', c: 'Call', b: 'Bet', r: 'Raise' }[x], add));
      else if (t === 'show') { if (cur.street !== 'Showdown') rounds.push({ id: 9, street: 'Showdown', actions: [] }); rounds[rounds.length - 1].actions.push(act(s, 'Shows Cards', 0, h.h[s].match(/../g))); }
      else if (t === 'win') wins.push({ player_id: 10 + s, win_amount: x });
    }
    return `${JSON.stringify({ ohh: { spec_version: '1.4.9', site_name: 'Test', network_name: 'Test', game_type: 'Holdem', game_number: String(hid), start_date_utc: '2020-04-07T14:32:50',
      currency: 'USD', table_name: 'T', table_size: 6, dealer_seat: h.p.length, small_blind_amount: 0.5, big_blind_amount: 1, ante_amount: 0, bet_limit: { bet_type: 'NL', bet_cap: 0 }, hero_player_id: 10 + h.hero,
      players: h.p.map((name, i) => ({ id: 10 + i, seat: i + 1, name, starting_stack: h.s[i] })), rounds,
      pots: [{ number: 0, amount: wins.reduce((a, w) => a + w.win_amount, 0), rake: 0, player_wins: wins }] } }, null, hid % 2 ? 2 : 0)}\n\n`;
  },
};
// PokerNow's log is one file, newest event first; amounts are what a player then has in on the street; you are not named
const pnName = (nm) => `${nm} @ ${nm.slice(0, 3)}-x_9`;
const sym = (cs) => (Array.isArray(cs) ? cs : cs.match(/../g)).map((c) => (c[0] === 'T' ? '10' : c[0]) + { s: '♠', h: '♥', d: '♦', c: '♣' }[c[1]]).join(', ');
function writePN(hands) {
  const rows = [];
  const say = (e) => rows.push([e, '2024-09-10T20:27:35.000Z', String(174200000000000 + rows.length)]);
  hands.forEach((h, k) => {
    const q = (s) => `"${pnName(h.p[s])}"`;
    say(`-- starting hand #${k + 1} (id: abc${k})  (No Limit Texas Hold'em) (dealer: ${q(h.p.length - 1)}) --`);
    say(`Player stacks: ${h.p.map((_, s) => `#${s + 1} ${q(s)} (${n2(h.s[s])})`).join(' | ')}`);
    say(`Your hand is ${sym(h.h[h.hero])}`);
    say(`${q(0)} posts a small blind of 0.50`); say(`${q(1)} posts a big blind of 1`);
    for (const [t, s, x, add, to, was, allin] of events(h)) {
      const end = allin ? ' and go all in' : '';
      if (t === 'street') say(s === 1 ? `Flop:  [${sym(x)}]` : `${['', '', 'Turn', 'River'][s]}: ${sym(x.slice(0, -1))} [${sym(x.slice(-1))}]`);
      else if (t === 'act') say(`${q(s)} ${{ f: 'folds', x: 'checks', c: `calls ${n2(was + add)}${end}`, b: `bets ${n2(to)}${end}`, r: `raises to ${n2(to)}${end}` }[x]}`);
      else if (t === 'show') say(`${q(s)} shows a ${sym(h.h[s])}.`);
      else if (t === 'back') say(`Uncalled bet of ${n2(x)} returned to ${q(s)}`);
      else say(`${q(s)} collected ${n2(x)} from pot`);
    }
    say(`-- ending hand #${k + 1} --`);
  });
  return `entry,at,order\n${rows.reverse().map((r) => `${/[",]/.test(r[0]) ? `"${r[0].replace(/"/g, '""')}"` : r[0]},${r[1]},${r[2]}`).join('\n')}\n`;
}
{
  const t2 = Date.now();
  const files = { ...Object.fromEntries(Object.entries(WRITE).map(([site, f]) => [site, lib.hands.map((h, k) => f(h, 1000 + k)).join('')])), pn: writePN(lib.hands) };
  for (const [site, text] of Object.entries(files)) {
    const got = HH.read(text);
    if (got.hands.length !== lib.hands.length) { fail(`${site}: ${got.hands.length} of ${lib.hands.length} hands, skipped ${JSON.stringify(got.skipped)}`); continue; }
    got.hands.forEach((g, k) => {
      const h = lib.hands[k];
      const p = all.hands[k];
      const a = HH.replay(g, { lib });
      const same = ['s', 'bl', 'dead', 'a', 'b', 'hero', 'sb', 'bb', 'h'].filter((x) => !eq(g[x], p[x]));
      const names = site === 'pn' ? h.p.map(pnName) : h.p;
      if (same.length || !eq(g.p, names) || g.site !== site || !HH.valid(g)) fail(`${site} ${h.id}: ${same.join()} differ, ${g.id}`);
      if (Math.abs(a.net - toChips(h.net[h.hero])) > 1 || (site !== 'pn' && site !== 'wx' && a.check.pot !== 0)) fail(`${site} ${h.id}: net ${a.net} vs ${h.net[h.hero]}, pot off by ${a.check.pot}`);
    });
  }
  console.log(`Winamax, ACR, Open Hand History, PokerNow: ${lib.hands.length} hands each, read back as the same hands (${((Date.now() - t2) / 1000).toFixed(1)} s)`);

  // Winamax: seat 3 is not dealt in and nothing says so; alice (190) goes all in, Hero "raises" to 350, which nobody can
  // call: a call of 160, and the 160 too much comes back in the 540 collected. +190.
  const wx = (acts, end) => `Winamax Poker - Tournament "Expresso" buyIn: 0.93€ + 0.07€ level: 2 - HandId: #4707527861450309633-9-1776262296 - Holdem no limit (15/30) - 2026/04/15 14:11:36 UTC
Table: 'Expresso(1096056742)#0' 3-max (real money) Seat #1 is the button
Seat 1: alice (190)
Seat 2: Hero (1310, 0.50€ bounty)
Seat 3: gone (20)
*** ANTE/BLINDS ***
alice posts small blind 15
Hero posts big blind 30
Dealt to Hero [Td Tc]
*** PRE-FLOP ***
${acts}
*** FLOP *** [Kh Ts Qh]
*** TURN *** [Kh Ts Qh][6s]
*** RIVER *** [Kh Ts Qh 6s][2h]
*** SHOW DOWN ***
alice shows [2s Ad] (One pair : 2)
Hero shows [Td Tc] (Trips of Tens)
${end}
*** SUMMARY ***
Total pot 540 | No rake
Board: [Kh Ts Qh 6s 2h]
`;
  let g = one(wx('alice raises 160 to 190 and is all-in\nHero raises 160 to 350', 'Hero collected 540 from pot'), 'Winamax raise into an all-in');
  if (g) near(`${g.fmt}/${g.p}/${HH.replay(g).net}/${HH.replay(g).check.pot}/${g.a[1]}`, 'mtt/alice,Hero/19000/0/1,0,c,16000', 'Winamax raise into an all-in');
  g = one(wx('alice raises 160 to 190 and is all-in\nHero raises 160 to 350', 'alice collected 380 from pot\nHero collected 160 from side pot 1'), 'Winamax raise into an all-in, lost');
  if (g) near(`${HH.replay(g).net}/${HH.replay(g).check.pot}`, '-19000/0', 'Winamax raise into an all-in, lost');

  // ACR: a returning player's dead blinds, a pot won unseen (only the summary says so), the jackpot's fee as rake
  const wp = `Hand #784383001 - Holdem(No Limit) - $0.02/$0.05 - 2021/04/20 18:42:26 UTC
Fort Lupton 9-max Seat #5 is the button
Seat 1: Player0 ($5.07)
Seat 2: Player1 ($9.74) is sitting out
Seat 3: Hero ($6.15)
Seat 5: Player4 ($2.42)
Seat 7: Player6 ($5.46)
Seat 8: Player7 ($6.39)
Player6 posts the small blind $0.02
Player7 posts the big blind $0.05
Player0 posts dead $0.07
*** HOLE CARDS ***
Dealt to Hero [As 6h]
Player0 checks
Hero raises $0.40 to $0.40
Player4 folds
Player6 folds
Player7 folds
Player0 calls $0.35
*** FLOP *** [5s 3s 3c]
Main pot $0.89 | Rake $0.04
Player0 checks
Hero bets $0.50
Player0 folds
Uncalled bet ($0.50) returned to Hero
Hero does not show
*** SUMMARY ***
Total pot $0.84 | Rake $0.04 | JP Fee $0.01
Board [5s 3s 3c]
Seat 3: Hero did not show and won $0.84
`;
  g = one(wp, 'ACR');
  if (g) near(`${g.p}/${g.dead}/${g.bl}/${HH.replay(g).net}/${HH.replay(g).check.pot}/${g.rake}`, 'Player6,Player7,Player0,Hero,Player4/0,0,2,0,0/2,5,5,0,0/44/0/5', 'ACR');
  near(JSON.stringify(HH.read(wp.replace('Fort Lupton 9-max', 'Miramar (Cap) 9-max')).skipped), '{"game":1}', 'ACR capped');

  // PokerNow: a missed big blind is live, a missing small blind dead; the second run is left out; a straddle; Omaha
  const log = (lines) => `entry,at,order\n${lines.map((x, i) => `"${x.replace(/"/g, '""')}",2024-09-10T20:27:${String(i % 60).padStart(2, '0')}.000Z,${1742000000 + i}`).reverse().join('\n')}`;
  const A = '"Al, the @ man @ aaa-1"'; const B = '"Bo @ bbb_2"'; const C = '"Cy @ ccc3"';
  const start = (k, game = 'No Limit Texas Hold\'em') => [`-- starting hand #${k}  (${game}) (dealer: ${A}) --`, `Player stacks: #1 ${A} (1000) | #4 ${B} (500) | #9 ${C} (700.50)`];
  const hand1 = [...start(1), 'Your hand is A♠, 10♦', `${B} posts a small blind of 5`, `${C} posts a big blind of 10`, `${A} posts a missing small blind of 5`, `${A} posts a missed big blind of 10`,
    `${A} checks`, `${B} raises to 40`, `${C} folds`, `${A} raises to 995 and go all in`, `${B} calls 500 and go all in`, 'Flop:  [2♥, 9♠, 10♣]', 'Turn: 2♥, 9♠, 10♣ [3♣]', 'River: 2♥, 9♠, 10♣, 3♣ [J♥]',
    'Flop (second run):  [4♦, 8♥, A♥]', 'Turn (second run): 4♦, 8♥, A♥ [Q♠]', 'River (second run): 4♦, 8♥, A♥, Q♠ [5♣]', `Uncalled bet of 495 returned to ${A}`,
    `${A} shows a 10♦, A♠.`, `${B} shows a K♥, K♦.`, `${B} collected 507.50 from pot with Pair, K's (combination: K♥, K♦, J♥, 10♣, 9♠)`, `${A} collected 507.50 from pot with Pair, A's on the second run (combination: A♥, A♠, Q♠, 10♦, 8♥)`, '-- ending hand #1 --'];
  const hand2 = [...start(2), 'Your hand is 7♠, 2♦', `${B} posts a small blind of 5`, `${C} posts a big blind of 10`, `${A} folds`, `${B} folds`, 'Uncalled bet of 5 returned to "Cy @ ccc3"', `${C} collected 10 from pot`, '-- ending hand #2 --'];
  const pn = log([...hand1, ...hand2, ...start(3, 'Pot Limit Omaha Hi'), '-- ending hand #3 --', ...start(4), `${B} posts a small blind of 5`, `${C} posts a big blind of 10`, `${A} posts a straddle of 20`, `${B} folds`, '-- ending hand #4 --', ...start(5), `${B} folds`]);
  r = HH.read(pn);
  near(JSON.stringify([r.hands.length, r.skipped, r.heroes]), JSON.stringify([2, { game: 1, straddle: 1, broken: 1 }, { 'Al, the @ man @ aaa-1': 2 }]), 'PokerNow: read, left out, and who you are');
  if (r.hands.length === 2) near(r.hands.map((x) => `${x.b}/${x.dead}/${x.rit}/${HH.replay(x).net}`).join(' '), '2h9sTc3cJh/0,0,500/true/250 /0,0,0/false/0', 'PokerNow: boards, dead blind, results');
  near(JSON.stringify(HH.read(log(hand2)).skipped), '{"noHero":1}', 'PokerNow: cards never shown, three players it could be');

  // The short form: every recorded hand told in it, by a seat that stays to the end, with only what a story has (no folds
  // before the last bet, no amounts for calls, no blinds posted), reads back as the same hand
  let told = 0;
  lib.hands.forEach((h, k) => {
    const p = all.hands[k];
    const pos = HH.seats(h.p.length).map(([nm]) => nm);
    const hero = h.p.findIndex((_, s) => !h.a.some((x) => x[0] === s && x[2] === 'f'));
    const lines = ['', '', '', ''];
    h.a.forEach(([s, st, kind, , to]) => { if (kind !== 'f') lines[st] += `${lines[st] ? ', ' : ''}${pos[s]} ${{ x: 'check', c: 'call', b: `bet ${to}`, r: `raise ${to}` }[kind]}`; });
    const tb = HH.where({ ...p, hero, h: h.h }).tb;
    const text = ['pokerlab hand', `players: ${h.p.length}`, 'blinds: 0.5/1', `hero: ${pos[hero]} ${h.h[hero]}`, `stacks: ${h.s.map((x, s) => `${pos[s]} ${x}`).join(', ')}`, `preflop: ${lines[0]}`,
      ...(h.b ? [`flop ${spaced(h.b.slice(0, 6))}: ${lines[1]}`] : []), ...(h.b.length > 6 ? [`turn ${h.b.slice(6, 8)}: ${lines[2]}`] : []), ...(h.b.length > 8 ? [`river ${h.b.slice(8)}: ${lines[3]}`] : []),
      ...(tb.alive().length > 1 ? [`show: ${tb.alive().filter((s) => s !== hero).map((s) => `${pos[s]} ${h.h[s]}`).join(', ')}`] : [`winner: ${pos[hero]}`])].join('\n');
    const r1 = HH.read(text);
    const x = r1.hands[0];
    if (!x) fail(`${h.id} told: ${JSON.stringify(r1.bad)}\n${text}`);
    else if (!eq(x.a, p.a) || h.p.some((_, s) => Math.abs(HH.replay(x, { seat: s, ev: false }).net - toChips(h.net[s])) > 1)) fail(`${h.id} told: another hand`);
    else told += 1;
  });
  console.log(`told in the short form: ${told} of ${lib.hands.length} hands read back the same`);
  // The prompt's own example, between a chatbot's other words: a set holds up against aces, 616 - 300
  g = one(`Here it is:\n\`\`\`\n${HH.TEXT}\n\`\`\`\nGood luck!`, 'the prompt\'s example');
  if (g) near(`${HH.replay(g).pos}/${HH.replay(g).net}/${HH.replay(g).check.pot}/${g.a.length}/${g.dead[0]}/${HH.valid(g)}`, 'BB/31600/0/15/0/true', 'the prompt\'s example');
  const tell = (...pairs) => { const q = HH.read(pairs.reduce((x, [a1, b1]) => x.replace(a1, b1), HH.TEXT)); return q.hands[0] ? `${HH.replay(q.hands[0]).net / 100}/${q.hands[0].a.length}` : JSON.stringify(q.bad); };
  near(tell([', UTG allin, BB call', ''], ['turn Kd:\nriver 5h:\nshow: UTG AsAc\n', '']), '61/14', 'told: the last fold left out'); // the 46 before the flop less your own 15, and the 30
  near(tell(['UTG raise 15', 'UTG raises $12 to $15'], ['BB raise 90', 'Hero raise to 90'], ['UTG allin', 'UTG raise 300 all-in']), '316/15', 'told: other ways to say it');
  near(tell(['BB call\nflop 9c 4s 2d: BB check, UTG bet 30, CO fold, BB raise 90, UTG allin, BB call', 'BB fold\nflop 9c 4s 2d: UTG bet 30, CO call'], ['winner: BB', 'winner: UTG']), '-3/9', 'told: you fold before the flop, the rest is not needed');
  near(tell(['CO call, BB call', 'CO call, SB fold, HJ fold, UTG+1 fold, BB call']), '316/15', 'told: folds out of order');
  near(tell(['AsAc\nwinner: BB', 'not shown\nwinner: UTG']), '-300/15', 'told: cards not seen, the winner said');
  const said = (...pairs) => { const { told: short, ...q } = JSON.parse(tell(...pairs)); if (!short) fail('told: not marked as the short form'); if (!q.what) delete q.what; return q; };
  near(said(['\nwinner: BB', ''], ['show: UTG AsAc', '']).err, 'who', 'told: nobody says who won');
  near(said(['river 5h:\n', '']).err, 'board', 'told: the river missing');
  near(JSON.stringify(said(['Kd', '9c'])), '{"err":"twice","act":null,"what":"9c"}', 'told: a card twice');
  const duel = (a1, b1) => HH.read(`Pokerlab Hand\nplayers: 2\nblinds: 0.5/1\nhero: ${a1} 7c6c\npreflop: ${a1} raise 2.5, ${b1} call\nflop 8d 5s Kc: ${b1} check, ${a1} bet 2, ${b1} raise 8, ${a1} call\nturn 4h: ${b1} bet 15, ${a1} allin, ${b1} fold`).hands[0];
  for (const [a1, b1] of [['BTN', 'BB'], ['SB', 'BB'], ['BTN', 'SB']]) { const x = duel(a1, b1); near(x && `${x.hero}/${HH.replay(x).net}`, '0/2550', `told: heads-up, ${a1} and ${b1}`); }
  near(said(['hero: BB 9h9d', 'hero: BB']).err, 'hero', 'told: no cards');
  near(said(['BB 450', 'BB 2']).err, 'stack', 'told: a stack below the big blind');
  // what is left out or does not fit is said, never made up: a call forgotten (the seat acts later, or wins), board cards
  // missing or in the wrong place, more than the stack, two hands of yours, a check that cannot be
  near(said([', BB call\nturn', '\nturn']).err, 'you', 'told: your last call left out');
  near(said(['BB raise 90, UTG allin, BB call', 'BB raise 90'], ['winner: BB', 'winner: UTG']).err, 'gone', 'told: the call of one who shows left out');
  near(said(['BB raise 90, UTG allin, BB call', 'BB raise 90'], ['show: UTG AsAc\n', '']).err, 'gone', 'told: a turn and a river after everybody folded');
  near(JSON.stringify(said([', BB call\nflop', '\nflop'])), '{"err":"turn","act":{"st":1,"who":"BB","k":"x","x":0}}', 'told: your call before the flop left out');
  near(JSON.stringify(said(['flop 9c 4s 2d', 'flop 942'])), '{"err":"words","act":null,"what":"942: BB check"}', 'told: a flop without suits');
  for (const [x, y] of [['flop 9c 4s 2d', 'flop 9c 4s'], ['turn Kd:\n', ''], ['turn Kd', 'turn Kd 2h']]) near(said([x, y]).err, 'board', `told: ${y || 'no turn'}`);
  near(JSON.stringify(said(['UTG raise 15', 'UTG raise 600'])), '{"err":"deep","act":{"st":0,"who":"UTG","k":"r","x":600}}', 'told: more than the stack');
  near(said(['show: UTG AsAc', 'show: UTG AsAc, BB 7h8h']).err, 'hero', 'told: two hands of yours');
  near(tell(['show: UTG AsAc', 'show: UTG AsAc, BB 9d9h']), '316/15', 'told: your cards again');
  near(tell(['BB 450, others 300', '100bb'], ['UTG raise 15', 'UTG raise 5bb'], ['raise 90', 'raise 0.09k']), '316/15', 'told: 100bb, 5bb, 0.09k');
  near(JSON.stringify(HH.read(HH.TEXT.replace('1/3', '1/3/6')).skipped), '{"straddle":1}', 'told: three blinds are a straddle');
  const short = (preflop, more = '') => HH.read(`pokerlab hand\nblinds: 1/2\nhero: BB AhKd\npreflop: ${preflop}\n${more}`);
  // amounts: spaces, commas and units; anything else on the line is not guessed at
  const at = (preflop, stacks, blinds = '1/2') => { const x = HH.read(`pokerlab hand\nplayers: 2\nblinds: ${blinds}\nhero: BB AhAd\n${stacks ? `stacks: ${stacks}\n` : ''}preflop: ${preflop}\nwinner: BB`); return x.hands[0] ? `${x.hands[0].s.map((y) => y / 100)}|${x.hands[0].a.map((y) => y[2] + y[3] / 100)}` : x.bad ? `${x.bad.err}:${x.bad.what}` : Object.keys(x.skipped)[0]; };
  near(at('BTN raise 6,BB raise 20,BTN fold', 'BTN 60,BB 50'), '60,50|r6,r20,f0', 'told: no space after the commas');
  near(at('BTN raise 4 bb, BB raise 1,000, BTN fold', 'BTN 200 bb; BB 1,500'), '400,1500|r8,r1000,f0', 'told: spaces before bb, thousands');
  near(at('BTN raise 5k, BB raise 0.015m', '', '1k/2k'), 'words:BB raise 0.015m', 'told: not a unit');
  near(at('BTN raise 5k, BB raise 15k, BTN fold', '', '1k/2k'), '200000,200000|r5000,r15000,f0', 'told: blinds in thousands');
  near([at('BTN raise 6', '', '1k/2k/4k'), at('BTN raise 6', '', '1,000/2,000/4,000')].join(), 'straddle,straddle', 'told: three blinds, however written');
  for (const x of ['BB raise 2/3 pot', 'BB raise 50%', 'BB raise 3x', 'BB calls it off']) near(at(`BTN raise 6, ${x}`), `words:${x}`, `told: ${x}`);
  near(at('BTN raise 6, BB raise'), 'size:', 'told: a raise without a size');
  near([at('BTN allin 45, BB call'), at('BTN raise 6, BB raise 250')].join(), 'deep:,deep:', 'told: an all-in or a raise that does not fit the stack');
  near(JSON.stringify(HH.read('pokerlab hand\nblinds: 1/3\nhero: BB 9h9d\npreflop: UTG raise 45, BB call\nflop 9c 4s 2d: BB check, UTG bet 60, BB call\nturn Kd: BB check, UTG bet 150, BB call\nriver 5h: BB check, UTG bet 200, BB call\nshow: UTG AsAc').bad.act),
    '{"st":3,"who":"UTG","k":"b","x":200}', 'told: more than what is left of the stack nobody gave');
  near(JSON.stringify(said(['players: 9', 'players: 6'], ['BB 450', 'MP 900'])), '{"err":"seat","act":{"st":0,"who":"MP","k":"","x":0}}', 'told: a stack for a seat that is not there');
  near(said(['AsAc\nwinner: BB', 'AsAc\nwinner: UTG']).err, 'lost', 'told: the cards say somebody else won');
  near(said(['AsAc', 'AA']).what, 'AA', 'told: shown without suits');
  near(tell(['UTG bet 30, CO fold, BB raise 90', 'UTG bet 30, CO fold\nBB raise 90']), '316/15', 'told: a line that goes on with the street');
  near(short('BB check', 'flop As 7d 2c: BB bet 4, BTN fold').bad.err, 'over', 'told: nobody came in, and the BB checks');
  { // you fold and two go on, all in: their results are not known, and none is made up
    const x = HH.read('pokerlab hand\nplayers: 3\nblinds: 1/2\nhero: BB AhKd\npreflop: BTN allin, SB call, BB fold').hands[0];
    near(x && `${x.won}/${HH.toLibrary(x).net}`, '0,0,0/,-1,', 'told: you fold, the others are all in');
  }
  { const x = short('SB raise 6, BB fold').hands[0]; near(x && nets(x).join(), '200,-200,0,0,0,0', 'told: you fold and it is over'); }
  near(JSON.stringify(HH.read(HH.TEXT.replace('1/3', '1/3 straddle 6')).skipped), '{"straddle":1}', 'told: a straddle');
  near(JSON.stringify(said(['players: 9', 'players: 6'], ['CO call', 'MP call'])), '{"err":"seat","act":{"st":0,"who":"MP","k":"c","x":0}}', 'told: no MP at a table of six');
  near(JSON.stringify(said(['BB raise 90', 'CO raise 90'])), '{"err":"turn","act":{"st":1,"who":"CO","k":"r","x":90}}', 'told: a folded player raises');
  near(JSON.stringify(said(['BB raise 90', 'BB raise 40'])), '{"err":"illegal","act":{"st":1,"who":"BB","k":"r","x":40}}', 'told: a raise too small');
  near(JSON.stringify(HH.read(hu.replace('Hero: calls $4', 'Hero: calls $5')).bad), '{"err":"call","act":{"st":0,"who":"Hero","k":"c","x":5}}', 'where a broken PokerStars hand goes wrong');

  // The bet nobody called is worked out without the antes: a big blind ante of 1, the BTN wins 0.5 + 1 + 1 + 2.5 - 1 ...
  const bba = (hero) => {
    const o = JSON.parse(WRITE.oh(lib.hands[0], 9)).ohh;
    const act = (id, action, amount = 0, cards) => ({ player_id: id, action, amount, cards });
    Object.assign(o, { players: [0, 1, 2].map((id) => ({ id, seat: id + 1, name: `P${id}`, starting_stack: 100 })), dealer_seat: 3, hero_player_id: hero, rounds: [
      { street: 'Preflop', actions: [act(1, 'Post Ante', 1), act(0, 'Post SB', 0.5), act(1, 'Post BB', 1), act(hero, 'Dealt Cards', 0, ['Ah', 'Kd']), act(2, 'Raise', 2.5), act(0, 'Fold'), act(1, 'Call', 1.5)] },
      { street: 'Flop', cards: ['2c', '7d', '9h'], actions: [act(1, 'Check'), act(2, 'Bet', 3), act(1, 'Fold')] }], pots: [{ amount: 6.5, rake: 0, player_wins: [{ player_id: 2, win_amount: 6.5 }] }] });
    return HH.read(JSON.stringify({ ohh: o }));
  };
  near([2, 1].map((s) => HH.replay(bba(s).hands[0]).net / 100).join(), '4,-3.5', 'one ante and an uncalled bet');
  // Cut short before anybody collects, or with money from elsewhere in the pot: left out, not read as a loss
  const why = (text) => { const q = HH.read(text); return `${q.hands.length}/${q.bad && q.bad.err}`; };
  near(why(wp.slice(0, wp.indexOf('*** SUMMARY'))), '0/short', 'ACR cut short');
  near(why(hu.slice(0, hu.indexOf('Hero collected'))), '0/short', 'PokerStars cut short');
  near(why(wp.replace('won $0.84', 'won $5.84')), '0/sum', 'more won than was put in');
  const wxs = wx('alice raises 160 to 190 and is all-in\nHero calls 160', 'Hero collected 190 from pot\nalice collected 190 from pot');
  near(`${why(wxs)} ${why(wxs.slice(0, wxs.indexOf('alice collected')))}`, '1/undefined 0/short', 'Winamax cut short in the middle of a split pot');
  near(JSON.stringify(HH.read(wxs.replace('*** FLOP', 'Escape to Pot: total 50€\n*** FLOP')).skipped), '{"game":1}', 'Winamax: money the site adds to the pot');
  // Raising a player who is all in is Winamax's own; elsewhere such a hand is wrong
  near(why(hu.replace('villain: bets $4', 'villain: bets $344.40 and is all-in').replace('Hero: raises $10 to $14', 'Hero: raises $10 to $360')), '0/illegal', 'PokerStars: a raise that cannot be');
  // Eleven at the table is more than the seats have names for: that hand is left out, the next one read
  const eleven = hu.replace('Seat 1: Hero', `${Array.from({ length: 9 }, (_, i) => `Seat ${i + 3}: x${i} ($100 in chips)`).join('\n')}\nSeat 1: Hero`);
  near(HH.read(`${eleven}\n\n${twice}`).hands.length, 1, 'eleven seats do not stop the rest');
  // All in on the turn with a folded hand known: the same all-in adjusted result here and behind the link, without it
  const dead = one(hu.replace("2-max Seat #2", "3-max Seat #3").replace('Seat 2: villain ($350.40 in chips)', 'Seat 2: villain ($200 in chips)\nSeat 3: third ($200 in chips)').replace('villain: posts small blind $1\nHero: posts big blind $2', 'Hero: posts small blind $1\nvillain: posts big blind $2')
    .replace(/Dealt to Hero \[7c 7d\][^]*/, 'Dealt to Hero [Ah Ad]\nDealt to third [Kd Ks]\nDealt to villain [Kh Kc]\nthird: folds\nHero: raises $198 to $200 and is all-in\nvillain: calls $198 and is all-in\n*** FLOP *** [2c 7d 9h]\n*** TURN *** [2c 7d 9h] [3s]\n*** RIVER *** [2c 7d 9h 3s] [4s]\n*** SHOW DOWN ***\nHero collected $400 from pot\n*** SUMMARY ***\nTotal pot $400 | Rake $0\n'), 'a folded hand known');
  if (dead) { const x = HH.fromLink(HH.toLink({ ...dead, hero: 0 })); near(`${x.h}/${HH.replay(x).adj === HH.replay({ ...dead, hero: 0 }).adj}`, 'AhAd,KhKc,/true', 'a link: the same adjusted result'); }
  // Names that are words of the language, and a player who changes his name in PokerNow
  g = one(hu.replace(/villain/g, '__proto__'), 'a player called __proto__');
  if (g) near(`${g.p}/${HH.replay(g).net}/${HH.valid(JSON.parse(JSON.stringify(g)))}`, '__proto__,Hero/1900/true', 'a player called __proto__');
  const ren = (nm) => [...hand2.map((x) => x.replace(/Al, the @ man/g, nm))];
  near(JSON.stringify(HH.read(log([...ren('Al'), ...ren('Alan')])).skipped), '{"noHero":2}', 'PokerNow: a new name, cards never shown: nobody is taken for you');
  near(JSON.stringify(HH.read(log([...hand1, ...ren('Alan')])).heroes), '{"Al, the @ man @ aaa-1":1,"Alan @ aaa-1":1}', 'PokerNow: a new name, the same id');
  // (heads-up the one who did not show is you, whoever the opponent; two who could be you: nobody is)
  const h2 = (k, opp, mine) => ['-- starting hand #' + k + "  (No Limit Texas Hold'em) (dealer: \"Me @ me-1\") --", `Player stacks: #1 "Me @ me-1" (100) | #2 "${opp}" (100)`, `Your hand is ${mine}`, '"Me @ me-1" posts a small blind of 1', `"${opp}" posts a big blind of 2`,
    '"Me @ me-1" calls 2', `"${opp}" checks`, 'Flop:  [2♥, 9♠, 10♣]', `"${opp}" checks`, '"Me @ me-1" checks', 'Turn: 2♥, 9♠, 10♣ [3♣]', `"${opp}" checks`, '"Me @ me-1" checks', 'River: 2♥, 9♠, 10♣, 3♣ [J♥]', `"${opp}" checks`, '"Me @ me-1" checks',
    `"${opp}" shows a K♥, K♦.`, `"${opp}" collected 4 from pot`, `-- ending hand #${k} --`];
  near(JSON.stringify(HH.read(log([...h2(1, 'Xi @ xi-1', '4♠, 5♦'), ...h2(2, 'Yo @ yo-1', '6♠, 5♦')])).heroes), '{"Me @ me-1":2}', 'PokerNow: heads-up, the other one showed');
  near(JSON.stringify(HH.read(log([...h2(1, 'Xi @ xi-1', '4♠, 5♦'), ...h2(2, 'Xi @ xi-1', 'K♥, K♦')])).skipped), '{"noHero":2}', 'PokerNow: two who could be you');
  // The same hand number at two sites is two hands
  near(new Set([['Test', 'A'], ['Test', 'B']].map(([x, y]) => HH.read(WRITE.oh(lib.hands[0], 7).replace(`"network_name": "${x}"`, `"network_name": "${y}"`)).hands[0].id)).size, 2, 'Open Hand History: hand numbers');

  // Open Hand History: GGPoker's hands are refused in it too; Omaha; a file cut short
  const oh = WRITE.oh(lib.hands[0], 7);
  r = HH.read([oh.replace('"network_name": "Test"', '"network_name": " GGNetwork"'), oh.replace('"Holdem"', '"Omaha"'), oh, oh.slice(0, 500)].join('\n'));
  near(JSON.stringify([r.hands.length, r.skipped, r.other]), JSON.stringify([1, { game: 1, broken: 1 }, { gg: 1 }]), 'Open Hand History: left out');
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

/* ---------- 5. a folder of real histories ---------- */
const dir = process.argv[2];
if (dir) {
  const files = fs.readdirSync(dir).filter((f) => /\.(txt|ohh|csv)$/i.test(f));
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
