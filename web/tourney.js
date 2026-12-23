/* Challenge mode (挑战赛): play a fixed number of hands blind in Pluribus's seat against the pros of the
   recorded games, then read a report of your play. The engine (web/engine.js, global PokerEngine) deals,
   plays the other seats and computes the report; this file draws the lobby, the table and the report.
   It runs after web/app.js and uses its helpers (t, esc, bb, cardsHtml, renderHand, presets, ...).

   Saved in localStorage: `tourney` (the challenge in progress, a plain object from the engine) and
   `tourneyHistory` (finished challenges, newest first, so their reports can be opened again). */

Object.assign(T.zh, {
  tabTrain: '练习', tabTourney: '挑战赛', tYouName: '你',
  tNoEngine: '挑战赛的引擎还没装好，过一阵再来。',
  tLoading: '正在载入牌局…',
  tLoadError: '载入挑战赛的数据失败了，刷新页面再试一次。',
  tHead: '挑战赛',
  tIntro: '坐在 Pluribus 的座位上，和当年跟它对局的职业玩家打一场。你的筹码一手接一手累计，输光时可以重新买入接着打，也可以就此结束，记为出局（DQ）；'
    + '对手每手都是 100bb，盲注 0.5/1，不涨盲。打的时候不提示 Pluribus 或 GTO 会怎么打，每一手都打到底；打完一场给你一份风格报告。',
  tIntro2: '你的打法和 Pluribus 一样时，对手照当年的真实牌谱出牌；你换了打法，对手改由一个按职业玩家的决定训练出的模型来打。',
  tLength: '手数', tHands: '{n} 手', tNumber: '场次', tNumberOpt: '第 {k} 场', tPlayedMark: ' ✓',
  tStart: '开始第 {k} 场',
  tResumeHead: '有一场还没打完',
  tResumeTxt: '第 {k} 场，共 {len} 手，已经打了 {i} 手，现在筹码 {stack}（{sum}）{rb}。',
  tResume: '继续打', tAbandon: '放弃这场', tAbandonAsk: '再点一次确认放弃',
  tReplaceAsk: '开始新的一场会放弃没打完的第 {k} 场。再点一次确认。',
  tHistory: '打过的场次', tHistEmpty: '还没有打完的场次。',
  tHistCols: ['日期', '手数', '场次', '盈亏', '和 Pluribus 比', ''],
  tStack: '起始筹码', tStackOpt: '{n}bb',
  tBustRate: '起始 {s}、每场 {len} 手：如果把 Pluribus 当年在这些牌上的输赢一手手累计，{p} 的场次会输光。出局有很大一部分是运气。',
  tBustRateNone: '起始 {s}、每场 {len} 手：把 Pluribus 当年的输赢一手手累计，没有一场会输光。',
  tDQ: 'DQ', tRebuyTag: '买入 ×{n}', tRebuysBar: ' · 已重新买入 {n} 次',
  tView: '看报告',
  tBar: '第 {k} 场 · 第 {i} / {n} 手 · 筹码 {stack}（{sum}）{rb}',
  tHandMeta: '第 {i} / {n} 手 · 6 人桌 · 你的筹码 {stack} · 对手各 100bb',
  tLobby: '← 大厅',
  tTurn: '轮到你：{pos}',
  tMin: '最小',
  tErrMin: '至少要到 {x}', tErrMax: '最多 {x}', tErrIllegal: '现在不能这样打',
  tResult: '这一手 {x}', tResultEV: '按全下时的胜率算 {x}',
  tReason: { showdown: '打到摊牌', uncontested: '其他人都弃牌了', herofold: '你弃牌了' },
  tNext: '下一手 →', tFinish: '看报告 →',
  tBroke: '筹码输光了（第 {i} 手）。可以重新买入 {s} 接着打，也可以就此结束，记为出局（DQ）。',
  tBrokeLast: '筹码输光了，正好是最后一手。',
  tRebuy: '重新买入 {s}，接着打 →', tQuit: '结束，记为 DQ',
  tKeys: '快捷键：F 弃牌，C 过牌或跟注，1–9 选尺寸，Enter 下一手。',
  rHead: '第 {k} 场报告 · {n} 手',
  rSummary: '共 {d} 个决定；有 {off} 手你换了打法、离开了牌谱，之后对手由职业玩家模型来打。',
  rStackLine: '筹码：起始 {a}，结束 {b}。',
  rRebuys: '重新买入 {n} 次（第 {list} 手输光后），一共投入 {inv}，结束时筹码 {end}，合计 {net}。',
  rBust: '第 {at} 手筹码输光后没有再买入，提前出局（DQ）：这场只打了 {n} / {len} 手，不算完赛。下面的分数和风格只按打过的 {n} 手算。',
  rBustPlu: '对照：把 Pluribus 当年在这些牌上的输赢一手手累计，它{x}。',
  rBustPluAt: '在第 {k} 手也会输光', rBustPluOk: '能打完全部 {len} 手',
  rChips: '筹码盈亏', rDup: '同一副牌，和 Pluribus 比', rBase: '和职业玩家模型比', rGtoScore: '按 GTO 少赢的 EV',
  rChipsSub: 'Pluribus 当年拿这些牌：{x}',
  rDupSub: '你 {a}，Pluribus {b}（按全下时的胜率校正，{n} 手）',
  rBaseSub: '职业玩家模型坐你的位置：{b}（{n} 手）',
  rGtoSub: '{n} 个还在牌谱上的单挑翻后决定，平均每个 {p}。Pluribus 在同样的决定上少赢 {b}，你比它多少赢 {x}。',
  rGtoSubLess: '{n} 个还在牌谱上的单挑翻后决定，平均每个 {p}。Pluribus 在同样的决定上少赢 {b}，你比它还少丢 {x}。',
  rGtoNone: '这场没有能用 GTO 衡量的决定（要单挑翻后、而且还在牌谱上）。',
  rSe: '误差约 ±{x}',
  rLuck: '运气占多少：只看筹码，{n} 手的正常波动大约是 ±{x}。同一副牌对比和全下校正能去掉一部分运气，但样本还是很小；'
    + '“按 GTO 少赢的 EV”最不受运气影响，下面的打法风格和漏洞也比筹码分数更说明问题。',
  rStyle: '打法风格',
  styleLabels: { 'tight-passive': '紧而被动', 'tight-balanced': '偏紧', 'tight-aggressive': '紧凶（TAG）',
    'balanced-passive': '偏被动', 'balanced-balanced': '没有明显偏离', 'balanced-aggressive': '偏激进',
    'loose-passive': '松而被动（跟注站倾向）', 'loose-balanced': '偏松', 'loose-aggressive': '松凶（LAG）' },
  looseNames: { tight: '偏紧', balanced: '和参照没有明显差别（也可能是证据还不够）', loose: '偏松' },
  aggNames: { passive: '偏被动', balanced: '和参照没有明显差别（也可能是证据还不够）', aggressive: '偏激进' },
  rLooseLine: '松紧：{x}（入池率差 {d}，z = {z}）', rAggLine: '激进：{x}（差 {d}，z = {z}）',
  rZNote: 'z 表示有多确定：绝对值到 2 才算有把握，越大越确定。样本小的时候“没有明显偏离”常常只是证据不够。',
  rMeasCols: ['衡量', '你', '参照', '样本', 'z'],
  measNames: { 'loose.pluribus': '入池率 · 和 Pluribus 同样的牌', 'loose.pros': '入池率 · 和职业玩家群体比',
    'aggressive.gto': '翻后激进 · 和 GTO 比', 'aggressive.pros': '翻后激进 · 和职业玩家群体比',
    'aggressive.preflopPluribus': '翻前加注 · 和 Pluribus 比', 'aggressive.preflopPros': '翻前加注 · 和职业玩家群体比' },
  rVsPluribus: '和 Pluribus 一样的选择占 {m}（{n} 个还在牌谱上的决定）。翻前，Pluribus 拿同样的牌做你这个选择的平均概率是 {pp}（{pn} 个决定）；翻后，你的选择在 GTO 混合策略里的平均频率是 {gp}（{gn} 个决定）。',
  rVsPros: '和职业玩家群体比：翻前他们做你这个选择的平均概率是 {pp}（{pn} 个决定），翻后是 {qp}（{qn} 个决定）。',
  rResembles: { pluribus: '整体上，你的打法更像 Pluribus。', pros: '整体上，你的打法更像人类职业玩家群体。' },
  rStats: '数据统计', rStatsCols: ['指标', '你', 'Pluribus', '职业玩家', '你的样本'],
  statNames: { vpip: '入池率 VPIP', pfr: '翻前加注 PFR', rfi: '率先入池加注 RFI', '3bet': '3-bet', fold3bet: '面对 3-bet 弃牌',
    cbet: '持续下注 c-bet', barrel: '转牌继续开火', donk: '翻牌 donk', foldcbet: '面对 c-bet 弃牌',
    foldFlop: '面对翻牌下注弃牌', foldTurn: '面对转牌下注弃牌', foldRiver: '面对河牌下注弃牌', xr: '翻牌过牌加注',
    wtsd: '看到摊牌 WTSD', wsd: '摊牌赢的比例 W$SD', af: '翻后激进比例 AFq' },
  rFreq: '同类场景的频率对比', rFreqCols: ['场景', '你', 'Pluribus', 'GTO', '职业玩家'],
  rFreqNote: '每格是加注 / 跟注或过牌 / 弃牌的比例，括号里是能比较的决定数。翻前的 Pluribus 是它对你这手牌的频率；翻后是它在牌谱里那一次的动作。'
    + '标红的格子和你差得最明显（|z| ≥ 2）。',
  rLeaks: '漏洞', rPractise: '练这类题', rLeaksNone: '没有找到明显的漏洞。',
  rLeakEv: '按 GTO 少赢 {x}，比 Pluribus 在同样的决定上多少赢 {e}（{n} 个有 GTO 解的决定）',
  rLeakFreq: '你 {act} {a} / {ref} {b}（z = {z}）',
  rRefNames: { pluribus: 'Pluribus', gto: 'GTO', pros: '职业玩家群体' },
  rVsProsTag: '和职业玩家群体比',
  dirNames: { 'fold-too-much': '弃牌太多', 'fold-too-little': '弃牌太少', 'call-too-much': '跟注或过牌太多',
    'call-too-little': '跟注或过牌太少', 'too-aggressive': '下注加注太多', 'too-passive': '下注加注太少' },
  actNames: { r: '下注加注', c: '跟注或过牌', f: '弃牌' },
  rLeaksNote: '前面带 EV 的几条，是按 GTO 实际少赢的筹码排的，只算还在牌谱上的单挑翻后决定，并减去了 Pluribus 在同样决定上的损失。'
    + '后面的几条是频率偏离：z 越大越确定，但不一定亏钱。“和职业玩家群体比”的那几条只说明你和人类职业玩家的平均打法不同，不代表应该照着改。',
  rReview: '逐手回顾', rReviewSum: '第 {i} 手：你 {a}，Pluribus {b}', rLeft: '你在这里换了打法，之后对手由模型来打',
  rYou: '你', rGto: 'GTO', rEvLoss: '少赢 {x}', rNoDecisions: '这一手你没有做决定。',
  rBack: '← 回大厅', rAgain: '再打一场',
  rPartial: '详细的风格报告（数据统计、频率对比、漏洞）还在做；现在先显示分数和每手的结果。',
  aF: '弃牌', aX: '过牌', aC: '跟注', aB: '下注 {x}', aR: '加注到 {x}',
});
Object.assign(T.en, {
  tabTrain: 'Practice', tabTourney: 'Challenge', tYouName: 'You',
  tNoEngine: 'The challenge engine is not installed yet. Check back later.',
  tLoading: 'Loading the hands…',
  tLoadError: 'Could not load the challenge data. Reload the page and try again.',
  tHead: 'Challenge',
  tIntro: "Sit in Pluribus's seat and play a session against the pros it faced. Your chips carry over from hand to hand; if they "
    + 'run out you can buy in again and play on, or stop, which counts as a disqualification (DQ). The opponents start every hand at 100bb, blinds 0.5/1, no levels. '
    + 'Nothing tells you what Pluribus or GTO would do while you play, every hand is played to the end, '
    + 'and the session ends with a report on your style.',
  tIntro2: 'While you play like Pluribus, the opponents follow the real hand record; once you play differently, a model trained on the pros\' own decisions plays them.',
  tLength: 'Hands', tHands: '{n} hands', tNumber: 'Session', tNumberOpt: 'No. {k}', tPlayedMark: ' ✓',
  tStart: 'Start session {k}',
  tResumeHead: 'A session is not finished',
  tResumeTxt: 'Session {k}, {len} hands, {i} played, {stack} in chips ({sum}){rb}.',
  tResume: 'Resume', tAbandon: 'Abandon it', tAbandonAsk: 'Click again to abandon',
  tReplaceAsk: 'Starting a new session abandons unfinished session {k}. Click again to confirm.',
  tHistory: 'Finished sessions', tHistEmpty: 'No finished sessions yet.',
  tHistCols: ['Date', 'Hands', 'Session', 'Result', 'vs. Pluribus', ''],
  tStack: 'Starting chips', tStackOpt: '{n}bb',
  tBustRate: "Starting with {s}, {len} hands a session: with Pluribus's own results on these cards carried over hand to hand, {p} of the sessions would run out of chips. Busting out is largely luck.",
  tBustRateNone: "Starting with {s}, {len} hands a session: with Pluribus's own results on these cards carried over hand to hand, no session would run out of chips.",
  tDQ: 'DQ', tRebuyTag: 'buy-ins ×{n}', tRebuysBar: ' · {n} rebuys',
  tView: 'Report',
  tBar: 'Session {k} · hand {i} / {n} · {stack} in chips ({sum}){rb}',
  tHandMeta: 'Hand {i} / {n} · 6-max · your chips {stack} · opponents 100bb each',
  tLobby: '← Lobby',
  tTurn: 'Your turn: {pos}',
  tMin: 'min',
  tErrMin: 'At least {x}', tErrMax: 'At most {x}', tErrIllegal: 'Not allowed here',
  tResult: 'This hand {x}', tResultEV: 'All-in adjusted {x}',
  tReason: { showdown: 'went to showdown', uncontested: 'everyone else folded', herofold: 'you folded' },
  tNext: 'Next hand →', tFinish: 'See the report →',
  tBroke: 'Out of chips (hand {i}). Buy in again for {s} and play on, or stop here, which counts as a disqualification (DQ).',
  tBrokeLast: 'Out of chips, on the last hand.',
  tRebuy: 'Buy in again for {s} and play on →', tQuit: 'Stop (DQ)',
  tKeys: 'Keys: F fold, C check or call, 1–9 sizes, Enter next hand.',
  rHead: 'Session {k} report · {n} hands',
  rSummary: '{d} decisions; in {off} hands you played differently from the record, and from then on the pros model played the others.',
  rStackLine: 'Chips: {a} at the start, {b} at the end.',
  rRebuys: 'Bought in again {n} times (after running out at hands {list}): {inv} in all, {end} at the end, {net} overall.',
  rBust: 'Out of chips at hand {at} with no rebuy: disqualified after {n} of {len} hands, so the session does not count as finished. The scores and style below cover the {n} hands played.',
  rBustPlu: "For comparison: with Pluribus's own results on these cards carried over hand to hand, it {x}.",
  rBustPluAt: 'would also run out at hand {k}', rBustPluOk: 'would last all {len} hands',
  rChips: 'Chips won', rDup: 'Same cards as Pluribus', rBase: 'Against the pros model', rGtoScore: 'EV given up by GTO',
  rChipsSub: 'Pluribus with these cards: {x}',
  rDupSub: 'You {a}, Pluribus {b} (all-in adjusted, {n} hands)',
  rBaseSub: 'The pros model in your seat: {b} ({n} hands)',
  rGtoSub: '{n} heads-up postflop decisions still on the record, {p} each on average. Pluribus gave up {b} on the same decisions; you gave up {x} more.',
  rGtoSubLess: '{n} heads-up postflop decisions still on the record, {p} each on average. Pluribus gave up {b} on the same decisions; you gave up {x} less.',
  rGtoNone: 'No decision this session could be measured by GTO (it takes heads-up postflop play still on the record).',
  rSe: '±{x} error',
  rLuck: 'How much is luck: on chips alone, {n} hands swing by about ±{x}. Same-card comparison and all-in adjustment remove some of it, '
    + 'but the sample is still small; "EV given up by GTO" is the least affected by luck, and the style and leaks below say more than the chip scores.',
  rStyle: 'Style',
  styleLabels: { 'tight-passive': 'tight and passive', 'tight-balanced': 'on the tight side', 'tight-aggressive': 'tight-aggressive (TAG)',
    'balanced-passive': 'on the passive side', 'balanced-balanced': 'no clear difference', 'balanced-aggressive': 'on the aggressive side',
    'loose-passive': 'loose and passive (calling station)', 'loose-balanced': 'on the loose side', 'loose-aggressive': 'loose-aggressive (LAG)' },
  looseNames: { tight: 'tighter', balanced: 'no clear difference (or not enough evidence yet)', loose: 'looser' },
  aggNames: { passive: 'more passive', balanced: 'no clear difference (or not enough evidence yet)', aggressive: 'more aggressive' },
  rLooseLine: 'Looseness: {x} (VPIP gap {d}, z = {z})', rAggLine: 'Aggression: {x} (gap {d}, z = {z})',
  rZNote: 'z says how sure this is: from 2 up it is fairly sure, and more is surer. With a small sample, "no clear difference" often just means not enough evidence.',
  rMeasCols: ['Measure', 'You', 'Reference', 'Sample', 'z'],
  measNames: { 'loose.pluribus': 'VPIP · Pluribus with the same cards', 'loose.pros': 'VPIP · the pros as a group',
    'aggressive.gto': 'Postflop aggression · GTO', 'aggressive.pros': 'Postflop aggression · the pros as a group',
    'aggressive.preflopPluribus': 'Preflop raising · Pluribus', 'aggressive.preflopPros': 'Preflop raising · the pros as a group' },
  rVsPluribus: 'You made the same choice as Pluribus {m} of the time ({n} decisions still on the record). Preflop, the average chance that Pluribus would make your choice with the same hand is {pp} ({pn} decisions); postflop, your choice averages {gp} in the GTO mix ({gn} decisions).',
  rVsPros: 'Against the pros as a group: preflop they make your choice {pp} of the time on average ({pn} decisions), postflop {qp} ({qn} decisions).',
  rResembles: { pluribus: 'Overall, you play more like Pluribus.', pros: 'Overall, you play more like the human pros as a group.' },
  rStats: 'Stats', rStatsCols: ['Stat', 'You', 'Pluribus', 'Pros', 'Your sample'],
  statNames: { vpip: 'VPIP', pfr: 'PFR', rfi: 'Raise first in', '3bet': '3-bet', fold3bet: 'Fold to 3-bet', cbet: 'C-bet',
    barrel: 'Turn barrel', donk: 'Flop donk bet', foldcbet: 'Fold to c-bet', foldFlop: 'Fold to a flop bet', foldTurn: 'Fold to a turn bet',
    foldRiver: 'Fold to a river bet', xr: 'Flop check-raise', wtsd: 'Went to showdown', wsd: 'Won at showdown', af: 'Postflop aggression (AFq)' },
  rFreq: 'Frequencies by kind of spot', rFreqCols: ['Spot', 'You', 'Pluribus', 'GTO', 'Pros'],
  rFreqNote: 'Each cell is raise / call or check / fold, with the number of comparable decisions in brackets. Preflop, Pluribus means its frequency for your hand; '
    + 'postflop, its one recorded action. Red cells differ from yours the most (|z| ≥ 2).',
  rLeaks: 'Leaks', rPractise: 'Practise these', rLeaksNone: 'No clear leaks found.',
  rLeakEv: '{x} given up by GTO, {e} more than Pluribus on the same decisions ({n} solved decisions)',
  rLeakFreq: 'you {act} {a} / {ref} {b} (z = {z})',
  rRefNames: { pluribus: 'Pluribus', gto: 'GTO', pros: 'the pros as a group' },
  rVsProsTag: 'vs. the pros as a group',
  dirNames: { 'fold-too-much': 'folding too much', 'fold-too-little': 'folding too little', 'call-too-much': 'calling or checking too much',
    'call-too-little': 'calling or checking too little', 'too-aggressive': 'betting and raising too much', 'too-passive': 'betting and raising too little' },
  actNames: { r: 'bet or raise', c: 'call or check', f: 'fold' },
  rLeaksNote: 'The leaks with an EV are ranked by the chips GTO says you gave up, counting heads-up postflop decisions still on the record, minus what Pluribus gave up on the same decisions. '
    + 'The others are frequency gaps: a bigger z is surer, but a gap does not always cost chips. A gap "vs. the pros as a group" only says you play unlike the average human pro, not that you should copy them.',
  rReview: 'Hand by hand', rReviewSum: 'Hand {i}: you {a}, Pluribus {b}', rLeft: 'you played differently here; the model played the others from then on',
  rYou: 'you', rGto: 'GTO', rEvLoss: '{x} lost', rNoDecisions: 'You made no decision in this hand.',
  rBack: '← Lobby', rAgain: 'Play another',
  rPartial: 'The full style report (stats, frequencies, leaks) is still being built; for now, the scores and each hand\'s result.',
  aF: 'fold', aX: 'check', aC: 'call', aB: 'bet {x}', aR: 'raise to {x}',
});

const TOUR = {
  view: load('view', 'train'), // 'train' or 'tourney'
  state: 'lobby', // 'lobby' | 'play' | 'report'
  lib: null,
  loading: false,
  err: '', // a message key
  T: load('tourney', null), // the challenge in progress
  run: null, // PokerEngine.playHand() for the current hand
  v: null, // run.view()
  length: load('tourneyLength', 100),
  stack: load('tourneyStack', 100), // your chips at the start of a challenge
  number: null,
  armed: '', // which two-click confirmation is armed: 'abandon' | 'replace'
  report: null, // { T, data } on the report screen
  actErr: null, // a message key and its values (kept as a key, so that it follows a language switch)
  customVal: '', // the custom size typed before an error, written back into the box
};
const tHistory = () => load('tourneyHistory', []);
const sgn = signedBb; // app.js: +2.5bb / −2.5bb
const pct = (x) => (x == null ? '–' : `${Math.round(100 * x)}%`);

/* ---------- loading ---------- */
async function tourneyLib() {
  if (TOUR.lib) return true;
  if (typeof PokerEngine === 'undefined') { TOUR.err = 'tNoEngine'; return false; }
  if (TOUR.loading) return false;
  TOUR.loading = true; TOUR.err = ''; tourneyRender();
  try {
    const index = S.index.length ? S.index : await fetchJson('web/data/index.json', { cache: 'no-cache' });
    const e = index.find((x) => x.key === 'pluribus');
    if (!e || !e.sim) { TOUR.err = 'tNoEngine'; return false; }
    const main = S.data.pluribus || await fetchJson(`web/${e.file}${e.v ? `?v=${e.v}` : ''}`);
    const sim = await fetchJson(`web/${e.sim}${e.simv ? `?v=${e.simv}` : ''}`);
    TOUR.lib = PokerEngine.library(main, sim);
    return true;
  } catch (err) {
    console.error(err);
    TOUR.err = 'tLoadError';
    return false;
  } finally {
    TOUR.loading = false;
  }
}

/* ---------- flow ---------- */
function saveTourney() { save('tourney', TOUR.T); }
const handsOf = (T) => T.hands || T.done || []; // one summary per finished hand (engine: T.hands)
function tourneySum(T) { return handsOf(T).reduce((s, d) => s + (d.net || 0), 0); }
// Your chips now (a challenge saved before chips carried over: 100bb every hand, so none).
const tourneyStack = (T) => (T && T.stack != null ? T.stack : null);
const stackText = (T) => (tourneyStack(T) == null ? '–' : bb(tourneyStack(T)));
// The report, from the engine; until PokerEngine.report exists, the scores from the hand summaries alone.
function tourneyReport(lib, T) {
  if (typeof PokerEngine.report === 'function') return PokerEngine.report(lib, T);
  const hs = handsOf(T);
  const sum = (f) => Math.round(100 * hs.reduce((s, d) => s + (f(d) || 0), 0)) / 100;
  const you = sum((d) => d.netEV ?? d.net);
  const plu = sum((d) => d.botEV ?? d.bot);
  const pros = sum((d) => d.base);
  return {
    partial: true, hands: hs.length,
    scores: { chips: { you: sum((d) => d.net), pluribus: sum((d) => d.bot) },
      duplicate: { you, pluribus: plu, diff: Math.round(100 * (you - plu)) / 100, n: hs.length },
      baseline: { pros, diff: Math.round(100 * (you - pros)) / 100, n: hs.length } },
    luck: lib.sdHand ? { chipsSe: Math.round(100 * lib.sdHand * Math.sqrt(hs.length)) / 100 } : null,
    review: hs.map((d, k) => ({ i: d.i ?? k, id: d.id, net: d.net, pluribusNet: d.bot })), // i counts from 0, as in the engine
  };
}
function playedNumbers(length) { return new Set(tHistory().filter((x) => x.length === length).map((x) => x.number)); }

function startHand() {
  if (PokerEngine.needsRebuy && PokerEngine.needsRebuy(TOUR.T)) { // out of chips: wait for rebuy or stop
    TOUR.run = null; TOUR.v = null; TOUR.state = 'broke';
    return;
  }
  TOUR.run = PokerEngine.playHand(TOUR.lib, TOUR.T);
  TOUR.v = TOUR.run.view();
  TOUR.actErr = null; TOUR.customVal = '';
  TOUR.state = 'play';
}
function tourneyStart() {
  if (TOUR.T && TOUR.armed !== 'replace') { TOUR.armed = 'replace'; tourneyRender(); return; }
  TOUR.armed = '';
  TOUR.T = PokerEngine.newTourney(TOUR.lib, { length: TOUR.length, number: TOUR.number, stack: TOUR.stack });
  saveTourney();
  startHand();
  tourneyRender();
}
function tourneyResume() { TOUR.armed = ''; startHand(); tourneyRender(); }
function tourneyAbandon() {
  if (TOUR.armed !== 'abandon') { TOUR.armed = 'abandon'; tourneyRender(); return; }
  TOUR.armed = ''; TOUR.T = null; TOUR.run = null; TOUR.v = null; saveTourney(); tourneyRender();
}
function tourneyAct(kind, to, typed = '') {
  const r = TOUR.run.act(to == null ? { kind } : { kind, to });
  if (!r.ok) {
    const L = TOUR.v.legal || {};
    TOUR.actErr = r.err === 'min' ? ['tErrMin', { x: bb(L.minTo) }] : r.err === 'max' ? ['tErrMax', { x: bb(L.maxTo) }] : ['tErrIllegal'];
    TOUR.customVal = typed;
  } else {
    TOUR.actErr = null; TOUR.customVal = '';
    saveTourney(); // T.cur holds your actions: a reload replays the hand to here
    TOUR.v = TOUR.run.view();
  }
  tourneyRender();
  if (!r.ok && typed && $('t-custom-bb')) $('t-custom-bb').focus({ preventScroll: true });
}
function tourneyNext() {
  PokerEngine.finishHand(TOUR.T, TOUR.run);
  tourneyAfterHand();
}
// Out of chips: 'rebuy' (start again with the starting chips) or 'quit' (the challenge ends, DQ).
function tourneyChoose(choice) {
  const T = TOUR.T;
  if (!T) return;
  if (!PokerEngine.needsRebuy(T) && TOUR.run && TOUR.run.done) PokerEngine.finishHand(T, TOUR.run);
  if (PokerEngine.needsRebuy(T)) {
    if (choice === 'rebuy') PokerEngine.rebuy(T); else PokerEngine.disqualify(T);
  }
  tourneyAfterHand();
}
function tourneyAfterHand() {
  if (PokerEngine.isOver(TOUR.T)) {
    const T = TOUR.T;
    const data = tourneyReport(TOUR.lib, T);
    const dup = data && data.scores && data.scores.duplicate;
    const hist = tHistory();
    hist.unshift({ at: Date.now(), length: T.length, number: T.number, chips: tourneySum(T), dup: dup ? dup.diff : null,
      busted: !!T.busted, played: handsOf(T).length, rebuys: (T.rebuys || []).length, T });
    save('tourneyHistory', hist.slice(0, 50));
    TOUR.T = null; TOUR.run = null; TOUR.v = null; saveTourney();
    TOUR.report = { T, data };
    TOUR.state = 'report';
    window.scrollTo(0, 0);
  } else {
    saveTourney();
    startHand();
  }
  tourneyRender();
  if (TOUR.state !== 'report') scrollToPlay($('tourney')); // the next hand from its top, if scrolled past it
}
const rebuyText = (T) => ((T && T.rebuys && T.rebuys.length) ? t('tRebuysBar', { n: T.rebuys.length }) : '');
// Out of chips between hands (e.g. after a reload): the same choice as on the hand's result.
function brokeHtml() {
  const T = TOUR.T;
  return `<section class="card-box panel t-broke"><div class="verdict bad">${t('tBroke', { i: T.brokeAt, s: bb(T.stack0) })}</div>`
    + `<div class="followup"><button class="btn primary" data-tact="rebuy">${t('tRebuy', { s: bb(T.stack0) })}</button>`
    + `<button class="btn" data-tact="quit">${t('tQuit')}</button></div></section>`;
}
function tourneyOpenReport(i) {
  const item = tHistory()[i];
  if (!item) return;
  TOUR.report = { T: item.T, data: tourneyReport(TOUR.lib, item.T) };
  TOUR.state = 'report';
  tourneyRender();
  window.scrollTo(0, 0);
}
// "Practise these": the practice view, single spots of that category
function tourneyPractise(cat) {
  S.leak = cat; S.format = 'spot'; S.street = 'all'; S.strength = 'all'; S.mode = 'random';
  if (S.bot !== 'pluribus') { S.bot = 'pluribus'; }
  setView('train');
  window.scrollTo(0, 0); // from the bottom of the report to the top, where the 只练 chip says what is practised
  loadBot().catch(fail);
}

/* ---------- drawing ---------- */
function setView(v) {
  TOUR.view = v; save('view', v);
  document.body.classList.toggle('in-tourney', v === 'tourney');
  $('tourney').hidden = v !== 'tourney';
  if (location.hash !== (v === 'tourney' ? '#tourney' : '') && history.replaceState) {
    history.replaceState(null, '', v === 'tourney' ? '#tourney' : location.pathname + location.search);
  }
  if (v === 'tourney') tourneyEnter(); else render();
  tourneyTabs();
  tourneyLive();
}
function tourneyTabs() {
  $('tab-train').textContent = t('tabTrain');
  $('tab-tourney').textContent = t('tabTourney');
  $('tab-train').classList.toggle('on', TOUR.view === 'train');
  $('tab-tourney').classList.toggle('on', TOUR.view === 'tourney');
}
async function tourneyEnter() {
  tourneyRender();
  await tourneyLib();
  tourneyRender();
}

function tourneyRender() {
  tourneyTabs();
  // the lobby and the report are pages of text: the footer below them takes their width (style.css)
  document.body.classList.toggle('t-page', TOUR.view === 'tourney' && !(TOUR.state === 'play' && TOUR.v));
  if (TOUR.view !== 'tourney') return;
  const box = $('tourney');
  // keyboard focus in the hand's panel, which is drawn anew: it goes back to the new panel's heading or verdict
  const had = !!$('t-panel') && $('t-panel').contains(document.activeElement);
  if (TOUR.err) { box.innerHTML = `<section class="card-box"><p class="empty-state">${t(TOUR.err)}</p></section>`; return; }
  if (!TOUR.lib) { box.innerHTML = `<section class="card-box"><p class="muted">${t('tLoading')}</p></section>`; return; }
  if (TOUR.state === 'play' && TOUR.v) box.innerHTML = playHtml();
  else if (TOUR.state === 'broke' && TOUR.T) box.innerHTML = brokeHtml();
  else if (TOUR.state === 'report' && TOUR.report) box.innerHTML = reportHtml(TOUR.report.T, TOUR.report.data);
  else { TOUR.state = 'lobby'; box.innerHTML = lobbyHtml(); }
  const to = had && $('t-panel') && $('t-panel').querySelector('h2, .verdict');
  if (to) to.focus({ preventScroll: true });
  tourneyLive();
}
/* For screen readers: the table in words (renderTable's sentence) is said by #t-live (index.html), which stays in
   the page, and after it a move that cannot be made. #t-hand is drawn anew with every move, and a live region
   that is drawn anew is not heard. */
function tourneyLive() {
  const play = TOUR.view === 'tourney' && TOUR.state === 'play';
  const sentence = play ? takeSentence($('t-hand')) : '';
  liveSay($('t-live'), sentence ?? $('t-live').children[0]?.textContent ?? '', play && TOUR.actErr ? t(...TOUR.actErr) : '');
}

function lobbyHtml() {
  const lib = TOUR.lib;
  const count = PokerEngine.tourneyCount(lib, TOUR.length);
  const played = playedNumbers(TOUR.length);
  if (TOUR.number == null || TOUR.number > count) {
    TOUR.number = 1;
    for (let k = 1; k <= count; k++) if (!played.has(k)) { TOUR.number = k; break; }
  }
  let html = `<section class="card-box t-lobby"><h2>${t('tHead')}</h2><p>${t('tIntro')}</p><p class="note">${t('tIntro2')}</p>`;
  if (TOUR.T) {
    const T = TOUR.T;
    html += `<div class="t-resume"><h3>${t('tResumeHead')}</h3>`
      + `<p>${t('tResumeTxt', { k: T.number, len: T.length, i: T.i, stack: stackText(T), sum: sgn(tourneySum(T)), rb: rebuyText(T) })}</p>`
      + `<div class="actions"><button class="btn primary" data-tact="resume">${t('tResume')}</button>`
      + `<button class="btn" data-tact="abandon">${t(TOUR.armed === 'abandon' ? 'tAbandonAsk' : 'tAbandon')}</button></div></div>`;
  }
  html += `<div class="t-setup"><div class="t-field"><span class="t-label">${t('tLength')}</span><span class="seg">`;
  for (const n of [50, 100, 200]) {
    html += `<button class="${n === TOUR.length ? 'on' : ''}" data-tact="length" data-n="${n}">${t('tHands', { n })}</button>`;
  }
  html += `</span></div><div class="t-field"><span class="t-label">${t('tStack')}</span><span class="seg">`;
  for (const n of [100, 200, 300]) {
    html += `<button class="${n === TOUR.stack ? 'on' : ''}" data-tact="stack" data-n="${n}">${t('tStackOpt', { n })}</button>`;
  }
  html += `</span></div><label class="t-field"><span class="t-label">${t('tNumber')}</span><select id="t-number">`;
  for (let k = 1; k <= count; k++) {
    html += `<option value="${k}"${k === TOUR.number ? ' selected' : ''}>${t('tNumberOpt', { k })}${played.has(k) ? t('tPlayedMark') : ''}</option>`;
  }
  html += `</select></label><button class="btn primary" data-tact="start">${t('tStart', { k: TOUR.number })}</button></div>`;
  const rate = PokerEngine.bustRate ? PokerEngine.bustRate(lib, TOUR.length, TOUR.stack) : null;
  if (rate != null) {
    html += `<p class="note">${t(rate > 0 ? 'tBustRate' : 'tBustRateNone', { s: bb(TOUR.stack), len: TOUR.length, p: pct(rate) })}</p>`;
  }
  if (TOUR.armed === 'replace' && TOUR.T) html += `<p class="err">${t('tReplaceAsk', { k: TOUR.T.number })}</p>`;
  const hist = tHistory();
  html += `<h3>${t('tHistory')}</h3>`;
  if (!hist.length) html += `<p class="muted">${t('tHistEmpty')}</p>`;
  else {
    const c = t('tHistCols');
    html += `<table class="stats t-hist"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>`;
    hist.forEach((x, i) => {
      const d = new Date(x.at);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const len = (x.busted ? `${x.played}/${x.length} <span class="tag">${t('tDQ')}</span>` : `${x.length}`)
        + (x.rebuys ? ` <span class="tag">${t('tRebuyTag', { n: x.rebuys + 1 })}</span>` : '');
      html += `<tr><td>${date}</td><td>${len}</td><td>${x.number}</td>`
        + `<td class="num ${x.chips >= 0 ? 'win' : 'lose'}">${sgn(x.chips)}</td>`
        + `<td class="num">${x.dup == null ? '–' : sgn(x.dup)}</td>`
        + `<td><button class="ghost" data-tact="report" data-i="${i}">${t('tView')}</button></td></tr>`;
    });
    html += '</tbody></table>';
  }
  return `${html}</section>`;
}

// The engine's view as a hand record, so app.js's renderHand can draw it (other hands stay hidden until the end).
function viewRecord(v, heroStack = null) {
  const done = !!v.done;
  return {
    id: '', p: v.names.map((x, s) => (s === v.hero ? t('tYouName') : x)), b: v.board, hero: v.hero, a: v.log, q: [],
    h: done ? v.holes : v.holes.map((c, s) => (s === v.hero ? c : '????')),
    s: v.names.map((_, s) => (s === v.hero && heroStack != null ? heroStack : 100)), // your chips carry over
    bl: v.names.map((_, s) => (s === 0 ? 0.5 : s === 1 ? 1 : 0)),
    sd: (v.result && v.result.showdown) || [],
    // netAll is null when you folded off the record (the hand stops there): only your own result is known
    net: (v.result && v.result.netAll) || v.names.map((_, s) => (s === v.hero && v.result ? v.result.net : null)),
  };
}

function playHtml() {
  const T = TOUR.T;
  const v = TOUR.v;
  const i = T.i + 1;
  const sum = tourneySum(T);
  const stack = tourneyStack(T); // your chips when this hand started (T.stack changes when it is finished)
  let html = `<section class="card-box t-bar"><span>${t('tBar', { k: T.number, i, n: T.length, stack: stackText(T), sum: sgn(sum), rb: rebuyText(T) })}</span>`
    + `<button class="ghost" data-tact="lobby">${t('tLobby')}</button></section>`;
  const meta = t('tHandMeta', { i, n: T.length, stack: stack == null ? bb(100) : bb(stack) });
  const rec = viewRecord(v, stack);
  // the table and the action line show the same moment, as in practice (app.js render)
  const upto = v.done ? null : v.log.length;
  const opts = v.done ? { meta } : { pending: !!v.legal, street: v.street, meta };
  // this hand takes your last chip: the challenge ends with it
  const bust = v.done && stack != null && v.result && stack + (v.result.net || 0) <= 0.005;
  html += `<div class="play"><section id="t-hand" class="card-box table-box">${renderTable(rec, upto, opts)}</section>`
    + `<div class="side"><section id="t-panel" class="card-box panel">${v.done ? resultHtml(v, i === T.length, bust ? i : null) : v.legal ? actionsHtml(v) : ''}</section>`
    + `<section class="card-box log">${renderHand(rec, upto, opts)}</section></div></div>`;
  return html;
}

function actionsHtml(v) {
  const L = v.legal;
  const pos = positions(v.names.length)[v.hero];
  let html = `<h2 tabindex="-1">${t('tTurn', { pos })} ${cardsHtml(v.holes[v.hero])}</h2>`;
  html += `<div class="facts"><span>${t('pot')} <b>${bb(L.pot)}</b></span><span>${t('toCall')} <b>${bb(L.toCall)}</b></span>`
    + `<span>${t('stack')} <b>${bb(L.stack)}</b></span></div>`;
  if (L.toCall > 0) html += `<p class="hint">${t('potOdds', { p: Math.round((100 * L.call) / (L.pot + L.call)) })}</p>`;
  html += '<div class="actions">';
  if (!L.canCheck) html += `<button class="btn fold" data-tact="fold">${t('bFold')}${kbd('F')}</button>`;
  if (L.canCheck) html += `<button class="btn passive" data-tact="check">${t('bCheck')}${kbd('X')}</button>`;
  else html += `<button class="btn passive${L.call >= L.stack ? ' allin' : ''}" data-tact="call">${t(L.call >= L.stack ? 'bCallAllin' : 'bCall', { x: bb(L.call) })}${kbd('C')}</button>`;
  html += '</div>';
  if (L.kind && L.maxTo > 0) {
    const ps = presets([0, L.pot, L.toCall, L.stack, L.streetBet]);
    const list = ps.list.filter((p) => p.to >= L.minTo - 1e-9 && p.to < L.maxTo - 1e-9);
    if (L.minTo < L.maxTo && !list.some((p) => Math.abs(p.to - L.minTo) < 1e-9)) list.unshift({ label: t('tMin'), to: L.minTo });
    list.push({ label: t('allin'), to: L.maxTo });
    html += `<div class="sizes-label">${t(L.kind === 'bet' ? 'betSizes' : 'raiseSizes')}</div><div class="sizes">`;
    list.forEach((p, k) => {
      html += `<button class="size" data-tact="${L.kind}" data-to="${p.to}" title="${k + 1}"><span>${esc(p.label)}</span><small>${bb(p.to)}</small>${k < 9 ? kbd(k + 1) : ''}</button>`;
    });
    // any size to the cent; the engine checks it and says why it cannot be played (novalidate: not the browser)
    html += `</div><form class="custom" id="t-custom" novalidate><input id="t-custom-bb" type="number" inputmode="decimal" step="any" min="${L.minTo}" max="${L.maxTo}" placeholder="${t('custom')}"`
      + `${TOUR.actErr && TOUR.customVal ? ` value="${esc(TOUR.customVal)}"` : ''}><button class="btn" type="submit">${t('go')}</button></form>`;
  }
  if (TOUR.actErr) html += `<p class="err">${esc(t(...TOUR.actErr))}</p>`;
  html += `<p class="note">${t('tKeys')}</p>`;
  return html;
}

function resultHtml(v, last, bustAt = null) {
  const r = v.result || {};
  const net = r.net || 0;
  let html = `<div class="verdict ${net > 0 ? 'ok' : net < 0 ? 'bad' : 'mix'}" tabindex="-1">${t('tResult', { x: sgn(net) })}`
    + `${r.reason && t('tReason')[r.reason] ? ` · ${t('tReason')[r.reason]}` : ''}</div>`;
  if (r.netEV != null && Math.abs(r.netEV - net) >= 0.01) html += `<p class="cmp">${t('tResultEV', { x: sgn(r.netEV) })}</p>`;
  if (bustAt != null && last) html += `<div class="verdict bad">${t('tBrokeLast')}</div>`;
  if (bustAt != null && !last) { // out of chips with hands left: buy in again, or stop (DQ)
    const s0 = bb(TOUR.T.stack0);
    html += `<div class="verdict bad">${t('tBroke', { i: bustAt, s: s0 })}</div>`
      + `<div class="followup"><button class="btn primary" data-tact="rebuy">${t('tRebuy', { s: s0 })}</button>`
      + `<button class="btn" data-tact="quit">${t('tQuit')}</button></div>`;
    return html;
  }
  html += `<div class="followup"><button class="btn primary" data-tact="next">${t(last ? 'tFinish' : 'tNext')}</button></div>`;
  return html;
}

/* ---------- the report (PokerEngine.report) ---------- */
function actName(x) {
  if (!x) return '–';
  const [k, to] = x;
  return { fold: t('aF'), check: t('aX'), call: t('aC'), bet: t('aB', { x: bb(to) }), raise: t('aR', { x: bb(to) }) }[k] || k;
}
const fmtZ = (z) => (z == null ? '–' : (Math.round(10 * z) / 10).toFixed(1).replace('-', '−'));
const signedPct = (x) => (x == null ? '–' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.round(100 * Math.abs(x))}%`);
// one cell of raise / call / fold: a small bar and the three numbers, red when |z| >= 2 on some action
function mixCell(m, n, z) {
  if (!m) return '–';
  const tot = (m.r || 0) + (m.c || 0) + (m.f || 0) || 1;
  const w = (x) => (100 * (x || 0)) / tot;
  const far = z && Math.max(Math.abs(z.r || 0), Math.abs(z.c || 0), Math.abs(z.f || 0)) >= 2;
  return `<div class="mixbar sm">${m.r ? `<span class="bg-raise" style="width:${w(m.r)}%"></span>` : ''}`
    + `${m.c ? `<span class="bg-call" style="width:${w(m.c)}%"></span>` : ''}${m.f ? `<span class="bg-fold" style="width:${w(m.f)}%"></span>` : ''}</div>`
    + `<span class="small${far ? ' lose' : ''}">${Math.round(w(m.r))} / ${Math.round(w(m.c))} / ${Math.round(w(m.f))}${n != null ? ` (${n})` : ''}</span>`;
}
function scoreTile(head, big, sub, se, cls) {
  const tone = cls || (big >= 0 ? 'win' : 'lose');
  return `<div class="tile"><div class="tile-head">${head}</div><div class="big ${tone}">${sgn(big)}</div>`
    + `${sub ? `<div class="small">${sub}</div>` : ''}${se ? `<div class="small muted">${t('rSe', { x: bb(se) })}</div>` : ''}</div>`;
}

function styleHtml(st) {
  const name = t('styleLabels')[st.label] || st.label || '';
  let html = `<h3>${t('rStyle')}</h3><p class="t-style"><b>${esc(name)}</b></p>`;
  if (st.looseness) html += `<p class="cmp">${t('rLooseLine', { x: t('looseNames')[st.looseness] || st.looseness, d: signedPct(st.looseDiff), z: fmtZ(st.looseZ) })}</p>`;
  if (st.aggression) html += `<p class="cmp">${t('rAggLine', { x: t('aggNames')[st.aggression] || st.aggression, d: signedPct(st.aggDiff), z: fmtZ(st.aggZ) })}</p>`;
  const rows = [];
  for (const group of ['loose', 'aggressive']) {
    for (const [k, m] of Object.entries(st[group] || {})) {
      if (!m || typeof m !== 'object') continue;
      rows.push(`<tr><td>${esc(t('measNames')[`${group}.${k}`] || `${group}.${k}`)}</td><td class="num"><b>${pct(m.you)}</b></td>`
        + `<td class="num">${pct(m.ref)}</td><td class="num">${m.n ?? '–'}</td><td class="num${Math.abs(m.z || 0) >= 2 ? ' lose' : ''}">${fmtZ(m.z)}</td></tr>`);
    }
  }
  if (rows.length) {
    const c = t('rMeasCols');
    html += `<div class="t-scroll"><table class="stats t-meas"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }
  html += `<p class="note">${t('rZNote')}</p>`;
  const vp = st.vsPluribus;
  if (vp && vp.n) {
    html += `<p class="cmp">${t('rVsPluribus', { m: pct(vp.match), n: vp.n, pp: pct(vp.preflopLike && vp.preflopLike.p),
      pn: (vp.preflopLike && vp.preflopLike.n) || 0, gp: pct(vp.postflopLikeGto && vp.postflopLikeGto.p), gn: (vp.postflopLikeGto && vp.postflopLikeGto.n) || 0 })}</p>`;
  }
  const vq = st.vsPros;
  if (vq && vq.preflopLike) {
    html += `<p class="cmp">${t('rVsPros', { pp: pct(vq.preflopLike.p), pn: vq.preflopLike.n || 0,
      qp: pct(vq.postflopLike && vq.postflopLike.p), qn: (vq.postflopLike && vq.postflopLike.n) || 0 })}</p>`;
  }
  if (st.resembles && t('rResembles')[st.resembles]) html += `<p class="cmp"><b>${t('rResembles')[st.resembles]}</b></p>`;
  return html;
}

function leakHtml(l) {
  const dir = t('dirNames')[l.dir] || l.dir || '';
  let line = `<b>${esc(catLabel(l.category) || l.label || '')}</b>${dir ? ` · ${esc(dir)}` : ''}`;
  if (l.kind === 'ev') {
    line += ` <span class="muted">— ${esc(t('rLeakEv', { x: bb(l.evLoss || 0), e: bb(l.excess ?? l.evLoss ?? 0), n: l.nGto || 0 }))}</span>`;
  } else {
    const a = l.action || 'c';
    const tag = l.ref === 'pros' ? ` <span class="tag">${t('rVsProsTag')}</span>` : '';
    line += `${tag} <span class="muted">— ${esc(t('rLeakFreq', { act: t('actNames')[a] || a, a: pct(l.you && l.you[a]),
      ref: t('rRefNames')[l.ref] || l.ref, b: pct(l.them && l.them[a]), z: fmtZ(l.z) }))}</span>`;
  }
  if (l.category) line += ` <button class="ghost" data-tact="practise" data-cat="${esc(l.category)}">${t('rPractise')}</button>`;
  return `<li>${line}</li>`;
}

function decisionHtml(d) {
  let line = `<b>${t(`street${d.street}`)}</b> · ${t('rYou')} ${esc(actName(d.you))}`;
  if (d.onRecord && d.pluribus) line += ` · Pluribus ${esc(actName(d.pluribus))}`;
  if (d.gto && d.gto.a) {
    line += ` · ${t('rGto')} ${esc(d.gto.a.map((x, k) => `${gtoShort(x)} ${pc(d.gto.f[k])}%`).join(lang === 'zh' ? '，' : ', '))}`;
  }
  if (d.evLoss) line += ` · <span class="lose">${t('rEvLoss', { x: bb(d.evLoss) })}</span>`;
  if (d.onRecord && d.followed === false) line += ` <span class="tag">${t('rLeft')}</span>`;
  return `<li>${line}</li>`;
}

function reportHtml(T, R) {
  R = R || {};
  const n = R.hands || T.length;
  let html = `<section class="card-box t-report"><h2>${t('rHead', { k: T.number, n })}</h2>`;
  if (R.busted) {
    const pk = R.scores && R.scores.chips ? R.scores.chips.pluribusBustAt : null;
    html += `<div class="verdict bad">${t('rBust', { at: R.bustedAt, n, len: T.length })}</div>`
      + `<p class="cmp">${t('rBustPlu', { x: pk ? t('rBustPluAt', { k: pk }) : t('rBustPluOk', { len: T.length }) })}</p>`;
  }
  if (R.rebuys && R.rebuys.length) {
    html += `<p class="note">${t('rRebuys', { n: R.rebuys.length, list: R.rebuys.join(lang === 'zh' ? '、' : ', '), inv: bb(R.invested),
      end: bb(R.stackEnd), net: sgn(R.stackEnd - R.invested) })}</p>`;
  } else if (R.stack0 != null) html += `<p class="note">${t('rStackLine', { a: bb(R.stack0), b: bb(R.stackEnd) })}</p>`;
  if (R.decisions != null) html += `<p class="note">${t('rSummary', { d: R.decisions, off: R.offRecord || 0 })}</p>`;
  const sc = R.scores || {};
  html += '<div class="tiles">';
  if (sc.chips) html += scoreTile(t('rChips'), sc.chips.you, sc.chips.pluribus != null ? t('rChipsSub', { x: sgn(sc.chips.pluribus) }) : '', null);
  if (sc.duplicate) {
    const d = sc.duplicate;
    html += scoreTile(t('rDup'), d.diff, t('rDupSub', { a: sgn(d.you), b: sgn(d.pluribus), n: d.n ?? n }), d.se);
  }
  if (sc.baseline) {
    const b = sc.baseline;
    html += scoreTile(t('rBase'), b.diff, t('rBaseSub', { b: sgn(b.pros), n: b.n ?? n }), b.se);
  }
  if (sc.gto) {
    const g = sc.gto;
    html += g.n ? scoreTile(t('rGtoScore'), -(g.evLoss || 0), t((g.excess || 0) >= 0 ? 'rGtoSub' : 'rGtoSubLess', { n: g.n, p: bb(g.perDecision || 0), b: bb(g.pluribus || 0), x: bb(Math.abs(g.excess || 0)) }), null,
      (g.excess || 0) > 0.5 ? 'lose' : 'muted')
      : `<div class="tile"><div class="tile-head">${t('rGtoScore')}</div><div class="small">${t('rGtoNone')}</div></div>`;
  }
  html += '</div>';
  const luck = sc.luck || R.luck;
  if (luck && luck.chipsSe) html += `<p class="note">${t('rLuck', { n, x: bb(luck.chipsSe) })}</p>`;
  if (R.partial) html += `<p class="note">${t('rPartial')}</p>`;

  if (R.style) html += styleHtml(R.style);

  if (R.stats && R.stats.length) {
    const c = t('rStatsCols');
    html += `<h3>${t('rStats')}</h3><div class="t-scroll"><table class="stats"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>`;
    for (const s of R.stats) {
      html += `<tr><td>${esc(t('statNames')[s.key] || s.key)}</td><td class="num"><b>${pct(s.you)}</b></td>`
        + `<td class="num">${pct(s.pluribus)}</td><td class="num">${pct(s.pros)}</td><td class="num">${s.n ?? '–'}</td></tr>`;
    }
    html += '</tbody></table></div>';
  }

  if (R.freq && R.freq.length) {
    const c = t('rFreqCols');
    html += `<h3>${t('rFreq')}</h3><div class="t-scroll"><table class="stats t-freq"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>`;
    for (const f of R.freq) {
      const ref = (x) => (x ? mixCell(x, x.n, x.z) : '–');
      html += `<tr><td>${esc(catLabel(f.spot) || f.label || f.spot)}</td><td>${mixCell(f.you, f.you && f.you.n)}</td>`
        + `<td>${ref(f.pluribus)}</td><td>${ref(f.gto)}</td><td>${ref(f.pros)}</td></tr>`;
    }
    html += `</tbody></table></div><p class="note">${t('rFreqNote')}</p>`;
  }

  if (R.leaks) {
    html += `<h3>${t('rLeaks')}</h3>`;
    html += R.leaks.length ? `<ol class="t-leaks">${R.leaks.map(leakHtml).join('')}</ol>` : `<p class="muted">${t('rLeaksNone')}</p>`;
    html += `<p class="note">${t('rLeaksNote')}</p>`;
  }

  if (R.review && R.review.length) {
    html += `<h3>${t('rReview')}</h3><div class="t-review">`;
    for (const h of R.review) {
      const diff = (h.net || 0) - (h.pluribusNet || 0);
      const sum = `<span>${t('rReviewSum', { i: h.i + 1, a: sgn(h.net || 0), b: sgn(h.pluribusNet || 0) })}</span>`
        + `<span class="num ${diff >= 0 ? 'win' : 'lose'}">${sgn(diff)}</span>`;
      if (!h.decisions) { html += `<div class="t-row">${sum}</div>`; continue; }
      html += `<details><summary>${sum}</summary>`;
      html += h.decisions.length ? `<ul class="t-dec">${h.decisions.map(decisionHtml).join('')}</ul>` : `<p class="muted small">${t('rNoDecisions')}</p>`;
      html += '</details>';
    }
    html += '</div>';
  }
  html += `<div class="followup"><button class="btn" data-tact="lobby">${t('rBack')}</button></div></section>`;
  return html;
}

/* ---------- events ---------- */
function tourneyClick(e) {
  const tab = e.target.closest('[data-view]');
  if (tab) { setView(tab.dataset.view); return; }
  const el = e.target.closest('[data-tact]');
  if (!el) { if (TOUR.armed) { TOUR.armed = ''; tourneyRender(); } return; }
  const a = el.dataset.tact;
  if (a !== 'abandon' && a !== 'start') TOUR.armed = '';
  if (a === 'length') { TOUR.length = Number(el.dataset.n); save('tourneyLength', TOUR.length); TOUR.number = null; tourneyRender(); return; }
  if (a === 'stack') { TOUR.stack = Number(el.dataset.n); save('tourneyStack', TOUR.stack); tourneyRender(); return; }
  if (a === 'start') { tourneyStart(); return; }
  if (a === 'resume') { tourneyResume(); return; }
  if (a === 'abandon') { tourneyAbandon(); return; }
  if (a === 'lobby') { TOUR.state = 'lobby'; TOUR.report = null; tourneyRender(); return; }
  if (a === 'report') { tourneyOpenReport(Number(el.dataset.i)); return; }
  if (a === 'practise') { tourneyPractise(el.dataset.cat); return; }
  if (a === 'next') { tourneyNext(); return; }
  if (a === 'rebuy' || a === 'quit') { tourneyChoose(a); return; }
  if (a === 'bet' || a === 'raise') { tourneyAct(a, parseFloat(el.dataset.to)); return; }
  if (a === 'fold' || a === 'check' || a === 'call') tourneyAct(a);
}
function tourneyKey(e) {
  if (TOUR.view !== 'tourney' || TOUR.state !== 'play' || !TOUR.v) return;
  const tgt = e.target;
  if ((tgt instanceof Element && tgt.matches('input, select, textarea')) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  // Enter or Space on a focused button or link is that control's own (e.g. ← 大厅)
  if ((k === 'enter' || k === ' ') && tgt instanceof Element && tgt.closest('button, a, summary')) return;
  const panel = $('t-panel');
  if (!panel) return;
  const click = (sel) => { const b = panel.querySelector(sel); if (b) { e.preventDefault(); b.click(); } };
  if (TOUR.v.done) { if (k === 'enter' || k === ' ' || k === 'n') click('[data-tact="next"]'); return; }
  if (k === 'f') click('[data-tact="fold"]');
  else if (k === 'c' || k === 'x') click('[data-tact="call"], [data-tact="check"]');
  else if (/^[1-9]$/.test(k)) {
    const b = panel.querySelectorAll('.size')[Number(k) - 1];
    if (b) { e.preventDefault(); b.click(); }
  }
}
function tourneySubmit(e) {
  if (e.target.id !== 't-custom') return;
  e.preventDefault();
  const typed = $('t-custom-bb').value;
  const x = parseFloat(typed);
  const L = TOUR.v && TOUR.v.legal;
  if (!L || !Number.isFinite(x)) return;
  tourneyAct(L.kind, x, typed);
}

function tourneyInit() {
  document.addEventListener('click', tourneyClick);
  document.addEventListener('keydown', tourneyKey);
  document.addEventListener('submit', tourneySubmit);
  document.addEventListener('change', (e) => {
    if (e.target.id === 't-number') { TOUR.number = Number(e.target.value); tourneyRender(); }
  });
  $('lang').addEventListener('click', () => tourneyRender()); // app.js switches the language first
  if (location.hash === '#tourney') TOUR.view = 'tourney';
  document.body.classList.toggle('in-tourney', TOUR.view === 'tourney');
  $('tourney').hidden = TOUR.view !== 'tourney';
  tourneyTabs();
  if (TOUR.view === 'tourney') tourneyEnter();
}
tourneyInit();
