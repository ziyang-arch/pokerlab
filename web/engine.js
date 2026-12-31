/* PokerLab table engine for the challenge mode: you sit in Pluribus's seat for a run of its recorded
   hands and play each one to the end.

   - While you play the way Pluribus did, every other seat replays the record. A bet or raise within
     20% of Pluribus's size counts as the same play and is made at Pluribus's size.
   - Once you do something else, the record no longer says what the others would do. From then on
     they act the way the human pros as a group acted, holding the cards they really held
     (pokerlab/oppmodel.py builds that model). Board cards come from the record while it has them,
     then from the rest of the deck. A saved hand keeps only its seed and your actions, so it is
     replayed with the version of the model it was played against (its mv; modelAt).
   - Or against a table of one of the opponent styles (web/data/styles.json, scripts/calibrate_styles.js: kinds
     of player from PokerStars hands of 2009): then every other seat plays its style from the first action, holding
     the cards it really held, and the record's actions are not used (T.style; see "opponent styles" below).
   - The other seats start every hand at 100bb with blinds 0.5/1, as in the Pluribus experiment. Your
     chips carry over from hand to hand (100bb to start, by default); at 0 you either buy in again
     or stop, and stopping counts as a disqualification. With fewer chips than a recorded bet, the
     hand leaves the record.

   No DOM here: the page (web/tourney.js) draws it, and tests/engine_check.js runs it under Node
   against every recorded hand. Inside, amounts are integer chips (1bb = 100); everything a caller
   sees is in big blinds. Global: PokerEngine (module.exports under Node). */
(function (root) {
  'use strict';

  const VERSION = 1;
  const CHIPS = 100; // chips per big blind
  const SNAP = 0.2; // a size within 20% of the recorded one follows the record
  const POS6 = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'];
  const POSHU = ['SB', 'BB'];
  const STREETS = ['preflop', 'flop', 'turn', 'river'];
  const KIND = { fold: 'f', check: 'x', call: 'c', bet: 'b', raise: 'r' };
  const KIND_NAME = { f: 'fold', x: 'check', c: 'call', b: 'bet', r: 'raise' };

  /* ---------- cards and the hand evaluator ---------- */
  const RANK = '23456789TJQKA';
  const SUIT = 'shdc';
  const DECK = [];
  for (const r of RANK) for (const s of SUIT) DECK.push(r + s);
  const split = (s) => (s ? s.match(/../g) : []) || [];
  const code = (c) => RANK.indexOf(c[0]) * 4 + SUIT.indexOf(c[1]);
  const toChips = (x) => Math.round(x * CHIPS);
  const toBB = (c) => Math.round(c) / CHIPS;
  const r2 = (x) => Math.round(x * 100) / 100;

  function straightHigh(m) {
    for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h;
    if ((m & 15) === 15 && (m & 4096)) return 3; // the wheel, A-2-3-4-5
    return -1;
  }
  const POW16 = [1, 16, 256, 4096, 65536, 1048576];
  // The k highest ranks set in m (skipping `skip`) as score digits, the first at digit d, the next one lower.
  function topPacked(m, k, d, skip = -1) {
    let v = 0;
    for (let r = 12; r >= 0 && k > 0; r--) {
      if ((m & (1 << r)) && r !== skip) { v += (r + 1) * POW16[d]; d--; k--; }
    }
    return v;
  }

  /* Best five of 5-7 cards (codes) as one number: higher is better. The category is
     Math.floor(score / 16**5): 0 high card, 1 pair, 2 two pair, 3 trips, 4 straight, 5 flush,
     6 full house, 7 quads, 8 straight flush; then the ranks that decide ties (rank + 1, one hex digit
     each, from 16**4 down), as in pokerlab/evaluator.py. It allocates nothing: the equity guard
     calls it millions of times. */
  const EV_CNT = new Uint8Array(13); // scratch: cards per rank, ranks per suit, cards per suit
  const EV_SM = new Uint16Array(4);
  const EV_SC = new Uint8Array(4);
  function evaluate(codes) {
    EV_CNT.fill(0);
    EV_SM.fill(0);
    EV_SC.fill(0);
    let all = 0;
    for (let i = 0; i < codes.length; i++) {
      const r = codes[i] >> 2;
      const s = codes[i] & 3;
      EV_CNT[r]++; EV_SM[s] |= 1 << r; EV_SC[s]++; all |= 1 << r;
    }
    const P5 = POW16[5];
    const P4 = POW16[4];
    const P3 = POW16[3];
    for (let s = 0; s < 4; s++) {
      if (EV_SC[s] >= 5) {
        const h = straightHigh(EV_SM[s]);
        return h >= 0 ? 8 * P5 + (h + 1) * P4 : 5 * P5 + topPacked(EV_SM[s], 5, 4);
      }
    }
    let q = -1;
    let t0 = -1;
    let t1 = -1;
    let p0 = -1;
    let p1 = -1;
    for (let r = 12; r >= 0; r--) {
      const n = EV_CNT[r];
      if (n === 4) { if (q < 0) q = r; } else if (n === 3) { if (t0 < 0) t0 = r; else if (t1 < 0) t1 = r; } else if (n === 2) {
        if (p0 < 0) p0 = r; else if (p1 < 0) p1 = r;
      }
    }
    if (q >= 0) return 7 * P5 + (q + 1) * P4 + topPacked(all, 1, 3, q);
    if (t0 >= 0 && (t1 >= 0 || p0 >= 0)) return 6 * P5 + (t0 + 1) * P4 + (Math.max(t1, p0) + 1) * P3;
    const h = straightHigh(all);
    if (h >= 0) return 4 * P5 + (h + 1) * P4;
    if (t0 >= 0) return 3 * P5 + (t0 + 1) * P4 + topPacked(all, 2, 3, t0);
    if (p1 >= 0) return 2 * P5 + (p0 + 1) * P4 + (p1 + 1) * P3 + topPacked(all & ~(1 << p0) & ~(1 << p1), 1, 2);
    if (p0 >= 0) return P5 + (p0 + 1) * P4 + topPacked(all, 3, 3, p0);
    return topPacked(all, 5, 4);
  }
  const category = (score) => Math.floor(score / 16 ** 5);
  // The ranks after the category, as characters: "QJ" for two pair, queens and jacks.
  function topRanks(score, k = 2) {
    let out = '';
    for (let i = 0; i < k; i++) {
      const r = Math.floor(score / 16 ** (4 - i)) % 16;
      if (r) out += RANK[r - 1];
    }
    return out;
  }
  const evalCards = (cards) => evaluate(cards.map(code));

  /* ---------- what kind of hand (a port of pokerlab/handtype.py, for the model) ---------- */
  const VALUE = (c) => RANK.indexOf(c[0]) + 2;
  const TIER = { hc: 0, board: 0, up: 1, bp: 1, mpp: 2, mp: 2, tp: 3, op: 3, '2p': 4, trips: 5, set: 5,
    st: 6, fl: 7, fh: 8, quads: 8, sf: 9 };
  const BIG = { 4: 'st', 5: 'fl', 6: 'fh', 7: 'quads', 8: 'sf' };
  function counter(vals) {
    const m = new Map();
    for (const v of vals) m.set(v, (m.get(v) || 0) + 1);
    return m;
  }
  function made(hole, board) {
    const hc = split(hole);
    const hr = hc.map(VALUE);
    const br = board.map(VALUE);
    const score = evalCards([...hc, ...board]);
    if (board.length === 5 && score === evalCards(board)) return 'board';
    const bc = counter(br);
    const cat = category(score);
    if (cat >= 4) {
      if (cat === 7 && [...bc.values()].includes(4)) return 'board';
      return BIG[cat];
    }
    if (hr[0] === hr[1]) {
      const p = hr[0];
      if (bc.get(p)) return 'set';
      if (p > Math.max(...br)) return 'op';
      return p < Math.min(...br) ? 'up' : 'mpp';
    }
    if (hr.some((r) => (bc.get(r) || 0) >= 2)) return 'trips';
    const hits = hr.filter((r) => bc.get(r));
    if (hits.length === 2) return '2p';
    if (hits.length === 1) {
      const ranks = [...bc.keys()].sort((a, b) => b - a);
      const pos = ranks.indexOf(hits[0]);
      return pos === 0 ? 'tp' : pos === 1 ? 'mp' : 'bp';
    }
    return 'hc';
  }
  function draws(hole, board) {
    if (board.length !== 3 && board.length !== 4) return [];
    const hc = split(hole);
    const out = [];
    const suits = new Map();
    for (const c of [...hc, ...board]) suits.set(c[1], (suits.get(c[1]) || 0) + 1);
    for (const [s, n] of suits) {
      if (n === 4 && hc.some((c) => c[1] === s)) {
        let missing = 0;
        for (let v = 2; v <= 14; v++) if (!board.some((c) => VALUE(c) === v && c[1] === s)) missing = v;
        out.push(hc.some((c) => VALUE(c) === missing && c[1] === s) ? 'nfd' : 'fd');
      }
    }
    const low = (vals) => { const st = new Set(vals); if (st.has(14)) st.add(1); return st; };
    const holeR = low(hc.map(VALUE));
    const boardR = low(board.map(VALUE));
    const have = new Set([...holeR, ...boardR]);
    const within = (lo, set, skip) => { for (let v = lo; v < lo + 5; v++) if (v !== skip && !set.has(v)) return false; return true; };
    let straight = false;
    for (let lo = 1; lo <= 10; lo++) if (within(lo, have, -1)) straight = true;
    if (!straight) {
      const fills = new Set();
      for (let x = 1; x <= 14; x++) {
        if (have.has(x)) continue;
        for (let lo = Math.max(1, x - 4); lo <= Math.min(10, x); lo++) {
          if (within(lo, have, x) && !within(lo, boardR, x)) fills.add(x === 1 ? 14 : x);
        }
      }
      if (fills.size >= 2) out.push('oe');
      else if (fills.size) out.push('gs');
    }
    return out;
  }
  // The model's hand groups (pokerlab/oppmodel.py group): N straight+, S two pair / trips / set,
  // T top pair or overpair, M a smaller pair, D a draw without a pair, H air with an ace in the hand,
  // K air with a king and no ace, A other air (H and K from model version 3; before, all air was A).
  // From model version 2, a full house of the board's three of a kind and a pair from the hole cards
  // counts as that pair (T if it is at least as high as every other board card, else M); version 1
  // counted it as N.
  function modelGroup(hole, board, v = 3) {
    const code = made(hole, board);
    if (v >= 2 && code === 'fh') {
      const score = evalCards([...split(hole), ...board]);
      const t = (Math.floor(score / 16 ** 4) % 16) + 1; // the full house's three of a kind and pair, as VALUE
      const p = (Math.floor(score / 16 ** 3) % 16) + 1;
      const br = board.map(VALUE);
      if (br.filter((r) => r === t).length >= 3) return br.every((r) => r === t || p >= r) ? 'T' : 'M';
    }
    const tier = TIER[code];
    if (tier >= 6) return 'N';
    if (tier >= 4) return 'S';
    if (tier === 3) return 'T';
    if (tier >= 1) return 'M';
    if (draws(hole, board).length) return 'D';
    if (v < 3) return 'A';
    const r = split(hole).map((c) => c[0]);
    return r.includes('A') ? 'H' : r.includes('K') ? 'K' : 'A';
  }
  const GRID_RANKS = 'AKQJT98765432';
  function handClass(hole) {
    let [a, b] = split(hole);
    if (GRID_RANKS.indexOf(a[0]) > GRID_RANKS.indexOf(b[0])) [a, b] = [b, a];
    if (a[0] === b[0]) return a[0] + b[0];
    return a[0] + b[0] + (a[1] === b[1] ? 's' : 'o');
  }
  const CLASSES = [];
  for (let i = 0; i < 13; i++) {
    for (let j = 0; j < 13; j++) {
      const a = GRID_RANKS[i];
      const b = GRID_RANKS[j];
      CLASSES.push(i === j ? a + b : i < j ? `${a}${b}s` : `${b}${a}o`);
    }
  }
  const CLASS_INDEX = new Map(CLASSES.map((c, i) => [c, i]));

  /* ---------- random numbers (seeded, so a hand replays the same way) ---------- */
  function hash(...parts) {
    let h = 2166136261 >>> 0;
    for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  }
  function rngFrom(seed) {
    let a = seed >>> 0;
    return () => { // mulberry32
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(weights, rng) {
    const total = weights.reduce((x, y) => x + y, 0);
    let u = rng() * total;
    for (let i = 0; i < weights.length; i++) { u -= weights[i]; if (u < 0) return i; }
    return weights.length - 1;
  }

  /* ---------- the table: one hand of no-limit hold'em ---------- */
  class Table {
    constructor(stacks, blinds, holes, deal) {
      const n = stacks.length;
      this.n = n;
      this.holes = holes;
      this.deal = deal; // deal(street) -> the street's new board cards
      this.start = stacks.slice();
      this.stack = stacks.slice();
      this.commit = new Array(n).fill(0); // this street
      this.total = new Array(n).fill(0); // all streets
      this.folded = new Array(n).fill(false);
      this.bb = Math.max(...blinds);
      for (let s = 0; s < n; s++) {
        const a = Math.min(blinds[s], this.stack[s]);
        this.stack[s] -= a; this.commit[s] += a; this.total[s] += a;
      }
      this.street = 0;
      this.board = [];
      this.log = []; // [seat, street, kind, added, raise_to, size, all_in] in bb, as hand.a in the quiz data
      this.level = Math.max(...this.commit);
      this.lastInc = this.bb;
      this.raises = 0; // voluntary bets and raises on this street
      this.callers = 0; // calls since the last bet or raise
      this.checked = new Set();
      this.acted = new Set();
      this.capped = new Set(); // may only call or fold (an all-in raise too small to reopen the betting)
      this.aggressor = null;
      this.streetAggr = {}; // street -> last bettor or raiser
      this.raisedPre = new Set();
      this.opener = null; // first preflop raiser
      this.needs = new Set();
      for (let s = 0; s < n; s++) if (this.stack[s] > 0) this.needs.add(s);
      this.over = false;
      this.runoutFrom = null; // board size when everyone left was all-in and the board was run out
      this.toAct = this.nextNeeding(1); // preflop: the seat after the BB (UTG; heads-up the SB)
    }

    get pot() { return this.total.reduce((x, y) => x + y, 0); }
    alive() { const out = []; for (let s = 0; s < this.n; s++) if (!this.folded[s]) out.push(s); return out; }
    nextNeeding(after) {
      for (let i = 1; i <= this.n; i++) {
        const s = (after + i) % this.n;
        if (this.needs.has(s)) return s;
      }
      return null;
    }
    position(s) { return this.n === 6 ? POS6[s] : this.n === 2 ? POSHU[s] : `p${s + 1}`; }
    inPosition(s) {
      const order = this.n === 2 ? [1, 0] : [...Array(this.n).keys()];
      const me = order.indexOf(s);
      return this.alive().every((o) => o === s || order.indexOf(o) < me);
    }

    legal(s) {
      const toCall = this.level - this.commit[s];
      const maxTo = this.commit[s] + this.stack[s];
      const others = this.alive().some((o) => o !== s && this.stack[o] > 0);
      const canRaise = this.stack[s] > toCall && !this.capped.has(s) && others; // no raising into all-ins
      const minTo = Math.min(maxTo, this.level === 0 ? this.bb : this.level + Math.max(this.lastInc, this.bb));
      return { toCall, call: Math.min(toCall, this.stack[s]), canCheck: toCall === 0, canRaise,
        kind: canRaise ? (this.level === 0 ? 'bet' : 'raise') : null, minTo, maxTo,
        pot: this.pot, stack: this.stack[s], streetBet: this.level, commit: this.commit[s] };
    }

    // The state a decision is made in, as pokerlab/phh.py's Decision has it.
    snapshot(s) {
      return {
        seat: s, street: this.street, pot: this.pot, toCall: this.level - this.commit[s], stack: this.stack[s],
        level: this.level, raises: this.raises, callers: this.callers, acted: this.acted.has(s),
        checked: this.checked.has(s), active: this.alive().length, ip: this.street > 0 && this.inPosition(s),
        // the other players in the hand who have put in the bet to call, or all they had (who a call plays against)
        matched: this.alive().filter((o) => o !== s && (this.commit[o] === this.level || this.stack[o] === 0)).length,
        init: this.street > 0 && this.streetAggr[this.street - 1] === s,
        prevAggr: this.street > 0 ? this.streetAggr[this.street - 1] ?? null : null,
        prevAggrWaiting: this.street > 0 && this.streetAggr[this.street - 1] != null
          && !this.folded[this.streetAggr[this.street - 1]] && !this.acted.has(this.streetAggr[this.street - 1]),
        aggressor: this.aggressor, pfa: this.streetAggr[0] ?? null, opener: this.opener,
        me: this.raisedPre.has(s), pos: this.position(s), idx: this.log.length,
        board: this.board.slice(),
      };
    }

    // Apply an action (chips). Throws on an illegal one: callers check legality first.
    act(s, kind, to = 0) {
      if (this.over || s !== this.toAct) throw new Error(`not seat ${s}'s turn`);
      const L = this.legal(s);
      const potBefore = this.pot;
      const levelBefore = this.level;
      let added = 0;
      let size = 0;
      if (kind === 'f') {
        this.folded[s] = true;
      } else if (kind === 'x') {
        if (L.toCall) throw new Error('cannot check facing a bet');
        this.checked.add(s);
      } else if (kind === 'c') {
        if (!L.toCall) throw new Error('nothing to call');
        added = L.call;
        this.callers += 1;
      } else if (kind === 'b' || kind === 'r') {
        if (!L.canRaise) throw new Error('cannot raise');
        if (to > L.maxTo || (to < L.minTo && to !== L.maxTo)) throw new Error(`raise to ${to} outside ${L.minTo}-${L.maxTo}`);
        added = to - this.commit[s];
        const inc = to - this.level;
        size = this.level === 0 ? to / potBefore : inc / (potBefore + L.toCall);
        const full = inc >= this.lastInc || this.level === 0;
        const prevNeeds = this.needs;
        this.needs = new Set();
        for (const o of this.alive()) if (o !== s && this.stack[o] > 0) this.needs.add(o);
        if (full) {
          this.lastInc = Math.max(inc, this.bb);
          this.capped.clear();
        } else {
          for (const o of this.needs) if (!prevNeeds.has(o) && this.commit[o] === levelBefore) this.capped.add(o);
        }
        this.level = to;
        this.raises += 1;
        this.callers = 0;
        this.aggressor = s;
        this.streetAggr[this.street] = s;
        if (this.street === 0) {
          this.raisedPre.add(s);
          if (this.opener == null) this.opener = s;
        }
        kind = levelBefore === 0 ? 'b' : 'r';
      } else throw new Error(`unknown action ${kind}`);
      this.stack[s] -= added; this.commit[s] += added; this.total[s] += added;
      this.acted.add(s);
      this.needs.delete(s);
      const allin = added > 0 && this.stack[s] === 0;
      this.log.push([s, this.street, kind, toBB(added), kind === 'b' || kind === 'r' ? toBB(to) : 0, r2(size), allin ? 1 : 0]);
      this.advance(s);
      return kind;
    }

    advance(last) {
      if (this.alive().length === 1) { this.over = true; this.toAct = null; return; }
      if (this.needs.size) { this.toAct = this.nextNeeding(last); return; }
      // the street is over
      const canAct = this.alive().filter((s) => this.stack[s] > 0).length;
      if (this.street === 3) { this.over = true; this.toAct = null; return; }
      if (canAct <= 1) { // everyone left but one is all-in: run the board out
        this.runoutFrom = this.board.length;
        while (this.street < 3) this.nextStreet();
        this.over = true; this.toAct = null;
        return;
      }
      this.nextStreet();
      this.toAct = this.nextNeeding(this.n === 2 ? 0 : this.n - 1); // postflop: the SB (heads-up the BB) first
    }

    nextStreet() {
      this.street += 1;
      this.board.push(...this.deal(this.street));
      this.commit.fill(0);
      this.level = 0;
      this.lastInc = this.bb;
      this.raises = 0;
      this.callers = 0;
      this.aggressor = null;
      this.checked = new Set();
      this.acted = new Set();
      this.capped = new Set();
      this.needs = new Set();
      for (const s of this.alive()) if (this.stack[s] > 0) this.needs.add(s);
    }

    // Chips each seat collects with this board (side pots, split pots). score: { seat: rank }, the highest wins, for a
    // showdown whose cards are not all known (web/handhistory.js settle); without it, the hands themselves.
    payouts(board = this.board, score = null) {
      const pay = new Array(this.n).fill(0);
      const alive = this.alive();
      if (alive.length === 1) { pay[alive[0]] = this.pot; return pay; }
      if (!score) {
        score = {};
        const bcodes = board.map(code);
        for (const s of alive) score[s] = evaluate([...split(this.holes[s]).map(code), ...bcodes]);
      }
      const levels = [...new Set(alive.map((s) => this.total[s]))].sort((a, b) => a - b);
      let prev = 0;
      let paid = 0;
      let lastWinners = [];
      for (const L of levels) {
        let amt = 0;
        for (let s = 0; s < this.n; s++) amt += Math.max(0, Math.min(this.total[s], L) - Math.min(this.total[s], prev));
        const elig = alive.filter((s) => this.total[s] >= L);
        const top = Math.max(...elig.map((s) => score[s]));
        const win = elig.filter((s) => score[s] === top);
        const share = Math.floor(amt / win.length);
        win.forEach((s, i) => { pay[s] += share + (i < amt - share * win.length ? 1 : 0); });
        paid += amt;
        prev = L;
        lastWinners = win;
      }
      const rest = this.pot - paid; // folded chips above the biggest live commitment
      if (rest > 0) pay[lastWinners[0]] += rest;
      return pay;
    }

    // Expected chips when the board was run out after an all-in: every possible rest of the board
    // (or a sample of 2,000 before the flop) instead of the cards that came.
    payoutsEV(rng) {
      if (this.runoutFrom == null) return this.payouts();
      const k = this.runoutFrom;
      const known = new Set([...this.holes.flatMap(split), ...this.board.slice(0, k)]);
      const deck = DECK.filter((c) => !known.has(c));
      const need = 5 - k;
      const acc = new Array(this.n).fill(0);
      let runs = 0;
      const base = this.board.slice(0, k);
      const add = (cards) => { const p = this.payouts([...base, ...cards]); for (let s = 0; s < this.n; s++) acc[s] += p[s]; runs++; };
      if (need === 1) for (const a of deck) add([a]);
      else if (need === 2) for (let i = 0; i < deck.length; i++) for (let j = i + 1; j < deck.length; j++) add([deck[i], deck[j]]);
      else {
        for (let t = 0; t < 2000; t++) {
          const d = deck.slice();
          for (let i = 0; i < need; i++) { const j = i + Math.floor(rng() * (d.length - i)); [d[i], d[j]] = [d[j], d[i]]; }
          add(d.slice(0, need));
        }
      }
      return acc.map((x) => x / runs);
    }
  }

  /* ---------- spots: categories and model keys ---------- */
  // What the reports group decisions by (the trainer's "practise this leak" filter uses the same names).
  function categoryOf(sn) {
    if (sn.street === 0) {
      if (!sn.acted && sn.raises === 0 && sn.callers === 0 && sn.pos !== 'BB') {
        return sn.pos === 'SB' ? 'pre-open-sb' : sn.pos === 'CO' || sn.pos === 'BTN' ? 'pre-open-late' : 'pre-open-early';
      }
      if (!sn.acted && sn.raises === 1) return sn.pos === 'BB' ? 'pre-vs-open-bb' : 'pre-vs-open';
      if (sn.acted && sn.raises === 2 && sn.me) return 'pre-vs-3bet';
      return 'pre-other';
    }
    const st = STREETS[sn.street];
    if (sn.raises === 0) return `${sn.init ? 'cbet' : 'lead'}-${st}`;
    return `${sn.raises === 1 ? 'vsbet' : 'vsraise'}-${st}`;
  }
  const CATEGORIES = ['pre-open-early', 'pre-open-late', 'pre-open-sb', 'pre-vs-open-bb', 'pre-vs-open', 'pre-vs-3bet',
    'pre-other', ...['flop', 'turn', 'river'].flatMap((s) => [`cbet-${s}`, `lead-${s}`, `vsbet-${s}`, `vsraise-${s}`])];

  /* The quiz's preflop chart names (pokerlab/spots.py preflop_spot), for the seats each chart is made from
     (pokerlab/stats.py). 'vs 3-bet: as opener' counts only the opener's answers to a 3-bet, so a seat that limped
     or called before facing two raises gets no chart here (spots.py names that spot after it all the same). */
  function preflopSpot(sn) {
    if (sn.street !== 0) return null;
    if (!sn.acted) {
      if (sn.raises === 0 && sn.callers === 0 && sn.pos !== 'BB') return `RFI ${sn.pos}`;
      if (sn.raises === 1 && sn.callers === 0) return sn.pos === 'BB' ? 'vs open: BB' : 'vs open: all';
    } else if (sn.raises === 2 && sn.opener === sn.seat) return 'vs 3-bet: as opener';
    return null;
  }

  // pokerlab/gto.py preflop_keys, finest first.
  function preflopKeys(sn) {
    const r = Math.min(sn.raises, 3);
    const limped = r === 0 && sn.callers > 0 ? 1 : 0;
    const callers = r >= 1 && sn.callers > 0 ? 1 : 0;
    const me = sn.me ? 1 : 0;
    return [`${sn.pos}|${r}|${limped}|${me}|${callers}`, `${sn.pos}|${r}|${limped}|${me}`, `*|${r}|${limped}|${me}`];
  }
  // pokerlab/oppmodel.py post_keys: the finest key (the model has every finest key).
  function postKey(sn, group, odds) {
    const m = sn.active > 2 ? 1 : 0;
    if (sn.raises === 0) return `${sn.street}0${sn.init ? 1 : 0}${sn.ip ? 1 : 0}${m}${group}`;
    const x = sn.toCall / (sn.pot + sn.toCall);
    const z = odds.filter((e) => x >= e).length;
    return `${sn.street}${Math.min(sn.raises, 2)}${z}-${m}${group}`;
  }

  /* ---------- the model of the pros ---------- */
  /* A hand's equity against k random hands: the share of the pot it wins on average, ties shared, from the cards
     its holder can see (the hole cards and the board). Exact on the river against one hand, else `samples` deals.
     The deals are seeded by the cards alone, so the same spot always gets the same number. Preflop every hand of a
     class has the same equity, so the class is dealt once, from one set of suits. */
  const EQ_CACHE = new Map();
  function equity(hole, board, k = 1, samples = 1000) {
    if (!board.length) {
      const cls = handClass(hole);
      hole = cls[0] + 's' + cls[1] + (cls[2] === 's' ? 's' : 'h');
    }
    const key = `${hole}|${board.join('')}|${k}|${samples}`;
    if (EQ_CACHE.has(key)) return EQ_CACHE.get(key);
    const mine = split(hole).map(code);
    const bd = board.map(code);
    const used = new Set([...mine, ...bd]);
    const deck = [];
    for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
    let eq = 0;
    const hand = new Array(7); // two hole cards, then the five board cards
    for (let i = 0; i < bd.length; i++) hand[2 + i] = bd[i];
    if (bd.length === 5 && k === 1) {
      hand[0] = mine[0]; hand[1] = mine[1];
      const me = evaluate(hand);
      let w = 0;
      let n = 0;
      for (let i = 0; i < deck.length; i++) {
        for (let j = i + 1; j < deck.length; j++) {
          hand[0] = deck[i]; hand[1] = deck[j];
          const o = evaluate(hand);
          w += o < me ? 1 : o === me ? 0.5 : 0;
          n++;
        }
      }
      eq = w / n;
    } else {
      const rng = rngFrom(hash('eq', hole, board.join(''), k));
      const need = 2 * k + 5 - bd.length;
      for (let it = 0; it < samples; it++) {
        for (let i = 0; i < need; i++) {
          const j = i + Math.floor(rng() * (deck.length - i));
          [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        for (let i = 2 * k; i < need; i++) hand[2 + bd.length + i - 2 * k] = deck[i];
        hand[0] = mine[0]; hand[1] = mine[1];
        const me = evaluate(hand);
        let best = -1;
        let ties = 0;
        for (let o = 0; o < k; o++) {
          hand[0] = deck[2 * o]; hand[1] = deck[2 * o + 1];
          const v = evaluate(hand);
          if (v > best) { best = v; ties = 1; } else if (v === best) ties++;
        }
        eq += me > best ? 1 : me === best ? 1 / (ties + 1) : 0;
      }
      eq /= samples;
    }
    if (EQ_CACHE.size > 50000) EQ_CACHE.clear();
    EQ_CACHE.set(key, eq);
    return eq;
  }

  /* From model version 2 (model.guard, pokerlab/oppmodel.py GUARD), equity and pot odds overrule the frequencies
     where they are plainly wrong, facing a bet: a call that would not pay even against random hands folds instead
     (the bettor's hands are rarely weaker than random), and a hand at least model.guard.fold[street] against
     random hands never folds (its fold goes to calling and raising in their own proportion). Against the hands
     the call plays (sn.matched, at least one). The pros themselves called below that price 0.1-1.4% of the time
     and never folded above those equities on the flop and turn; version 1 has no guard. Preflop equities come from
     model.guard.pre (scripts/preflop_equity.js: the same numbers, from equity() itself). */
  function guardMix(model, sn, hole, mix) {
    const g = model.guard;
    if (!g || !(sn.toCall > 0) || !sn.stack) return mix;
    const call = Math.min(sn.toCall, sn.stack);
    const price = call / (sn.pot + call);
    const k = Math.max(1, sn.matched || 0);
    const table = !sn.board.length && g.pre && g.pre[k - 1]; // preflop: equity() itself, computed in advance
    const eq = table ? table[CLASS_INDEX.get(handClass(hole))] : equity(hole, sn.board, k, g.samples[sn.street]);
    let [f, c, r] = mix;
    if (eq < price) {
      f += c;
      c = 0;
    } else if (eq >= g.fold[sn.street] && f > 0) {
      if (c + r > 0) { const m = (f + c + r) / (c + r); c *= m; r *= m; } else c = f;
      f = 0;
    }
    return [f, c, r];
  }

  // [fold, check/call, bet/raise] for a hand at a spot, as the pros played it (with the guard, prosMix).
  function freqMix(model, sn, hole) {
    if (sn.street === 0) {
      for (const k of preflopKeys(sn)) {
        const s = model.pre[k];
        if (s) {
          const i = CLASS_INDEX.get(handClass(hole));
          const f = (s.charCodeAt(2 * i) - 35) / 90;
          const c = (s.charCodeAt(2 * i + 1) - 35) / 90;
          return [f, c, Math.max(0, 1 - f - c)];
        }
      }
      return [1 / 3, 1 / 3, 1 / 3];
    }
    const g = modelGroup(hole, sn.board, model.v || 1);
    const p = model.post[postKey(sn, g, model.odds)];
    if (!p) return [0, 0.5, 0.5];
    return p.length === 2 ? [0, p[0], p[1]] : p;
  }
  // The model's [fold, check/call, bet/raise] for a hand at a spot: the pros' frequencies, then the guard.
  const prosMix = (model, sn, hole) => guardMix(model, sn, hole, freqMix(model, sn, hole));

  function sampleSize(list, rng) {
    if (!list || !list.length) return null;
    return list[pick(list.map((x) => x[1]), rng)][0];
  }
  const round5 = (c) => Math.round(c / 5) * 5; // to 0.05bb

  // A policy: (table, seat, rng) -> [kind f/x/c/b/r, raise_to in chips]. The pros model, legal by construction.
  function prosPolicy(model) {
    return (tb, s, rng) => {
      const sn = tb.snapshot(s);
      const L = tb.legal(s);
      let w = freqMix(model, sn, tb.holes[s]).slice();
      if (L.canCheck) { w = [0, w[0] + w[1], w[2]]; }
      if (!L.canRaise) { w[1] += w[2]; w[2] = 0; }
      w = guardMix(model, sn, tb.holes[s], w); // after the raise is folded into the call, so a jam is judged as a call
      const a = pick(w, rng);
      if (a === 0) return ['f', 0];
      if (a === 1) return [L.canCheck ? 'x' : 'c', 0];
      let to;
      if (sn.street === 0) {
        const key = sn.raises === 0 ? (sn.callers ? 'iso' : `open ${sn.pos}`) : ['', '3b', '4b', '5b'][Math.min(sn.raises, 3)];
        const m = sampleSize(model.preSize[key] || model.preSize['3b'], rng);
        to = m == null || m < 0 ? L.maxTo : round5(m * tb.level);
      } else {
        const g = modelGroup(tb.holes[s], sn.board, model.v || 1);
        const key = tb.level === 0 ? `b${sn.street}${'NST'.includes(g) ? 'v' : 'o'}` : `r${sn.street}`;
        const f = sampleSize(model.postSize[key], rng) ?? 0.5;
        to = tb.level === 0 ? round5(f * sn.pot) : round5(tb.level + f * (sn.pot + L.toCall));
      }
      to = Math.max(L.minTo, Math.min(L.maxTo, to));
      const behind = L.maxTo - to;
      if (behind > 0 && behind < 0.25 * (sn.pot + 2 * (to - L.commit))) to = L.maxTo; // nearly all-in: shove
      return [tb.level === 0 ? 'b' : 'r', to];
    };
  }

  /* ---------- playing a recorded hand ---------- */
  /* A hand from the record, played with `hero` deciding for the bot's seat: a function
     (table, seat, rng) -> [kind, to], or null for the person at the page (act() feeds it).
     Other seats replay the record until the hero leaves it, then `policy` plays them. A hero who folds off the
     record ends the hand there, unless playOut: then `policy` plays the others to the end, to show how it ended
     (the challenge's live hand; your result is the same either way). */
  class HandRun {
    constructor(lib, rec, { seed, hero = null, policy = null, record = true, heroStack = null, playOut = false, seats = null } = {}) {
      this.lib = lib;
      this.rec = rec;
      this.seats = seats; // against a style table: each seat's kind of player (null for yours), for the page
      this.hero = rec.hero;
      this.rng = rngFrom(seed >>> 0);
      this.evRng = rngFrom(hash(seed, 'ev'));
      this.heroPolicy = hero;
      this.policy = policy || lib.policy;
      this.ri = 0; // next recorded action
      this.onRecord = record; // record: false plays every other seat with the policy from the start
      this.offAt = record ? null : 0; // log index of the first action off the record
      this.acts = []; // the hero's actions, [kind, to in bb]
      this.trace = []; // the hero's decisions, for the report
      this.recBoard = split(rec.b);
      const used = new Set([...rec.h.flatMap(split), ...this.recBoard]);
      this.deck = DECK.filter((c) => !used.has(c));
      this.dealt = 0;
      const deal = (street) => {
        const k = street === 1 ? 3 : 1;
        const out = [];
        for (let i = 0; i < k; i++) {
          const at = this.table.board.length + out.length;
          if (at < this.recBoard.length) out.push(this.recBoard[at]);
          else { // the rest of the deck, shuffled as it is needed
            const j = this.dealt + Math.floor(this.rng() * (this.deck.length - this.dealt));
            [this.deck[this.dealt], this.deck[j]] = [this.deck[j], this.deck[this.dealt]];
            out.push(this.deck[this.dealt++]);
          }
        }
        return out;
      };
      const stacks = rec.s.map(toChips);
      if (heroStack != null) stacks[rec.hero] = heroStack; // your chips carried over from earlier hands
      this.table = new Table(stacks, rec.bl.map(toChips), rec.h, deal);
      this.heroFolded = false;
      this.foldAt = null; // log index of the hero's fold
      this.playOut = playOut;
      this.stopped = false; // the hero folded off the record: the rest of the hand is not played (unless playOut)
      this.play();
    }

    get done() { return this.table.over || this.stopped; }

    // Seats other than the hero act until the hero must decide or the hand is over.
    play() {
      const tb = this.table;
      while (!tb.over) {
        const s = tb.toAct;
        if (s === this.hero) {
          if (this.heroFolded) throw new Error('folded hero to act');
          if (!this.heroPolicy) return;
          const [k, to] = this.heroPolicy(tb, s, this.rng);
          this.heroMove(k, to);
          continue;
        }
        if (this.heroFolded && !this.onRecord && !this.playOut) { this.stopped = true; return; }
        if (this.onRecord) {
          // The recorded action, unless this table no longer allows it (your stack differs from the
          // record's): then the hand leaves the record here. Table.act checks before it changes anything.
          const a = this.rec.a[this.ri];
          let ok = !!a && a[0] === s;
          if (ok) {
            try { tb.act(s, a[2], a[2] === 'b' || a[2] === 'r' ? toChips(a[4]) : 0); } catch { ok = false; }
          }
          if (ok) { this.ri++; continue; }
          this.onRecord = false;
          this.offAt = tb.log.length;
          if (this.heroFolded && !this.playOut) { this.stopped = true; return; }
        }
        {
          const [k, to] = this.policy(tb, s, this.rng);
          tb.act(s, k, to);
        }
      }
    }

    // The hero's action in chips. Follows the record when it is the recorded play (same kind, size
    // within SNAP), else leaves it.
    heroMove(k, to) {
      const tb = this.table;
      const sn = tb.snapshot(this.hero);
      const L = tb.legal(this.hero);
      let snapped = null;
      const onRecord = this.onRecord;
      const recIdx = onRecord ? this.ri : null; // the bot's recorded action at this decision
      const a = onRecord ? this.rec.a[this.ri] : null;
      if (onRecord) {
        let same = a && a[0] === this.hero && a[2] === k;
        if (same && (k === 'b' || k === 'r')) {
          const rto = toChips(a[4]);
          same = (Math.abs(to - rto) <= SNAP * rto || (to === L.maxTo && a[6] === 1))
            && rto <= L.maxTo && (rto >= L.minTo || rto === L.maxTo); // Pluribus's size must be legal for your stack
          if (same && to !== rto) { snapped = toBB(rto); to = rto; }
        }
        if (same) this.ri++;
        else { this.onRecord = false; this.offAt = tb.log.length; }
      }
      this.trace.push({ sn, legal: L, kind: k, to, onRecord, followed: onRecord && this.onRecord, recIdx,
        rec: a ? [a[2], a[4]] : null, hole: tb.holes[this.hero] });
      this.acts.push([KIND_NAME[k], toBB(to)]);
      if (k === 'f') this.foldAt = tb.log.length;
      tb.act(this.hero, k, to);
      if (k === 'f') this.heroFolded = true;
      return snapped;
    }

    // The person's action, in bb. Returns { ok, err, snapped }.
    act({ kind, to } = {}) {
      const tb = this.table;
      if (this.done || tb.toAct !== this.hero) return { ok: false, err: 'turn' };
      const L = tb.legal(this.hero);
      const k = KIND[kind];
      if (!k) return { ok: false, err: 'illegal' };
      if ((k === 'f' && !L.toCall) || (k === 'x' && L.toCall) || (k === 'c' && !L.toCall)) return { ok: false, err: 'illegal' };
      let chips = 0;
      if (k === 'b' || k === 'r') {
        if (!L.canRaise || (k === 'b') !== (L.kind === 'bet')) return { ok: false, err: 'illegal' };
        chips = toChips(to);
        if (!Number.isFinite(chips)) return { ok: false, err: 'illegal' };
        if (chips > L.maxTo) return { ok: false, err: 'max' };
        if (chips < L.minTo) return { ok: false, err: 'min' };
      }
      const snapped = this.heroMove(k, chips);
      this.play();
      return { ok: true, err: null, snapped };
    }

    // What the page shows. holes has every seat's cards: hide the others until done.
    view() {
      const tb = this.table;
      const heroTurn = !this.done && tb.toAct === this.hero;
      let legal = null;
      if (heroTurn) {
        const L = tb.legal(this.hero);
        // cover: the most any other player still in can have in this street (what they have bet plus what they
        // have left). A bet beyond it cannot be called and comes back: your stack may be deeper than theirs.
        const others = tb.alive().filter((o) => o !== this.hero).map((o) => tb.commit[o] + tb.stack[o]);
        legal = { toCall: toBB(L.toCall), call: toBB(L.call), canCheck: L.canCheck, kind: L.kind,
          minTo: toBB(L.minTo), maxTo: toBB(L.maxTo), pot: toBB(L.pot), stack: toBB(L.stack), streetBet: toBB(L.streetBet),
          cover: others.length ? toBB(Math.max(...others)) : null };
      }
      const rec = this.rec;
      return {
        id: rec.id, n: tb.n, hero: this.hero, names: rec.p, pos: rec.p.map((_, s) => tb.position(s)),
        holes: rec.h, board: tb.board.join(''), street: tb.street, pot: toBB(tb.pot),
        stacks: tb.stack.map(toBB), bets: tb.commit.map(toBB), folded: tb.folded.slice(),
        allin: tb.stack.map((x, s) => x === 0 && !tb.folded[s] && tb.total[s] > 0),
        toAct: this.done ? null : tb.toAct, log: tb.log.map((a) => a.slice()), legal,
        offAt: this.offAt, foldAt: this.foldAt, // the first action off the record, and your fold (log indices)
        styles: this.seats ? this.seats.slice() : null, // a style table: each seat's kind of player
        done: this.done, result: this.done ? this.result() : null,
      };
    }

    result() {
      if (this._result) return this._result;
      const tb = this.table;
      const h = this.hero;
      let netAll;
      let netEV;
      let showdown = [];
      if (this.stopped) { // left the record and folded: the rest is not played
        netAll = null;
        netEV = -toBB(tb.total[h]);
      } else {
        const pay = tb.payouts();
        netAll = pay.map((p, s) => toBB(p - tb.total[s]));
        netEV = tb.runoutFrom != null ? r2((tb.payoutsEV(this.evRng)[h] - tb.total[h]) / CHIPS) : netAll[h];
        const alive = tb.alive();
        if (alive.length > 1 && tb.board.length === 5) {
          showdown = alive.map((s) => {
            const sc = evalCards([...split(tb.holes[s]), ...tb.board]);
            return [s, category(sc), topRanks(sc), pay[s] > 0 ? 1 : 0];
          });
        }
      }
      const net = netAll ? netAll[h] : -toBB(tb.total[h]);
      const reason = this.heroFolded ? 'herofold' : tb.alive().length === 1 ? 'uncontested' : 'showdown';
      // all in for more than anyone could match, and called: the part nobody could call came back (it is in net)
      const top = tb.total[h];
      const next = Math.max(0, ...tb.total.filter((_, s) => s !== h));
      const returned = !this.heroFolded && tb.stack[h] === 0 && tb.alive().length > 1 && top > next ? toBB(top - next) : 0;
      this._result = { net, netEV, reason, showdown, netAll, allinEV: tb.runoutFrom != null, returned };
      return this._result;
    }
  }

  /* ---------- the library of hands and the challenge ---------- */
  function orderKey(id) {
    const i = id.lastIndexOf('/');
    return [id.slice(0, i), Number(id.slice(i + 1))];
  }
  function library(main, sim, styles = null) {
    const hands = [...main.hands, ...(sim ? sim.hands : [])];
    hands.sort((a, b) => {
      const [fa, na] = orderKey(a.id);
      const [fb, nb] = orderKey(b.id);
      return fa < fb ? -1 : fa > fb ? 1 : na - nb;
    });
    const byId = new Map(hands.map((h) => [h.id, h]));
    const model = sim ? sim.model : null;
    const nets = hands.map((h) => h.net[h.hero]);
    const mean = nets.reduce((x, y) => x + y, 0) / nets.length;
    const sd = Math.sqrt(nets.reduce((x, y) => x + (y - mean) ** 2, 0) / (nets.length - 1));
    const lib = { hands, byId, model, ref: sim ? sim.ref : {}, grids: main.grids, bot: main.bot, count: hands.length, sdHand: sd };
    lib.policy = model ? prosPolicy(model) : null;
    // Every version of the model, for replaying a hand with the one it was played against (sim.models: the older ones).
    lib.models = { ...(sim && sim.models), ...(model ? { [model.v || 1]: model } : {}) };
    lib.policies = model ? { [model.v || 1]: lib.policy } : {};
    addStyles(lib, styles);
    return lib;
  }
  /* The model a challenge hand is played and replayed with: its version mv (T.cur.mv, a hand entry's mv). A hand
     saved before the model had versions has none: it was played against version 1. A version the page does not
     have falls back to the current model. */
  const modelAt = (lib, mv) => lib.models[mv == null ? 1 : mv] || lib.model;
  function policyAt(lib, mv) {
    const m = modelAt(lib, mv);
    if (!m) return null;
    const v = m.v || 1;
    return lib.policies[v] || (lib.policies[v] = prosPolicy(m));
  }

  /* ---------- opponent styles ---------- */
  /* web/data/styles.json (scripts/calibrate_styles.js): kinds of player (tight-aggressive, loose-aggressive, nit,
     tight-passive, loose-passive), each the pros model moved to how often such players in PokerStars hands of 2009
     folded, called and raised in each spot; and tables, each a mix of kinds (a kind alone, or the mix of a stake).
     A challenge against a table (T.style, a key of styles.tables; T.sv, the version of the styles) plays every seat
     but yours with a kind from the first action, the kind of each seat drawn from the table's mix by the hand's seed.
     The styles keep their versions as the pros model does (styles.older: the earlier ones, for the challenges played
     against them). */
  function addStyles(lib, styles) {
    lib.styles = {};
    lib.style = null;
    if (!styles) return;
    for (const S of [...(styles.older || []), styles]) {
      for (const k of Object.values(S.kinds)) if (!k.model.guard) k.model.guard = S.guard;
      S.policies = {};
      lib.styles[S.v] = S;
    }
    lib.style = styles;
  }
  const stylesAt = (lib, sv) => lib.styles[sv] || lib.style;
  const KINDS_ORDER = (S) => Object.keys(S.kinds);
  // Each seat's kind for a hand of a challenge against a table (null for yours), from the table's mix.
  function seatStyles(lib, T, rec) {
    const S = stylesAt(lib, T.sv);
    const tab = S && S.tables[T.style];
    if (!tab) return null;
    const kinds = KINDS_ORDER(S);
    const w = kinds.map((k) => tab.mix[k] || 0);
    const rng = rngFrom(hash(T.seed, rec.id, 'seats', T.style));
    return rec.p.map((_, s) => (s === rec.hero ? null : kinds[pick(w, rng)]));
  }
  function stylePolicy(lib, sv, seats) {
    const S = stylesAt(lib, sv);
    return (tb, s, rng) => {
      const k = seats[s];
      const p = S.policies[k] || (S.policies[k] = prosPolicy(S.kinds[k].model));
      return p(tb, s, rng);
    };
  }
  // How a hand of challenge T is played: who plays the other seats, and whether they follow the record first.
  function handSetup(lib, T, rec, mv) {
    const seats = T.style ? seatStyles(lib, T, rec) : null;
    if (!seats) return { policy: policyAt(lib, mv), record: true, seats: null };
    return { policy: stylePolicy(lib, T.sv, seats), record: false, seats };
  }
  // A table's tracker stats (pokerlab/stats.py spots), from the HandHQ players it is made of.
  function tableRef(lib, T) {
    const S = T && T.style ? stylesAt(lib, T.sv) : null;
    if (!S || !S.tables[T.style]) return null;
    const r = S.tables[T.style].ref || (S.kinds[T.style] && S.kinds[T.style].ref);
    return r ? r.spots : null;
  }

  const tourneyCount = (lib, length) => Math.floor(lib.count / length);

  /* A challenge: `length` hands in a row from run `number`. `stack` is your chips at the start (bb);
     they carry over. At 0 with hands still to play, T.broke is set (T.brokeAt = the 1-based hand) and
     nothing more is dealt until you choose: rebuy(T) starts you again with `stack` (T.rebuys lists the
     hands you ran out at), disqualify(T) ends the challenge (T.busted, T.bustedAt).
     The seed depends on length and number only, so a run replays the same way. */
  function newTourney(lib, { length = 100, number = 1, stack = 100, style = null } = {}) {
    const count = tourneyCount(lib, length);
    const k = Math.min(Math.max(1, Math.round(number)), count);
    const T = {
      app: 'pokerlab', kind: 'challenge', v: VERSION, length, number: k,
      ids: lib.hands.slice((k - 1) * length, k * length).map((h) => h.id),
      seed: hash('pokerlab', length, k), i: 0, hands: [], cur: null, started: new Date().toISOString(), finished: null,
      stack0: stack, stack, busted: false, bustedAt: null, broke: false, brokeAt: null, rebuys: [],
    };
    // against a style table: the same hands and seed, other opponents (a table the page does not have: the pros)
    if (style && lib.style && lib.style.tables[style]) { T.style = style; T.sv = lib.style.v; }
    return T;
  }
  // How often Pluribus's own recorded results, carried over from `stack` bb, would hit 0 within a run
  // of `length` hands: a sense of how much a disqualification is luck.
  function bustRate(lib, length, stack) {
    const count = tourneyCount(lib, length);
    let busts = 0;
    for (let k = 0; k < count; k++) {
      let st = stack;
      for (let i = k * length; i < (k + 1) * length; i++) {
        const h = lib.hands[i];
        st += h.net[h.hero];
        if (st <= 0.005) { busts++; break; }
      }
    }
    return count ? busts / count : 0;
  }
  const handSeed = (T, id) => hash(T.seed, id);
  const isOver = (T) => !!T.busted || T.i >= T.ids.length;
  // Out of chips with hands left: deal nothing more until rebuy(T) or disqualify(T).
  const needsRebuy = (T) => !!T.broke && !isOver(T);
  function rebuy(T) {
    if (!needsRebuy(T)) return false;
    T.rebuys = [...(T.rebuys || []), T.brokeAt];
    T.stack = T.stack0;
    T.broke = false; T.brokeAt = null;
    return true;
  }
  function disqualify(T) {
    if (!needsRebuy(T)) return false;
    T.busted = true; T.bustedAt = T.brokeAt;
    T.broke = false; T.brokeAt = null;
    T.finished = new Date().toISOString();
    return true;
  }
  // Your chips for the next hand (a challenge saved before carried stacks: 100bb every hand).
  const heroChips = (T) => (T.stack == null ? null : toChips(T.stack));

  // Start the current hand, or pick it up where it was left (the hero's actions are replayed).
  function playHand(lib, T, { policy } = {}) {
    if (isOver(T) || needsRebuy(T)) return null;
    const id = T.ids[T.i];
    const rec = lib.byId.get(id);
    const mv = lib.model ? lib.model.v || 1 : null; // the model a new hand is played against
    if (!T.cur || T.cur.id !== id) T.cur = { id, acts: [], mv };
    // A hand begun before the model had versions: version 1, unless you had not acted yet (the record still
    // played every seat, so no model has been used)
    else if (T.cur.mv == null) T.cur.mv = T.cur.acts.length ? 1 : mv;
    const setup = handSetup(lib, T, rec, T.cur.mv);
    const run = new HandRun(lib, rec, { seed: handSeed(T, id), policy: policy || setup.policy, record: setup.record, seats: setup.seats,
      heroStack: heroChips(T), playOut: true }); // (after your fold the others play on, to show how the hand ended)
    run.mv = T.cur.mv;
    const saved = T.cur.acts.slice();
    for (const [kind, to] of saved) {
      if (run.done) break;
      const r = run.act({ kind, to });
      if (!r.ok) break; // the engine changed since: keep what replays
    }
    T.cur.acts = run.acts.map((a) => a.slice());
    run.tourney = T;
    const act = run.act.bind(run);
    run.act = (a) => { const r = act(a); T.cur.acts = run.acts.map((x) => x.slice()); return r; };
    return run;
  }

  // The bot's own result on a hand, and the result of the pros model in its seat (average of `sims` runs).
  const botRun = (lib, rec, seed) => new HandRun(lib, rec, { seed, hero: recordPolicy(rec) });
  function recordPolicy(rec) {
    return (tb, s) => {
      const a = rec.a[tb.log.length];
      return [a[2], a[2] === 'b' || a[2] === 'r' ? toChips(a[4]) : 0];
    };
  }
  // (others: against a style table, the policy of the other seats, which play it from the first action)
  function baseline(lib, rec, seed, sims = 24, policy = lib.policy, others = null) {
    let sum = 0;
    for (let k = 0; k < sims; k++) {
      const run = new HandRun(lib, rec, others ? { seed: hash(seed, 'base', k), hero: policy, policy: others, record: false }
        : { seed: hash(seed, 'base', k), hero: policy, policy });
      sum += run.result().net;
    }
    return r2(sum / sims);
  }

  function finishHand(T, run) {
    if (!run || !run.done) return false;
    const lib = run.lib;
    const rec = run.rec;
    const seed = handSeed(T, rec.id);
    const res = run.result();
    const mv = run.mv !== undefined ? run.mv : lib.model ? lib.model.v || 1 : null;
    // against a style table Pluribus's recorded result is against other players: none; the baseline is the pros
    // model in your seat against the same table
    const setup = handSetup(lib, T, rec, mv);
    const bot = setup.seats ? null : botRun(lib, rec, seed).result();
    T.hands.push({ i: T.i, id: rec.id, net: res.net, netEV: res.netEV, bot: bot ? bot.net : null, botEV: bot ? bot.netEV : null,
      base: baseline(lib, rec, seed, 24, policyAt(lib, mv), setup.seats ? setup.policy : null), off: run.offAt,
      acts: run.acts.map((a) => a.slice()), stack: T.stack == null ? null : T.stack, mv });
    if (T.stack != null) {
      T.stack = r2(T.stack + res.net);
      if (T.stack <= 0.005) { T.stack = 0; T.broke = true; T.brokeAt = T.i + 1; } // out of chips: rebuy or DQ
    }
    T.i += 1;
    T.cur = null;
    if (isOver(T)) T.finished = new Date().toISOString();
    return true;
  }

  // The state before the bot's action q[0] of a recorded hand (q: a hand.q entry, or [action index]), from the record.
  function spotSnapshot(hand, q) {
    const tb = new Table(hand.s.map(toChips), hand.bl.map(toChips), hand.h, (st) => {
      const b = split(hand.b);
      return st === 1 ? b.slice(0, 3) : b.slice(st + 1, st + 2);
    });
    for (let i = 0; i < q[0]; i++) {
      const a = hand.a[i];
      tb.act(a[0], a[2], a[2] === 'b' || a[2] === 'r' ? toChips(a[4]) : 0);
    }
    return tb.snapshot(hand.a[q[0]][0]);
  }
  // Category of a quiz spot (hand.q entry).
  function spotCategory(hand, q) {
    return categoryOf(spotSnapshot(hand, q));
  }
  /* A practice spot's references, for the practice report (web/practice.js): the same numbers a challenge
     decision at that spot gets in report().review (replayEntry's refs, rounded as report() rounds them), so
     the practice report grades by the challenge's rules. category; pros: the pros model's mix { r, c, f }
     (bet-raise, check-call, fold); plu: Pluribus's preflop chart for the hand ({ r, c, f, n, chart }, n = how often
     the chart saw it; gridMix), null postflop or where there is none. lib: PokerEngine.library (its model and
     grids); hand: a recorded hand; q: its quiz entry (only q[0], the action index, is read). */
  function spotRefs(lib, hand, q) {
    const sn = spotSnapshot(hand, q);
    const hole = hand.h[sn.seat];
    const pros = rcf3(toRCF(lib && lib.model ? prosMix(lib.model, sn, hole) : [1 / 3, 1 / 3, 1 / 3]));
    const g = sn.street === 0 && lib ? gridMix(lib, sn, hole) : null;
    return { category: categoryOf(sn), pros, plu: g ? { ...rcf3(g), n: g.n, chart: g.chart, ...(g.seen != null ? { seen: g.seen } : {}) } : null };
  }

  /* ---------- the practical layer: against how the pros really play ---------- */
  /* A decision facing a bet after the flop, heads-up, judged against the opponent's range as the pros' statistics
     have it, beside GTO's answer (which assumes a balanced opponent). Every two cards the opponent could hold (not
     yours, not the board's) are weighted by how often the pros model plays each of the opponent's actions so far in
     the hand with them (freqMix: preflop by the hand, postflop by its group on that board: N straight or better, S
     two pair to a set, T top pair or overpair, M a smaller pair, D a draw, H ace-high air, K king-high air, A other
     air), each at least FLOOR so that a gap in the model never rules a hand out. Your equity against that range (the
     river exact, the turn over every river, the flop over `samples` turn-and-river runouts per hand) is the chance a
     call is right; a call pays when it is at least the price, call / (pot + call). The turn and the flop count the
     cards to come only, not the betting after.
     rec: a hand in the trainer's format (bb); idx: the action index of your decision (rec.a[idx][0] is you). Returns
     null when it does not apply (preflop, nothing to call, no model), { multiway: true } with two or more opponents,
     else { villain, street, eq, need, ev (a call's EV against folding, bb), pot, call, groups (the range's share in
     each group), actual: { hole, eq, win } (the opponent's real cards: your equity against them, and on the river
     whether a call wins: 1, 0.5 or 0) | null }. */
  const FLOOR = 0.01;
  const PRACT_GROUPS = ['N', 'S', 'T', 'M', 'D', 'H', 'K', 'A']; // (H, K: from model version 3)
  function practical(lib, rec, idx, { samples = 24 } = {}) {
    const model = lib && lib.model;
    if (!model || !rec.a[idx]) return null;
    const board = split(rec.b);
    const tb = new Table(rec.s.map(toChips), rec.bl.map(toChips), rec.h, (st) => (st === 1 ? board.slice(0, 3) : board.slice(st + 1, st + 2)));
    const hero = rec.a[idx][0];
    const steps = [];
    for (let i = 0; i < idx; i++) {
      const a = rec.a[i];
      if (a[0] !== hero) steps.push([a[0], tb.snapshot(a[0]), GROUP[a[2]]]);
      tb.act(a[0], a[2], a[2] === 'b' || a[2] === 'r' ? toChips(a[4]) : 0);
    }
    const sn = tb.snapshot(hero);
    if (sn.street === 0 || !(sn.toCall > 0)) return null;
    const others = tb.alive().filter((s) => s !== hero);
    if (others.length !== 1) return { multiway: true };
    const v = others[0];
    const mine = split(rec.h[hero]);
    const bd = sn.board;
    const dead = new Set([...mine, ...bd]);
    const deck = DECK.filter((c) => !dead.has(c));
    const vSteps = steps.filter((x) => x[0] === v);
    const rng = rngFrom(hash('practical', rec.id || '', idx));
    const hand = new Array(7);
    const myCodes = mine.map(code);
    const bdCodes = bd.map(code);
    // your share of the pot against two cards, over the runouts to come
    const eqVs = (c1, c2, exact = false) => {
      const left = deck.filter((c) => c !== c1 && c !== c2);
      const need = 5 - bd.length;
      let won = 0;
      let runs = 0;
      const show = (extra) => {
        for (let i = 0; i < bd.length; i++) hand[2 + i] = bdCodes[i];
        extra.forEach((x, i) => { hand[2 + bd.length + i] = code(x); });
        hand[0] = myCodes[0]; hand[1] = myCodes[1];
        const me = evaluate(hand);
        hand[0] = code(c1); hand[1] = code(c2);
        const him = evaluate(hand);
        won += me > him ? 1 : me === him ? 0.5 : 0;
        runs++;
      };
      if (need === 0) show([]);
      else if (need === 1) for (const x of left) show([x]);
      else if (exact) { for (let i = 0; i < left.length; i++) for (let j = i + 1; j < left.length; j++) show([left[i], left[j]]); } else {
        for (let k = 0; k < samples; k++) {
          const i = Math.floor(rng() * left.length);
          let j = Math.floor(rng() * (left.length - 1));
          if (j >= i) j++;
          show([left[i], left[j]]);
        }
      }
      return won / runs;
    };
    let W = 0;
    let E = 0;
    const groups = Object.fromEntries(PRACT_GROUPS.map((g) => [g, 0]));
    /* freqMix reads a hand by its class preflop and by its group on the board after: the chance of each step is kept
       per class or group (a hand found in it), and each hand's group per board (a step's board, then the board now) */
    const memo = vSteps.map(() => new Map());
    const pick = (m, g) => Math.max(g === 'f' ? m[0] : g === 'c' ? m[1] : m[2], FLOOR);
    for (let i = 0; i < deck.length; i++) {
      for (let j = i + 1; j < deck.length; j++) {
        const hole = deck[i] + deck[j];
        const grp = new Map(); // board length -> group
        const groupOn = (b) => { let x = grp.get(b.length); if (x == null) grp.set(b.length, x = modelGroup(hole, b, model.v || 1)); return x; };
        let w = 1;
        vSteps.forEach(([, s2, g], k) => {
          const key = s2.street === 0 ? handClass(hole) : groupOn(s2.board);
          let p = memo[k].get(key);
          if (p == null) memo[k].set(key, p = pick(freqMix(model, s2, hole), g));
          w *= p;
        });
        if (!(w > 0)) continue;
        W += w;
        E += w * eqVs(deck[i], deck[j]);
        groups[groupOn(bd)] += w;
      }
    }
    if (!(W > 0)) return null;
    const eq = E / W;
    const call = Math.min(sn.toCall, sn.stack);
    const need = call / (sn.pot + call);
    const real = split(rec.h[v] || '');
    const actual = real.length === 2 && !real.some((c) => dead.has(c)) ? { hole: rec.h[v], eq: r3(eqVs(real[0], real[1], true)) } : null;
    if (actual && bd.length === 5) actual.win = actual.eq;
    return { villain: v, street: sn.street, eq: r3(eq), need: r3(need), ev: r2(((eq * (sn.pot + call)) - call) / CHIPS),
      pot: toBB(sn.pot), call: toBB(call), groups: Object.fromEntries(PRACT_GROUPS.map((g) => [g, r3(groups[g] / W)])), actual };
  }
  /* A call or a fold by the practical layer: 'right', 'close' (the two differ by under 2% of the pot, the bar GTO's
     grades call good: tourney.js evGrade) or 'wrong'; null for anything else. */
  function practicalVerdict(P, kind) {
    if (!P || P.multiway || (kind !== 'call' && kind !== 'fold')) return null;
    if (Math.abs(P.ev) < 0.02 * P.pot) return 'close';
    return (kind === 'call') === (P.ev > 0) ? 'right' : 'wrong';
  }

  /* ---------- the report ---------- */
  const GROUP = { f: 'f', x: 'c', c: 'c', b: 'r', r: 'r', A: 'r', fold: 'f', check: 'c', call: 'c', bet: 'r', raise: 'r' };
  const mean = (xs) => (xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : 0);
  const sdSum = (xs) => { // standard error of a sum of independent per-hand numbers
    if (xs.length < 2) return 0;
    const m = mean(xs);
    return Math.sqrt((xs.reduce((x, y) => x + (y - m) ** 2, 0) / (xs.length - 1)) * xs.length);
  };
  const toRCF = (p) => ({ f: p[0], c: p[1], r: p[2] }); // [fold, check/call, bet/raise] -> {r, c, f}
  /* The variance of one decision if you played like the reference, p(1 - p), but at least that of a
     10% / 90% mix: the references are estimates (the solver's ranges and bet menu, a chart from one
     sample of hands, a model of a group), and even Pluribus is often on the "wrong" side of a 0% or
     100% solver answer. Without the floor, z-scores against near-pure answers are far too sure. */
  const pvar = (p) => Math.max(p * (1 - p), 0.09);

  // The trainer's GTO node (web/data: a actions, f frequencies, l EV losses in bb) and the solver
  // option nearest to an action, as web/app.js gtoAnswer matches it.
  function gtoMatch(node, k, toBBv) {
    if (k === 'f' || k === 'x' || k === 'c') return node.a.findIndex((x) => x[0] === k);
    let best = -1;
    let bd = Infinity;
    node.a.forEach((x, i) => { if ('brA'.includes(x[0]) && Math.abs(x[1] - toBBv) < bd) { bd = Math.abs(x[1] - toBBv); best = i; } });
    return best;
  }
  /* Pluribus's chart for the hand at a preflop spot: { f, c, r }, n, how often the chart saw the hand, and chart, the
     chart's name; null without one. The data's 'vs open: all' counts every seat facing an open, the big blind too (pokerlab/stats.py),
     and the big blind has a chart of its own ('vs open: BB', a part of it), so preflopSpot gives 'vs open: all'
     only to the other seats, and they get it without the big blind's hands. */
  function gridMix(lib, sn, hole) {
    const spot = preflopSpot(sn);
    const cls = handClass(hole);
    const cell = spot && lib.grids && lib.grids[spot] && lib.grids[spot][cls];
    if (!cell) return null;
    const mix = (c, less = {}) => {
      const p = { f: 0, c: 0, r: 0 };
      let n = 0;
      for (const [k, v] of Object.entries(c)) {
        const m = v - (less[k] || 0);
        if (m > 0) { p[GROUP[k]] += m; n += m; }
      }
      return n ? { f: p.f / n, c: p.c / n, r: p.r / n, n } : null;
    };
    /* Facing an open, the small blind (out of position) and the seats with position on the opener play apart:
       'vs open: SB' for the small blind; for HJ, CO and BTN each its own chart ('vs open: CO'…), or, for a hand that
       seat saw fewer than SEAT_MIN times, the three seats' chart together ('vs open: IP'; seen: the seat's own
       count). A hand the chart used saw only a few times is still read from it (gradeDecision then grades by the
       pros at that seat, under 5): a chart of every seat would mix the small blind in. Data without these charts (an
       older build) falls back to every seat but the big blind. */
    if (spot === 'vs open: all' && lib.grids['vs open: SB']) {
      const read = (name) => (lib.grids[name] && lib.grids[name][cls] ? mix(lib.grids[name][cls]) : null);
      if (sn.pos === 'SB') { const g = read('vs open: SB'); return g ? { ...g, chart: 'vs open: SB' } : null; }
      const seat = read(`vs open: ${sn.pos}`);
      if (seat && seat.n >= SEAT_MIN) return { ...seat, chart: `vs open: ${sn.pos}` };
      const ip = read('vs open: IP');
      return ip ? { ...ip, chart: 'vs open: IP', seen: seat ? seat.n : 0 } : null;
    }
    const bbCell = spot === 'vs open: all' && lib.grids['vs open: BB'] ? lib.grids['vs open: BB'][cls] || {} : {};
    const m = mix(cell, bbCell);
    return m ? { ...m, chart: spot } : null;
  }
  const SEAT_MIN = 5; // (the grades' own bar for a chart: tourney.js gradeDecision reads a chart that saw the hand 5 times)

  // Replay a finished hand from its saved actions: the hero's decisions with what each reference says.
  function replayEntry(lib, T, entry) {
    const rec = lib.byId.get(entry.id);
    const model = modelAt(lib, entry.mv); // the model the hand was played against
    const setup = handSetup(lib, T, rec, entry.mv);
    const run = new HandRun(lib, rec, { seed: handSeed(T, entry.id), policy: setup.policy, record: setup.record, seats: setup.seats,
      heroStack: entry.stack == null ? null : toChips(entry.stack) });
    for (const [kind, to] of entry.acts) { if (run.done || !run.act({ kind, to }).ok) break; }
    const decisions = run.trace.map((t) => {
      const sn = t.sn;
      const you = GROUP[t.kind];
      const d = { street: sn.street, category: categoryOf(sn), you: [KIND_NAME[t.kind], toBB(t.to)], g: you,
        onRecord: t.onRecord, followed: t.followed, pluribus: t.rec ? [KIND_NAME[t.rec[0]], t.rec[1]] : null,
        pot: toBB(sn.pot), toCall: toBB(sn.toCall), gto: null, evLoss: null, refs: {} };
      d.refs.pros = toRCF(model ? prosMix(model, sn, t.hole) : [1 / 3, 1 / 3, 1 / 3]);
      if (sn.street === 0) {
        const g = gridMix(lib, sn, t.hole);
        if (g) d.refs.pluribus = g;
      } else if (t.onRecord && t.rec) {
        const r = GROUP[t.rec[0]];
        d.refs.pluribus = { f: +(r === 'f'), c: +(r === 'c'), r: +(r === 'r'), one: true };
      }
      const node = t.onRecord && t.recIdx != null && rec.g ? rec.g[t.recIdx] : null;
      if (node && sn.street > 0) {
        const i = gtoMatch(node, t.kind, toBB(t.to));
        const mix = { f: 0, c: 0, r: 0 };
        node.a.forEach((x, j) => { mix[GROUP[x[0]]] += node.f[j]; });
        d.refs.gto = mix;
        d.gto = { a: node.a, f: node.f, l: node.l, you: i, bot: node.t, acc: node.x };
        d.evLoss = i >= 0 ? node.l[i] : null;
        // what Pluribus's own choice cost there; the leak is what yours cost beyond it
        d.botLoss = node.t != null && node.l[node.t] != null ? node.l[node.t] : 0;
        if (d.evLoss != null) d.excess = r2(d.evLoss - d.botLoss);
      }
      // the practical layer for a call or a fold facing a bet after the flop: the hand as this run played it
      if (sn.street > 0 && sn.toCall > 0 && (t.kind === 'c' || t.kind === 'f')) {
        const tb = run.table;
        const P = practical(lib, { id: `${entry.id}|${entry.i ?? ''}`, s: tb.start.map(toBB), bl: rec.bl, h: rec.h,
          b: tb.board.join(''), a: tb.log }, sn.idx);
        if (P && !P.multiway) d.prac = P;
      }
      return d;
    });
    return { run, decisions };
  }

  // Tracker stats (definitions as in pokerlab/stats.py) from the hero's decisions in one hand.
  function handStats(run, decisions, acc) {
    const add = (key, yes, n = 1) => { const a = acc[key] || (acc[key] = [0, 0]); a[0] += yes ? 1 : 0; a[1] += n; };
    const tr = run.trace;
    const pre = tr.filter((t) => t.sn.street === 0);
    if (pre.length) {
      add('vpip', pre.some((t) => t.kind === 'c' || t.kind === 'r'));
      add('pfr', pre.some((t) => t.kind === 'r'));
      const f = pre[0];
      if (!f.sn.acted && f.sn.raises === 0 && f.sn.callers === 0 && f.sn.pos !== 'BB') add('rfi', f.kind === 'r');
      if (!f.sn.acted && f.sn.raises === 1 && f.sn.callers === 0) add('3bet', f.kind === 'r');
      const v3 = pre.find((t) => t.sn.raises === 2 && t.sn.opener === t.sn.seat);
      if (v3) add('fold3bet', v3.kind === 'f');
    }
    let cbet = false;
    const firstOn = new Set();
    for (const t of tr) {
      const sn = t.sn;
      if (sn.street === 0) continue;
      const first = !firstOn.has(sn.street);
      firstOn.add(sn.street);
      const agg = t.kind === 'b' || t.kind === 'r';
      add('af', agg);
      if (sn.street === 1 && sn.pfa === sn.seat && first && sn.raises === 0) { add('cbet', agg); cbet = agg; }
      if (sn.street === 2 && cbet && first && sn.raises === 0) add('barrel', agg);
      if (sn.street === 1 && sn.raises === 0 && sn.prevAggrWaiting && sn.prevAggr !== sn.seat) add('donk', agg);
      if (sn.street === 1 && sn.pfa !== sn.seat && sn.raises === 1 && sn.aggressor === sn.pfa) add('foldcbet', t.kind === 'f');
      if (sn.raises === 1 && sn.toCall > 0) add(['', 'foldFlop', 'foldTurn', 'foldRiver'][sn.street], t.kind === 'f');
      if (sn.street === 1 && sn.checked && sn.raises === 1) add('xr', t.kind === 'r');
    }
    const tb = run.table;
    const sawFlop = tb.board.length >= 3 && (!run.heroFolded || tr.some((t) => t.sn.street > 0));
    if (sawFlop && !run.stopped) {
      const sd = !tb.folded[run.hero] && tb.alive().length > 1;
      add('wtsd', sd);
      if (sd) add('wsd', run.result().netAll[run.hero] > 0);
    } else if (sawFlop) add('wtsd', false);
    void decisions;
  }
  const STAT_REF = {
    vpip: [['VPIP'], ['yes']], pfr: [['PFR'], ['yes']],
    rfi: [['RFI UTG', 'RFI HJ', 'RFI CO', 'RFI BTN', 'RFI SB'], ['raise']],
    '3bet': [['vs open: all'], ['raise']], fold3bet: [['vs 3-bet: as opener'], ['fold']],
    cbet: [['flop c-bet'], ['bet']], barrel: [['turn barrel'], ['bet']], donk: [['donk flop'], ['bet']],
    foldcbet: [['vs flop c-bet'], ['fold']], foldFlop: [['vs bet flop'], ['fold']], foldTurn: [['vs bet turn'], ['fold']],
    foldRiver: [['vs bet river'], ['fold']], xr: [['check-raise flop'], ['raise']], wtsd: [['WTSD'], ['yes']],
    wsd: [['W$SD'], ['yes']], af: [['postflop AFq'], ['agg']],
  };
  function refStat(spots, keys, ref) {
    if (!ref) return null;
    let yes = 0;
    let n = 0;
    for (const s of spots) for (const [k, v] of Object.entries(ref[s] || {})) { n += v; if (keys.includes(k)) yes += v; }
    return n ? yes / n : null;
  }

  // What a list of decisions says against one reference: your frequencies and the reference's
  // expected ones on the same decisions, and z = (yours - expected) / sd under the reference.
  function compare(ds, ref) {
    const on = ds.filter((d) => d.refs[ref]);
    if (!on.length) return null;
    const out = { n: on.length, you: { r: 0, c: 0, f: 0 }, r: 0, c: 0, f: 0, z: {} };
    const v = { r: 0, c: 0, f: 0 };
    for (const d of on) {
      out.you[d.g] += 1 / on.length;
      for (const k of 'rcf') { const p = d.refs[ref][k]; out[k] += p / on.length; v[k] += pvar(p); }
    }
    for (const k of 'rcf') {
      const diff = (out.you[k] - out[k]) * on.length;
      const z = v[k] > 1e-9 ? diff / Math.sqrt(v[k]) : diff ? Math.sign(diff) * 9 : 0;
      out.z[k] = Math.round(10 * Math.max(-9, Math.min(9, z))) / 10; // beyond 9 the number means nothing more
      out[k] = r3(out[k]);
      out.you[k] = r3(out.you[k]);
    }
    return out;
  }
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const rcf3 = (p) => ({ r: r3(p.r), c: r3(p.c), f: r3(p.f) });
  const DIR = { f: ['fold-too-much', 'fold-too-little'], c: ['call-too-much', 'call-too-little'], r: ['too-aggressive', 'too-passive'] };
  function direction(cmp) {
    let k = 'r';
    for (const x of 'rcf') if (Math.abs(cmp.z[x]) > Math.abs(cmp.z[k])) k = x;
    return { dir: DIR[k][cmp.z[k] > 0 ? 0 : 1], z: cmp.z[k], action: k };
  }

  /* The challenge report, plain JSON for the page. Fractions are 0-1, amounts in bb.
     scores: chips (raw), duplicate (your all-in-adjusted result minus Pluribus's on the same cards),
       baseline (minus the pros model in your seat), each with its standard error se.
     stats: tracker stats against Pluribus's and the pros' over their 10,000 hands.
     freq: per category, your action mix against what GTO, Pluribus and the pros would do on the
       same decisions (with z-scores).
     leaks: the costliest categories by GTO EV, then the biggest frequency gaps.
     review: every hand, every decision. style: looseness, aggression, and whom you resemble. */
  function report(lib, T) {
    const n = T.hands.length;
    const all = [];
    const review = [];
    const acc = {};
    for (const entry of T.hands) {
      const { run, decisions } = replayEntry(lib, T, entry);
      handStats(run, decisions, acc);
      decisions.forEach((d) => { d.i = entry.i; all.push(d); });
      // plu: Pluribus's preflop chart mix for this hand (n = how many times the chart saw it), so the page
      // can grade a preflop choice by how often Pluribus makes it; null postflop (one recorded action only)
      review.push({ i: entry.i, id: entry.id, net: entry.net, netEV: entry.netEV, pluribusNet: entry.bot,
        pluribusEV: entry.botEV, base: entry.base, offRecordAt: entry.off,
        decisions: decisions.map(({ refs, g, botLoss, ...d }) => ({ ...d, pros: rcf3(refs.pros),
          plu: refs.pluribus && !refs.pluribus.one ? { ...rcf3(refs.pluribus), n: refs.pluribus.n, chart: refs.pluribus.chart,
            ...(refs.pluribus.seen != null ? { seen: refs.pluribus.seen } : {}) } : null })) });
    }
    const sum = (k) => r2(T.hands.reduce((x, h) => x + h[k], 0));
    const dup = T.hands.map((h) => h.netEV - h.botEV);
    const base = T.hands.map((h) => h.netEV - h.base);
    const styled = !!T.style; // against a style table: no Pluribus result to compare with
    const scores = {
      chips: { you: sum('net'), pluribus: styled ? null : sum('bot') },
      duplicate: styled ? null : { you: sum('netEV'), pluribus: sum('botEV'), diff: r2(mean(dup) * n), se: r2(sdSum(dup)), n },
      baseline: { pros: sum('base'), diff: r2(mean(base) * n), se: r2(sdSum(base)), n },
      luck: { chipsSe: r2(lib.sdHand * Math.sqrt(n)), perHand: r2(lib.sdHand) },
    };
    // The steadiest number: what your choices cost by the solver, over the decisions it covers
    // (heads-up postflop, still on the record). The bot's own choices, for scale.
    const solved = all.filter((d) => d.evLoss != null);
    scores.gto = { evLoss: r2(solved.reduce((x, d) => x + d.evLoss, 0)), n: solved.length,
      perDecision: solved.length ? r2(solved.reduce((x, d) => x + d.evLoss, 0) / solved.length) : null,
      pluribus: r2(solved.reduce((x, d) => x + d.botLoss, 0)) };
    scores.gto.excess = r2(scores.gto.evLoss - scores.gto.pluribus);

    const tref = tableRef(lib, T); // against a style table: its players' stats too
    const stats = Object.entries(STAT_REF).map(([key, [spots, keys]]) => {
      const [yes, m] = acc[key] || [0, 0];
      return { key, you: m ? yes / m : null, n: m, pluribus: refStat(spots, keys, lib.ref.bot), pros: refStat(spots, keys, lib.ref.pros),
        ...(tref ? { table: refStat(spots, keys, tref) } : {}) };
    });

    const freq = [];
    const leaks = [];
    for (const cat of CATEGORIES) {
      const ds = all.filter((d) => d.category === cat);
      if (!ds.length) continue;
      const you = { r: 0, c: 0, f: 0, n: ds.length };
      for (const d of ds) you[d.g] += 1 / ds.length;
      for (const k of 'rcf') you[k] = r3(you[k]);
      const row = { spot: cat, label: cat, you, pluribus: compare(ds, 'pluribus'), gto: compare(ds, 'gto'), pros: compare(ds, 'pros') };
      const withEv = ds.filter((d) => d.evLoss != null);
      row.evLoss = withEv.length ? r2(withEv.reduce((x, d) => x + d.evLoss, 0)) : null;
      row.pluribusLoss = withEv.length ? r2(withEv.reduce((x, d) => x + d.botLoss, 0)) : null;
      row.excess = withEv.length ? r2(row.evLoss - row.pluribusLoss) : null;
      row.nGto = withEv.length;
      freq.push(row);
      // the hands with the costliest decisions in this category
      // An EV leak: your choices cost at least 0.5bb more than Pluribus's own did on the same solved
      // decisions (so the solver's disagreements with Pluribus are not counted against you).
      const worst = [...new Set(withEv.filter((d) => d.excess > 0.005).sort((a, b) => b.excess - a.excess).map((d) => d.i))].slice(0, 5);
      if (row.gto && row.nGto >= 3 && row.excess > 0.5) {
        leaks.push({ category: cat, label: cat, kind: 'ev', ref: 'gto', evLoss: row.evLoss, pluribusLoss: row.pluribusLoss,
          excess: row.excess, count: ds.length, nGto: row.nGto, perDecision: r2(row.excess / row.nGto), ...direction(row.gto),
          you: row.gto.you, them: rcf3(row.gto), hands: worst });
        continue;
      }
      const main = cat.startsWith('pre') ? row.pluribus || row.pros : row.gto && row.gto.n >= 8 ? row.gto : row.pros;
      if (main && main.n >= 4) {
        const dir = direction(main);
        if (Math.abs(dir.z) >= 2) {
          const ref = main === row.pluribus ? 'pluribus' : main === row.gto ? 'gto' : 'pros';
          const hands = [...new Set(ds.filter((d) => d.refs[ref] && d.refs[ref][d.g] < 0.25).map((d) => d.i))].slice(0, 5);
          leaks.push({ category: cat, label: cat, kind: 'freq', ref, evLoss: row.evLoss, count: ds.length, nGto: row.nGto, ...dir,
            you: main.you, them: rcf3(main), hands });
        }
      }
    }
    leaks.sort((a, b) => (a.kind !== b.kind ? (a.kind === 'ev' ? -1 : 1) : a.kind === 'ev' ? b.excess - a.excess : Math.abs(b.z) - Math.abs(a.z)));

    // Style: how often you put money in first time preflop, and how often you bet or raise
    // postflop, each against the references on the same decisions.
    const firstPre = review.map((h) => h.decisions.find((d) => d.street === 0)).filter(Boolean)
      .map((d) => all.find((x) => x.i === d.i && x.street === 0));
    // Each measure: your rate, the reference's expected rate on the same decisions, how many, and
    // v = the variance of your count if you played like the reference (so z = (you - ref) n / sqrt(v)).
    const measure = (ds, yes, prob) => {
      if (!ds.length) return null;
      const ps = ds.map(prob);
      const you = mean(ds.map((d) => +yes(d)));
      const ref = mean(ps);
      const v = ps.reduce((x, p) => x + pvar(p), 0);
      return { you: r3(you), ref: r3(ref), n: ds.length, v, z: v > 1e-9 ? Math.round(10 * ((you - ref) * ds.length) / Math.sqrt(v)) / 10 : 0 };
    };
    const vp = (ref) => measure(firstPre.filter((d) => d.refs[ref]), (d) => d.g !== 'f', (d) => 1 - d.refs[ref].f);
    const post = all.filter((d) => d.street > 0);
    const ag = (ref) => measure(post.filter((d) => d.refs[ref]), (d) => d.g === 'r', (d) => d.refs[ref].r);
    // preflop aggression: of the first decisions where you put money in, how many were raises
    const pa = (ref) => measure(firstPre.filter((d) => d.refs[ref] && d.g !== 'f' && d.refs[ref].r + d.refs[ref].c > 0),
      (d) => d.g === 'r', (d) => d.refs[ref].r / (d.refs[ref].r + d.refs[ref].c));
    const loose = { pluribus: vp('pluribus'), pros: vp('pros') };
    const aggressive = { gto: ag('gto'), pros: ag('pros'), preflopPluribus: pa('pluribus'), preflopPros: pa('pros') };
    const lref = loose.pluribus && loose.pluribus.n >= 10 ? loose.pluribus : loose.pros;
    const aPost = aggressive.gto && aggressive.gto.n >= 8 ? aggressive.gto : aggressive.pros;
    const aPre = aggressive.preflopPluribus && aggressive.preflopPluribus.n >= 6 ? aggressive.preflopPluribus : aggressive.preflopPros;
    const parts = [aPre, aPost].filter((x) => x && x.n >= 3);
    const aDiff = parts.length ? mean(parts.map((x) => x.you - x.ref)) : null;
    const aV = parts.reduce((x, m) => x + m.v, 0);
    const aZ = aV > 1e-9 ? parts.reduce((x, m) => x + (m.you - m.ref) * m.n, 0) / Math.sqrt(aV) : 0;
    // A label needs a gap that is both big enough to matter and too big to be the luck of the deal.
    const looseness = !lref ? null : Math.abs(lref.you - lref.ref) < 0.04 || Math.abs(lref.z) < 2 ? 'balanced'
      : lref.you > lref.ref ? 'loose' : 'tight';
    const aggression = aDiff == null ? null : Math.abs(aDiff) < 0.05 || Math.abs(aZ) < 2 ? 'balanced'
      : aDiff > 0 ? 'aggressive' : 'passive';
    // Whom your choices resemble: the average probability each reference gives the action you took.
    const like = (ref, ds) => { const on = ds.filter((d) => d.refs[ref] && !d.refs[ref].one); return on.length ? { p: mean(on.map((d) => d.refs[ref][d.g])), n: on.length } : null; };
    const preDs = all.filter((d) => d.street === 0);
    const onRec = all.filter((d) => d.onRecord);
    const style = {
      loose, aggressive, looseness, aggression, looseDiff: lref ? r3(lref.you - lref.ref) : null, looseZ: lref ? lref.z : null,
      aggDiff: aDiff == null ? null : r3(aDiff), aggZ: Math.round(10 * aZ) / 10,
      label: looseness && aggression ? `${looseness}-${aggression}` : null,
      vsPluribus: { match: onRec.length ? mean(onRec.map((d) => +(d.pluribus && GROUP[d.pluribus[0]] === d.g))) : null, n: onRec.length,
        preflopLike: like('pluribus', preDs), postflopLikeGto: like('gto', post) },
      vsPros: { preflopLike: like('pros', preDs), postflopLike: like('pros', post.filter((d) => d.refs.gto)) },
    };
    const p1 = style.vsPluribus.preflopLike;
    const p2 = style.vsPros.preflopLike;
    style.resembles = p1 && p2 ? (p1.p >= p2.p ? 'pluribus' : 'pros') : null;

    // Where Pluribus's own recorded results, carried over the same way, would have run out of chips.
    if (T.stack0 != null && !styled) {
      let st = T.stack0;
      scores.chips.pluribusBustAt = null;
      for (let k = 0; k < T.ids.length; k++) {
        const h = lib.byId.get(T.ids[k]);
        st += h.net[h.hero];
        if (st <= 0.005) { scores.chips.pluribusBustAt = k + 1; break; }
      }
    }
    return { v: VERSION, length: T.length, number: T.number, hands: n, decisions: all.length,
      stack0: T.stack0 ?? null, stackEnd: T.stack ?? null, busted: !!T.busted, bustedAt: T.bustedAt ?? null,
      rebuys: T.rebuys || [], buyins: 1 + (T.rebuys || []).length,
      invested: T.stack0 == null ? null : r2(T.stack0 * (1 + (T.rebuys || []).length)),
      offRecord: T.hands.filter((h) => h.off != null).length, scores, stats, freq, leaks, review, style,
      table: T.style ? { id: T.style, sv: T.sv ?? null } : null };
  }

  const api = {
    VERSION, CATEGORIES, library, tourneyCount, newTourney, playHand, finishHand, isOver, spotCategory, spotRefs, report, practical, practicalVerdict,
    bustRate, needsRebuy, rebuy, disqualify, stylesAt,
    prosPolicy: (model) => prosPolicy(model),
    // internals, for tests/engine_check.js and the report
    _: { Table, HandRun, evaluate, evalCards, category, topRanks, made, draws, modelGroup, handClass, prosMix,
      freqMix, guardMix, equity, CLASSES, categoryOf, preflopSpot, preflopKeys, postKey, recordPolicy, botRun, baseline, rngFrom, hash, toChips, toBB, split,
      spotSnapshot, gridMix, seatStyles, stylePolicy, handSetup }, // (gridMix: also for web/handhistory.js, your own hands)
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PokerEngine = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
