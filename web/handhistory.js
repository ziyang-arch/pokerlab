/* Your own hands (我的手牌): hand histories you played, read from PokerStars-format text (and from other sites' formats, which
   web/formats.js turns into it), replayed on the trainer's table (web/engine.js) and measured against the references
   practice and the challenge use.

   Nothing here touches the page: web/hands.js draws the report, tests/hands_check.js checks this file under Node.

   1. read(text) finds every hand in the text. PokerStars writes the format, and many tools convert other sites'
      hands to it. A no-limit hold'em hand becomes a record (below); anything else is counted by reason and left
      out. Amounts stay exact: they are integers in hundredths of the history's own unit (a cent, or a tournament
      chip), so no hand is rounded off its record.
   2. replay(rec, opts) plays the record on the engine's Table, action by action, and checks that every action is
      the right player's turn and legal. For one seat (your seat by default) it gives every decision with the state
      it was made in, the stats a tracker counts (VPIP, PFR, 3-bet, c-bet, went to showdown…), the result and the
      all-in adjusted result. With opts.lib (PokerEngine.library: the pros model and Pluribus's charts), each
      decision also gets the references a practice answer gets: its kind of spot (categoryOf), the pros model's mix
      (prosMix) and, preflop, Pluribus's chart for the hand (gridMix).
   3. A hand typed in (web/entry.js) grows as the same record: blank() starts it, where() says what it needs next (cards,
      an action, the end) and settle() works the result out.
   4. fromText(lines) reads the short form a chatbot turns a told hand into.
   5. toLink(rec) and fromLink(text): a hand as text short enough for a URL, for sharing it without a server.
   6. toLibrary(rec): the hand as the trainer's own record, which app.js's renderTable and renderHand draw.

   The references come from 6-max games at 100bb without antes. Seats are named for the table's size, and each seat
   is read as the 6-max seat it plays like: the last four before the blinds as UTG, HJ, CO and BTN, earlier ones
   (full ring) as early seats, which have no chart of their own. replay() says how far the references fit a hand
   (scope): 'std' 6-handed cash at 70-150bb, 'approx' other tables, depths, antes and tournaments, 'none' heads-up
   tables and under 25bb, where they do not apply.

   A record (one hand, seats in the engine's order: small blind first, the button last; heads-up the button, who
   posts the small blind, then the big blind):
     v version; site 'ps', the other formats' 'wx', 'wp', 'oh' and 'pn' (web/formats.js), or 'me' for a hand typed
     in or told in the short form (fromText); id 'ps:<hand number>' and so on, 'me:<when, ms>' or 'me:<hash of the text>'; hid the number in it; t time (ms, the history's clock read as
     UTC); date 'YYYY-MM-DD HH:MM:SS'; fmt 'cash' | 'mtt'; tid tournament number or null; cur '$', '€', '£' or '';
     play true for play money; sb, bb the stakes; max the table's seats; seatNo the seat numbers; p names; s
     stacks at the start; bl live blinds; dead antes and dead blinds; h hole cards where known ('' otherwise);
     dealt the seats dealt cards you could see; hero your seat; b the board ('AhKd2c…'); a actions [seat, street,
     kind, x]: kind f fold, x check, c call (x the amount), b bet (x the amount), r raise (x the total it raised
     to on the street); won what each seat collected, ret uncalled bets returned, pot and rake as the history
     gives them; rit run twice; cash a seat cashed out (all-in cash out). Amounts are in hundredths (UNIT). */
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.PokerEngine;
  const F = typeof module !== 'undefined' && module.exports ? require('./formats.js') : root.HandFormats;
  const { Table, categoryOf, prosMix, gridMix, rngFrom, hash, split, evalCards, category, topRanks } = E._;

  const VERSION = 1;
  const UNIT = 100; // hundredths of the history's unit
  const STREETS = { FLOP: 1, TURN: 2, RIVER: 3, 'FIRST FLOP': 1, 'FIRST TURN': 2, 'FIRST RIVER': 3 };

  /* ---------- reading ---------- */
  // "$1,234.56", "€0.10", "1,500" -> hundredths (an integer); NaN if there is no number
  const amt = (s) => {
    const x = parseFloat(String(s).replace(/[^\d.]/g, ''));
    return Number.isFinite(x) ? Math.round(x * UNIT) : NaN;
  };
  // "Ah Kd", "10h 9c" -> ['Ah', 'Kd'], ['Th', '9c']
  const cards = (s) => (String(s).match(/(?:10|[2-9TJQKA])[shdc]/gi) || [])
    .map((c) => (c.length === 3 ? 'T' : c[0].toUpperCase()) + c[c.length - 1].toLowerCase());

  const HEAD = /^PokerStars [^#]*#\s*\d+/;
  const MID_HEAD = /PokerStars (?:Hand|Game|Zoom Hand|Home Game Hand) #\s*\d+/;
  // Other sites' first lines, to say what a file holds when it is in none of the formats read
  const OTHER = [
    [/^Poker Hand #[A-Z]*\d+:/, 'gg'], [/^(?:#Game No :|\*{5} 888poker)/, '888'], [/^\*{5} Hand History [Ff]or Game/, 'party'],
    [/^(?:<\?xml|<session )/, 'ipoker'], [/^(?:Bovada|Ignition) Hand #/, 'bovada'], [/^CoinPoker Hand #/, 'coinpoker'],
    [/^Game started at: /, 'wpnOld'],
  ];

  /* Every hand in a text. Returns { hands: records, skipped: { reason: count }, other: { site: count }, heroes:
     { name: hands }, bad: where the first broken hand goes wrong, { err: replay()'s or fromText()'s, act: { st, who, k, x } | null, what (the words or the card), told (in the short form) } }. Reasons: 'game' not no-limit hold'em (Omaha, limit, short deck, capped, split pots…);
     'straddle'; 'blinds' no small blind, the big blind not next to it (after a player left), or all in for less
     than the stake; 'noHero' no hole
     cards of yours (a hand you watched); 'broken' a hand the table cannot replay (an action out of turn or not
     legal, or the history cut short). Each hand is replayed once here, so a record in `hands` always replays. */
  function read(text) {
    const lines = String(text).replace(/\uFEFF/g, '').replace(/\u00a0/g, ' ').split(/\r\n|\r|\n/);
    const out = { hands: [], skipped: {}, other: {}, heroes: Object.create(null) }; // (by name, and a name may be any word)
    const skip = (why) => { out.skipped[why] = (out.skipped[why] || 0) + 1; };
    const other = (site) => { out.other[site] = (out.other[site] || 0) + 1; };
    const parsed = [];
    const take = (site, L) => { // one hand's lines, as PokerStars writes them (null: another game)
      let r = { skip: 'game' };
      try { if (L) r = parseHand(L, site); } catch (e) { r = { skip: 'broken' }; } // (one odd hand does not stop the rest)
      if (r.skip) skip(r.skip); else parsed.push(r.rec);
    };
    let block = null; // { site, L }
    const flush = () => {
      if (block && block.site === 'me') told.push(fromText(block.L));
      else if (block) take(block.site, block.site === 'ps' ? block.L : F.rewrite[block.site](block.L));
      block = null;
    };
    const told = []; // hands in the short form
    const whole = F.whole(String(text)); // Open Hand History, PokerNow
    for (const h of whole || []) {
      if (h.other) other(h.other); else if (h.skip) skip(h.skip); else take(h.site, h.L);
    }
    for (const raw of whole ? [] : lines) {
      let line = raw.trim();
      const cut = line.search(MID_HEAD); // a hand cut short, the next one joined to its last line
      if (cut > 0) { if (block) block.L.push(line.slice(0, cut)); line = line.slice(cut); }
      const near = HEAD.test(line) ? 'ps' : /^\W*pokerlab hand\b/i.test(line) ? 'me' : F.near(line);
      if (near) { flush(); block = { site: near, L: [line] }; continue; }
      const site = OTHER.find(([re]) => re.test(line));
      if (site) { flush(); other(site[1]); continue; }
      if (block) block.L.push(line);
    }
    flush();
    for (const r of told) {
      if (r.skip) skip(r.skip);
      else if (r.bad) { skip('broken'); out.bad = out.bad || r.bad; } else out.hands.push(r.rec);
    }
    // Your seat: the one dealt cards you could see. A converter that writes every player's cards leaves several;
    // then it is the name dealt cards in the most hands where only one was.
    const votes = Object.create(null);
    for (const r of parsed) if (r.dealt.length === 1) { const nm = r.p[r.dealt[0]]; votes[nm] = (votes[nm] || 0) + 1; }
    for (const r of parsed) {
      if (!r.dealt.length) { skip('noHero'); continue; }
      r.hero = r.dealt.reduce((best, s) => ((votes[r.p[s]] || 0) > (votes[r.p[best]] || 0) ? s : best), r.dealt[0]);
      let q = replay(r, { ev: false });
      if (!q.ok && r.site === 'wx' && raiseToCall(r)) q = replay(r, { ev: false });
      // (cut short: nobody collected the pot, or the summary that says what was is not there)
      if (q.ok && (!r.won.some((x) => x > 0) || (r.site !== 'ps' && r.pot == null))) q = { ok: false, err: 'short' };
      if (q.ok && r.site !== 'ps' && !r.cash && Math.abs(q.check.pot) >= r.bb) q = { ok: false, err: 'sum' };
      if (!q.ok) {
        skip('broken');
        const x = r.a[q.at];
        if (!out.bad) out.bad = { err: q.err, act: x ? { st: x[1], who: r.p[x[0]], k: x[2], x: x[3] / UNIT } : null };
        continue;
      }
      out.heroes[r.p[r.hero]] = (out.heroes[r.p[r.hero]] || 0) + 1;
      out.hands.push(r);
    }
    return out;
  }

  /* Winamax lets you raise a player who is all in. Nobody can call such a raise, so on the table it is a call, and the
     rest comes back with what its player collects. Turns those of a record into calls; false when there was none. */
  function raiseToCall(rec) {
    const tb = tableOf(rec);
    let any = false;
    for (const x of rec.a) {
      if (tb.over || tb.toAct !== x[0]) break;
      const L = tb.legal(x[0]);
      if (x[2] === 'r' && !L.canRaise && L.toCall > 0) {
        rec.won[x[0]] = Math.max(0, rec.won[x[0]] - (x[3] - tb.level));
        x[2] = 'c'; x[3] = L.call;
        any = true;
      }
      try { tb.act(x[0], x[2] === 'b' ? 'r' : x[2], x[2] === 'b' ? tb.commit[x[0]] + x[3] : x[3]); } catch (e) { break; }
    }
    return any;
  }

  // One hand's lines (the first is its head) -> { rec } or { skip: reason }
  function parseHand(L, site) {
    const head = L[0];
    if (!/Hold'em No Limit/i.test(head) || /6\+ Hold'em|Split Hold'em|\bCap\b/i.test(head)) return { skip: 'game' };
    const hid = head.match(/#\s*(\d+)/)[1];
    const mtt = head.match(/Tournament #(\d+)/);
    const stakes = [...head.matchAll(/\(([^()/]+)\/([^()/]+)\)/g)].pop();
    const dm = head.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})\s*-?\s*(\d{1,2}):(\d{2}):(\d{2})/);
    const t = dm ? Date.UTC(+dm[1], +dm[2] - 1, +dm[3], +dm[4], +dm[5], +dm[6]) : 0;
    const p2 = (x) => String(x).padStart(2, '0');
    const date = dm ? `${dm[1]}-${p2(dm[2])}-${p2(dm[3])} ${p2(dm[4])}:${dm[5]}:${dm[6]}` : '';
    const cur = mtt ? '' : /\$/.test(head) ? '$' : /€/.test(head) ? '€' : /£/.test(head) ? '£' : '';

    let max = 0;
    let button = 0;
    let play = /play money/i.test(head);
    const seats = []; // { no, name, stack, out }
    const posts = []; // { name, kind, x }
    const acts = []; // { name, street, k, x }
    const [dealt, shown, won, ret] = [0, 0, 0, 0].map(() => Object.create(null)); // by name
    let board = [];
    let rit = false;
    let cash = false;
    let pot = null;
    let rake = 0;
    let names = [];
    const who = (line) => { // "<name>: rest", the longest name that fits
      for (const nm of names) if (line.startsWith(`${nm}: `)) return [nm, line.slice(nm.length + 2)];
      return null;
    };
    const known = (nm) => seats.some((s) => s.name === nm);
    let phase = -1; // -1 before the hole cards, 0-3 the streets, 4 showdown (or a second board), 5 summary
    for (let i = 1; i < L.length; i++) {
      const line = L[i];
      if (!line) continue;
      let m;
      if ((m = line.match(/^\*\*\* (.+?) \*\*\*/))) {
        const tag = m[1].toUpperCase();
        if (tag === 'HOLE CARDS' || tag === 'POCKET CARDS') phase = 0;
        else if (STREETS[tag]) {
          phase = STREETS[tag];
          if (tag.startsWith('FIRST')) rit = true;
          const cs = cards(line.slice(m[0].length));
          if (cs.length > board.length) board = cs;
        } else if (tag === 'SUMMARY') phase = 5;
        else { phase = 4; if (/^(?:SECOND|THIRD)/.test(tag)) rit = true; }
        continue;
      }
      if (phase === -1 && (m = line.match(/^Table '(.*)' (\d+)-max/))) {
        max = +m[2];
        if (/play money/i.test(line)) play = true;
        const b = line.match(/Seat #(\d+) is the button/);
        if (b) button = +b[1];
        continue;
      }
      if (phase === -1 && (m = line.match(/^Seat (\d+): (.+) \(([^()]*?) in chips[^()]*\)(.*)$/))) {
        seats.push({ no: +m[1], name: m[2], stack: amt(m[3]), out: /sitting out|out of hand/i.test(m[4]) });
        names = seats.map((s) => s.name).sort((a, b) => b.length - a.length);
        continue;
      }
      if (phase === 5) {
        if ((m = line.match(/^(?:FIRST )?Board \[([^\]]*)\]/)) && !/^SECOND|^THIRD/.test(line)) {
          const cs = cards(m[1]);
          if (cs.length > board.length) board = cs;
        } else if ((m = line.match(/^Total pot (\S+).*?\| Rake (\S+)/))) {
          pot = amt(m[1]); rake = amt(m[2]) || 0;
        } else if ((m = line.match(/^Seat (\d+): /))) {
          const s = seats.find((x) => x.no === +m[1]);
          const c = line.match(/(?:showed|mucked) \[([^\]]+)\]/);
          if (s && c && cards(c[1]).length === 2) shown[s.name] = cards(c[1]).join('');
        }
        continue;
      }
      if ((m = line.match(/^Dealt to (.+?) \[([^\]]+)\]/))) {
        const nm = names.find((x) => line.startsWith(`Dealt to ${x} [`));
        const cs = cards(m[2]);
        if (nm && cs.length === 2) dealt[nm] = cs.join('');
        continue;
      }
      if ((m = line.match(/^Uncalled bet \((\S+)\) returned to (.+)$/))) {
        if (known(m[2])) ret[m[2]] = (ret[m[2]] || 0) + amt(m[1]);
        continue;
      }
      if ((m = line.match(/^(.+) collected (\S+) from (?:the )?(?:main |side )?pot/))) {
        if (known(m[1])) won[m[1]] = (won[m[1]] || 0) + amt(m[2]);
        continue;
      }
      if ((m = line.match(/^(.+) cashed out the hand for (\S+)/))) {
        if (known(m[1])) { won[m[1]] = (won[m[1]] || 0) + amt(m[2]); cash = true; }
        continue;
      }
      const w = who(line);
      if (!w) continue; // chat, sitting out, timed out, joins, leaves…
      const [nm, rest] = w;
      if ((m = rest.match(/^shows \[([^\]]+)\]/))) {
        if (cards(m[1]).length === 2) shown[nm] = cards(m[1]).join('');
        continue;
      }
      if ((m = rest.match(/^posts (small blind|big blind|small & big blinds|the ante|(?:a )?straddle) (\S+)/))) {
        posts.push({ name: nm, kind: m[1].replace(/^a /, ''), x: amt(m[2]) });
        continue;
      }
      if (phase < 0 || phase > 3) continue;
      if (/^folds\b/.test(rest)) acts.push({ name: nm, street: phase, k: 'f' });
      else if (/^checks\b/.test(rest)) acts.push({ name: nm, street: phase, k: 'x' });
      else if ((m = rest.match(/^calls (\S+)/))) acts.push({ name: nm, street: phase, k: 'c', x: amt(m[1]) });
      else if ((m = rest.match(/^bets (\S+)/))) acts.push({ name: nm, street: phase, k: 'b', x: amt(m[1]) });
      else if ((m = rest.match(/^raises (\S+) to (\S+)/))) acts.push({ name: nm, street: phase, k: 'r', x: amt(m[2]) });
    }

    if (posts.some((x) => x.kind === 'straddle')) return { skip: 'straddle' };
    const busy = new Set([...posts.map((x) => x.name), ...acts.map((x) => x.name)]);
    // (PokerStars marks who sits out; other sites list some of them like the rest, but whoever is dealt in posts or acts)
    const playing = seats.filter((s) => busy.has(s.name) || (site === 'ps' && !s.out)).sort((a, b) => a.no - b.no);
    if (playing.length < 2 || playing.length > 10 || playing.some((s) => !Number.isFinite(s.stack))) return { skip: 'broken' };
    const sbPost = posts.find((x) => x.kind === 'small blind');
    if (!sbPost) return { skip: 'blinds' };
    const i0 = playing.findIndex((s) => s.name === sbPost.name);
    if (i0 < 0) return { skip: 'blinds' };
    const order = [...playing.slice(i0), ...playing.slice(0, i0)];
    const bbPost = posts.find((x) => x.kind === 'big blind' && x.name === order[1].name);
    if (!bbPost) return { skip: 'blinds' };
    const n = order.length;
    const idx = new Map(order.map((s, i) => [s.name, i]));

    let sb = stakes ? amt(stakes[1]) : NaN;
    let bb = stakes ? amt(stakes[2]) : NaN;
    if (!(bb > 0)) bb = Math.max(...posts.filter((x) => x.kind === 'big blind').map((x) => x.x));
    if (!(sb > 0)) sb = sbPost.x;
    if (!(bb > 0)) return { skip: 'broken' };
    // A big blind all in for less than the stake: the others still call the whole big blind, which the engine's
    // table cannot show (it takes the biggest blind posted as the bet to call).
    if (bbPost.x < bb) return { skip: 'blinds' };
    const bl = new Array(n).fill(0);
    const dead = new Array(n).fill(0);
    for (const x of posts) {
      const s = idx.get(x.name);
      if (s == null || !Number.isFinite(x.x)) return { skip: 'broken' };
      if (x.kind === 'the ante' || (x.kind === 'small blind' && s !== 0)) dead[s] += x.x; // (a returning player's small blind is dead)
      else if (x.kind === 'small & big blinds') { const live = Math.min(bb, x.x); bl[s] += live; dead[s] += x.x - live; } else bl[s] += x.x;
    }
    const a = [];
    for (const x of acts) {
      const s = idx.get(x.name);
      if (s == null || (x.k !== 'f' && x.k !== 'x' && !Number.isFinite(x.x))) return { skip: 'broken' };
      a.push(x.k === 'f' || x.k === 'x' ? [s, x.street, x.k, 0] : [s, x.street, x.k, x.x]);
    }
    const h = order.map((s) => dealt[s.name] || shown[s.name] || '');
    const rec = {
      v: VERSION, site, id: `${site}:${hid}`, hid, t, date, fmt: mtt ? 'mtt' : 'cash', tid: mtt ? mtt[1] : null, cur,
      play, sb, bb, max: max || n, seatNo: order.map((s) => s.no), p: order.map((s) => s.name), s: order.map((s) => s.stack),
      bl, dead, h, dealt: order.map((s, i) => (dealt[s.name] ? i : -1)).filter((i) => i >= 0), hero: -1,
      b: board.join(''), a, won: order.map((s) => won[s.name] || 0), ret: order.map((s) => ret[s.name] || 0),
      pot, rake, rit, cash,
    };
    if (button && n > 2 && order[n - 1].no !== button && playing.some((s) => s.no === button)) return { skip: 'blinds' };
    return { rec };
  }

  /* ---------- seats ---------- */
  /* The seats' names at a table of n (small blind first), and the 6-max seat each plays like: [name, as]. 'EP' is
     an early seat at a table of 7 or more, earlier than any 6-max seat. */
  const SEAT_NAMES = {
    2: ['SB', 'BB'], 3: ['SB', 'BB', 'BTN'], 4: ['SB', 'BB', 'CO', 'BTN'], 5: ['SB', 'BB', 'HJ', 'CO', 'BTN'],
    6: ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'], 7: ['SB', 'BB', 'UTG', 'LJ', 'HJ', 'CO', 'BTN'],
    8: ['SB', 'BB', 'UTG', 'UTG+1', 'LJ', 'HJ', 'CO', 'BTN'], 9: ['SB', 'BB', 'UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO', 'BTN'],
    10: ['SB', 'BB', 'UTG', 'UTG+1', 'UTG+2', 'MP', 'LJ', 'HJ', 'CO', 'BTN'],
  };
  function seats(n) {
    const names = SEAT_NAMES[n] || SEAT_NAMES[10];
    const as6 = ['UTG', 'HJ', 'CO', 'BTN'];
    return names.map((nm, i) => {
      if (i < 2) return [nm, nm];
      const fromEnd = n - 1 - i; // 0 the button
      return [nm, fromEnd < 4 ? as6[3 - fromEnd] : 'EP'];
    });
  }

  /* ---------- replaying ---------- */
  /* How far the references (6-max, 100bb, no antes) fit a hand, for its seat `s`: { scope, why }. why lists
     'table' (not 6-handed), 'depth' (effective stack outside 70-150bb), 'ante', 'mtt'. */
  function scopeOf(rec, s) {
    const n = rec.p.length;
    const others = rec.s.filter((_, i) => i !== s);
    const eff = Math.min(rec.s[s], Math.max(...others)) / rec.bb;
    const why = [];
    if (n !== 6) why.push('table');
    if (eff < 70 || eff > 150) why.push('depth');
    if (rec.dead.some((x, i) => x > 0 && !(rec.bl[i] > 0 && x <= rec.sb))) why.push('ante');
    if (rec.fmt === 'mtt') why.push('mtt');
    const scope = n === 2 || eff < 25 ? 'none' : why.length ? 'approx' : 'std';
    return { scope, why, eff };
  }

  // The table at the start of a record's hand, antes and dead blinds in the pot. A hand being typed in may not have its
  // whole board yet: the table then has the cards there are.
  function tableOf(rec) {
    const board = split(rec.b);
    const tb = new Table(rec.s.map((x, i) => Math.max(0, x - rec.dead[i])), rec.bl, rec.h,
      (st) => (st === 1 ? board.slice(0, 3) : board.slice(st + 1, st + 2)));
    rec.s.forEach((x, i) => { tb.total[i] += Math.min(rec.dead[i], x); });
    return tb;
  }

  // The hole cards a link has: yours, and at a showdown those of whoever was still in. (Some converted histories know more:
  // hands that folded, or that won without being shown.)
  const seen = (rec, tb) => rec.h.map((c, s) => (s === rec.hero || (tb.alive().length > 1 && !tb.folded[s]) ? c : ''));

  // The bet nobody called: [who made it, how much of it goes back]. Antes and dead blinds are nobody's bet.
  function uncalled(rec, tb) {
    const live = tb.total.map((x, i) => x - Math.min(rec.dead[i], rec.s[i]));
    const top = Math.max(...live);
    const giver = live.indexOf(top);
    return [giver, top - Math.max(...live.filter((_, i) => i !== giver))];
  }

  /* Replay a record. opts: seat (default rec.hero); lib (PokerEngine.library) for the references; ev (default
     true) for the all-in adjusted result. Returns { ok: false, err, at } if the table cannot follow the record,
     else { ok: true, seat, n, pos, as, scope, why, eff, decisions, stats, net, adj, sd, allin, check }:
     - decisions: the seat's decisions, each { i action index, st street, k f|x|c|b|r (as the table read it),
       to (bet or raise to, hundredths) | null, add (chips put in), pot, toCall, level (the street's bet so far),
       stack (hundredths, before the action), raises, ip, active, cat (kind of spot), pre (the 6-max seat it plays like, preflop), ep (an early
       full-ring seat), and with opts.lib pros { f, c, r } and plu { f, c, r, n } | null };
     - stats: what a tracker counts (see statsOf);
     - net, adj: the result and the all-in adjusted one, in hundredths; sd: the seat reached a showdown;
       allin: adj differs from net because the board was run out after an all-in with every hand known;
     - check: { pot } everything put in, less what the history says was won, given back and raked: 0 when it adds
       up (null without a total). */
  function replay(rec, opts = {}) {
    const s0 = opts.seat == null ? rec.hero : opts.seat;
    const n = rec.p.length;
    const tb = tableOf(rec);
    const names = seats(n);
    const asOf = (i) => (names[i][1] === 'EP' ? 'UTG' : names[i][1]);
    const decisions = [];
    let sawFlop = false;
    for (let ai = 0; ai < rec.a.length; ai++) {
      const [s, st, k, x] = rec.a[ai];
      if (k === 'f' && tb.stack[s] === 0 && !tb.folded[s] && tb.toAct !== s) { tb.folded[s] = true; continue; } // all in for the ante, folded unasked
      if (tb.over) return { ok: false, err: 'over', at: ai };
      if (tb.street !== st) return { ok: false, err: 'street', at: ai };
      if (tb.toAct !== s) return { ok: false, err: 'turn', at: ai };
      if (st >= 1 && !tb.folded[s0]) sawFlop = true;
      let sn = null;
      if (s === s0) {
        sn = tb.snapshot(s);
        sn.pos = asOf(s); // the engine names seats only at 6-max and heads-up tables
      }
      const to = k === 'b' ? tb.commit[s] + x : k === 'r' ? x : 0;
      const before = tb.total[s];
      let kind;
      try {
        if (k === 'c' && Math.abs(Math.min(tb.level - tb.commit[s], tb.stack[s]) - x) > 0) return { ok: false, err: 'call', at: ai };
        kind = tb.act(s, k === 'b' ? 'r' : k, to);
      } catch (e) {
        return { ok: false, err: 'illegal', at: ai };
      }
      if (sn) {
        const d = { i: ai, st, k: kind, to: kind === 'b' || kind === 'r' ? to : null, add: tb.total[s] - before,
          pot: sn.pot, toCall: sn.toCall, level: sn.level, stack: sn.stack, raises: sn.raises, ip: sn.ip, active: sn.active,
          cat: categoryOf(sn), pre: sn.pos, ep: names[s][1] === 'EP', sn };
        if (opts.lib) {
          const hole = rec.h[s];
          const m = opts.lib.model ? prosMix(opts.lib.model, sn, hole) : [1 / 3, 1 / 3, 1 / 3];
          d.pros = { f: m[0], c: m[1], r: m[2] };
          d.plu = st === 0 && opts.lib.grids && !d.ep ? gridMix(opts.lib, sn, hole) : null;
        }
        decisions.push(d);
      }
    }
    // (a hand typed in stops once you have folded: what came after is not known, and your result does not need it)
    if (!tb.over && !(rec.site === 'me' && tb.folded[rec.hero])) return { ok: false, err: 'short', at: rec.a.length };
    if (tb.runoutFrom != null && tb.runoutFrom < 3 && !tb.folded[s0]) sawFlop = true;
    const alive = tb.alive();
    const sd = alive.length > 1 && !tb.folded[s0];
    /* The bet nobody called goes back to its bettor: the most anyone put in less the next most. Older histories and
       converted ones may leave out the "Uncalled bet" line; then either what the winner collected leaves the bet out
       (it was given back unsaid) or takes it in (collected = the whole pot). The one that adds up better with the rake
       is taken: what was won and given back, plus the rake, is everything put in (give or take a rounded chip). */
    const [giver, back] = uncalled(rec, tb);
    const wonAll = rec.won.reduce((x, y) => x + y, 0);
    const ret = rec.ret.slice();
    const off = (x) => Math.abs(wonAll + rec.rake - x);
    if (!ret.some((x) => x > 0) && back > 0 && off(tb.pot) >= off(tb.pot - back)) ret[giver] = back;
    const net = rec.net ? rec.net[s0] : rec.won[s0] + ret[s0] - tb.total[s0]; // (rec.net: fromLibrary)
    let adj = net;
    let allin = false;
    if (opts.ev !== false && tb.runoutFrom != null && !rec.rit && !rec.cash && alive.every((i) => rec.h[i].length === 4)) {
      tb.holes = seen(rec, tb); // (as in a link, so that both ends of it show the same number)
      const actual = tb.payouts()[s0];
      const ev = tb.payoutsEV(rngFrom(hash('hands', tb.holes.join('-'), rec.b)))[s0];
      const kept = tb.pot > 0 && rec.rake > 0 ? 1 - rec.rake / tb.pot : 1; // what the winner keeps after the rake
      adj = net - (actual - ev) * kept;
      allin = true;
    }
    // what was won and the rake against the pot (less the uncalled bet): 0 when the history adds up
    const check = { pot: rec.pot == null || rec.net ? null : tb.pot - ret.reduce((x, y) => x + y, 0) - wonAll - rec.rake };
    const sc = scopeOf(rec, s0);
    const stats = statsOf(decisions, { sawFlop, sd, net, pos: names[s0][1] });
    for (const d of decisions) { d.board = d.sn.board.join(''); delete d.sn; }
    return { ok: true, seat: s0, n, pos: names[s0][0], as: names[s0][1], ...sc, decisions, stats, net, adj, sd, allin, check };
  }

  /* What a tracker counts for one seat in one hand, from its decisions (the engine's snapshots): each stat is
     [opportunities, times], so totals add up across hands. vpip, pfr: put money in, raised, before the flop (the
     big blind's check is not voluntary); open: first in (no raise or call before, not the big blind), raised;
     limp: first in, called; steal: first in from CO, BTN or SB, raised; threeBet: facing one raise (the first
     time), re-raised; foldTo3: the opener facing a 3-bet, folded; cbet: the preflop raiser first to bet on the
     flop (nobody bet before), bet; foldToCbet: facing a flop bet from the preflop raiser (one bet, no raise),
     folded (vpip and pfr count every hand with a decision before the flop; a walk has none); wtsd: saw the flop, reached a showdown; wsd: reached a showdown, won something; wwsf: saw the flop,
     won something. agg: postflop actions [bets and raises, calls, folds, checks]. */
  function statsOf(ds, { sawFlop, sd, net, pos }) {
    const z = () => [0, 0];
    const st = { vpip: z(), pfr: z(), open: z(), limp: z(), steal: z(), threeBet: z(), foldTo3: z(), cbet: z(),
      foldToCbet: z(), wtsd: z(), wsd: z(), wwsf: z(), agg: [0, 0, 0, 0] };
    if (ds.some((d) => d.st === 0)) { st.vpip[0] = 1; st.pfr[0] = 1; } // (a walk is no hand to play)
    const once = new Set();
    const mark = (key, opp, did) => { if (!opp || once.has(key)) return; once.add(key); st[key][0] += 1; if (did) st[key][1] += 1; };
    for (const d of ds) {
      const sn = d.sn;
      const raise = d.k === 'b' || d.k === 'r';
      if (d.st === 0) {
        if (d.k === 'c' || raise) st.vpip[1] = 1;
        if (raise) st.pfr[1] = 1;
        const first = !sn.acted && sn.raises === 0 && sn.callers === 0 && pos !== 'BB';
        mark('open', first, raise);
        mark('limp', first, d.k === 'c');
        mark('steal', first && (pos === 'CO' || pos === 'BTN' || pos === 'SB'), raise);
        mark('threeBet', sn.raises === 1, raise);
        mark('foldTo3', sn.raises === 2 && sn.opener === sn.seat, d.k === 'f');
      } else {
        st.agg[raise ? 0 : d.k === 'c' ? 1 : d.k === 'f' ? 2 : 3] += 1;
        if (d.st === 1) {
          mark('cbet', sn.raises === 0 && sn.init, raise);
          mark('foldToCbet', sn.raises === 1 && sn.pfa != null && sn.pfa !== sn.seat && sn.aggressor === sn.pfa, d.k === 'f');
        }
      }
    }
    if (sawFlop) { st.wtsd = [1, sd ? 1 : 0]; st.wwsf = [1, net > 0 ? 1 : 0]; }
    if (sd) st.wsd = [1, net > 0 ? 1 : 0];
    return st;
  }

  // A record from the trainer's own data (web/data: amounts in bb), for the same stats as your hands: Pluribus's
  // and the pros' baselines are counted by this very code.
  function fromLibrary(h) {
    const c = (x) => Math.round(x * UNIT);
    const won = h.net.map(() => 0); // the result is the record's own (net), not won and ret
    return { v: VERSION, site: 'lib', id: `lib:${h.id}`, hid: h.id, t: 0, date: '', fmt: 'cash', tid: null, cur: '',
      play: false, sb: c(Math.min(...h.bl.filter((x) => x > 0))), bb: c(Math.max(...h.bl)), max: h.p.length, seatNo: h.p.map((_, i) => i + 1),
      p: h.p, s: h.s.map(c), bl: h.bl.map(c), dead: h.p.map(() => 0), h: h.h, dealt: [h.hero], hero: h.hero, b: h.b,
      a: h.a.map(([s, st, k, add, to]) => (k === 'r' ? [s, st, 'r', c(to)] : k === 'b' || k === 'c' ? [s, st, k, c(add)] : [s, st, k, 0])),
      won, ret: won.slice(), pot: null, rake: 0, rit: false, cash: false, net: h.net.map(c) };
  }

  /* A record from a file (web/hands.js import): true only if every field has the shape read() gives it and the hand
     replays, so that nothing else in a file edited by hand ever reaches the page (its text goes into HTML). */
  const CARDS = /^(?:[2-9TJQKA][shdc])*$/;
  const INT = (x) => Number.isInteger(x) && x >= 0 && x < 1e13;
  function valid(r) {
    if (!r || typeof r !== 'object' || r.v !== VERSION || !['ps', 'wx', 'wp', 'oh', 'pn', 'me'].includes(r.site)) return false;
    const n = Array.isArray(r.p) ? r.p.length : 0;
    if (n < 2 || n > 10 || !r.p.every((x) => typeof x === 'string' && x.length <= 60)) return false;
    const arr = (k, f) => Array.isArray(r[k]) && r[k].length === n && r[k].every(f);
    if (!arr('s', INT) || !arr('bl', INT) || !arr('dead', INT) || !arr('won', INT) || !arr('ret', INT) || !arr('seatNo', INT)) return false;
    if (!arr('h', (x) => typeof x === 'string' && (x === '' || (x.length === 4 && CARDS.test(x))))) return false;
    if (typeof r.b !== 'string' || r.b.length > 10 || !CARDS.test(r.b)) return false;
    if (typeof r.id !== 'string' || !/^[a-z]{2}:\d{1,40}$/.test(r.id) || r.site !== r.id.slice(0, 2) || r.hid !== r.id.slice(3)) return false;
    if (typeof r.date !== 'string' || !/^(?:\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)?$/.test(r.date) || !INT(r.t)) return false;
    if (!['cash', 'mtt'].includes(r.fmt) || !['$', '€', '£', ''].includes(r.cur) || (r.tid != null && !/^\d{1,20}$/.test(r.tid))) return false;
    if (!INT(r.sb) || !INT(r.bb) || !(r.bb > 0) || !INT(r.max) || !INT(r.rake) || (r.pot != null && !INT(r.pot))) return false;
    if (!Number.isInteger(r.hero) || r.hero < 0 || r.hero >= n || r.h[r.hero].length !== 4) return false;
    if (!Array.isArray(r.dealt) || !r.dealt.every((x) => Number.isInteger(x) && x >= 0 && x < n)) return false;
    if (!Array.isArray(r.a) || !r.a.every((x) => Array.isArray(x) && x.length === 4 && Number.isInteger(x[0]) && x[0] >= 0 && x[0] < n
      && [0, 1, 2, 3].includes(x[1]) && 'fxcbr'.includes(x[2]) && x[2].length === 1 && INT(x[3]))) return false;
    if (typeof r.play !== 'boolean' || typeof r.rit !== 'boolean' || typeof r.cash !== 'boolean' || 'net' in r) return false;
    const out = split(r.h.join('') + r.b);
    if (new Set(out).size < out.length || !replay(r, { ev: false }).ok) return false;
    const tb = tableAt(r);
    return [r.won, r.ret].every((xs) => xs.every((x, i) => !x || !tb.folded[i]));
  }

  /* ---------- the trainer's own record ---------- */
  /* fromLibrary the other way round: a record as web/data has its hands, amounts in bb (not rounded), for app.js's
     renderTable and renderHand. A hand still being typed in gives the action so far; `sd` (hands shown down: [seat,
     category, top ranks, won]) and `net` are there once it is over (a hand typed in up to your fold: only your own
     net, the others' null). h has '' for cards nobody saw; dead: antes and dead blinds, already in the pot. */
  function toLibrary(rec) {
    const tb = tableAt(rec);
    const x = (v) => v / rec.bb;
    const known = tb.over && (rec.net || rec.won.some((y) => y > 0));
    const net = !tb.over && !tb.folded[rec.hero] ? null
      : rec.p.map((_, seat) => (known || seat === rec.hero ? x(replay(rec, { seat, ev: false }).net) : null));
    const alive = tb.alive();
    const sd = !tb.over || alive.length < 2 || tb.board.length < 5 ? [] : alive.filter((s) => rec.h[s]).map((s) => {
      const sc = evalCards([...split(rec.h[s]), ...tb.board]);
      return [s, category(sc), topRanks(sc), rec.won[s] > 0 ? 1 : 0];
    });
    return { id: rec.id, p: rec.p, h: rec.h, b: rec.b, s: rec.s.map(x), bl: rec.bl.map(x), dead: rec.dead.map(x),
      hero: rec.hero, a: tb.log.map(([s, st, k, add, to, size, allin]) => [s, st, k, x(add * UNIT), x(to * UNIT), size, allin]),
      sd, net };
  }

  /* ---------- a hand typed in ---------- */
  // An empty record: n seats, your seat (hero), the stakes sb and bb, an ante each player posts, the stacks s
  function blank({ hero, sb, bb, ante = 0, s }) {
    const zero = () => s.map(() => 0);
    return { v: VERSION, site: 'me', id: 'me:0', hid: '0', t: 0, date: '', fmt: 'cash', tid: null, cur: '', play: false, sb, bb,
      max: s.length, seatNo: s.map((_, i) => i + 1), p: seats(s.length).map(([nm]) => nm), s, bl: s.map((_, i) => [sb, bb][i] || 0),
      dead: s.map(() => ante), h: s.map(() => ''), dealt: [hero], hero, b: '', a: [], won: zero(), ret: zero(), pot: null, rake: 0,
      rit: false, cash: false };
  }
  // The table after every action of a record
  function tableAt(rec) {
    const tb = tableOf(rec);
    for (const [s, , k, x] of rec.a) {
      if (k === 'f' && s !== tb.toAct) tb.folded[s] = true; // (all in for the ante, folded unasked: replay)
      else tb.act(s, k === 'b' ? 'r' : k, k === 'b' ? tb.commit[s] + x : x);
    }
    return tb;
  }
  /* What a hand typed in needs next: { tb, need, k }. need: 'hole' your cards, 'board' the street's cards (k of them
     still to come; after an all-in, all that is left), 'act' an action of tb.toAct, 'end' nothing: it is over, or you
     have folded (the rest is not asked for). */
  function where(rec) {
    const tb = tableAt(rec);
    const mine = 2 - rec.h[rec.hero].length / 2;
    if (mine > 0) return { tb, need: 'hole', k: mine };
    if (tb.folded[rec.hero]) return { tb, need: 'end', k: 0 };
    const k = tb.alive().length > 1 ? [0, 3, 4, 5][tb.street] - rec.b.length / 2 : 0;
    return k > 0 ? { tb, need: 'board', k } : { tb, need: tb.over ? 'end' : 'act', k: 0 };
  }
  /* The result of a hand typed in, from the cards: who collected what, and the bet nobody called given back. Cards
     nobody saw lose to any that were shown (a hand mucked). `first`: the seats you say won, which then come before all
     others; it counts only while somebody's cards are missing. */
  function settle(rec, first = []) {
    const tb = tableAt(rec);
    const alive = tb.alive();
    // (you folded, and two or more went on: without their cards or a winner nobody can tell)
    if (!tb.over || (alive.length > 1 && (tb.board.length < 5 || (!first.length && alive.every((s) => !rec.h[s]))))) return rec;
    const rank = {};
    const seen = alive.every((s) => rec.h[s]);
    for (const s of alive) rank[s] = !seen && first.includes(s) ? Infinity : rec.h[s] ? evalCards([...split(rec.h[s]), ...tb.board]) : -1;
    const pay = tb.payouts(tb.board, rank);
    const [giver, back] = uncalled(rec, tb);
    rec.ret = pay.map((_, i) => (i === giver ? back : 0));
    rec.won = pay.map((x, i) => x - rec.ret[i]);
    rec.pot = tb.pot - back;
    return rec;
  }

  /* ---------- a hand in the short form ---------- */
  /* Close to how a hand is told, so that a chatbot gets it right (the prompt: web/hands.js mhPrompt) and a person can write
     it too. Seats go by position; a bet or raise says what it goes to on the street. Only the blinds and the hero line
     must be there. What is left out is worked out on the table: a seat passed over folds, or checks where it can;
     stacks are 100bb; what a call costs; an all-in; and who won, by the cards when all were shown, else the winner line. */
  const TEXT = `pokerlab hand
players: 9
blinds: 1/3
ante: 0
hero: BB 9h9d
stacks: BB 450, others 300
preflop: UTG raise 15, CO call, BB call
flop 9c 4s 2d: BB check, UTG bet 30, CO fold, BB raise 90, UTG allin, BB call
turn Kd:
river 5h:
show: UTG AsAc
winner: BB`;
  /* Its lines -> { rec }, { skip: 'straddle' } or { bad: { err, act, what } }. Everything on a line of actions or stacks
     must be understood, and must fit what comes after: what a chatbot got wrong or left out is said, never made up. err is
     replay()'s, or: 'words' (what: the words), 'blinds', 'stack' (less than a big blind and the ante), 'size' (a bet without
     one), 'deep' (it does not fit the stack), 'hero', 'seat' (no such position with that many players), 'twice' (what: the
     card), 'board', 'you' (your last action is missing), 'gone' (somebody who shows or wins had folded, or cards come after
     everybody had), 'who' (nobody says who won), 'lost' (the cards say somebody else won). */
  function fromText(L) {
    const POS = 'UTG\\+[12]|UTG|MP|LJ|HJ|CO|BTN|SB|BB|hero';
    const NUM = '[$€£]?(\\d+(?:\\.\\d+)?)\\s*(bb|k)?'; // (100bb and 1.5k as they are often told)
    const all = (re, x) => [...x.matchAll(new RegExp(re, 'gi'))];
    const f = {}; // each line by its first word (the first of its kind)
    let last = ''; // the street a line of nothing but actions goes on with
    for (const raw of L) {
      const line = raw.replace(/\s+/g, ' ').replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
      const m = line.match(/^\W*(players|blinds|ante|hero|stacks|preflop|flop|turn|river|show|winner)\b\s*[:：]?(.*)$/i);
      const key = m && m[1].toLowerCase();
      if (m && !(key in f)) { f[key] = m[2]; last = /flop|turn|river/.test(key) ? key : ''; } else if (!m && last && new RegExp(`^\\W*(?:${POS})\\b`, 'i').test(line)) f[last] += `, ${line}`;
    }
    const get = (key) => f[key] || '';
    const bad = (err, act = null, what = '') => ({ bad: { err, act, what, told: true } });
    const parts = (x) => x.split(/[,，;；、]/).map((y) => y.replace(/^[\s:：]+|[\s.。]+$/g, '')).filter(Boolean);
    let bb = UNIT;
    const val = (x, unit) => Math.round(parseFloat(x) * (!unit ? UNIT : /k/i.test(unit) ? 1000 * UNIT : bb));

    const stakes = get('blinds').match(new RegExp(`^\\W*${NUM}\\s*/\\s*${NUM}(\\s*/)?`, 'i'));
    if (L.some((x) => /straddle/i.test(x)) || (stakes && stakes[5])) return { skip: 'straddle' }; // (1/3/6)
    if (!stakes) return bad('blinds');
    const sb = val(stakes[1], stakes[2]);
    bb = val(stakes[3], stakes[4]);
    if (!(sb > 0 && sb <= bb)) return bad('blinds');
    const n = parseInt((get('players').match(/\d+/) || ['6'])[0], 10);
    if (!SEAT_NAMES[n]) return bad('seat');
    const names = seats(n).map(([nm]) => nm);
    let hero = -1;
    // (heads-up the button posts the small blind, and is called either; next to a BTN, SB can only be the other player)
    const duel = n === 2 && L.some((x) => /\bBTN\b/i.test(x));
    const seat = (x) => {
      const nm = x.toUpperCase();
      return nm === 'HERO' ? hero : !duel ? names.indexOf(nm) : nm === 'BTN' ? 0 : nm === 'SB' || nm === 'BB' ? 1 : -1;
    };
    const mine = get('hero').match(new RegExp(`\\b(${POS})(?![\\w+])`, 'i'));
    const hole = mine ? cards(get('hero').slice(mine.index + mine[0].length)) : [];
    if (hole.length !== 2) return bad('hero');
    hero = seat(mine[1]);
    if (hero < 0) return bad('seat', { st: 0, who: mine[1], k: '', x: 0 });

    const stack = {};
    for (const y of parts(get('stacks'))) {
      const m = y.match(new RegExp(`^(?:(${POS}|others|all|everyone)\\s*[:：=]?\\s*)?${NUM}$`, 'i'));
      if (!m) return bad('words', null, y);
      const who = !m[1] || /others|all|every/i.test(m[1]) ? 'others' : seat(m[1]); // (a number alone: everybody's)
      if (who === -1) return bad('seat', { st: 0, who: m[1], k: '', x: 0 });
      stack[who] = val(m[2], m[3]);
    }
    const ante = get('ante').match(new RegExp(NUM, 'i'));
    const rec = blank({ hero, sb, bb, ante: ante ? val(ante[1], ante[2]) : 0, s: names.map((_, i) => stack[i] || stack.others || 100 * bb) });

    const MOVE = new RegExp(`^(${POS})\\s*[:：]?\\s*(fold|check|call|limp|bet|[345]-?bet|raise|all[ -]?in)(?:s|es)?(?:\\s+${NUM}(?=\\s+to\\b))?(?:\\s+to)?(?:\\s*${NUM})?(\\s*\\(?all[ -]?in\\)?)?$`, 'i');
    const said = []; // [seat, street, kind (f x c b r, a all in), what it goes to (0: not said), the position as written]
    for (const [st, street] of ['preflop', 'flop', 'turn', 'river'].entries()) {
      const [, board, moves] = get(street).match(/^[\s:：([]*((?:(?:10|[2-9TJQKA])[shdc][\s,)\]]*)*)(.*)$/i);
      const cs = st ? cards(board) : [];
      const acts = parts(st ? moves : get(street));
      if (st && (cs.length || acts.length) && (cs.length !== (st === 1 ? 3 : 1) || rec.b.length !== [0, 0, 6, 8][st])) {
        return cs.length ? bad('board') : bad('words', null, acts[0]);
      }
      rec.b += cs.join('');
      for (const y of acts) {
        const m = y.match(MOVE);
        if (!m) return bad('words', null, y);
        const k = m[7] || /^all/i.test(m[2]) ? 'a' : /^ch/i.test(m[2]) ? 'x' : /^[cl]/i.test(m[2]) ? 'c' : /^f/i.test(m[2]) ? 'f' : /^b/i.test(m[2]) ? 'b' : 'r';
        said.push([seat(m[1]), st, k, m[5] ? val(m[5], m[6]) : 0, m[1]]);
      }
    }
    rec.h[hero] = hole.join('');
    const SHOWN = `(${POS})\\s*[:：]?\\s*((?:(?:10|[2-9TJQKA])[shdc][\\s,]*){2})`;
    for (const [, who, cs] of all(SHOWN, get('show'))) {
      const s = seat(who);
      if (s < 0) return bad('seat', { st: 3, who, k: '', x: 0 });
      if (s === hero && cards(cs).sort().join() !== hole.slice().sort().join()) return bad('hero'); // (two different hands of yours)
      if (s !== hero) rec.h[s] = cards(cs).join('');
    }
    const rest = get('show').replace(new RegExp(SHOWN, 'gi'), ' ').match(/\b(?:10|[2-9TJQKA]){2}[so]?\b/i); // (AA, KQs: no suits)
    if (rest) return bad('words', null, rest[0]);
    const out = split(rec.h.join('') + rec.b);
    const twice = out.find((c, i) => out.indexOf(c) !== i);
    if (twice) return bad('twice', null, twice);

    const tb = tableOf(rec);
    if (rec.s.some((x) => x < bb + rec.dead[0]) || tb.toAct == null) return bad('stack');
    const passed = new Set(); // seats folded here because the story leaves them out
    const go = (k, x = 0) => { rec.a.push([tb.toAct, tb.street, k, x]); tb.act(tb.toAct, k === 'b' ? 'r' : k, x); };
    const pass = () => { if (tb.legal(tb.toAct).canCheck) go('x'); else { passed.add(tb.toAct); go('f'); } };
    for (const [s, st, k, x, who] of said) {
      const act = { st, who, k: k === 'a' ? 'r' : k, x: x / UNIT };
      if (s < 0) return bad('seat', act);
      if (tb.folded[s]) { // a fold told late (passed over, it has folded already), or something it did before was left out
        if (k === 'f') continue;
        return bad('turn', act);
      }
      if (tb.folded[hero]) continue; // (the rest is not needed)
      while (!tb.over && tb.street < st) pass();
      if (tb.over) return bad('over', act);
      if (tb.street > st) return bad('street', act);
      if (!tb.needs.has(s)) return bad('turn', act);
      while (!tb.over && tb.toAct !== s) pass();
      if (tb.over) return bad('over', act);
      const M = tb.legal(s);
      if (k === 'f' || (k === 'x' && M.canCheck)) go(k);
      else if (k === 'x' || (k === 'c' && M.canCheck)) return bad('illegal', act);
      else if (k === 'c') go('c', M.call);
      else if (!x && k !== 'a') return bad('size', act);
      // (an all-in may be told as what it goes to, what is left, or the whole stack)
      else if (k === 'a' ? x && ![M.maxTo, M.stack, rec.s[s]].includes(x) : x > M.maxTo) return bad('deep', act);
      else if (k === 'a' && (M.stack <= M.toCall || (M.toCall && tb.alive().every((o) => o === s || !tb.stack[o])))) go('c', M.call);
      else if (!M.canRaise || (k !== 'a' && x < M.minTo && x !== M.maxTo)) return bad('illegal', act);
      else go(tb.level ? 'r' : 'b', k === 'a' ? M.maxTo : x);
    }
    while (!tb.over && !tb.folded[hero] && tb.board.length >= [0, 3, 4, 5][tb.street]) pass(); // (whoever is left to act when the story ends)
    const won = all(`\\b(${POS})(?![\\w+])`, get('winner')).map((m) => seat(m[1]));
    if (passed.has(hero)) return bad('you');
    if (won.some((s) => tb.folded[s]) || rec.h.some((c, s) => c && passed.has(s))) return bad('gone');
    if (!tb.folded[hero]) {
      if (!tb.over) return bad('short');
      const alive = tb.alive();
      if (alive.length === 1 && rec.b.length / 2 > tb.board.length) return bad('gone');
      if (alive.length > 1 && rec.b.length < 10) return bad('board');
      if (alive.length > 1 && !won.length && alive.some((s) => !rec.h[s])) return bad('who');
    }
    settle(rec, won);
    if (!tb.folded[hero] && won.length && !won.some((s) => rec.won[s] > 0)) return bad('lost');
    const d = new Date();
    const p2 = (x) => String(x).padStart(2, '0');
    const key = JSON.stringify([rec.s, rec.bl, rec.dead, rec.h, rec.hero, rec.b, rec.a, rec.won]);
    rec.hid = `${hash('a', key)}${hash('b', key)}`; // (the same hand read again is the same hand)
    rec.id = `me:${rec.hid}`;
    rec.t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
    rec.date = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
    return valid(rec) ? { rec } : bad('illegal');
  }

  /* ---------- a hand as a link ---------- */
  /* toLink: the hand as text for a URL (the page's address, then #hand= and this). Only what the replay needs: no
     names, no hand or tournament number, no table and no date, so a link says nothing about who played or where, and only
     the hole cards of seen().
     Fields joined by '.', numbers in base 36, lists by seat joined by '-' (nothing for 0, no zeros at the end):
       1 (the version) . c cash or m tournament, the currency (0 none, 1 $, 2 €, 3 £), then p play money, t run twice,
       o a seat cashed out . sb . bb . hero . stacks . live blinds . dead antes and blinds . hole cards . board . actions
       . won . returned . rake . a checksum of all that (chat apps cut links short)
     An action is F fold, X check, C call, B bet or R raise (then what it bets, or raises to): whose turn it is, on which
     street, and what a call costs, the table knows. (F with a seat: a player all in for the ante who folded unasked.)
     A 6-max hand takes about 130 characters. Links are kept in chats: a change of format needs a new version number,
     and version 1 must go on being read. */
  const LINK = '1';
  const CUR = ['', '$', '€', '£'];
  const LINK_MAX = 2000;
  const linkSum = (body) => (hash(body) % 36 ** 4).toString(36);
  function toLink(rec) {
    const n36 = (x) => x.toString(36);
    const list = (xs, f = n36) => xs.map((x) => (x ? f(x) : '')).join('-').replace(/-+$/, '');
    const tb = tableOf(rec);
    const acts = rec.a.map(([s, , k, x]) => {
      if (k === 'f' && s !== tb.toAct) { tb.folded[s] = true; return `F${n36(s)}`; }
      tb.act(s, k === 'b' ? 'r' : k, k === 'b' ? tb.commit[s] + x : x);
      return k.toUpperCase() + (k === 'b' || k === 'r' ? n36(x) : '');
    }).join('');
    const body = [LINK, `${rec.fmt === 'mtt' ? 'm' : 'c'}${CUR.indexOf(rec.cur)}${rec.play ? 'p' : ''}${rec.rit ? 't' : ''}${rec.cash ? 'o' : ''}`,
      n36(rec.sb), n36(rec.bb), n36(rec.hero), list(rec.s), list(rec.bl), list(rec.dead), list(seen(rec, tb), String), rec.b, acts,
      list(rec.won), list(rec.ret), n36(rec.rake)].join('.');
    return `${body}.${linkSum(body)}`;
  }
  // The record of a link's text (id 'me:0', seats named by position), or null when it is not one, or not whole.
  function fromLink(text) {
    const m = String(text).slice(0, LINK_MAX + 1).match(/^(1\.([cm])([0-3])(p?)(t?)(o?)\.([\w.-]*))\.([0-9a-z]+)$/);
    if (!m || text.length > LINK_MAX || linkSum(m[1]) !== m[8]) return null;
    const f = m[7].split('.');
    if (f.length !== 12) return null;
    const n36 = (x) => (x ? parseInt(x, 36) : 0);
    const s = f[3].split('-').map(n36);
    const list = (x, g = n36) => { const xs = x.split('-'); return s.map((_, i) => g(xs[i] || '')); };
    if (s.length < 2 || s.length > 10 || n36(f[2]) >= s.length) return null;
    const rec = { ...blank({ hero: n36(f[2]), sb: n36(f[0]), bb: n36(f[1]), s }), fmt: m[2] === 'm' ? 'mtt' : 'cash', cur: CUR[m[3]],
      play: !!m[4], rit: !!m[5], cash: !!m[6], bl: list(f[4]), dead: list(f[5]), h: list(f[6], String), b: f[7],
      won: list(f[9]), ret: list(f[10]), rake: n36(f[11]) };
    try {
      const tb = tableOf(rec);
      for (const [, K, x] of f[8].matchAll(/([FXCBR])([0-9a-z]*)/g)) {
        const k = K.toLowerCase();
        const seat = k === 'f' && x ? n36(x) : tb.toAct;
        const v = k === 'c' ? tb.legal(seat).call : k === 'b' || k === 'r' ? n36(x) : 0;
        rec.a.push([seat, tb.street, k, v]);
        if (seat !== tb.toAct) tb.folded[seat] = true;
        else tb.act(seat, k === 'b' ? 'r' : k, k === 'b' ? tb.commit[seat] + v : v);
      }
    } catch (e) { return null; }
    return valid(rec) ? rec : null;
  }

  const api = { VERSION, UNIT, read, replay, valid, seats, scopeOf, statsOf, fromLibrary, toLibrary, blank, where, settle, toLink, fromLink, cards, TEXT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HandHistory = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
