#!/usr/bin/env node
/* The challenge's opponent styles: the pros model (web/data/pluribus-sim.json) moved, spot by spot, to how often
   each kind of player in the HandHQ hands folded, called and raised (data/styles-targets.json, from
   scripts/build_styles.py). Writes web/data/styles.json, which web/engine.js plays (its `styles`).

   usage: node scripts/calibrate_styles.js [--iters 12] [--seeds 3]

   The move starts from the pros' order of hands. In each preflop spot (each key of the model's preflop table) and
   each postflop spot (a key of its postflop table without the hand's group), two numbers shift the hands on the
   log-odds scale: one how often a hand goes on (calls or raises) rather than folds, the other how often, going on,
   it raises (unchecked after the flop: how often it bets). A hand moves by the shift times a weight from its
   strength (equity against a random hand before the flop, the hand's group after it; `mult`): tightening, the
   strongest hands move least (aces, kings and queens not at all) and the weakest most; loosening, the other way
   round, and the same for raising more or less. So a nit defends its big blind with the big pairs and big cards the
   pros defended with, not with the suited connectors they defended with just as surely, and no kind folds aces
   because its players fold more often. Hands the pros' frequencies leave tied at an extreme are ordered by their
   equity against a random hand, and a hand class the pros never played or always played stays at an extreme unless
   the shift is large.

   The shifts come from playing: every seat of a table plays the style with the page's own engine, over the
   recorded deals of Pluribus's hands (`--seeds` times each, other cards from the seed), the frequencies in each spot
   are counted as build_styles.py counts the HandHQ ones (decisions where no raise is possible left out), and each
   shift moves by the log-odds gap between the target and what was played. So a style's own ranges decide what it
   holds in its later spots, and the guard (equity against the price) acts as it acts in the challenge. A spot's
   target is its own count, plus SMOOTH decisions at the next coarser spot's rate. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const E = require(path.join(ROOT, 'web/engine.js'));

const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? Number(process.argv[i + 1]) : dflt; };
const ITERS = arg('iters', 12);
const SEEDS = arg('seeds', 3);
const SMOOTH = 20; // pseudo-decisions at the coarser spot's rate
const MIN_SIM = 20; // decisions a spot needs in the simulation before its shift moves
const STEP = 0.8; // how much of the log-odds gap one round closes
const CLIP = 0.002; // probabilities are kept inside [CLIP, 1 - CLIP] before the shift
const TIE = 1.5; // log-odds per unit of equity against a random hand, for hands at an extreme
const LAMBDA = 0.3; // how much a preflop hand's strength (z, below) weighs its shift: mult
const LAMBDA_POST = 0.4; // ... and a postflop group's
const GROUP_Z = { N: 2.5, S: 1.8, T: 1, M: 0, D: 0, A: -1 }; // the postflop groups' strength (pokerlab/oppmodel.py group)
const MIN_SIZES = 30; // sizes a style needs in a spot before its own replace the pros'
/* The styles' version. A challenge against a table replays with the styles it was played against (web/engine.js
   stylesAt), so once a version is published, raise this before writing different styles (another pros model, other
   targets or settings): the version in web/data/styles.json then goes into `older`, with the ones before it. */
const VERSION = 1;

const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const main = read('web/data/pluribus.json');
const sim = read('web/data/pluribus-sim.json');
const TG = read('data/styles-targets.json');
const base = sim.model;
const lib = E.library(main, sim);
const eq1 = base.guard.pre[0]; // equity of each hand class against one random hand
// each class's strength: its equity against a random hand in standard deviations from the average deal
const COMBOS = E._.CLASSES.map((c) => (c.length === 2 ? 6 : c[2] === 's' ? 4 : 12));
const EQ_MEAN = eq1.reduce((x, e, i) => x + e * COMBOS[i], 0) / 1326;
const EQ_SD = Math.sqrt(eq1.reduce((x, e, i) => x + (e - EQ_MEAN) ** 2 * COMBOS[i], 0) / 1326);
const Z = eq1.map((e) => (e - EQ_MEAN) / EQ_SD);
/* A hand's share of a shift `a`: tightening (a < 0) by 1 - lam z, loosening (a > 0) by 1 + lam z, never below 0. With
   LAMBDA, AA (z 4.4), KK and QQ do not tighten at all, TT by a tenth of the shift, AKo by two fifths, a middling hand
   (z 0) by all of it and 76s (z -1) by more. */
const mult = (a, z, lam) => a * Math.max(0, 1 + lam * z * Math.sign(a));

const clip = (p) => Math.min(1 - CLIP, Math.max(CLIP, p));
const logit = (p) => Math.log(p / (1 - p));
const sig = (x) => 1 / (1 + Math.exp(-x));
const enc = (f, c) => { const F = Math.round(f * 90); return String.fromCharCode(35 + F, 35 + Math.min(Math.round(c * 90), 90 - F)); };
const dec = (s, i) => { const f = (s.charCodeAt(2 * i) - 35) / 90; const c = (s.charCodeAt(2 * i + 1) - 35) / 90; return [f, c, Math.max(0, 1 - f - c)]; };
const r3 = (x) => Math.round(x * 1000) / 1000;
// a probability at an extreme, with its tie broken by equity
const tied = (p, eq) => { const x = logit(clip(p)); return p <= 2 * CLIP || p >= 1 - 2 * CLIP ? x + TIE * (eq - 0.5) : x; };

/* ---------- the move: the pros model with every spot's two shifts ---------- */
function styleModel(params, sizes) {
  const pre = {};
  for (const [k, s] of Object.entries(base.pre)) {
    const [a, b] = params.pre[k] || [0, 0];
    let out = '';
    for (let i = 0; i < 169; i++) {
      const [f, c, r] = dec(s, i);
      const p = sig(tied(1 - f, eq1[i]) + mult(a, Z[i], LAMBDA));
      const q = sig(tied(c + r > 0 ? r / (c + r) : 0.5, eq1[i]) + mult(b, Z[i], LAMBDA));
      out += enc(1 - p, p * (1 - q));
    }
    pre[k] = out;
  }
  const post = {};
  for (const [k, v] of Object.entries(base.post)) {
    const [a, b] = params.post[k.slice(0, -1)] || [0, 0];
    const z = GROUP_Z[k[k.length - 1]];
    if (v.length === 2) { const x = sig(logit(clip(v[1])) + mult(b, z, LAMBDA_POST)); post[k] = [r3(1 - x), r3(x)]; continue; } // unchecked: b, the bet
    const [f, c, r] = v;
    const p = sig(logit(clip(1 - f)) + mult(a, z, LAMBDA_POST));
    const q = sig(logit(clip(c + r > 0 ? r / (c + r) : 0.5)) + mult(b, z, LAMBDA_POST));
    post[k] = [r3(1 - p), r3(p * (1 - q)), r3(p * q)];
  }
  return { v: base.v, pre, post, preSize: sizes.preSize, postSize: sizes.postSize, odds: base.odds, guard: base.guard };
}
// The style's own sizes where it has enough of them, else the pros'.
function sizesOf(t) {
  const pick = (mine, theirs) => {
    const out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const n = (mine[k] || []).reduce((x, [, m]) => x + m, 0);
      out[k] = n >= MIN_SIZES ? mine[k] : theirs[k];
      if (!out[k]) delete out[k];
    }
    return out;
  };
  return { preSize: pick(t.preSize, base.preSize), postSize: pick(t.postSize, base.postSize) };
}

/* ---------- playing: every seat plays a model; counts by spot, and tracker stats ---------- */
const ACT = { f: 0, x: 1, c: 1, b: 2, r: 2 };
function postChain(k) { // oppmodel.post_keys without the group, finest first
  if (k[1] === '0') return [k, `${k.slice(0, 4)}*`, `${k.slice(0, 3)}**`, `*0${k[2]}**`, '*0***'];
  return [k, `${k.slice(0, 4)}*`, `${k.slice(0, 2)}*-*`, `*${k[1]}*-*`, '*F*-*'];
}
function play(models, seatsOf, seeds = SEEDS) {
  const counts = models.map(() => ({ pre: {}, post: {} }));
  const st = models.map(() => ({}));
  const add = (o, k, a) => { (o[k] || (o[k] = [0, 0, 0]))[a] += 1; };
  const stat = (j, key, yes) => { const x = st[j][key] || (st[j][key] = [0, 0]); x[0] += yes ? 1 : 0; x[1] += 1; };
  const policies = models.map((m) => E.prosPolicy(m));
  for (let sd = 0; sd < seeds; sd++) {
    for (const rec of lib.hands) {
      const seats = seatsOf(rec, sd);
      const log = [];
      const pol = (tb, s, rng) => {
        const sn = tb.snapshot(s);
        const L = tb.legal(s);
        const out = policies[seats[s]](tb, s, rng);
        log.push([s, sn, out[0], L.canRaise]);
        if (L.canRaise) {
          const m = models[seats[s]];
          const c = counts[seats[s]];
          if (sn.street === 0) {
            const k = E._.preflopKeys(sn).find((x) => m.pre[x]);
            if (k) add(c.pre, k, ACT[out[0]]);
          } else add(c.post, E._.postKey(sn, '', m.odds), ACT[out[0]]);
        }
        return out;
      };
      const run = new E._.HandRun(lib, rec, { seed: E._.hash('calibrate', rec.id, sd), hero: pol, policy: pol, record: false,
        playOut: true }); // (the seat in Pluribus's chair is one more seat of the style: the hand goes on after it folds)
      tally(run.table, log, seats, stat);
    }
  }
  return { counts, stats: st };
}
// pokerlab/stats.py's definitions, for every seat of a played hand
function tally(tb, log, seats, stat) {
  const n = tb.n;
  let pfa = null;
  for (const [s, sn, k] of log) if (sn.street === 0 && (k === 'r' || k === 'b')) pfa = s;
  for (let s = 0; s < n; s++) {
    const j = seats[s];
    const mine = log.filter((x) => x[0] === s);
    const pre = mine.filter((x) => x[1].street === 0);
    if (pre.length) {
      stat(j, 'vpip', pre.some((x) => x[2] === 'c' || x[2] === 'r'));
      stat(j, 'pfr', pre.some((x) => x[2] === 'r'));
      const f = pre[0][1];
      if (f.raises === 1 && f.callers === 0) stat(j, '3bet', pre[0][2] === 'r');
      const v3 = pre.find((x) => x[1].raises === 2 && x[1].opener === s);
      if (v3) stat(j, 'fold3bet', v3[2] === 'f');
    }
    const firstOn = new Set();
    for (const [, sn, k] of mine) {
      if (sn.street === 0) continue;
      const first = !firstOn.has(sn.street);
      firstOn.add(sn.street);
      stat(j, 'af', k === 'b' || k === 'r');
      if (sn.street === 1 && pfa === s && first && sn.raises === 0) stat(j, 'cbet', k === 'b');
      if (sn.street === 1 && pfa !== s && sn.raises === 1 && sn.aggressor === pfa) stat(j, 'foldcbet', k === 'f');
    }
    const sawFlop = tb.board.length >= 3 && (!tb.folded[s] || mine.some((x) => x[1].street > 0));
    if (sawFlop) stat(j, 'wtsd', !tb.folded[s] && tb.alive().length > 1);
  }
}
// A reference's rates (pokerlab/stats.py spots), as `tally` names them
function refRates(ref) {
  const r = (spots, yes) => {
    let y = 0; let m = 0;
    for (const s of spots) for (const [k, v] of Object.entries(ref.spots[s] || {})) { m += v; if (yes.includes(k)) y += v; }
    return m ? y / m : null;
  };
  return { vpip: r(['VPIP'], ['yes']), pfr: r(['PFR'], ['yes']), '3bet': r(['vs open: all'], ['raise']),
    fold3bet: r(['vs 3-bet: as opener'], ['fold']), cbet: r(['flop c-bet'], ['bet']), foldcbet: r(['vs flop c-bet'], ['fold']),
    wtsd: r(['WTSD'], ['yes']), af: r(['postflop AFq'], ['agg']) };
}
const STATS = ['vpip', 'pfr', '3bet', 'fold3bet', 'cbet', 'foldcbet', 'wtsd', 'af'];

/* ---------- targets ---------- */
const rate3 = (c) => { const n = c[0] + c[1] + c[2]; return n ? c.map((x) => x / n) : null; };
function smoothed(own, chain, all) { // own counts, plus SMOOTH at the rate one key coarser (itself smoothed the same way)
  let p = [1 / 3, 1 / 3, 1 / 3];
  for (const k of [...chain].reverse()) {
    const c = all[k];
    if (!c) continue;
    const n = c[0] + c[1] + c[2];
    p = p.map((x, i) => (c[i] + SMOOTH * x) / (n + SMOOTH));
  }
  const n = own ? own[0] + own[1] + own[2] : 0;
  return own ? p.map((x, i) => (own[i] + SMOOTH * x) / (n + SMOOTH)) : p;
}
const preParents = (k) => { // pokerlab/oppmodel.py pre_parent, to the pooled "*|<raises>"
  const out = [];
  let parts = k.split('|');
  while (parts.length) {
    if (parts.length === 5) parts = parts.slice(0, 4);
    else if (parts[0] !== '*') parts = ['*', ...parts.slice(1)];
    else if (parts.length === 4) parts = ['*', parts[1]];
    else break;
    out.push(parts.join('|'));
  }
  return out;
};
function targets(t) {
  const pre = {};
  for (const k of Object.keys(base.pre)) pre[k] = smoothed(t.pre[k], preParents(k), t.preAll);
  const post = {};
  for (const k of new Set(Object.keys(base.post).map((x) => x.slice(0, -1)))) {
    const ch = postChain(k);
    post[k] = smoothed(t.post[k], ch.slice(1), t.post);
  }
  return { pre, post };
}

/* ---------- calibration ---------- */
function update(p, tgt, got, canFold) {
  const n = got[0] + got[1] + got[2];
  if (n < MIN_SIM) return p;
  let [a, b] = p;
  if (canFold) a += STEP * (logit(clip(tgt[1] + tgt[2])) - logit(clip((got[1] + got[2]) / n)));
  const tc = tgt[1] + tgt[2];
  const gc = got[1] + got[2];
  if (tc > 0.02 && gc >= MIN_SIM / 2) b += STEP * (logit(clip(tgt[2] / tc)) - logit(clip(got[2] / gc)));
  const cap = (x) => Math.max(-8, Math.min(8, x));
  return [cap(a), cap(b)];
}
function calibrate(kind) {
  const t = TG.kinds[kind];
  const tgt = targets(t);
  const sizes = sizesOf(t);
  const params = { pre: {}, post: {} };
  let model = styleModel(params, sizes);
  for (let it = 0; it < ITERS; it++) {
    const { counts } = play([model], () => [0, 0, 0, 0, 0, 0], 1 + (it >= ITERS - 3 ? SEEDS - 1 : 0));
    let gap = 0; let w = 0;
    for (const [k, got] of Object.entries(counts[0].pre)) {
      const canFold = !(k.startsWith('BB|0|1') || k.startsWith('BB|0|0')); // the big blind checks for free
      params.pre[k] = update(params.pre[k] || [0, 0], tgt.pre[k], got, canFold);
      const n = got[0] + got[1] + got[2];
      gap += n * Math.abs((got[1] + got[2]) / n - (tgt.pre[k][1] + tgt.pre[k][2])); w += n;
    }
    for (const [k, got] of Object.entries(counts[0].post)) {
      const unchecked = k[1] === '0';
      const tg = tgt.post[k];
      if (!tg) continue;
      // unchecked: [check, bet], the bet is the raise share of a "continue" that is always 1
      params.post[k] = update(params.post[k] || [0, 0], unchecked ? [0, tg[0] + tg[1], tg[2]] : tg, unchecked ? [0, got[0] + got[1], got[2]] : got, !unchecked);
    }
    model = styleModel(params, sizes);
    process.stderr.write(`  ${kind} round ${it + 1}: preflop gap ${(100 * gap / w).toFixed(2)} points\n`);
  }
  return { model: styleModel(params, sizes), params };
}

function main_() {
  const kinds = Object.keys(TG.kinds);
  const out = { v: VERSION, source: TG.source, minStack: TG.minStack, minHands: TG.minHands, mixHands: TG.mixHands,
    modelV: base.v, guard: base.guard, kinds: {}, tables: {}, fit: {} };
  const models = [];
  for (const kind of kinds) {
    const { model } = calibrate(kind);
    const { guard, ...rest } = model; // (the guard once, at the top: the page puts it back)
    void guard;
    out.kinds[kind] = { model: rest, players: TG.kinds[kind].players, ref: TG.kinds[kind].ref };
    models.push(model);
  }
  // how well each style and each stake's mix of them play their players' tracker stats
  const fit = (label, ref, st) => {
    const want = refRates(ref);
    const got = Object.fromEntries(STATS.map((s) => [s, st[s] ? st[s][0] / st[s][1] : null]));
    out.fit[label] = Object.fromEntries(STATS.map((s) => [s, [want[s] == null ? null : r3(want[s]), got[s] == null ? null : r3(got[s])]]));
    console.log(`${label.padEnd(8)} ` + STATS.map((s) => `${s} ${(100 * want[s]).toFixed(1)}/${(100 * got[s]).toFixed(1)}`).join('  '));
  };
  console.log('tracker stats, HandHQ players / the style played at a full table of it:');
  kinds.forEach((k, j) => {
    const { stats } = play([models[j]], () => [0, 0, 0, 0, 0, 0]);
    fit(k, TG.kinds[k].ref, stats[0]);
    out.tables[k] = { mix: { [k]: 1 } };
  });
  for (const [sk, s] of Object.entries(TG.stakes)) {
    const mix = kinds.map((k) => s.mix[k] || 0);
    const draw = (rec, sd) => { const rng = E._.rngFrom(E._.hash('seats', sk, rec.id, sd)); return rec.p.map(() => pickW(mix, rng)); };
    const { stats } = play(models, draw);
    const all = {};
    for (const st of stats) for (const [k, [y, m]] of Object.entries(st)) { const a = all[k] || (all[k] = [0, 0]); a[0] += y; a[1] += m; }
    fit(sk, s.ref, all);
    out.tables[sk] = { mix: Object.fromEntries(kinds.map((k) => [k, s.mix[k] || 0])), hands: s.hands, players: s.players, ref: s.ref };
  }
  const file = path.join(ROOT, 'web/data/styles.json');
  const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  if (prev && prev.v > VERSION) throw new Error(`web/data/styles.json is version ${prev.v}, newer than VERSION ${VERSION}`);
  if (prev) {
    const { older = [], fit, ...was } = prev;
    void fit;
    out.older = prev.v < VERSION ? [...older, was] : older; // (the same version: rewritten, as before it is published)
  }
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`-> web/data/styles.json (${(fs.statSync(file).size / 1e3).toFixed(0)} kB)`);
}
function pickW(w, rng) {
  const tot = w.reduce((x, y) => x + y, 0);
  let u = rng() * tot;
  for (let i = 0; i < w.length; i++) { u -= w[i]; if (u < 0) return i; }
  return w.length - 1;
}

if (require.main === module) main_();
else module.exports = { calibrate, play, targets, styleModel, sizesOf, TG, base, lib, refRates, postChain };
