/* Checks web/wiki.js (Knowledge: the MDF, pot odds and call-or-fold drills) without a page.
   Run by tests/test_wiki.py, or directly: node tests/wiki_check.js

   1. The formulas and the cheat sheet against numbers worked out by hand.
   2. 20,000 spots of each drill from a seeded generator: amounts positive, in half big blinds, within 100bb stacks;
      the answer is the formula's, to one decimal; four choices at least GAP apart, the answer among them and the
      only one within the tolerance; each common mistake's value is what its key says.
   3. Call or fold: the equity is never within 4 points of the equity needed, and the right answer and the EV agree.
   4. Typed answers: what is read as a percentage, what is refused, and the tolerance's edges.
   5. Every string has both a Chinese and an English text. */
'use strict';
const W = require('../web/wiki.js');

const fails = [];
const fail = (msg) => { if (fails.length < 30) console.error(`FAIL ${msg}`); fails.push(msg); };
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
// a seeded generator (mulberry32), so a failure can be run again
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- 1. formulas and the cheat sheet ---------- */
if (!close(W.mdf(10, 5), 2 / 3)) fail('MDF of a half-pot bet');
if (!close(W.alpha(10, 5), 1 / 3)) fail('alpha of a half-pot bet');
if (!close(W.mdf(12, 9) + W.alpha(12, 9), 1)) fail('MDF + alpha = 1');
if (!close(W.needEq(15, 5), 0.25)) fail('pot odds: call 5 into 15');
const want = { 0.25: [80, 20, 16.7], 0.5: [66.7, 33.3, 25], 0.75: [57.1, 42.9, 30], 1: [50, 50, 33.3], 1.5: [40, 60, 37.5], 2: [33.3, 66.7, 40] };
const sheet = W.sheet();
if (sheet.length !== W.SIZES.length) fail('cheat sheet rows');
for (const r of sheet) {
  const w = want[r.s];
  if (w && !(W.r1(100 * r.mdf) === w[0] && W.r1(100 * r.alpha) === w[1] && W.r1(100 * r.need) === w[2])) fail(`cheat sheet at ${r.s}: ${JSON.stringify(r)}`);
  if (!close(r.mdf, W.mdf(1, r.s)) || !close(r.need, W.needEq(1 + r.s, r.s))) fail(`cheat sheet formulas at ${r.s}`);
}

/* ---------- 2. the spots ---------- */
const halves = (x) => x > 0 && Number.isInteger(x * 2);
function checkChoices(q, tag) {
  const c = q.choices;
  if (!Array.isArray(c) || c.length !== 4) { fail(`${tag}: ${c && c.length} choices`); return; }
  if (c[q.right] !== q.ans) fail(`${tag}: the right choice is not the answer`);
  for (let i = 0; i < 4; i++) {
    if (!(c[i] >= 1 && c[i] <= 99)) fail(`${tag}: choice ${c[i]} out of range`);
    if (i && !(c[i] - c[i - 1] >= W.GAP - 1e-9)) fail(`${tag}: choices ${c[i - 1]} and ${c[i]} too close`);
    if (i !== q.right && W.near(c[i], q.ans)) fail(`${tag}: a wrong choice is within the tolerance`);
  }
  if (q.traps[q.right] !== null) fail(`${tag}: the answer has a mistake's key`);
}
const seen = { mdf: new Set(), odds: new Set() };
for (const topic of ['mdf', 'odds']) {
  const r = rng(topic === 'mdf' ? 1 : 2);
  for (let n = 0; n < 20000; n++) {
    const q = W.gen[topic](r);
    const tag = `${topic} #${n} ${JSON.stringify(q)}`;
    if (q.topic !== topic || !W.POTS[q.street]) fail(`${tag}: topic or street`);
    if (!W.POTS[q.street].includes(q.P)) fail(`${tag}: pot not from the street's list`);
    let ans;
    const traps = {};
    if (topic === 'mdf') {
      if (!halves(q.b) || q.b > W.STACK - q.P / 2) fail(`${tag}: bet`);
      ans = q.kind === 'mdf' ? q.P / (q.P + q.b) : q.b / (q.P + q.b);
      Object.assign(traps, { mAlpha: q.b / (q.P + q.b), mOdds: q.b / (q.P + 2 * q.b), mMinus: 1 - q.b / q.P,
        aMdf: q.P / (q.P + q.b), aNoBet: q.b / q.P, aOdds: q.b / (q.P + 2 * q.b) });
      seen.mdf.add(q.kind);
    } else {
      if (q.form === 'raise') {
        if (!halves(q.x) || !halves(q.y) || !(q.y > q.x) || q.y > W.STACK - q.P / 2) fail(`${tag}: raise`);
        if (!close(q.pot, q.P + q.x + q.y) || !close(q.c, q.y - q.x)) fail(`${tag}: pot or call`);
        traps.oFull = q.y / (q.pot + q.y);
      } else {
        if (!halves(q.b) || q.b > W.STACK - q.P / 2) fail(`${tag}: bet`);
        if (!close(q.pot, q.P + q.b) || q.c !== q.b) fail(`${tag}: pot or call`);
        traps.oMdf = q.P / (q.P + q.b);
        traps.oTwice = q.c / (q.pot + 2 * q.c);
      }
      traps.oShort = q.c / q.pot;
      ans = q.c / (q.pot + q.c);
      seen.odds.add(q.form);
    }
    if (q.ans !== W.r1(100 * ans)) fail(`${tag}: answer ${q.ans}, not ${W.r1(100 * ans)}`);
    checkChoices(q, tag);
    q.traps.forEach((k, i) => {
      if (k && (!(k in traps) || q.choices[i] !== W.r1(100 * traps[k]))) fail(`${tag}: mistake ${k} = ${q.choices[i]}`);
      if (k && W.trapFor(q, q.choices[i]) !== k) fail(`${tag}: a typed ${q.choices[i]} is not read as mistake ${k}`);
    });
  }
}
for (const k of ['mdf', 'alpha']) if (!seen.mdf.has(k)) fail(`the MDF drill never asks ${k}`);
for (const k of ['split', 'total', 'raise']) if (!seen.odds.has(k)) fail(`the pot odds drill never gives the pot as ${k}`);

/* ---------- 3. call or fold ---------- */
{
  const r = rng(3);
  const answers = { call: 0, fold: 0 };
  for (let n = 0; n < 20000; n++) {
    const q = W.gen.call(r);
    const tag = `call #${n} ${JSON.stringify(q)}`;
    if (q.street !== 'river' || !W.POTS.river.includes(q.P) || !halves(q.b) || q.b > W.STACK - q.P / 2) fail(`${tag}: spot`);
    const need = (100 * q.b) / (q.P + 2 * q.b);
    if (q.need !== W.r1(need)) fail(`${tag}: need`);
    if (!Number.isInteger(q.e) || q.e < 3 || q.e > 85 || Math.abs(q.e - need) < 4) fail(`${tag}: equity`);
    if (q.ans !== (q.e > need ? 'call' : 'fold')) fail(`${tag}: answer`);
    if (!close(q.ev, W.r2((q.e / 100) * (q.P + 2 * q.b) - q.b)) || (q.ev > 0) !== (q.ans === 'call')) fail(`${tag}: EV`);
    answers[q.ans] += 1;
  }
  if (Math.min(answers.call, answers.fold) < 5000) fail(`call or fold is lopsided: ${JSON.stringify(answers)}`);
}

/* ---------- 4. typed answers ---------- */
const reads = { '57': 57, '57.1': 57.1, '57.1%': 57.1, ' 57.1 % ': 57.1, '57,1': 57.1, '57。1': 57.1, '０': null, '0.571': 57.1,
  '.5': 50, '0': 0, '100': 100, '1': 1, '57.': 57, '': null, 'abc': null, '101': null, '-5': null, '5e1': null, '57.1.2': null };
for (const [s, v] of Object.entries(reads)) {
  const x = W.parsePct(s);
  if (!(x === v || (x != null && v != null && close(x, v, 1e-9)))) fail(`parsePct(${JSON.stringify(s)}) = ${x}, not ${v}`);
}
if (!W.near(59.1, 57.1) || !W.near(55.1, 57.1) || W.near(59.2, 57.1) || W.near(55, 57.1)) fail('the tolerance is not ±2 points');

/* ---------- 5. strings ---------- */
const zh = Object.keys(W.WK_ZH);
const en = Object.keys(W.WK_EN);
for (const k of zh) if (!(k in W.WK_EN)) fail(`no English text for ${k}`);
for (const k of en) if (!(k in W.WK_ZH)) fail(`no Chinese text for ${k}`);
for (const k of ['mAlpha', 'mOdds', 'mMinus', 'aMdf', 'aNoBet', 'aOdds', 'oShort', 'oTwice', 'oFull', 'oMdf']) {
  if (!(`wkT_${k}` in W.WK_ZH)) fail(`no text for mistake ${k}`);
}
for (const t of ['mdf', 'odds', 'call']) for (const p of ['wk_', 'wkTitle_', 'wkBody_', 'wkDrillIntro_']) if (!(p + t in W.WK_ZH)) fail(`no ${p}${t}`);

if (fails.length) {
  console.error(`${fails.length} failures`);
  process.exit(1);
}
console.log('wiki_check: all good');
