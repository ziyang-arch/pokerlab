/* Other sites' hand histories, turned into PokerStars' text, so that web/handhistory.js reads, replays and checks every
   hand the same way wherever it was played. Nothing is judged here: a line nobody knows goes through as it is, and a
   hand that does not add up on the table is left out by HandHistory.read, with the reason.

     wx  Winamax, and
     wp  the Winning Poker Network (ACR, as written since 2019: "Hand #…"): near PokerStars' text, rewritten line by line
     oh  Open Hand History (.ohh; hh-specs.handhistory.org, 1.4.9): one JSON object a hand
     pn  PokerNow's log (.csv): one event a line, the newest first

   near(line) names the site a hand of near text starts with; rewrite[site](lines) gives its hand in PokerStars' lines,
   or null when it is not no-limit hold'em. whole(text) reads a file that is one of the other two: a list of
   { site, L (PokerStars' lines) }, { site, skip: reason } or { other: site }; null when it is neither. */
(function (root) {
  'use strict';
  const { hash } = (typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.PokerEngine)._;
  const r2 = (x) => Math.round(x * 100) / 100;
  const NEAR = [['wx', /^Winamax Poker - /], ['wp', /^(?:Game )?Hand #\d+ - /]];
  const near = (line) => (NEAR.find(([, re]) => re.test(line)) || [null])[0];

  // "Hero raises 2€ to 4€" -> "Hero: raises 2€ to 4€", for the names at the table (a name may hold spaces and verbs:
  // the longest that fits)
  function colon(line, names) {
    const nm = names.filter((x) => line.startsWith(`${x} `) && /^(?:posts|folds|checks|calls|bets|raises|shows)\b/.test(line.slice(x.length + 1)))
      .sort((a, b) => b.length - a.length)[0];
    return nm == null ? line : `${nm}: ${line.slice(nm.length + 1)}`;
  }

  function winamax(L) {
    const m = L[0].match(/^Winamax Poker - (Tournament )?.*HandId: #([\d-]+) - Holdem no limit \(([^()]+)\) - (.+)$/);
    if (!m || L.some((x) => /\bto Pot: total\b/i.test(x))) return null; // (money the site adds to the pot)
    // (tournament stakes may be ante/small/big)
    const out = [`PokerStars Hand #${m[2].replace(/-/g, '')}: ${m[1] ? `Tournament #${m[2].split('-')[0]}, ` : ''}Hold'em No Limit (${m[3].split('/').slice(-2).join('/')}) - ${m[4]}`];
    const names = [];
    let sum = false;
    for (const line of L.slice(1)) {
      let x;
      if ((x = line.match(/^Table: ('.*' \d+-max) \((real|play) money\) Seat #?(\d+) is the button/))) {
        out.push(`Table ${x[1]} ${x[2] === 'play' ? '(Play Money) ' : ''}Seat #${x[3]} is the button`);
      } else if (!sum && (x = line.match(/^Seat (\d+): (.+) \(([^(),]+)(?:, [^()]*bounty)?\)$/))) {
        names.push(x[2]);
        out.push(`Seat ${x[1]}: ${x[2]} (${x[3]} in chips)`);
      } else if (line.startsWith('*** PRE-FLOP')) out.push('*** HOLE CARDS ***');
      else if (!line.startsWith('*** ANTE')) {
        if (line.startsWith('*** SUMMARY')) sum = true;
        out.push(colon(line, names).replace(': posts ante ', ': posts the ante ')
          .replace(/: posts small blind (\S+) out of position/, ': posts the ante $1') // (a returning player's: dead)
          .replace('| No rake', '| Rake 0').replace(/^Board: \[/, 'Board ['));
      }
    }
    return out;
  }

  function winning(L) {
    const m = L[0].match(/^(?:Game )?Hand #(\d+) - (?:.*?Tournament #(\d+) - )?Holdem ?\(No Limit\) - (?:Level \d+ )?\(?([^()/]+\/[^()/ ]+)\)? ?- (.+)$/);
    if (!m || L.some((x) => /\(Cap\)'? \d+-max Seat #/.test(x))) return null; // (a capped game is not no-limit)
    const out = [`PokerStars Hand #${m[1]}: ${m[2] ? `Tournament #${m[2]}, ` : ''}Hold'em No Limit (${m[3]}) - ${m[4]}`];
    const names = [];
    let sum = -1; // where the summary starts
    for (const line of L.slice(1)) {
      let x;
      if ((x = line.match(/^(?:Table '(.*)'|(.+)) (\d+)-max Seat #(\d+) is the button/))) {
        out.push(`Table '${x[1] || x[2]}' ${x[3]}-max Seat #${x[4]} is the button`);
      } else if (sum < 0 && (x = line.match(/^Seat (\d+): (.+) \((\$?[\d.,]+)\)(.*)$/))) {
        names.push(x[2]);
        out.push(`Seat ${x[1]}: ${x[2]} (${x[3]} in chips)${x[4]}`);
      } else if ((x = line.match(/^\*\*\* (FLOP|TURN|RIVER|SHOW DOWN) ([12]) \*\*\*(.*)$/))) {
        out.push(`*** ${x[2] === '1' ? 'FIRST' : 'SECOND'} ${x[1]} ***${x[3]}`); // (run it twice)
      } else if ((x = line.match(/^Total pot (\S+)/))) { // (the jackpot's fee is taken from the pot like rake)
        const rake = [...line.matchAll(/(?:Rake|JP Fee) \$?([\d.,]+)/g)].reduce((s, y) => s + parseFloat(y[1].replace(/,/g, '')), 0);
        out.push(`Total pot ${x[1]} | Rake ${r2(rake)}`);
      } else if (sum >= 0 && (x = line.match(/^Seat \d+: (.+) did not show and won (\S+)$/))) {
        // a pot nobody contested has no "collected" line, only this one
        const nm = names.filter((y) => x[1].startsWith(y)).sort((a, b) => b.length - a.length)[0];
        if (nm != null && !out.some((y) => y.startsWith(`${nm} collected `))) out.splice(sum, 0, `${nm} collected ${x[2]} from pot`);
      } else if (!line.startsWith('*** RUN IT')) {
        if (line.startsWith('*** SUMMARY')) sum = out.length;
        out.push(colon(line, names).replace(/: posts the (small|big) blind /, ': posts $1 blind ').replace(': posts ante ', ': posts the ante ')
          .replace(': posts dead ', ': posts small & big blinds ').replace(/: posts (?=[$\d])/, ': posts big blind '));
      }
    }
    return out;
  }

  /* ---------- Open Hand History ---------- */
  const CUR = { USD: '$', EUR: '€', GBP: '£' };
  // A file is hand after hand, {"ohh": …}, with a blank line between them (an array of them is read too)
  function ohh(text) {
    if (!/^[\s\uFEFF[]*\{\s*"ohh"\s*:/.test(text)) return null;
    return text.split(/(?=\{\s*"ohh"\s*:)/).filter((x) => x.startsWith('{')).map((x) => {
      try { return ohhHand(JSON.parse(x.slice(0, x.lastIndexOf('}') + 1)).ohh); } catch (e) { return { site: 'oh', skip: 'broken' }; }
    });
  }
  function ohhHand(H) {
    const site = 'oh';
    if ([H.network_name, H.site_name].some((x) => /^\s*(?:gg|natural ?8)/i.test(x || ''))) return { other: 'gg' }; // (handhistory.js OTHER)
    const flags = H.flags || [];
    const lim = H.bet_limit || {};
    if (H.game_type !== 'Holdem' || lim.bet_type !== 'NL' || lim.bet_cap > 0 || flags.includes('Cap') || flags.includes('Bomb_Pot')
      || (H.rounds || []).some((rd) => (rd.actions || []).some((a) => a.action === 'Add to Pot'))) return { site, skip: 'game' }; // (money the site adds)
    const tour = H.tournament || H.tournament_info;
    const c = tour ? '' : CUR[H.currency] || '';
    const $ = (x) => c + r2(+x || 0);
    // (a hand number is a network's own, and may have letters in it: two hashes of all that tells hands apart, as digits)
    const [a1, b1] = ['a', 'b'].map((x) => hash(x, H.network_name, H.site_name, H.game_number, H.start_date_utc));
    const tid = tour && String((H.tournament_info || {}).tournament_number || 0).replace(/\D/g, '').slice(0, 20);
    const out = [`PokerStars Hand #${a1}${b1}: ${tour ? `Tournament #${tid || 0}, ` : ''}Hold'em No Limit (${$(H.small_blind_amount)}/${$(H.big_blind_amount)}) - ${
      String(H.start_date_utc || '').slice(0, 19).replace(/-/g, '/').replace('T', ' ')}`, `Table '' ${H.table_size || 0}-max ${/^(?:XPM|PPC)$/.test(H.currency) ? '(Play Money) ' : ''}Seat #${H.dealer_seat} is the button`];
    const name = new Map();
    for (const p of H.players) {
      let nm = String(p.name || p.display || `Player ${p.id}`).replace(/\s+/g, ' ').trim().slice(0, 40);
      if ([...name.values()].includes(nm)) nm += ` (${p.id})`; // (anonymous tables)
      name.set(p.id, nm);
      out.push(`Seat ${p.seat}: ${nm} (${$(p.starting_stack)} in chips)${p.is_sitting_out ? ' is sitting out' : ''}`);
    }
    const seen = new Set();
    const board = [];
    let put = Object.create(null); // what each has put in on the street (by name, and a name may be any word), blinds included: a raise's amount is what it adds
    out.push('*** HOLE CARDS ***');
    for (const rd of H.rounds) {
      const st = String(rd.street).toUpperCase();
      if (st === 'SHOWDOWN') out.push('*** SHOW DOWN ***');
      else if (st !== 'PREFLOP') {
        const again = seen.has(st); // (run twice)
        seen.add(st);
        if (!again) board.push(...(rd.cards || []));
        out.push(`*** ${again ? 'SECOND ' : ''}${st} *** [${(again ? rd.cards || [] : board).join(' ')}]`);
        put = Object.create(null);
      }
      for (const a of rd.actions || []) {
        const nm = name.get(a.player_id);
        if (nm == null) continue;
        const cs = `[${(a.cards || []).join(' ')}]`;
        const was = put[nm] || 0;
        const say = { 'Post Ante': 'posts the ante', 'Post Dead': 'posts the ante', 'Post SB': 'posts small blind', 'Post BB': 'posts big blind',
          'Post Extra Blind': 'posts big blind', Straddle: 'posts straddle', Call: 'calls', Bet: 'bets' }[a.action];
        if (a.action === 'Dealt Cards') { if (a.player_id === H.hero_player_id) out.push(`Dealt to ${nm} ${cs}`); } else if (a.action === 'Shows Cards') out.push(`${nm}: shows ${cs}`);
        else if (a.action === 'Fold') out.push(`${nm}: folds`);
        else if (a.action === 'Check') out.push(`${nm}: checks`);
        else if (a.action === 'Raise') out.push(`${nm}: raises ${$(a.amount)} to ${$(was + a.amount)}`);
        else if (say) out.push(`${nm}: ${say} ${$(a.amount)}`);
        if (/^(?:Post SB|Post BB|Post Extra Blind|Call|Bet|Raise)$/.test(a.action)) put[nm] = was + (+a.amount || 0);
      }
    }
    let pot = 0;
    let rake = 0;
    for (const p of H.pots || []) {
      pot += +p.amount || 0;
      rake += (+p.rake || 0) + (+p.jackpot || 0);
      for (const w of p.player_wins || []) {
        const nm = name.get(w.player_id);
        if (nm != null) out.push(w.cashout_amount > 0 ? `${nm} cashed out the hand for ${$(w.cashout_amount)}` : `${nm} collected ${$(w.win_amount)} from pot`);
      }
    }
    out.push('*** SUMMARY ***', `Total pot ${$(pot)} | Rake ${$(rake)}`);
    return { site, L: out };
  }

  /* ---------- PokerNow ---------- */
  const PN_CARD = /(?:10|[2-9JQKA])[♠♥♦♣]/g;
  const pnCards = (e) => (e.match(PN_CARD) || []).map((x) => x.slice(0, -1) + 'shdc'['♠♥♦♣'.indexOf(x[x.length - 1])]);
  /* The log names nobody as you: it gives your cards ("Your hand is …") and not your seat. You are whoever showed those
     very cards in some hand, by the id after the @ (a name can change), or the only one left in a hand where everybody
     else showed other cards. When nothing tells, the hands are left out rather than guessed at. */
  function pokerNow(text) {
    if (!/^\uFEFF?\s*"?entry"?,"?at"?,"?order"?/.test(text)) return null;
    const rows = [];
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^(?:"((?:[^"]|"")*)"|([^,]*)),"?([^,"]*)"?,"?(\d+)"?\s*$/);
      if (m) rows.push([m[1] != null ? m[1].replace(/""/g, '"') : m[2], m[3], m[4]]);
    }
    rows.sort((a, b) => a[2].length - b[2].length || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0)); // (longer than a number is exact)
    const hands = [];
    let h = null;
    let big = 0; // the big blind of the hands before, for one posted all in for less
    for (const [e, at, no] of rows) {
      let x;
      if (e.startsWith('-- starting hand')) {
        h = { no, at, game: e.includes("(No Limit Texas Hold'em)"), button: (e.match(/dealer: "(.*)"\)/) || [])[1], seats: [], L: [], put: Object.create(null), sb: 0, bb: 0, mine: null, shown: [], done: false };
        hands.push(h);
      } else if (!h) continue;
      else if (e.startsWith('-- ending hand')) { h.done = true; h = null; } else if (e.startsWith('Player stacks:')) {
        h.seats = [...e.matchAll(/#(\d+) "(.*?) @ ([\w-]+)" \(([\d.]+)\)/g)].map((y) => [y[1], `${y[2]} @ ${y[3]}`, y[4]]);
      } else if (e.startsWith('Your hand is')) h.mine = pnCards(e);
      else if ((x = e.match(/^(Flop|Turn|River)( \(second run\))?:/))) {
        h.L.push(`*** ${x[2] ? 'SECOND ' : ''}${x[1].toUpperCase()} *** [${pnCards(e).join(' ')}]`);
        h.put = Object.create(null);
      } else if ((x = e.match(/^Uncalled bet of ([\d.]+) returned to "(.*)"$/))) h.L.push(`Uncalled bet (${x[1]}) returned to ${x[2]}`);
      else if ((x = e.match(/^"(.*? @ [\w-]+)" (.*)$/))) {
        const [, nm, a] = x;
        const was = h.put[nm] || 0;
        const say = (s) => h.L.push(`${nm}: ${s}`);
        let y;
        if (/^folds|^checks/.test(a)) say(a);
        else if ((y = a.match(/^(calls|bets|raises to) ([\d.]+)/))) { // (all three say what the player then has in on the street)
          const to = +y[2];
          say(y[1] === 'raises to' ? `raises ${r2(to - was)} to ${to}` : `${y[1]} ${r2(to - was)}`);
          h.put[nm] = to;
        } else if ((y = a.match(/^posts an? (small blind|big blind|missing small blind|missed big blind|ante|straddle) of ([\d.]+)/))) {
          const live = !/missing|ante/.test(y[1]);
          say(`posts ${!live ? 'the ante' : y[1].replace('missed ', '')} ${y[2]}`);
          if (live) h.put[nm] = was + +y[2];
          if (y[1] === 'small blind') h.sb = +y[2];
          if (y[1] === 'big blind') { h.bb = a.includes('all in') ? big : +y[2]; big = h.bb; }
        } else if ((y = a.match(/^collected ([\d.]+) from pot/))) h.L.push(`${nm} collected ${y[1]} from pot`);
        else if (a.startsWith('shows')) { const cs = pnCards(a); if (cs.length === 2) { h.shown.push([nm, cs]); say(`shows [${cs.join(' ')}]`); } }
      }
    }
    const key = (cs) => cs.slice().sort().join('');
    const idOf = (nm) => nm.slice(nm.lastIndexOf(' @ '));
    const yours = new Set(hands.filter((g) => g.mine && g.done).flatMap((g) => {
      const same = g.shown.filter(([, cs]) => key(cs) === key(g.mine));
      const left = g.seats.filter(([, nm]) => !g.shown.some((x) => x[0] === nm));
      return same.length ? [idOf(same[0][0])] : left.length === 1 ? [idOf(left[0][1])] : [];
    }));
    return hands.map((g) => {
      const could = g.mine ? g.seats.map(([, nm]) => nm).filter((nm) => yours.has(idOf(nm))) : [];
      const you = could.length === 1 ? could[0] : null;
      if (!g.game) return { site: 'pn', skip: 'game' };
      if (!g.done) return { site: 'pn', skip: 'broken' }; // (the log was saved in the middle of it)
      const at = g.seats.find(([, nm]) => nm === g.button);
      return { site: 'pn', L: [`PokerStars Hand #${g.no}: Hold'em No Limit (${g.sb}/${g.bb}) - ${g.at.slice(0, 10).replace(/-/g, '/')} ${g.at.slice(11, 19)}`,
        `Table 'PokerNow' 10-max Seat #${at ? at[0] : 0} is the button`, ...g.seats.map(([s, nm, x]) => `Seat ${s}: ${nm} (${x} in chips)`), '*** HOLE CARDS ***',
        ...(you ? [`Dealt to ${you} [${g.mine.join(' ')}]`] : []), ...g.L, '*** SUMMARY ***', 'Total pot 0 | Rake 0'] }; // (no rake: what was won must be all that was put in)
    });
  }

  const api = { near, rewrite: { wx: winamax, wp: winning }, whole: (text) => ohh(text) || pokerNow(text) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HandFormats = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
