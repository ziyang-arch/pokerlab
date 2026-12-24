/* The pros model's preflop equity table (data/guard-preflop.json), for its guard (web/engine.js guardMix).

     node scripts/preflop_equity.js

   Preflop, a hand's equity against k random hands depends only on its class, so the guard looks it up instead of
   dealing 6,000 hands each time the page needs one (that was most of the cost of a practice report). The numbers
   are web/engine.js equity() itself, with the same deals, so the guard decides exactly as it would without the
   table: a saved hand replays the same way. scripts/build_web.py puts the table into the model (guard.pre); rerun
   this script, then build_web.py, after any change to equity() or to the guard's preflop deals. */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const E = require(path.join(ROOT, 'web', 'engine.js'));
const SAMPLES = Number(process.argv[2] || 6000); // the guard's preflop deals (pokerlab/oppmodel.py GUARD)
const out = { samples: SAMPLES, classes: E._.CLASSES.join(' '), eq: [] };
for (let k = 1; k <= 5; k++) {
  out.eq.push(E._.CLASSES.map((cls) => E._.equity(cls[0] + 's' + cls[1] + (cls[2] === 's' ? 's' : 'h'), [], k, SAMPLES)));
}
const file = path.join(ROOT, 'data', 'guard-preflop.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log(`${path.relative(ROOT, file)}: equity of the 169 classes against 1-5 random hands, ${SAMPLES} deals each`);
