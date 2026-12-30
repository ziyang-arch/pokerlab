/* Knowledge (知识): short pages on core concepts, each with a drill of random spots.

   Three topics: MDF (minimum defence frequency, and the bettor's side of it, α), pot odds (the equity a call needs)
   and call or fold (a river call against a stated equity). Each page is a short explanation and a drill: a random
   spot, your answer (one of four choices, or a typed percentage, right within ±2 percentage points; call or fold in
   the third), then the worked solution with the formula filled in. Nothing on screen during a question hints at the
   answer: the explanation, which has worked examples, closes when a question opens, and the cheat sheet (MDF, α and
   the equity a call needs at common bet sizes) is drawn only while no question waits for its answer. Answers, the
   current streak and the best streak are kept per drill in localStorage ('wiki').

   WikiCore (the spots, the answers, the choices and the grading) needs no page, so tests/wiki_check.js runs it under
   Node. The view is 'wiki' (#wiki), switched by web/tourney.js setView like the others; this file names its tab. */
'use strict';

const WikiCore = (() => {
  const TOL = 2; // percentage points: a typed answer this close to the answer counts as right
  const GAP = 5; // the choices lie at least this far apart (points), so only one of them can be within TOL
  const SIZES = [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1, 5 / 4, 3 / 2, 2]; // bets, as a share of the pot before them
  // the pot before the bet, bb: 6-max at 100bb deep, from a limped or single-raised pot to a 3-bet pot
  const POTS = {
    flop: [4, 5, 5.5, 6, 6.5, 7, 8, 9, 10, 12, 15, 18, 20, 22, 24],
    turn: [8, 10, 11, 12, 14, 16, 18, 20, 24, 28, 30, 36, 40, 48],
    river: [12, 15, 16, 20, 24, 27, 30, 36, 40, 45, 54, 60, 72, 90],
  };
  const STREETS = ['flop', 'turn', 'river'];
  const STACK = 100; // bb each at the start: two players with a pot P have STACK − P/2 left each
  const mdf = (P, b) => P / (P + b);
  const alpha = (P, b) => b / (P + b);
  const needEq = (pot, c) => c / (pot + c); // pot: the pot as it is now, with the bet (or bets) in it
  const r1 = (x) => Math.round(x * 10) / 10;
  const r2 = (x) => Math.round(x * 100) / 100;
  const step = (x, s) => Math.max(s, Math.round(x / s) * s);
  const pick = (rng, a) => a[Math.floor(rng() * a.length)];
  const uni = (rng, lo, hi) => lo + (hi - lo) * rng();
  const unit = (P) => (P < 20 ? 0.5 : 1); // bets in half big blinds in small pots, whole ones in bigger pots

  // A bet into a pot on a street, that both players' stacks can still make
  function spot(rng, street) {
    const P = pick(rng, POTS[street]);
    for (;;) {
      const b = step(P * pick(rng, SIZES), unit(P));
      if (b <= STACK - P / 2) return { street, P, b };
    }
  }

  /* Four choices: the answer, up to two common mistakes (each with the key of a line saying where it comes from) and
     others at random, at least GAP apart and spread above and below the answer, from low to high */
  function choices(rng, ans, wrong) {
    const items = [{ v: ans, k: null }];
    const fits = (v) => v >= 1 && v <= 99 && items.every((it) => Math.abs(it.v - v) >= GAP);
    const traps = wrong.map(([k, x]) => ({ v: r1(100 * x), k }));
    for (let i = traps.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [traps[i], traps[j]] = [traps[j], traps[i]]; }
    for (const it of traps) if (items.length < 3 && fits(it.v)) items.push(it);
    for (let tries = 0; items.length < 4 && tries < 1000; tries++) {
      const above = items.filter((it) => it.v > ans).length;
      const below = items.filter((it) => it.v < ans).length;
      let up = above === below ? rng() < 0.5 : above < below;
      if (ans > 80) up = false; else if (ans < 12) up = true;
      const v = r1(ans + (up ? 1 : -1) * uni(rng, GAP + 1, 24));
      if (fits(v)) items.push({ v, k: null });
    }
    items.sort((x, y) => x.v - y.v);
    return { choices: items.map((it) => it.v), traps: items.map((it) => it.k), right: items.findIndex((it) => it.v === ans) };
  }

  // MDF, or now and then the bettor's side (α)
  function genMdf(rng) {
    const s = spot(rng, pick(rng, STREETS));
    const { P, b } = s;
    const kind = rng() < 2 / 3 ? 'mdf' : 'alpha';
    const ans = r1(100 * (kind === 'mdf' ? mdf(P, b) : alpha(P, b)));
    const wrong = kind === 'mdf'
      ? [['mAlpha', alpha(P, b)], ['mOdds', b / (P + 2 * b)], ['mMinus', 1 - b / P]]
      : [['aMdf', mdf(P, b)], ['aNoBet', b / P], ['aOdds', b / (P + 2 * b)]];
    return { topic: 'mdf', kind, ...s, ans, ...choices(rng, ans, wrong) };
  }

  /* The equity a call needs. The pot is given before the bet with the bet beside it (split), with the bet already in
     it (total), or after your bet and the opponent's raise (raise), and the question says which. */
  function genOdds(rng) {
    const street = pick(rng, STREETS);
    const form = pick(rng, ['split', 'split', 'total', 'raise']);
    if (form === 'raise') {
      for (;;) {
        const P = pick(rng, POTS[street]);
        const x = step(P * pick(rng, [1 / 3, 1 / 2, 2 / 3, 3 / 4]), unit(P));
        const y = step(x * pick(rng, [2.5, 3, 3.5]), unit(x));
        if (y > STACK - P / 2) continue;
        const pot = P + x + y;
        const c = y - x;
        const ans = r1(100 * needEq(pot, c));
        const wrong = [['oShort', c / pot], ['oFull', y / (pot + y)]];
        return { topic: 'odds', form, street, P, x, y, pot, c, ans, ...choices(rng, ans, wrong) };
      }
    }
    const { P, b } = spot(rng, street);
    const pot = P + b;
    const c = b;
    const ans = r1(100 * needEq(pot, c));
    const wrong = [['oShort', c / pot], ['oMdf', mdf(P, b)]];
    if (form === 'total') wrong.push(['oTwice', c / (pot + 2 * c)]);
    return { topic: 'odds', form, street, P, b, pot, c, ans, ...choices(rng, ans, wrong) };
  }

  // River: call or fold against a stated equity, never within 4 points of the equity the call needs
  function genCall(rng) {
    const { P, b } = spot(rng, 'river');
    const need = 100 * b / (P + 2 * b);
    let e;
    do e = Math.round(need + (rng() < 0.5 ? -1 : 1) * uni(rng, 4, 22)); while (e < 3 || e > 85 || Math.abs(e - need) < 4);
    return { topic: 'call', street: 'river', P, b, e, need: r1(need), fin: P + 2 * b, ans: e > need ? 'call' : 'fold', ev: r2((e / 100) * (P + 2 * b) - b) };
  }

  /* A typed percentage: "57", "57.1", "57.1%", "57,1", or a share written as "0.571"; null unless it is a number
     from 0 to 100 */
  function parsePct(s) {
    const x = String(s).trim().replace(/[%％\s]/g, '').replace(/[,，。]/, '.');
    if (!/^(\d+\.?\d*|\.\d+)$/.test(x)) return null;
    let v = Number(x);
    if (v > 0 && v < 1 && x.includes('.')) v *= 100;
    return v >= 0 && v <= 100 ? v : null;
  }
  const near = (x, ans) => Math.abs(x - ans) <= TOL + 1e-9;
  // A typed answer that is not right but within a point of one of the common mistakes: that mistake's key
  function trapFor(q, x) {
    if (!q.choices) return null;
    const i = q.choices.findIndex((v, j) => q.traps[j] && Math.abs(v - x) <= 1 + 1e-9);
    return i < 0 ? null : q.traps[i];
  }
  // The cheat sheet: at each common size s (a share of the pot before the bet), MDF, α and the equity a call needs
  const sheet = () => SIZES.map((s) => ({ s, mdf: 1 / (1 + s), alpha: s / (1 + s), need: s / (1 + 2 * s) }));

  return { TOL, GAP, SIZES, POTS, STACK, mdf, alpha, needEq, r1, r2, parsePct, near, trapFor, sheet, choices,
    gen: { mdf: genMdf, odds: genOdds, call: genCall } };
})();

const WK_ZH = {
  tabWiki: '知识',
  wkHead: '知识',
  wkIntro: '几个常用的概念：每个一页简短说明，配一个随机出题的练习。答完一题才显示答案和速查表。',
  wkTopics: '概念',
  wk_mdf: 'MDF', wk_odds: '底池赔率', wk_call: '跟还是弃',
  wkTitle_mdf: '最小防守频率（MDF）',
  wkTitle_odds: '底池赔率（pot odds）',
  wkTitle_call: '跟还是弃：胜率对底池赔率',
  wkLearn: '说明',
  wkBody_mdf: '<p>对手往底池 <i>P</i> 里下注 <i>b</i>。如果你弃牌太多，对手拿任何两张牌诈唬都能赚钱。<b>MDF</b>（minimum defence frequency，最小防守频率）是你的整个范围至少要继续（跟注或加注）的比例：</p>'
    + '<p class="wk-formula">MDF = P ÷ (P + b)</p>'
    + '<p><b>为什么。</b>一手纯诈唬（被跟注就输）冒 <i>b</i> 去赢 <i>P</i>。你弃牌的比例是 <i>f</i> 时，它的 EV = f × P − (1 − f) × b，在 f = b ÷ (P + b) 时正好是 0。这个比例叫 <b>α</b>：诈唬不亏需要的弃牌率。你弃牌不超过 α，也就是至少继续 1 − α = MDF，任何纯诈唬都赚不到钱。</p>'
    + '<p><b>例子。</b>底池 10bb，对手下注 5bb（半池）：MDF = 10 ÷ 15 = 66.7%，α = 5 ÷ 15 = 33.3%。</p>'
    + '<p><b>怎么用。</b></p><ul>'
    + '<li>MDF 说的是整个范围：到这一步你可能拿着的所有牌里，至少这么多要继续。不是说每一手牌都按这个比例跟。</li>'
    + '<li>它只看下注大小，不看牌面和双方的范围：是一个基准，不是 GTO 的答案。翻牌和转牌后面还有牌和下注：对手的“诈唬”多半还能中牌，不是纯诈唬，你的牌也不一定能实现全部胜率，所以 GTO 在这里常常比 MDF 防守得多或者少。河牌之后没有下注了，MDF 最贴切。</li>'
    + '<li>对手很少诈唬时，你抓诈唬的牌跟注多半碰上价值牌，多弃牌更赚；对手诈唬得多，就多跟注。这是剥削（exploit）：针对这个对手有意偏离 GTO，有理由，但也给了对手反过来针对你的机会。</li></ul>'
    + '<p><b>Pluribus。</b>在 Pluribus 的 10,000 手牌里，面对河牌下注，Pluribus 弃牌 50.4%（284 次），职业玩家 60.4%（1,469 次）；面对河牌超池下注（超过底池的 105%），Pluribus 弃牌 64.6%（48 次），职业玩家 75.3%（223 次）。这些数字混合了各种下注大小，只能粗略对照：满池下注的 MDF 是 50%，1.5 倍底池是 40%。</p>',
  wkBody_odds: '<p>你要跟注 <i>c</i>，底池现在是 <i>P′</i>（已经包括对手的下注）。跟注之后底池是 P′ + c，你的牌在摊牌时赢的概率（胜率，equity）至少要：</p>'
    + '<p class="wk-formula">需要的胜率 = c ÷ (P′ + c)</p>'
    + '<p><b>为什么。</b>和弃牌（0）相比，跟注的 EV = 胜率 × (P′ + c) − c，胜率正好是 c ÷ (P′ + c) 时等于 0。</p>'
    + '<p><b>例子。</b>下注前底池 10bb，对手下注 5bb：现在底池 15bb，你跟 5bb，需要 5 ÷ 20 = 25%。也常说成赔率 15 : 5 = 3 : 1。只用下注大小算：下注前底池 <i>P</i>，对手下注 <i>b</i>，需要的胜率 = b ÷ (P + 2b)。</p>'
    + '<p><b>怎么用。</b></p><ul>'
    + '<li>看清“底池”指哪一个：下注前的，还是已经含了对手下注的。这是最常见的算错。</li>'
    + '<li>胜率是对对手整个范围的，不是对对手某一手牌的。</li>'
    + '<li>河牌最准：跟注之后直接摊牌。翻牌和转牌后面还有下注：中了牌还能多赢（隐含赔率），也可能中了还输、没中还要再面对下注（反向隐含赔率），所以这只是起点。</li>'
    + '<li>和 MDF 不一样：MDF 问整个范围要继续多少，底池赔率问这一手牌值不值得跟。面对半池下注，MDF 是 66.7%，需要的胜率是 25%。</li></ul>',
  wkBody_call: '<p>把前两页合起来：河牌，你估计自己的牌对对手整个范围的胜率是 <i>e</i>。跟注之后直接摊牌，所以只要比较两个数：</p>'
    + '<p class="wk-formula">e &gt; b ÷ (P + 2b) → 跟注；e &lt; b ÷ (P + 2b) → 弃牌</p>'
    + '<p>跟注的 EV = e × (P + 2b) − b（弃牌是 0）。P 是下注前的底池，b 是对手的下注。</p>'
    + '<p><b>例子。</b>底池 20bb，对手下注 15bb（75% 底池）：需要 15 ÷ 50 = 30%。胜率 35% 时，跟注的 EV = 0.35 × 50 − 15 = +2.5bb。</p>'
    + '<p class="note">真打的时候难的是估计 e，这一页只练后面这一步。题目不会正好卡在分界上：你的胜率和需要的胜率至少差 4 个百分点。</p>',
  wkDrill: '练习',
  wkDrillIntro_mdf: '随机的下注：算出 MDF，有时反过来算 α。',
  wkDrillIntro_odds: '随机的跟注：算出需要的胜率。看清题目里的底池是下注前的，还是已经含了下注。',
  wkDrillIntro_call: '河牌的一个下注和你的胜率：跟还是弃。',
  wkScore: '答对 {ok}/{n}（{p}）· 连对 {s} · 最佳连对 {best}',
  wkScoreNone: '还没有答过题',
  wkStart: '开始练习', wkNext: '下一题',
  wkStreet_flop: '翻牌', wkStreet_turn: '转牌', wkStreet_river: '河牌',
  wkQ_spot: '{street}，下注前底池 <b>{P}</b>，对手下注 <b>{b}</b>。',
  wkQ_mdf: '你的整个范围至少要继续（跟注或加注）多少，对手拿任何牌诈唬才赚不到钱？（MDF）',
  wkQ_alpha: '换到下注的一方：如果这一注是纯诈唬（被跟注就输），你至少要弃牌多少，它才不亏？（α）',
  wkQ_split: '{street}，下注前底池 <b>{P}</b>，对手下注 <b>{b}</b>，你跟注要 <b>{c}</b>。',
  wkQ_total: '{street}，底池现在是 <b>{pot}</b>（已经包括对手刚下的 {b}），你跟注要 <b>{c}</b>。',
  wkQ_raise: '{street}，下注前底池 <b>{P}</b>。你下注 {x}，对手加注到 {y}：底池现在是 <b>{pot}</b>（含你们两人的下注），你再跟 <b>{c}</b>。',
  wkQ_odds: '只按底池赔率算，跟注至少需要多少胜率？',
  wkQ_call: '{street}，下注前底池 <b>{P}</b>，对手下注 <b>{b}</b>。你的牌对对手整个范围的胜率是 <b>{e}</b>，跟注之后直接摊牌。跟注还是弃牌？',
  wkChoose: '选一个',
  wkOrType: '或者输入百分数：', wkGo: '确定',
  wkTypeNote: '误差 ±{tol} 个百分点以内算对。',
  wkBadNum: '请输入 0 到 100 之间的数（百分数）。',
  wkCall: '跟注', wkFold: '弃牌',
  wkRight: '✓ 对了：{a}',
  wkRightTyped: '✓ 对了：答案 {a}，你的 {x} 在 ±{tol} 以内',
  wkWrong: '✗ 不对：答案是 {a}，你的是 {x}',
  wkRightAct: '✓ 对了：{a}',
  wkWrongAct: '✗ 不对：这里应该{a}',
  wkS_mdf: 'MDF = P ÷ (P + b) = {P} ÷ ({P} + {b}) = {v}',
  wkS_alpha: 'α = b ÷ (P + b) = {b} ÷ ({P} + {b}) = {v}，也就是 1 − MDF',
  wkS_size: '对手的下注是底池的 {f}。',
  wkS_proof: '检验：纯诈唬在你弃牌的 {a} 里赢下 {PB}，在其余 {m} 里输掉 {bB}：EV = {a} × {P} − {m} × {b} = 0。你继续超过 {m}，它就亏钱。',
  wkS_potSplit: '现在底池 = {P} + {b} = {potB}；跟注之后 = {pot} + {c} = {finB}。',
  wkS_potTotal: '跟注之后底池 = {pot} + {c} = {finB}。',
  wkS_potRaise: '现在底池 = {P} + {x} + {y} = {potB}；要跟 {y} − {x} = {cB}；跟注之后 = {pot} + {c} = {finB}。',
  wkS_need: '需要的胜率 = c ÷ (P′ + c) = {c} ÷ {fin} = {v}',
  wkS_ratio: '换成赔率：{pot} : {c}，约 {r} : 1。',
  wkS_ev: '胜率为 e 时，跟注的 EV = e × {fin} − {c}；e = {v} 时正好是 0。',
  wkS_callNeed: '需要的胜率 = b ÷ (P + 2b) = {b} ÷ ({P} + 2 × {b}) = {v}',
  wkS_callYes: '你的胜率 {e} 高于 {v}：跟注。',
  wkS_callNo: '你的胜率 {e} 低于 {v}：弃牌。',
  wkS_callEv: '跟注的 EV = {e} × {fin} − {b} = {ev}（弃牌是 0）。',
  wkTrap: '{w}：{why}',
  wkT_mAlpha: '这是 α，诈唬不亏需要的弃牌率；MDF 是它的另一面，1 − α。',
  wkT_mOdds: '这是跟注需要的胜率 b ÷ (P + 2b)（底池赔率），看的是单手牌，不是整个范围要防守多少。',
  wkT_mMinus: '这是 1 − b ÷ P：诈唬冒 b 去赢 P，分母应该是 P + b。',
  wkT_aMdf: '这是 MDF，你要继续的比例；α 是它的另一面，1 − MDF。',
  wkT_aNoBet: '这是 b ÷ P：诈唬冒 b 去赢 P，分母应该是 P + b。',
  wkT_aOdds: '这是跟注需要的胜率 b ÷ (P + 2b)，不是诈唬需要的弃牌率。',
  wkT_oShort: '这是 跟注 ÷ 现在的底池：少算了你自己的跟注，跟注之后的底池 = 现在的底池 + 你的跟注。',
  wkT_oTwice: '这把对手的下注算了两次：{pot} 里已经有它了。',
  wkT_oFull: '这是按 {y} 算的：你已经下注的 {x} 不用再出，要跟的是 {c}。',
  wkT_oMdf: '这是 MDF（整个范围要继续的比例），不是这一手牌需要的胜率。',
  wkSheet: '速查表：常见的下注大小',
  wkSheetHidden: '速查表在答完这题之后显示。',
  wkColBet: '下注（占底池）', wkColMdf: 'MDF', wkColAlpha: 'α', wkColNeed: '跟注需要的胜率',
  wkSheetNote: '底池指下注前的底池，s 是下注占它的比例：MDF = 1 ÷ (1 + s)，α = s ÷ (1 + s)，跟注需要的胜率 = s ÷ (1 + 2s)。',
};
const WK_EN = {
  tabWiki: 'Knowledge',
  wkHead: 'Knowledge',
  wkIntro: 'A few core concepts, each a short page with a drill of random spots. The answer and the cheat sheet show only once you have answered.',
  wkTopics: 'Concepts',
  wk_mdf: 'MDF', wk_odds: 'Pot odds', wk_call: 'Call or fold',
  wkTitle_mdf: 'Minimum defence frequency (MDF)',
  wkTitle_odds: 'Pot odds',
  wkTitle_call: 'Call or fold: equity against pot odds',
  wkLearn: 'Explanation',
  wkBody_mdf: '<p>Your opponent bets <i>b</i> into a pot of <i>P</i>. If you fold too often, a bluff with any two cards makes money. The <b>MDF</b> (minimum defence frequency) is the share of your whole range that must continue (call or raise):</p>'
    + '<p class="wk-formula">MDF = P ÷ (P + b)</p>'
    + '<p><b>Why.</b> A pure bluff (it loses whenever called) risks <i>b</i> to win <i>P</i>. If you fold a share <i>f</i> of the time, its EV is f × P − (1 − f) × b, which is 0 at f = b ÷ (P + b). That share is <b>α</b>, the folds a bluff needs to break even. Fold no more than α, that is continue at least 1 − α = MDF of the time, and no pure bluff can profit.</p>'
    + '<p><b>Example.</b> Pot 10bb, bet 5bb (half pot): MDF = 10 ÷ 15 = 66.7%, α = 5 ÷ 15 = 33.3%.</p>'
    + '<p><b>How to use it.</b></p><ul>'
    + '<li>MDF is about the whole range: of all the hands you can hold here, at least this share continues. It does not mean calling with each hand that often.</li>'
    + '<li>It sees only the bet size, not the board or the ranges: a baseline, not the GTO answer. On the flop and turn more cards and bets are to come: the bettor\'s "bluffs" can still improve, so they are not pure bluffs, and your hands may not realise all their equity, so GTO often defends more or less than MDF there. After the river no bets are left, and MDF fits best.</li>'
    + '<li>Against a player who rarely bluffs, your bluff catchers mostly run into value hands, and folding more earns more; against one who bluffs a lot, calling more does. That is an exploit: a deliberate move away from GTO against this player, with a reason, which also leaves you open to being exploited in turn.</li></ul>'
    + '<p><b>Pluribus.</b> In Pluribus\'s 10,000 hands, facing a river bet Pluribus folded 50.4% of the time (284 spots) and the pros 60.4% (1,469); facing a river overbet (more than 105% of the pot), Pluribus folded 64.6% (48) and the pros 75.3% (223). These mix all bet sizes, so they compare only roughly: the MDF is 50% against a pot-sized bet and 40% against 1.5 times the pot.</p>',
  wkBody_odds: '<p>You are to call <i>c</i> into a pot that is now <i>P′</i> (the opponent\'s bet in it). After your call the pot is P′ + c, and the chance your hand wins at showdown (its equity) must be at least:</p>'
    + '<p class="wk-formula">equity needed = c ÷ (P′ + c)</p>'
    + '<p><b>Why.</b> Against folding (0), a call is worth equity × (P′ + c) − c, which is 0 when the equity is exactly c ÷ (P′ + c).</p>'
    + '<p><b>Example.</b> The pot is 10bb before the bet and the opponent bets 5bb: the pot is now 15bb, you call 5bb and need 5 ÷ 20 = 25%. In odds: 15 : 5 = 3 : 1. From the bet size alone: facing a bet <i>b</i> into a pot <i>P</i> (before the bet), the equity needed is b ÷ (P + 2b).</p>'
    + '<p><b>How to use it.</b></p><ul>'
    + '<li>Mind which pot is meant: before the bet, or with the bet in it. Mixing them up is the most common slip.</li>'
    + '<li>The equity is against the opponent\'s whole range, not one of their hands.</li>'
    + '<li>It is exact on the river, where a call goes to showdown. On the flop and turn more bets are to come: a hand that improves can win more (implied odds), and one can improve and still lose, or miss and face another bet (reverse implied odds), so it is a starting point.</li>'
    + '<li>Not the same as MDF: MDF asks how much of your range must continue, pot odds whether this one hand is worth a call. Against a half-pot bet the MDF is 66.7% and the equity needed 25%.</li></ul>',
  wkBody_call: '<p>The two pages together: on the river, your hand has equity <i>e</i> against the opponent\'s whole range. A call goes straight to showdown, so just compare two numbers:</p>'
    + '<p class="wk-formula">e &gt; b ÷ (P + 2b) → call; e &lt; b ÷ (P + 2b) → fold</p>'
    + '<p>The call is worth e × (P + 2b) − b (folding: 0), with P the pot before the bet and b the bet.</p>'
    + '<p><b>Example.</b> Pot 20bb, bet 15bb (75% pot): a call needs 15 ÷ 50 = 30%. With 35% equity it is worth 0.35 × 50 − 15 = +2.5bb.</p>'
    + '<p class="note">At the table the hard part is estimating e; this page drills only the step after it. No spot here sits on the line: your equity is at least 4 points from the one needed.</p>',
  wkDrill: 'Drill',
  wkDrillIntro_mdf: 'Random bets: work out the MDF, or now and then α, the bettor\'s side.',
  wkDrillIntro_odds: 'Random calls: work out the equity needed. Mind whether the pot given is before the bet or with it.',
  wkDrillIntro_call: 'A river bet and your equity: call or fold.',
  wkScore: '{ok}/{n} right ({p}) · streak {s} · best {best}',
  wkScoreNone: 'No answers yet',
  wkStart: 'Start', wkNext: 'Next',
  wkStreet_flop: 'Flop', wkStreet_turn: 'Turn', wkStreet_river: 'River',
  wkQ_spot: '{street}: the pot was <b>{P}</b> before the bet; your opponent bets <b>{b}</b>.',
  wkQ_mdf: 'What share of your whole range must continue (call or raise) so that a bluff with any two cards cannot profit? (MDF)',
  wkQ_alpha: 'From the bettor\'s side: if this bet is a pure bluff (it loses whenever called), how often must you fold for it to break even? (α)',
  wkQ_split: '{street}: the pot was <b>{P}</b> before the bet; your opponent bets <b>{b}</b>, and a call costs you <b>{c}</b>.',
  wkQ_total: '{street}: the pot is now <b>{pot}</b> (your opponent\'s bet of {b} in it), and a call costs you <b>{c}</b>.',
  wkQ_raise: '{street}: the pot was <b>{P}</b>. You bet {x} and your opponent raises to {y}: the pot is now <b>{pot}</b> (both bets in it), and a call costs you <b>{c}</b> more.',
  wkQ_odds: 'By pot odds alone, how much equity does the call need?',
  wkQ_call: '{street}: the pot was <b>{P}</b> before the bet; your opponent bets <b>{b}</b>. Your hand has <b>{e}</b> equity against their whole range, and a call goes straight to showdown. Call or fold?',
  wkChoose: 'Pick one',
  wkOrType: 'or type a percentage:', wkGo: 'Check',
  wkTypeNote: 'Within ±{tol} percentage points counts as right.',
  wkBadNum: 'Type a number from 0 to 100 (a percentage).',
  wkCall: 'Call', wkFold: 'Fold',
  wkRight: '✓ Right: {a}',
  wkRightTyped: '✓ Right: {a}; yours, {x}, is within ±{tol}',
  wkWrong: '✗ Not quite: the answer is {a}, yours {x}',
  wkRightAct: '✓ Right: {a}',
  wkWrongAct: '✗ Not quite: {a} is right here',
  wkS_mdf: 'MDF = P ÷ (P + b) = {P} ÷ ({P} + {b}) = {v}',
  wkS_alpha: 'α = b ÷ (P + b) = {b} ÷ ({P} + {b}) = {v}, that is 1 − MDF',
  wkS_size: 'The bet is {f} of the pot.',
  wkS_proof: 'Check: a pure bluff wins {PB} in the {a} of the time you fold and loses {bB} in the other {m}: EV = {a} × {P} − {m} × {b} = 0. Continue more than {m} of the time and it loses money.',
  wkS_potSplit: 'Pot now = {P} + {b} = {potB}; after the call = {pot} + {c} = {finB}.',
  wkS_potTotal: 'Pot after the call = {pot} + {c} = {finB}.',
  wkS_potRaise: 'Pot now = {P} + {x} + {y} = {potB}; the call is {y} − {x} = {cB}; after it = {pot} + {c} = {finB}.',
  wkS_need: 'Equity needed = c ÷ (P′ + c) = {c} ÷ {fin} = {v}',
  wkS_ratio: 'In odds: {pot} : {c}, about {r} : 1.',
  wkS_ev: 'With equity e the call is worth e × {fin} − {c}, which is 0 at e = {v}.',
  wkS_callNeed: 'Equity needed = b ÷ (P + 2b) = {b} ÷ ({P} + 2 × {b}) = {v}',
  wkS_callYes: 'Your {e} is more than {v}: call.',
  wkS_callNo: 'Your {e} is less than {v}: fold.',
  wkS_callEv: 'The call is worth {e} × {fin} − {b} = {ev} (folding: 0).',
  wkTrap: '{w}: {why}',
  wkT_mAlpha: 'that is α, the folds a bluff needs to break even; MDF is the other side, 1 − α.',
  wkT_mOdds: 'that is the equity a call needs, b ÷ (P + 2b) (pot odds): it is about one hand, not how much of the range must defend.',
  wkT_mMinus: 'that is 1 − b ÷ P: a bluff risks b to win P, so the denominator is P + b.',
  wkT_aMdf: 'that is the MDF, the share you must continue with; α is the other side, 1 − MDF.',
  wkT_aNoBet: 'that is b ÷ P: a bluff risks b to win P, so the denominator is P + b.',
  wkT_aOdds: 'that is the equity a call needs, b ÷ (P + 2b), not the folds a bluff needs.',
  wkT_oShort: 'that is the call ÷ the pot now: your own call is missing; the pot after the call = the pot now + your call.',
  wkT_oTwice: 'that counts the opponent\'s bet twice: it is already in the {pot}.',
  wkT_oFull: 'that uses the whole {y}: the {x} you already bet is in, so the call is {c}.',
  wkT_oMdf: 'that is the MDF (how much of the range must continue), not the equity this hand needs.',
  wkSheet: 'Cheat sheet: common bet sizes',
  wkSheetHidden: 'The cheat sheet shows once you have answered.',
  wkColBet: 'Bet (share of pot)', wkColMdf: 'MDF', wkColAlpha: 'α', wkColNeed: 'Equity a call needs',
  wkSheetNote: 'The pot is the pot before the bet, and s the bet as a share of it: MDF = 1 ÷ (1 + s), α = s ÷ (1 + s), equity a call needs = s ÷ (1 + 2s).',
};

if (typeof module !== 'undefined' && module.exports) module.exports = { ...WikiCore, WK_ZH, WK_EN };

/* ---------- the page ---------- */
const WK_TOPICS = ['mdf', 'odds', 'call'];
const WK = {
  topic: 'mdf',
  q: null, // the question on show
  a: null, // your answer to it: { i } a choice, { x } typed, or { act } call / fold; with ok, x and trap
  learn: true, // the explanation is open (it closes when a question opens)
  sheet: false, // the cheat sheet is open (it is drawn only while no question waits for its answer)
  err: '', // a message key: a typed answer that is not a number
  typed: '', // ... and what was typed, written back into the box
  score: {}, // by topic: { n (answers), ok (right), s (the current streak), best (the best streak) }
};
const wkPct = (x) => `${WikiCore.r1(x)}%`; // x in percent
const wkBb = (x) => `${WikiCore.r2(x)}bb`;
const wkSigned = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${wkBb(Math.abs(x))}`;
function wkScore(k) {
  const s = WK.score[k];
  const n = (x) => (Number.isInteger(x) && x >= 0 ? x : 0);
  WK.score[k] = s && typeof s === 'object' ? { n: n(s.n), ok: n(s.ok), s: n(s.s), best: n(s.best) } : { n: 0, ok: 0, s: 0, best: 0 };
  return WK.score[k];
}

function wkQuestionHtml(q) {
  const street = t(`wkStreet_${q.street}`);
  if (q.topic === 'mdf') {
    return `<p>${t('wkQ_spot', { street, P: wkBb(q.P), b: wkBb(q.b) })}</p><p class="wk-ask">${t(q.kind === 'mdf' ? 'wkQ_mdf' : 'wkQ_alpha')}</p>`;
  }
  if (q.topic === 'odds') {
    const v = { street, P: wkBb(q.P), b: wkBb(q.b || 0), x: wkBb(q.x || 0), y: wkBb(q.y || 0), pot: wkBb(q.pot), c: wkBb(q.c) };
    return `<p>${t(`wkQ_${q.form}`, v)}</p><p class="wk-ask">${t('wkQ_odds')}</p>`;
  }
  return `<p class="wk-ask-call">${t('wkQ_call', { street, P: wkBb(q.P), b: wkBb(q.b), e: wkPct(q.e) })}</p>`;
}
// The worked solution, with the formula filled in
function wkSolutionHtml(q) {
  const line = (s) => `<p class="wk-formula">${s}</p>`;
  const p = (s) => `<p>${s}</p>`;
  const n = WikiCore.r2; // (amounts in a formula are plain numbers, in bb; the sentences say bb)
  if (q.topic === 'mdf') {
    const m = WikiCore.mdf(q.P, q.b) * 100;
    const a = WikiCore.alpha(q.P, q.b) * 100;
    const v = { P: n(q.P), b: n(q.b), PB: wkBb(q.P), bB: wkBb(q.b) };
    const lines = [line(t('wkS_mdf', { ...v, v: wkPct(m) })), line(t('wkS_alpha', { ...v, v: wkPct(a) }))];
    if (q.kind === 'alpha') lines.reverse();
    return lines.join('') + p(t('wkS_size', { f: wkPct((100 * q.b) / q.P) })) + p(t('wkS_proof', { ...v, a: wkPct(a), m: wkPct(m) }));
  }
  if (q.topic === 'odds') {
    const fin = q.pot + q.c;
    const v = { P: n(q.P), b: n(q.b || 0), x: n(q.x || 0), y: n(q.y || 0), pot: n(q.pot), c: n(q.c), fin: n(fin),
      potB: wkBb(q.pot), cB: wkBb(q.c), finB: wkBb(fin), v: wkPct(q.ans) };
    const pot = { split: 'wkS_potSplit', total: 'wkS_potTotal', raise: 'wkS_potRaise' }[q.form];
    return p(t(pot, v)) + line(t('wkS_need', v)) + p(t('wkS_ratio', { pot: n(q.pot), c: n(q.c), r: WikiCore.r1(q.pot / q.c) }))
      + p(t('wkS_ev', v));
  }
  const v = { P: n(q.P), b: n(q.b), v: wkPct(q.need), e: wkPct(q.e), fin: n(q.fin), ev: wkSigned(q.ev) };
  return line(t('wkS_callNeed', v)) + p(t(q.ans === 'call' ? 'wkS_callYes' : 'wkS_callNo', v)) + p(t('wkS_callEv', v));
}
function wkVerdictHtml(q, a) {
  let s;
  if (q.topic === 'call') s = t(a.ok ? 'wkRightAct' : 'wkWrongAct', { a: t(q.ans === 'call' ? 'wkCall' : 'wkFold') });
  else if (a.ok) s = a.i != null ? t('wkRight', { a: wkPct(q.ans) }) : t('wkRightTyped', { a: wkPct(q.ans), x: wkPct(a.x), tol: WikiCore.TOL });
  else s = t('wkWrong', { a: wkPct(q.ans), x: wkPct(a.x) });
  let h = `<p id="wk-verdict" class="verdict ${a.ok ? 'ok' : 'bad'}" tabindex="-1">${s}</p>`;
  if (a.trap) {
    const v = { pot: wkBb(q.pot || 0), x: wkBb(q.x || 0), y: wkBb(q.y || 0), c: wkBb(q.c || 0) };
    const w = q.choices[q.traps.indexOf(a.trap)];
    h += `<p class="wk-trap">${t('wkTrap', { w: wkPct(w), why: t(`wkT_${a.trap}`, v) })}</p>`;
  }
  return h;
}
function wkDrillHtml() {
  const k = WK.topic;
  const sc = wkScore(k);
  const score = sc.n ? t('wkScore', { ok: sc.ok, n: sc.n, p: `${Math.round((100 * sc.ok) / sc.n)}%`, s: sc.s, best: sc.best }) : t('wkScoreNone');
  let h = `<section class="card-box wk-drill"><div class="wk-dhead"><h3>${t('wkDrill')}</h3><span class="wk-score">${score}</span></div>`;
  const q = WK.q;
  if (!q) {
    return `${h}<p class="muted">${t(`wkDrillIntro_${k}`)}</p><div class="followup"><button class="btn primary" type="button" data-wact="next">${t('wkStart')}</button></div></section>`;
  }
  const a = WK.a;
  h += `<div id="wk-q" class="wk-q" tabindex="-1">${wkQuestionHtml(q)}</div>`;
  if (q.topic === 'call') {
    const btn = (act, cls, key) => {
      const mark = a ? (q.ans === act ? ' right' : a.act === act ? ' wrong' : '') : '';
      return `<button type="button" class="btn ${cls} wk-act${mark}" data-wact="act" data-a="${act}"${a ? ' disabled' : ''}>${t(act === 'call' ? 'wkCall' : 'wkFold')}<kbd>${key}</kbd></button>`;
    };
    h += `<div class="actions wk-acts">${btn('fold', 'fold', 'F')}${btn('call', 'passive', 'C')}</div>`;
  } else {
    h += `<div class="wk-choices" role="group" aria-label="${t('wkChoose')}">`;
    q.choices.forEach((v, i) => {
      const mark = a ? (i === q.right ? ' right' : a.i === i ? ' wrong' : '') : '';
      h += `<button type="button" class="btn wk-choice${mark}" data-wact="pick" data-i="${i}"${a ? ' disabled' : ''}>${wkPct(v)}<kbd>${i + 1}</kbd></button>`;
    });
    h += '</div>';
    if (!a) {
      h += `<form id="wk-form" class="wk-form" autocomplete="off"><label for="wk-in">${t('wkOrType')}</label>`
        + `<span class="wk-in"><input id="wk-in" type="text" inputmode="decimal" enterkeyhint="done" placeholder="0–100" value="${esc(WK.typed)}"`
        + `${WK.err ? ' aria-invalid="true" aria-describedby="wk-err"' : ''}><span aria-hidden="true">%</span></span>`
        + `<button class="btn" type="submit">${t('wkGo')}</button></form>`
        + (WK.err ? `<p id="wk-err" class="err" role="alert">${t(WK.err)}</p>` : '')
        + `<p class="note">${t('wkTypeNote', { tol: WikiCore.TOL })}</p>`;
    }
  }
  if (a) {
    h += wkVerdictHtml(q, a) + `<div class="wk-sol">${wkSolutionHtml(q)}</div>`
      + `<div class="followup"><button class="btn primary" type="button" data-wact="next">${t('wkNext')}<kbd>Enter</kbd></button></div>`;
  }
  return `${h}</section>`;
}
function wkSheetHtml() {
  if (WK.q && !WK.a) return `<section class="card-box wk-sheet-box"><p class="muted">${t('wkSheetHidden')}</p></section>`;
  const rows = WikiCore.sheet().map((r) => `<tr><td>${Math.round(100 * r.s)}%</td><td>${wkPct(100 * r.mdf)}</td><td>${wkPct(100 * r.alpha)}</td><td>${wkPct(100 * r.need)}</td></tr>`).join('');
  return `<section class="card-box wk-sheet-box"><details class="wk-sheet"${WK.sheet ? ' open' : ''}><summary>${t('wkSheet')}</summary>`
    + `<table class="stats wk-sheet-t"><thead><tr><th>${t('wkColBet')}</th><th>${t('wkColMdf')}</th><th>${t('wkColAlpha')}</th><th>${t('wkColNeed')}</th></tr></thead><tbody>${rows}</tbody></table>`
    + `<p class="note">${t('wkSheetNote')}</p></details></section>`;
}
function wkHtml() {
  const k = WK.topic;
  const tabs = WK_TOPICS.map((x) => `<button type="button" class="${x === k ? 'on' : ''}" data-wact="topic" data-k="${x}" aria-pressed="${x === k}">${t(`wk_${x}`)}</button>`).join('');
  return `<section class="card-box wk-top"><h2 tabindex="-1">${t('wkHead')}</h2><p class="muted">${t('wkIntro')}</p>`
    + `<div class="seg wk-topics" role="group" aria-label="${t('wkTopics')}">${tabs}</div></section>`
    + `<section class="card-box wk-learn-box"><h3 class="wk-title">${t(`wkTitle_${k}`)}</h3>`
    + `<details class="wk-learn"${WK.learn ? ' open' : ''}><summary>${t('wkLearn')}</summary><div class="wk-body">${t(`wkBody_${k}`)}</div></details></section>`
    + wkDrillHtml() + wkSheetHtml();
}

function wkBody() {
  document.body.classList.toggle('in-wiki', TOUR.view === 'wiki');
}
function wkRender(focus) {
  wkBody();
  if (TOUR.view !== 'wiki') return;
  $('wiki').innerHTML = wkHtml();
  const el = focus && $('wiki').querySelector(focus);
  if (el) { // (to the top of the window when out of sight: what follows it, the choices or the solution, below it)
    el.focus({ preventScroll: true });
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'start' });
  }
}
// Opening the view (tourney.js setView)
function wikiEnter() {
  wkRender();
}

/* ---------- answering ---------- */
function wkNext() {
  WK.q = WikiCore.gen[WK.topic](Math.random);
  WK.a = null; WK.err = ''; WK.typed = '';
  WK.learn = false; // (its worked examples could give the answer away)
  wkRender('#wk-q');
}
function wkAnswer(ans) {
  const q = WK.q;
  if (!q || WK.a) return;
  const a = { ...ans, trap: null };
  if (q.topic === 'call') a.ok = a.act === q.ans;
  else if (a.i != null) { a.ok = a.i === q.right; a.x = q.choices[a.i]; a.trap = a.ok ? null : q.traps[a.i]; }
  else { a.ok = WikiCore.near(a.x, q.ans); a.trap = a.ok ? null : WikiCore.trapFor(q, a.x); }
  WK.a = a; WK.err = ''; WK.typed = '';
  const sc = wkScore(q.topic);
  sc.n += 1;
  if (a.ok) { sc.ok += 1; sc.s += 1; sc.best = Math.max(sc.best, sc.s); } else sc.s = 0;
  save('wiki', WK.score);
  wkRender('#wk-verdict');
}
function wkClick(e) {
  const el = e.target.closest('[data-wact]');
  if (!el || TOUR.view !== 'wiki') return;
  const a = el.dataset.wact;
  if (a === 'topic') {
    const k = el.dataset.k;
    if (WK_TOPICS.includes(k) && k !== WK.topic) {
      WK.topic = k; save('wikiTopic', k);
      WK.q = null; WK.a = null; WK.err = ''; WK.typed = ''; WK.learn = true;
    }
    wkRender(`[data-wact="topic"][data-k="${k}"]`);
  } else if (a === 'next') wkNext();
  else if (a === 'pick') wkAnswer({ i: Number(el.dataset.i) });
  else if (a === 'act') wkAnswer({ act: el.dataset.a });
}
function wkSubmit(e) {
  if (e.target.id !== 'wk-form') return;
  e.preventDefault();
  const typed = $('wk-in').value;
  const x = WikiCore.parsePct(typed);
  if (x == null) { WK.err = 'wkBadNum'; WK.typed = typed; wkRender('#wk-in'); return; }
  wkAnswer({ x });
}
function wkKey(e) {
  if (TOUR.view !== 'wiki') return;
  const tgt = e.target;
  if ((tgt instanceof Element && tgt.matches('input, select, textarea')) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  // Enter or Space on a focused button, link or summary is that control's own
  if ((k === 'enter' || k === ' ') && tgt instanceof Element && tgt.closest('button, a, summary')) return;
  const q = WK.q;
  if (!q || WK.a) {
    if (k === 'n' || (WK.a && (k === 'enter' || k === ' '))) { e.preventDefault(); wkNext(); }
    return;
  }
  if (q.topic === 'call') {
    if (k === 'c' || k === 'f') { e.preventDefault(); wkAnswer({ act: k === 'c' ? 'call' : 'fold' }); }
  } else if (/^[1-4]$/.test(k)) { e.preventDefault(); wkAnswer({ i: Number(k) - 1 }); }
}

function wikiInit() {
  Object.assign(T.zh, WK_ZH);
  Object.assign(T.en, WK_EN);
  const topic = load('wikiTopic', 'mdf');
  WK.topic = WK_TOPICS.includes(topic) ? topic : 'mdf';
  const score = load('wiki', {});
  WK.score = score && typeof score === 'object' && !Array.isArray(score) ? score : {};
  document.addEventListener('click', wkClick);
  document.addEventListener('submit', wkSubmit);
  document.addEventListener('keydown', wkKey);
  // which of the explanation and the cheat sheet are open, for the next drawing (a toggle event does not bubble)
  $('wiki').addEventListener('toggle', (e) => {
    if (e.target.matches('.wk-learn')) WK.learn = e.target.open;
    else if (e.target.matches('.wk-sheet')) WK.sheet = e.target.open;
  }, true);
  $('lang').addEventListener('click', () => { if (TOUR.view === 'wiki') wkRender(); }); // app.js switches the language first
  if (location.hash === '#wiki') TOUR.view = 'wiki';
  tourneyTabs(); // (its name is defined here, after tourney.js drew the tabs)
  tourneyBody();
  wkBody();
  $('wiki').hidden = TOUR.view !== 'wiki';
  if (TOUR.view === 'wiki') {
    $('tourney').hidden = true; $('preport').hidden = true; $('myhands').hidden = true;
    wikiEnter();
  }
}
if (typeof document !== 'undefined') wikiInit();
