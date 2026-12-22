/* Poker AI trainer: sit in the bot's seat, decide, then see what it did.
   Data: web/data/<bot>.json, written by scripts/build_web.py. Amounts are in big blinds.
   Hand record: id, p (names), h (hole cards), b (board), s (stacks), bl (blinds), hero (bot seat),
   a (actions: [seat, street, kind f/x/c/b/r, added, raise_to, size, all_in]),
   sd (showdown: [seat, category, top ranks, won]), net, q (quiz: [action index, pot, to_call,
   stack, street_bet, preflop spot]), and for solved hands g (GTO: {action index: {a: actions
   [kind f/x/c/b/r/A, street total], f: frequency with the bot's hand, l: EV loss vs. the best action,
   r: whole-range frequency, t: action taken, x: solver accuracy in % of pot, o / hr: reliability
   flags}}). */
'use strict';

const STORE = 'pokerlab.v1.';
const load = (k, d) => {
  try { const v = JSON.parse(localStorage.getItem(STORE + k)); return v ?? d; } catch { return d; }
};
const save = (k, v) => { try { localStorage.setItem(STORE + k, JSON.stringify(v)); } catch { /* private mode */ } };

const POS6 = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'];
const POSHU = ['SB', 'BB'];
const RANKS = 'AKQJT98765432';
const STREET_SETS = { all: [0, 1, 2, 3], preflop: [0], flop: [1], turn: [2], river: [3], postflop: [1, 2, 3] };
// Whole hands: keep hands where the bot still has a decision to make on (or after) this street.
const HAND_STREETS = { all: [0, 1, 2, 3], flop: [1, 2, 3], turn: [2, 3], river: [3] };
const GROUP = { f: 'fold', x: 'passive', c: 'passive', b: 'aggressive', r: 'aggressive',
  fold: 'fold', check: 'passive', call: 'passive', bet: 'aggressive', raise: 'aggressive' };
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };

const T = {
  zh: {
    title: '扑克 AI 训练场',
    tagline: '坐在超人 AI 的座位上做决定，再看它当时是怎么打的。',
    home: '← 主页', homeTitle: '回到我的个人主页',
    lblBot: 'AI', lblStreet: '街', lblMode: '模式',
    s_all: '全部', s_preflop: '翻前', s_flop: '翻牌', s_turn: '转牌', s_river: '河牌', s_postflop: '翻后',
    m_random: '随机练习', m_mistakes: '错题本（{n}）', m_gto: '有 GTO 解的题（{n}）',
    loading: '加载中…',
    loadError: '数据加载失败。在本地请先在 repo 目录运行 python3 -m http.server，再打开 http://localhost:8000',
    session: '本次 {m}/{n} 一致 · 题库 {pool} 题',
    handMeta: '第 {id} 手 · 盲注 0.5/1 · 起始筹码 {stack}',
    handMetaHu: '第 {id} 手 · 单挑 · 盲注 0.5/1 · 起始筹码 {stack}',
    street0: '翻前', street1: '翻牌', street2: '转牌', street3: '河牌',
    potPlayers: '底池 {pot} · {n} 人',
    fold: '弃牌', checks: '过牌', callsX: '跟注 {x}', betsX: '下注 {x}（{p}% 底池）', raisesTo: '加注到 {x}',
    allinTag: '（全下）',
    showdown: '摊牌', result: '结果', wins: '赢',
    hc: ['{0} 高牌', '一对 {0}', '两对 {0} 和 {1}', '三条 {0}', '顺子（{0} 高）', '同花（{0} 高）',
      '葫芦（{0} 带 {1}）', '四条 {0}', '同花顺（{0} 高）'],
    yourTurn: '轮到你：{pos}',
    pot: '底池', toCall: '需跟注', stack: '后手',
    potOdds: '跟注需要至少 {p}% 胜率（底池赔率）。',
    bFold: '弃牌', bCheck: '过牌', bCall: '跟注 {x}', bCallAllin: '跟注 {x}（全下）',
    betSizes: '下注（占底池比例）', raiseSizes: '加注到（当前注的倍数）',
    allin: '全下', potRaise: '底池', bSkip: '跳过', custom: '自定义 bb', go: '确定',
    errBet: '下注要在 1bb 到 {max} 之间', errRaise: '加注要大于 {min}，最多 {max}',
    same: '✓ 和 {bot} 同类动作', diff: '✗ 和 {bot} 不同', inMix: '≈ 不一样，但也在 {bot} 的混合策略里',
    youDid: '你：{a}', botDid: '{bot}：{a}',
    sizeCmp: '尺度：你 {a}% · {bot} {b}%（占底池）', sizeNoteRaise: '加注按“加注幅度 ÷ 跟注后底池”算。',
    mixHead: '{bot} 拿 {cls} 在「{spot}」的全部记录（{n} 次）：',
    partOfMix: '它有 {p}% 的时候和你一样，所以你的选择不算明显错误。',
    neverDoes: '这手牌在这个位置，{bot} 从来没有这样打过。',
    rangeHead: '{bot} 在「{spot}」的整体范围',
    rangeNote: '每格从左到右：加注 / 跟注 / 弃牌的比例；带框的格子是你的手牌。样本少的格子只看大概形状。',
    lgRaise: '加注', lgCall: '跟注/过牌', lgFold: '弃牌',
    next: '下一题 →', addMistake: '加入错题本', removeMistake: '移出错题本',
    autoAdded: '已自动加入错题本。', removed: '答对了，已从错题本移除。',
    emptyMistakes: '错题本里还没有符合当前筛选的题。和 AI 不同、并且不在它混合策略里的题会自动加进来。',
    emptyPool: '这个筛选条件下没有题。',
    statsHead: '我的成绩（{bot}，保存在这个浏览器里）', colStreet: '街', colPlayed: '做题', colMatched: '一致', total: '合计',
    reset: '清空成绩', resetConfirm: '再点一次确认清空',
    howHead: '怎么算“对”？',
    how: '只比较动作大类：弃牌 / 过牌或跟注 / 下注或加注，尺度只做参考。AI 用的是混合策略，同一手牌有时加注、有时跟注，所以和它不一样不一定是错；翻前题会给出它拿这手牌的全部频率。翻后两人底池如果已经算好 GTO 解，会显示求解器对你这手牌的频率和每个动作的 EV：在 GTO 策略里、或者只亏底池 2% 以内的选择都不算错。',
    keys: '快捷键：F 弃牌 · C 或 X 跟注/过牌 · 1–9 选尺度 · S 跳过 · Enter 继续 / 下一题',
    learnHead: '学习资料',
    issue: '反馈问题 / 提建议（GitHub issue）',
    issueHint: '需要 GitHub 账号；会自动附上当前这手牌的编号和页面版本。',
    issueBody: '<!-- 写下你遇到的问题或建议；如果是某一手牌的问题，说说哪里不对。 -->',
    issueInfo: '页面信息（可以删掉）：',
    links: [['README.md', '项目说明'], ['docs/learning-from-pluribus.md', '从 Pluribus 学什么'],
      ['docs/learning-from-deepstack.md', '从 DeepStack 学什么'], ['docs/study-plan.md', '12 周学习计划'],
      ['analysis/pluribus/REPORT.md', 'Pluribus 数据报告'], ['docs/resources.md', '书、课程与工具']],
    credits: '数据：Pluribus 对职业玩家的 10,000 手（Brown & Sandholm, Science 2019，由 uoftcprg/phh-dataset 转换）。DeepStack 对职业玩家的手牌（Moravčík 等, Science 2017）。',
    spot: { 'vs open: BB': 'BB 面对一个加注', 'vs open: all': '面对一个加注', 'vs 3-bet: as opener': '开池后面对 3-bet', rfi: '{pos} 率先入池' },
    sample: '（随机抽样 {n} 手）',
    lblFormat: '练法', f_hand: '整手（从头打到尾）', f_spot: '单题',
    lblReach: '打到', hs_all: '全部手牌', hs_flop: '至少到翻牌', hs_turn: '至少到转牌', hs_river: '至少到河牌',
    sessionHands: '本次 {m}/{n} 一致 · 可练 {pool} 手',
    step: '第 {k}/{n} 个决定',
    cont: '继续这一手 →', toResult: '看这一手的结果 →', nextHand: '下一手 →', replayHand: '重打这一手',
    skipStep: '跳过这一步',
    handNote: '不管你怎么选，牌局都按 {bot} 实际的打法继续。',
    summaryHead: '这一手打完了：{m}/{n} 个决定和 {bot} 同类',
    summaryNet: '{bot} 这一手 {x}',
    sumCols: ['街', '你', '{bot}', ''],
    skipped: '跳过',
    autoFoldNote: '{bot} 最后的弃牌是自动的：它拿这手牌在那个位置总是弃牌，所以没有出题。',
    emptyHands: '这个筛选条件下没有可练的手牌。',
    syncHead: '错题本备份与同步',
    syncIntro: '错题本（现在 {n} 道）存在这个浏览器里。导出成文件可以备份，或者拿到另一台设备上导入；导入是合并，不会覆盖已有的错题。',
    exportBtn: '导出错题本', importBtn: '导入错题本',
    exported: '已导出 {n} 道错题。', imported: '已从 {name} 合并：{d}，现在共 {n} 道。', importFailed: '导入失败：{err}',
    notOurFile: '这不是 PokerLab 的错题本文件',
    syncBtn: '同步到本地文件…',
    syncHow: '选一个文件（可以新建，也可以选之前导出的），之后错题本每次变化都会自动写进去，打开网页时也会从文件读回来合并。放在 iCloud 云盘里，几台 Mac 就能共用。',
    syncOn: '✓ 已同步到 {name}（{time}）',
    syncNowBtn: '立即同步', syncOffBtn: '断开文件', syncAgainBtn: '重新连接 {name}',
    syncAsk: '浏览器需要你点一下，才允许网页再次读写这个文件。',
    syncError: '同步出错：{err}',
    syncUnsupported: '自动同步本地文件需要电脑上的 Chrome 或 Edge。在这个浏览器里可以用导出和导入。',
    emptyGto: '还没有算好 GTO 解的题。在电脑上运行 python3 scripts/gto_batch.py，再运行 python3 scripts/build_web.py。',
    diffGtoOk: '≈ 和 {bot} 不同，但 GTO 认可你的选择',
    gtoHead: 'GTO 解：你的手牌 {cards}',
    gtoCols: ['动作', 'GTO 频率', 'EV（和最佳比）', '整个范围'],
    gF: '弃牌', gX: '过牌', gC: '跟注', gB: '下注 {x}（{p}%）', gR: '加注到 {x}', gA: '全下 {x}',
    gBest: '最佳', gYou: '你', gBoth: '你和 {bot}',
    gtoOk: '✓ 在 GTO 策略里（{p}% 的时候这样打）',
    gtoSmall: '≈ 小偏差：GTO {how}，但只亏 {x}（底池的 {p}%）',
    gtoBad: '✗ GTO {how}，比最佳选择亏 {x}（底池的 {p}%）',
    gNever: '从不这样打', gSometimes: '只有 {p}% 的时候这样打',
    gtoYou: '你：{v}', gtoBot: '{bot}：{v}', gtoNoMatch: '你的动作不在求解器的选项里。',
    gtoNearest: '（你的尺度按最接近的求解器选项算：{a}）',
    gtoAcc: '求解器精度约为底池的 {x}%。双方进入翻牌的范围是按 AI 的翻前频率估计的，下注尺度只能从一份固定菜单里选。',
    gtoOff: '对手只有很少一部分范围会这样走到这里，这个点偏离均衡路径，结论没那么可靠。',
    gtoRare: 'GTO 很少拿着这手牌走到这里：它在前面的街通常会换一种打法。',
    gtoMissing: '这一手没有 GTO 解：多人底池求解器算不了，或者这手还没有计算。',
  },
  en: {
    title: 'Poker AI trainer',
    tagline: "Sit in a superhuman AI's seat, decide, then see what it did.",
    home: '← Home', homeTitle: 'Back to my homepage',
    lblBot: 'AI', lblStreet: 'Street', lblMode: 'Mode',
    s_all: 'All', s_preflop: 'Preflop', s_flop: 'Flop', s_turn: 'Turn', s_river: 'River', s_postflop: 'Postflop',
    m_random: 'Random', m_mistakes: 'Mistakes ({n})', m_gto: 'Spots with a GTO answer ({n})',
    loading: 'Loading…',
    loadError: 'Could not load the data. Locally, run python3 -m http.server in the repo, then open http://localhost:8000',
    session: 'Session {m}/{n} matched · {pool} in pool',
    handMeta: 'Hand {id} · blinds 0.5/1 · stacks {stack}',
    handMetaHu: 'Hand {id} · heads-up · blinds 0.5/1 · stacks {stack}',
    street0: 'Preflop', street1: 'Flop', street2: 'Turn', street3: 'River',
    potPlayers: 'pot {pot} · {n} players',
    fold: 'folds', checks: 'checks', callsX: 'calls {x}', betsX: 'bets {x} ({p}% pot)', raisesTo: 'raises to {x}',
    allinTag: ' (all-in)',
    showdown: 'Showdown', result: 'Result', wins: 'wins',
    hc: ['{0}-high', 'pair of {0}s', 'two pair, {0}s and {1}s', 'three {0}s', 'straight, {0}-high',
      'flush, {0}-high', 'full house, {0}s full of {1}s', 'four {0}s', 'straight flush, {0}-high'],
    yourTurn: 'Your turn: {pos}',
    pot: 'Pot', toCall: 'To call', stack: 'Stack',
    potOdds: 'Calling needs at least {p}% equity (pot odds).',
    bFold: 'Fold', bCheck: 'Check', bCall: 'Call {x}', bCallAllin: 'Call {x} (all-in)',
    betSizes: 'Bet (share of pot)', raiseSizes: 'Raise to (multiple of the current bet)',
    allin: 'All-in', potRaise: 'Pot', bSkip: 'Skip', custom: 'custom bb', go: 'Go',
    errBet: 'A bet must be between 1bb and {max}', errRaise: 'A raise must be above {min} and at most {max}',
    same: '✓ Same kind of action as {bot}', diff: '✗ Different from {bot}', inMix: '≈ Different, but part of {bot}\'s mix',
    youDid: 'You: {a}', botDid: '{bot}: {a}',
    sizeCmp: 'Size: you {a}% · {bot} {b}% of the pot', sizeNoteRaise: 'Raises are measured as the raise increment ÷ the pot after calling.',
    mixHead: 'All of {bot}\'s hands with {cls} in "{spot}" ({n}):',
    partOfMix: 'It chose what you chose {p}% of the time, so yours is not a clear mistake.',
    neverDoes: '{bot} never played this hand this way in this spot.',
    rangeHead: '{bot}\'s whole range in "{spot}"',
    rangeNote: 'Each cell, left to right: raise / call / fold share. The outlined cell is your hand. Read the shape: some cells have few hands.',
    lgRaise: 'Raise', lgCall: 'Call/check', lgFold: 'Fold',
    next: 'Next →', addMistake: 'Add to mistakes', removeMistake: 'Remove from mistakes',
    autoAdded: 'Added to your mistakes.', removed: 'Matched: removed from your mistakes.',
    emptyMistakes: 'No saved mistakes match this filter yet. Spots where you differ from the AI, outside its mix, are added automatically.',
    emptyPool: 'No spots match this filter.',
    statsHead: 'My results ({bot}, saved in this browser)', colStreet: 'Street', colPlayed: 'Played', colMatched: 'Matched', total: 'Total',
    reset: 'Reset results', resetConfirm: 'Click again to reset',
    howHead: 'How is a match scored?',
    how: 'Only the kind of action counts: fold / check or call / bet or raise. The size is shown for comparison. The AI plays a mixed strategy, so a different choice is not automatically a mistake; preflop spots show how often it took each action with your hand. Solved heads-up postflop spots also show the solver\'s frequencies for your hand and the EV of each action: a choice that is part of the GTO strategy, or costs under 2% of the pot, is not counted as a mistake.',
    keys: 'Keys: F fold · C or X call/check · 1–9 pick a size · S skip · Enter continue / next',
    learnHead: 'Study material',
    issue: 'Report a problem or suggest something (GitHub issue)',
    issueHint: "Needs a GitHub account; the current hand's id and the page version are filled in.",
    issueBody: '<!-- Describe the problem or the idea; for a problem with a hand, say what looks wrong. -->',
    issueInfo: 'Page info (delete if you like):',
    links: [['README.md', 'About this repo'], ['docs/learning-from-pluribus.md', 'Learning from Pluribus'],
      ['docs/learning-from-deepstack.md', 'Learning from DeepStack'], ['docs/study-plan.md', '12-week study plan'],
      ['analysis/pluribus/REPORT.md', 'Pluribus report'], ['docs/resources.md', 'Books, courses and tools']],
    credits: 'Data: Pluribus vs. pros, 10,000 hands (Brown & Sandholm, Science 2019, converted by uoftcprg/phh-dataset). DeepStack vs. pros (Moravčík et al., Science 2017).',
    spot: { 'vs open: BB': 'BB facing an open', 'vs open: all': 'facing an open', 'vs 3-bet: as opener': 'opener facing a 3-bet', rfi: '{pos} first in' },
    sample: ' (random sample of {n} hands)',
    lblFormat: 'Practice', f_hand: 'Whole hands', f_spot: 'Single spots',
    lblReach: 'Reaches', hs_all: 'all hands', hs_flop: 'the flop', hs_turn: 'the turn', hs_river: 'the river',
    sessionHands: 'Session {m}/{n} matched · {pool} hands',
    step: 'Decision {k} of {n}',
    cont: 'Continue the hand →', toResult: 'See how the hand ended →', nextHand: 'Next hand →', replayHand: 'Replay this hand',
    skipStep: 'Skip this step',
    handNote: 'Whatever you choose, the hand continues the way {bot} actually played it.',
    summaryHead: 'Hand over: {m} of {n} decisions matched {bot}',
    summaryNet: '{bot} in this hand: {x}',
    sumCols: ['Street', 'You', '{bot}', ''],
    skipped: 'skipped',
    autoFoldNote: "{bot}'s last fold was automatic: it always folds that hand in that spot, so it wasn't asked.",
    emptyHands: 'No hands match this filter.',
    syncHead: 'Back up and sync your mistakes',
    syncIntro: 'Your mistakes ({n} now) are stored in this browser. Export them to a file as a backup or to import on another device; importing merges and never overwrites what is here.',
    exportBtn: 'Export mistakes', importBtn: 'Import mistakes',
    exported: 'Exported {n} mistakes.', imported: 'Merged from {name}: {d}, {n} in total now.', importFailed: 'Import failed: {err}',
    notOurFile: 'not a PokerLab mistakes file',
    syncBtn: 'Sync with a local file…',
    syncHow: 'Pick a file (a new one, or one you exported). Every change to your mistakes is written to it, and the page reads it back and merges when it opens. Keep it in iCloud Drive to share it between Macs.',
    syncOn: '✓ Synced with {name} ({time})',
    syncNowBtn: 'Sync now', syncOffBtn: 'Disconnect file', syncAgainBtn: 'Reconnect {name}',
    syncAsk: 'The browser needs a click before the page may read and write this file again.',
    syncError: 'Sync failed: {err}',
    syncUnsupported: 'Syncing with a local file needs Chrome or Edge on a computer. In this browser, use export and import.',
    emptyGto: 'No spots have a GTO answer yet. On your computer, run python3 scripts/gto_batch.py, then python3 scripts/build_web.py.',
    diffGtoOk: '≈ Different from {bot}, but GTO approves your choice',
    gtoHead: 'GTO answer for your hand {cards}',
    gtoCols: ['Action', 'GTO frequency', 'EV vs. best', 'Whole range'],
    gF: 'fold', gX: 'check', gC: 'call', gB: 'bet {x} ({p}%)', gR: 'raise to {x}', gA: 'all-in {x}',
    gBest: 'best', gYou: 'you', gBoth: 'you and {bot}',
    gtoOk: '✓ Part of the GTO strategy ({p}% of the time)',
    gtoSmall: '≈ Small deviation: GTO {how}, but it costs just {x} ({p}% of the pot)',
    gtoBad: '✗ GTO {how}; it costs {x} ({p}% of the pot) against the best option',
    gNever: 'never does this', gSometimes: 'does this only {p}% of the time',
    gtoYou: 'You: {v}', gtoBot: '{bot}: {v}', gtoNoMatch: "Your action isn't among the solver's options.",
    gtoNearest: '(your size is matched to the nearest solver option: {a})',
    gtoAcc: "Solver accuracy: about {x}% of the pot. The ranges each player brings to the flop are estimated from the AI's preflop frequencies, and bet sizes come from a fixed menu.",
    gtoOff: "Only a small part of the opponent's range gets here in the solution, so this spot is off the equilibrium path and the answer is less reliable.",
    gtoRare: 'GTO rarely holds this hand here: it would usually have played it differently on an earlier street.',
    gtoMissing: 'No GTO answer for this hand: either 3+ players saw the flop (two-player solvers only) or it has not been solved yet.',
  },
};

let lang = load('lang', 'zh'); // Chinese first; the button in the corner switches to English
function t(key, vars = {}) {
  const s = T[lang][key] ?? T.en[key] ?? key;
  return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, v) => (vars[v] ?? '')) : s;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = (x) => Math.round(x * 100) / 100;
const bb = (x) => `${r2(x)}bb`;
const $ = (id) => document.getElementById(id);

const S = {
  index: [],
  data: {},
  bot: load('bot', 'pluribus'),
  street: load('street', 'all'),
  handStreet: load('handStreet', 'flop'),
  mode: 'random',
  format: load('format', 'hand'), // 'hand': play a whole hand, decision by decision; 'spot': single decisions
  pool: [],
  pos: 0,
  cur: null, // [hand index, quiz index]
  ans: null,
  hand: null, // whole-hand play: { results: {quiz index: {kind, to, v}}, done }
  syncMsg: '',
  session: { n: 0, m: 0 },
  err: '',
  flash: '',
  resetArmed: false,
};

/* ---------- storage: results and mistakes ---------- */
function stats() { return load('stats', {}); }
function bumpStats(street, same) {
  const all = stats();
  const mine = all[S.bot] || (all[S.bot] = {});
  const row = mine[street] || (mine[street] = [0, 0]);
  row[0] += 1; row[1] += same ? 1 : 0;
  save('stats', all);
}
/* Mistakes are kept as a log {bot: {key: [time, on]}}: the last change to a key wins. Merging two
   copies (an imported file, the synced local file, another device) then carries removals too, so
   a mistake you cleared does not come back from an older copy. */
function mistakeLog() {
  let log = load('mistakeLog', null);
  if (!log) { // first run with the log: take over the old plain list
    log = {};
    for (const [bot, keys] of Object.entries(load('mistakes', {}))) {
      log[bot] = Object.fromEntries(keys.map((k) => [k, [1, 1]]));
    }
    save('mistakeLog', log);
  }
  return log;
}
function mistakes() {
  const out = {};
  for (const [bot, m] of Object.entries(mistakeLog())) out[bot] = Object.keys(m).filter((k) => m[k][1]);
  return out;
}
function mistakeKey(h, q) { return `${h.id}|${q[0]}`; }
function hasMistake(key) { return (mistakes()[S.bot] || []).includes(key); }
function setMistake(key, on) {
  const log = mistakeLog();
  (log[S.bot] || (log[S.bot] = {}))[key] = [Date.now(), on ? 1 : 0];
  save('mistakeLog', log);
  save('mistakes', mistakes()); // the plain list too, for anything that still reads it
  syncSoon();
}
// Merge another log into the stored one; returns how many keys changed state.
function mergeMistakes(other) {
  const log = mistakeLog();
  let changed = 0;
  for (const [bot, m] of Object.entries(other || {})) {
    const mine = log[bot] || (log[bot] = {});
    for (const [key, rec] of Object.entries(m || {})) {
      if (!Array.isArray(rec) || rec.length < 2) continue;
      const cur = mine[key];
      if (!cur || rec[0] > cur[0]) {
        if (!cur ? rec[1] : cur[1] !== rec[1]) changed += 1;
        mine[key] = [Number(rec[0]), rec[1] ? 1 : 0];
      }
    }
  }
  save('mistakeLog', log);
  save('mistakes', mistakes());
  return changed;
}
const countMistakes = () => Object.values(mistakes()).reduce((n, keys) => n + keys.length, 0);

/* ---------- export / import, and syncing with a local file ---------- */
function mistakesFile() {
  return { app: 'pokerlab', kind: 'mistakes', version: 1, updated: new Date().toISOString(),
    mistakes: mistakes(), log: mistakeLog() };
}
function parseMistakesFile(text) {
  const d = JSON.parse(text);
  if (!d || d.app !== 'pokerlab') throw new Error(t('notOurFile'));
  if (d.log) return d.log;
  // a file with only the plain list
  return Object.fromEntries(Object.entries(d.mistakes || {})
    .map(([bot, keys]) => [bot, Object.fromEntries(keys.map((k) => [k, [1, 1]]))]));
}
function exportMistakes() {
  const blob = new Blob([JSON.stringify(mistakesFile(), null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  a.download = `pokerlab-mistakes-${day}.json`; // local date
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  S.syncMsg = t('exported', { n: countMistakes() });
  renderSync();
}
async function importMistakes(file) {
  try {
    const before = countMistakes();
    mergeMistakes(parseMistakesFile(await file.text()));
    const after = countMistakes();
    S.syncMsg = t('imported', { name: file.name, d: `${after - before >= 0 ? '+' : ''}${after - before}`, n: after });
    syncSoon();
    buildPool();
  } catch (err) {
    S.syncMsg = t('importFailed', { err: err.message });
  }
  render();
}

/* File sync uses the File System Access API (Chrome and Edge on a computer): you pick a file once,
   its handle is kept in IndexedDB, every change is written to it, and the page reads it back (and
   merges) when it opens or regains focus. Put the file in iCloud Drive or Dropbox to share it
   between computers. Other browsers use export / import. */
const SYNC = { supported: typeof window.showSaveFilePicker === 'function', handle: null, state: 'off', last: null, err: '', timer: null };
function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('pokerlab', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
    };
  });
}
async function writeSyncFile() {
  const w = await SYNC.handle.createWritable();
  await w.write(JSON.stringify(mistakesFile(), null, 1));
  await w.close();
  SYNC.last = new Date();
}
// Read the file, merge it in, write the merged result back.
async function syncNow() {
  try {
    const text = await (await SYNC.handle.getFile()).text();
    const changed = text.trim() ? mergeMistakes(parseMistakesFile(text)) : 0;
    await writeSyncFile();
    SYNC.state = 'on';
    SYNC.err = '';
    if (changed) { buildPool(); render(); return; }
  } catch (err) {
    SYNC.state = 'error';
    SYNC.err = err.message;
  }
  renderSync();
}
function syncSoon() {
  if (SYNC.state !== 'on') return;
  clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(() => {
    writeSyncFile().then(renderSync, (err) => { SYNC.state = 'error'; SYNC.err = err.message; renderSync(); });
  }, 400);
}
async function syncConnect() {
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: 'pokerlab-mistakes.json',
      types: [{ description: 'PokerLab', accept: { 'application/json': ['.json'] } }],
    });
    SYNC.handle = handle;
    await idb('readwrite', (s) => s.put(handle, 'syncHandle'));
    await syncNow();
  } catch (err) {
    if (err.name !== 'AbortError') { SYNC.state = 'error'; SYNC.err = err.message; renderSync(); }
  }
}
async function syncReconnect() {
  if (!SYNC.handle) return;
  if (await SYNC.handle.requestPermission({ mode: 'readwrite' }) === 'granted') await syncNow();
}
async function syncDisconnect() {
  SYNC.handle = null;
  SYNC.state = 'off';
  await idb('readwrite', (s) => s.delete('syncHandle')).catch(() => {});
  renderSync();
}
async function syncInit() {
  if (!SYNC.supported) return;
  try {
    SYNC.handle = await idb('readonly', (s) => s.get('syncHandle'));
    if (!SYNC.handle) return;
    if (await SYNC.handle.queryPermission({ mode: 'readwrite' }) === 'granted') await syncNow();
    else { SYNC.state = 'ask'; renderSync(); } // the browser wants a click before it allows access again
  } catch { /* no IndexedDB (private mode): file sync stays off */ }
}

/* ---------- helpers ---------- */
const positions = (n) => (n === 2 ? POSHU : n === 6 ? POS6 : Array.from({ length: n }, (_, i) => `p${i + 1}`));
const split = (s) => (s.match(/../g) || []);
function cardHtml(c) {
  if (!c || c[0] === '?') return '<span class="c back">??</span>';
  const rank = c[0] === 'T' ? '10' : c[0];
  const cls = c[1] === 'c' ? 'c_' : c[1];
  return `<span class="c ${cls}">${rank}${SUIT[c[1]]}</span>`;
}
const cardsHtml = (s) => `<span class="cards">${split(s).map(cardHtml).join('')}</span>`;
const hiddenHtml = () => `<span class="cards">${cardHtml('??')}${cardHtml('??')}</span>`;
function handClass(hole) {
  let [a, b] = split(hole);
  if (RANKS.indexOf(a[0]) > RANKS.indexOf(b[0])) [a, b] = [b, a];
  if (a[0] === b[0]) return a[0] + b[0];
  return a[0] + b[0] + (a[1] === b[1] ? 's' : 'o');
}
function spotName(spot, h) {
  if (!spot) return '';
  if (spot.startsWith('RFI ')) {
    const pos = spot.slice(4);
    return t('spot').rfi.replace('{pos}', pos === 'SB' && h.p.length === 2 ? 'SB (BTN)' : pos);
  }
  return t('spot')[spot] || spot;
}
function actText(a) {
  const [, , k, added, to, size, allin] = a;
  const ai = allin ? t('allinTag') : '';
  if (k === 'f') return t('fold');
  if (k === 'x') return t('checks');
  if (k === 'c') return t('callsX', { x: bb(added) }) + ai;
  if (k === 'b') return t('betsX', { x: bb(to), p: Math.round(size * 100) }) + ai;
  return t('raisesTo', { x: bb(to) }) + ai;
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ---------- data and pool ---------- */
async function fetchJson(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}
async function loadBot() {
  if (!S.data[S.bot]) {
    $('hand').innerHTML = `<p class="muted">${t('loading')}</p>`;
    $('panel').innerHTML = '';
    const entry = S.index.find((e) => e.key === S.bot) || S.index[0];
    S.bot = entry.key;
    const d = await fetchJson(`web/${entry.file}${entry.v ? `?v=${entry.v}` : ''}`); // v: content hash
    d.byId = new Map(d.hands.map((h, i) => [h.id, i]));
    d.gtoCount = d.hands.reduce((n, h) => n + h.q.filter((q) => h.g && h.g[q[0]]).length, 0);
    S.data[S.bot] = d;
  }
  buildPool();
  next();
}
function buildPool() {
  const d = S.data[S.bot];
  if (!d) return; // still loading
  const want = STREET_SETS[S.street];
  const pool = [];
  if (S.format === 'hand') {
    const reach = HAND_STREETS[S.handStreet] || HAND_STREETS.all;
    const keys = new Set(mistakes()[S.bot] || []);
    d.hands.forEach((h, hi) => {
      if (!h.q.some((q) => reach.includes(h.a[q[0]][1]))) return;
      if (S.mode === 'gto' && !h.g) return;
      if (S.mode === 'mistakes' && !h.q.some((q) => keys.has(mistakeKey(h, q)))) return;
      pool.push([hi, 0]);
    });
  } else if (S.mode === 'mistakes') {
    for (const key of mistakes()[S.bot] || []) {
      const [id, idx] = key.split('|');
      const hi = d.byId.get(id);
      if (hi === undefined) continue;
      const h = d.hands[hi];
      const qi = h.q.findIndex((q) => q[0] === Number(idx));
      if (qi >= 0 && want.includes(h.a[h.q[qi][0]][1])) pool.push([hi, qi]);
    }
  } else {
    const gtoOnly = S.mode === 'gto';
    d.hands.forEach((h, hi) => h.q.forEach((q, qi) => {
      if (want.includes(h.a[q[0]][1]) && (!gtoOnly || (h.g && h.g[q[0]]))) pool.push([hi, qi]);
    }));
  }
  S.pool = shuffle(pool);
  S.pos = 0;
}
function next() {
  S.ans = null; S.err = ''; S.flash = '';
  if (S.mode === 'mistakes') buildPool(); // the list changes as you answer
  if (!S.pool.length) { S.cur = null; render(); return; }
  if (S.pos >= S.pool.length) { shuffle(S.pool); S.pos = 0; }
  S.cur = [...S.pool[S.pos++]];
  S.hand = S.format === 'hand' ? { results: {}, done: false } : null;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* Whole-hand play: go on to the bot's next decision in the same hand, or to the end of the hand. */
function advance() {
  const h = S.data[S.bot].hands[S.cur[0]];
  S.ans = null; S.err = ''; S.flash = '';
  if (S.cur[1] + 1 < h.q.length) S.cur[1] += 1;
  else S.hand.done = true;
  render();
  scrollToPanel(0.55);
}
function replayHand() {
  S.cur[1] = 0;
  S.ans = null; S.err = ''; S.flash = '';
  S.hand = { results: {}, done: false };
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
// Bring the panel up to `share` of the screen height, keeping the hand's latest actions above it.
function scrollToPanel(share) {
  const top = $('panel').getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top: Math.max(0, top - window.innerHeight * share), behavior: 'smooth' });
}

/* ---------- answering ---------- */
function answer(kind, to) {
  if (S.ans || !S.cur) return;
  const d = S.data[S.bot];
  const h = d.hands[S.cur[0]];
  const q = h.q[S.cur[1]];
  const [idx, pot, call, , sb, spot] = q;
  const a = h.a[idx];
  let frac = null;
  if (kind === 'bet') frac = to / pot;
  if (kind === 'raise') frac = (to - sb) / (pot + call);
  const same = GROUP[kind] === GROUP[a[2]];
  let mix = null;
  if (spot && d.grids[spot]) {
    const f = d.grids[spot][handClass(h.h[h.hero])];
    if (f) {
      const n = Object.values(f).reduce((x, y) => x + y, 0);
      const mine = Object.entries(f).filter(([k]) => GROUP[k] === GROUP[kind]).reduce((x, [, v]) => x + v, 0);
      mix = { f, n, mine };
    }
  }
  const gto = gtoAnswer(h, q, kind, to);
  const inMix = !same && mix && mix.mine > 0;
  const gtoOk = !same && gto && gto.ok;
  S.ans = { kind, to, frac, same, mix, inMix, gto, gtoOk };
  S.session.n += 1; S.session.m += same ? 1 : 0;
  bumpStats(a[1], same);
  const key = mistakeKey(h, q);
  if (!same && !inMix && !gtoOk && !hasMistake(key)) { setMistake(key, true); S.flash = t('autoAdded'); }
  if (same && S.mode === 'mistakes' && hasMistake(key)) { setMistake(key, false); S.flash = t('removed'); }
  if (S.hand) S.hand.results[S.cur[1]] = { kind, to, v: same ? 'ok' : gtoOk || inMix ? 'mix' : 'bad' };
  render();
  // The hand above grows when revealed: bring the verdict up, with the hand's result just above it.
  scrollToPanel(0.4);
}

// "bets 3bb (50% pot)" for the user's own answer at quiz spot q.
function yourActText(kind, to, q) {
  const [, pot, call, stack, sb] = q;
  if (kind === 'fold') return t('fold');
  if (kind === 'check') return t('checks');
  if (kind === 'call') return t('callsX', { x: bb(Math.min(call, stack)) });
  if (kind === 'bet') return t('betsX', { x: bb(to), p: Math.round((100 * to) / pot) });
  return t('raisesTo', { x: bb(to) }) + (to >= r2(stack + (sb - call)) ? t('allinTag') : '');
}

/* The solver action closest to an answer: same kind for fold/check/call, nearest amount for bets and
   raises (`to` and the solver's amounts are both street totals in bb). */
function gtoAnswer(h, q, kind, to) {
  const node = h.g && h.g[q[0]];
  if (!node) return null;
  const k = { fold: 'f', check: 'x', call: 'c' }[kind];
  let you = -1;
  if (k) you = node.a.findIndex((x) => x[0] === k);
  else {
    let bd = Infinity;
    node.a.forEach((x, i) => {
      if ('brA'.includes(x[0]) && Math.abs(x[1] - to) < bd) { bd = Math.abs(x[1] - to); you = i; }
    });
  }
  const pot = q[1];
  const ok = you >= 0 && (Math.round(100 * node.f[you]) >= 10 || (100 * node.l[you]) / pot < 2);
  return { node, you, ok, pot };
}

function gtoLabel(x, pot) {
  const [k, amt] = x;
  if (k === 'f') return t('gF');
  if (k === 'x') return t('gX');
  if (k === 'c') return t('gC');
  if (k === 'b') return t('gB', { x: bb(amt), p: Math.round((100 * amt) / pot) });
  if (k === 'r') return t('gR', { x: bb(amt) });
  return t('gA', { x: bb(amt) });
}

function gtoVerdict(node, i, pot) {
  const f = node.f[i];
  const loss = node.l[i];
  const pct = (100 * loss) / pot;
  const p = Math.round(100 * f); // judge the number shown in the table
  if (p >= 10) return t('gtoOk', { p });
  const how = p === 0 ? t('gNever') : t('gSometimes', { p });
  if (pct < 2) return t('gtoSmall', { how, x: bb(loss), p: pct.toFixed(1) });
  return t('gtoBad', { how, x: bb(loss), p: Math.round(pct) });
}

function renderGto(d, h, A) {
  const { node, you, pot } = A.gto;
  const bot = d.bot;
  const cols = t('gtoCols');
  let rows = '';
  node.a.forEach((x, i) => {
    const f = Math.round(100 * node.f[i]);
    const ev = node.l[i] < 0.005 ? t('gBest') : `−${bb(node.l[i])}`;
    const mark = i === you && i === node.t ? t('gBoth', { bot }) : i === you ? t('gYou') : i === node.t ? bot : '';
    rows += `<tr class="${i === you ? 'me' : ''}"><td>${esc(gtoLabel(x, pot))}</td>`
      + `<td><span class="fbar"><span style="width:${f}%"></span></span>${f}%</td>`
      + `<td>${ev}</td><td>${Math.round(100 * node.r[i])}%</td><td class="mark">${esc(mark)}</td></tr>`;
  });
  let html = `<div class="gto"><h3>${t('gtoHead', { cards: cardsHtml(h.h[h.hero]) })}</h3>`
    + `<table class="gto-table"><thead><tr><th>${cols[0]}</th><th>${cols[1]}</th><th>${cols[2]}</th><th>${cols[3]}</th><th></th></tr></thead>`
    + `<tbody>${rows}</tbody></table>`;
  if (you < 0) html += `<p class="cmp">${t('gtoNoMatch')}</p>`;
  else {
    if ('brA'.includes(node.a[you][0]) && A.to != null && Math.abs(node.a[you][1] - A.to) > 0.1 * pot) {
      html += `<p class="note">${t('gtoNearest', { a: esc(gtoLabel(node.a[you], pot)) })}</p>`;
    }
    html += `<p class="cmp">${t('gtoYou', { v: gtoVerdict(node, you, pot) })}</p>`;
  }
  if (you !== node.t) html += `<p class="cmp">${t('gtoBot', { bot, v: gtoVerdict(node, node.t, pot) })}</p>`;
  if (node.o) html += `<p class="note">${t('gtoOff')}</p>`;
  if (node.hr) html += `<p class="note">${t('gtoRare')}</p>`;
  html += `<p class="note">${t('gtoAcc', { x: node.x })}</p></div>`;
  return html;
}

function presets(q) {
  const [, pot, call, stack, sb] = q;
  const out = [];
  if (call === 0) {
    for (const p of [0.25, 0.33, 0.5, 0.75, 1, 1.5, 2]) {
      const to = r2(pot * p);
      if (to >= 1 && to < stack) out.push({ label: `${Math.round(p * 100)}%`, to });
    }
    out.push({ label: t('allin'), to: stack });
    return { kind: 'bet', list: out };
  }
  if (stack <= call) return { kind: 'raise', list: [] };
  const maxTo = r2(stack + (sb - call));
  const seen = new Set();
  const add = (label, to) => {
    to = r2(to);
    if (to > sb && to < maxTo && !seen.has(to)) { seen.add(to); out.push({ label, to }); }
  };
  for (const m of [2, 2.5, 3, 4]) add(`${m}x`, sb * m);
  add(t('potRaise'), sb + pot + call);
  out.sort((x, y) => x.to - y.to);
  out.push({ label: t('allin'), to: maxTo });
  return { kind: 'raise', list: out };
}

/* ---------- rendering ---------- */
/* The hand up to action `upto` (all of it, with every card shown, when upto is null). pending: end with
   the bot's "?" line (it is about to act at `upto`); otherwise end just after action upto - 1.
   notes: {action index: html} shown after an action (your answer in whole-hand play). */
function renderHand(h, upto, { pending = true, notes = {} } = {}) {
  const n = h.p.length;
  const pos = positions(n);
  const reveal = upto == null;
  const board = split(h.b);
  const acts = reveal ? h.a : h.a.slice(0, upto);
  const last = reveal ? { 0: 0, 3: 1, 4: 2, 5: 3 }[board.length] : h.a[pending ? upto : upto - 1][1];
  const folded = new Set(acts.filter((a) => a[2] === 'f').map((a) => a[0]));
  const stack = new Set(h.s).size === 1 ? bb(h.s[0]) : '';
  let html = `<div class="hand-meta">${t(n === 2 ? 'handMetaHu' : 'handMeta', { id: esc(h.id), stack })}</div>`;
  html += '<div class="seats">';
  h.p.forEach((name, s) => {
    const cls = `seat${s === h.hero ? ' hero' : ''}${folded.has(s) ? ' folded' : ''}`;
    const cards = reveal || s === h.hero ? cardsHtml(h.h[s]) : hiddenHtml();
    html += `<div class="${cls}"><span class="pos">${pos[s]}</span><span class="name">${esc(name)}</span>${cards}</div>`;
  });
  html += '</div>';

  let pot = h.bl.reduce((acc, b, s) => acc + Math.min(b, h.s[s]), 0);
  const live = new Set(h.p.map((_, i) => i));
  let i = 0;
  for (let st = 0; st <= last; st++) {
    const bd = board.slice(0, [0, 3, 4, 5][st]);
    html += `<section class="street"><header><span class="sname">${t(`street${st}`)}</span>`;
    if (bd.length) html += `<span class="board cards">${bd.map(cardHtml).join('')}</span>`;
    html += `<span class="pot">${t('potPlayers', { pot: bb(pot), n: live.size })}</span></header><ol>`;
    while (i < acts.length && acts[i][1] === st) {
      const a = acts[i];
      html += `<li class="${a[0] === h.hero ? 'hero' : ''}"><span class="pos">${pos[a[0]]}</span>`
        + `<span class="name">${esc(h.p[a[0]])}</span><span class="act k-${a[2]}">${actText(a)}</span>${notes[i] || ''}</li>`;
      pot += a[3];
      if (a[2] === 'f') live.delete(a[0]);
      i++;
    }
    if (!reveal && pending && st === last) {
      html += `<li class="hero you"><span class="pos">${pos[h.hero]}</span><span class="name">${esc(h.p[h.hero])}</span><span class="act">?</span></li>`;
    }
    html += '</ol></section>';
  }
  if (reveal) {
    if (h.sd.length) {
      html += `<div class="showdown"><h3>${t('showdown')}</h3>`;
      for (const [s, cat, top, won] of h.sd) {
        const desc = t('hc')[cat].replace('{0}', top[0] || '').replace('{1}', top[1] || '');
        html += `<div class="row"><span class="pos">${pos[s]}</span><span class="name">${esc(h.p[s])}</span>${cardsHtml(h.h[s])}`
          + `<span>${esc(desc)}</span>${won ? `<span class="win">${t('wins')}</span>` : ''}</div>`;
      }
      html += '</div>';
    }
    html += `<div class="result"><h3>${t('result')}</h3>`;
    h.net.forEach((v, s) => {
      if (!v) return;
      html += `<div class="row"><span class="pos">${pos[s]}</span><span class="name">${esc(h.p[s])}</span>`
        + `<span class="num ${v > 0 ? 'win' : 'lose'}">${v > 0 ? '+' : ''}${bb(v)}</span></div>`;
    });
    html += '</div>';
  }
  return html;
}

function renderDecision(h, q) {
  const [idx, pot, call, stack, sb] = q;
  const pos = positions(h.p.length)[h.hero];
  const street = h.a[idx][1];
  const step = S.hand ? `<span class="step">${t('step', { k: S.cur[1] + 1, n: h.q.length })}</span>` : '';
  let html = `<h2>${t('yourTurn', { pos })} ${cardsHtml(h.h[h.hero])}${step}</h2>`;
  html += `<div class="facts"><span>${t('pot')} <b>${bb(pot)}</b></span><span>${t('toCall')} <b>${bb(call)}</b></span>`
    + `<span>${t('stack')} <b>${bb(stack)}</b></span></div>`;
  if (call > 0 && (street > 0 || sb > 1)) html += `<p class="hint">${t('potOdds', { p: Math.round((100 * call) / (pot + call)) })}</p>`;
  html += '<div class="actions">';
  if (call > 0) {
    html += `<button class="btn fold" data-act="fold">${t('bFold')}</button>`;
    const allin = stack <= call;
    html += `<button class="btn passive" data-act="call">${t(allin ? 'bCallAllin' : 'bCall', { x: bb(Math.min(call, stack)) })}</button>`;
  } else {
    html += `<button class="btn passive" data-act="check">${t('bCheck')}</button>`;
  }
  html += `<button class="btn ghost" data-act="skip">${t(S.hand ? 'skipStep' : 'bSkip')}</button></div>`;
  const ps = presets(q);
  if (ps.list.length) {
    html += `<div class="sizes-label">${t(ps.kind === 'bet' ? 'betSizes' : 'raiseSizes')}</div><div class="sizes">`;
    ps.list.forEach((p, i) => {
      html += `<button class="size" data-act="${ps.kind}" data-to="${p.to}" title="${i + 1}"><span>${esc(p.label)}</span><small>${bb(p.to)}</small></button>`;
    });
    html += `</div><form class="custom" id="custom"><input id="custom-bb" type="number" inputmode="decimal" step="0.1" min="0" placeholder="${t('custom')}">`
      + `<button class="btn" type="submit">${t('go')}</button>${S.err ? `<span class="err">${esc(S.err)}</span>` : ''}</form>`;
  }
  return html;
}

function mixParts(f) {
  const n = Object.values(f).reduce((x, y) => x + y, 0) || 1;
  const g = { aggressive: 0, passive: 0, fold: 0 };
  for (const [k, v] of Object.entries(f)) g[GROUP[k]] += v;
  return { r: (100 * g.aggressive) / n, c: (100 * g.passive) / n, f: (100 * g.fold) / n };
}

function renderRange(d, spot, cls) {
  const grid = d.grids[spot];
  let html = '<div class="grid13">';
  for (let i = 0; i < 13; i++) {
    for (let j = 0; j < 13; j++) {
      const c = i === j ? RANKS[i] + RANKS[j] : i < j ? `${RANKS[i]}${RANKS[j]}s` : `${RANKS[j]}${RANKS[i]}o`;
      const f = grid[c];
      let style = '';
      let title = c;
      if (f) {
        const m = mixParts(f);
        const a = m.r.toFixed(1);
        const b = (m.r + m.c).toFixed(1);
        style = `background:linear-gradient(to right,var(--raise) 0 ${a}%,var(--call) ${a}% ${b}%,var(--fold) ${b}% 100%)`;
        title = `${c}: ${t('lgRaise')} ${Math.round(m.r)}% · ${t('lgCall')} ${Math.round(m.c)}% · ${t('lgFold')} ${Math.round(m.f)}% (n=${Object.values(f).reduce((x, y) => x + y, 0)})`;
      }
      html += `<div class="cell${f ? '' : ' empty'}${c === cls ? ' me' : ''}" style="${style}" title="${esc(title)}">${c}</div>`;
    }
  }
  return `${html}</div>`;
}

function legend(m) {
  return `<div class="legend"><span><i class="bg-raise"></i>${t('lgRaise')} ${Math.round(m.r)}%</span>`
    + `<span><i class="bg-call"></i>${t('lgCall')} ${Math.round(m.c)}%</span>`
    + `<span><i class="bg-fold"></i>${t('lgFold')} ${Math.round(m.f)}%</span></div>`;
}

function renderFeedback(d, h, q) {
  const A = S.ans;
  const [idx, , , , , spot] = q;
  const a = h.a[idx];
  const bot = d.bot;
  const cls = handClass(h.h[h.hero]);
  const mine = yourActText(A.kind, A.to, q);
  let html = A.same ? `<div class="verdict ok">${t('same', { bot })}</div>`
    : A.gtoOk ? `<div class="verdict mix">${t('diffGtoOk', { bot })}</div>`
      : A.inMix ? `<div class="verdict mix">${t('inMix', { bot })}</div>`
        : `<div class="verdict bad">${t('diff', { bot })}</div>`;
  html += `<p class="cmp">${t('youDid', { a: esc(mine) })}<br><b>${t('botDid', { bot, a: actText(a) })}</b></p>`;
  if (A.same && A.frac != null && a[5] && a[1] > 0) { // preflop sizes are clearer in bb, shown above
    html += `<p class="cmp">${t('sizeCmp', { a: Math.round(A.frac * 100), bot, b: Math.round(a[5] * 100) })}</p>`;
    if (a[2] === 'r') html += `<p class="note">${t('sizeNoteRaise')}</p>`;
  }
  if (A.gto) html += renderGto(d, h, A);
  else if (a[1] > 0) html += `<p class="note">${t('gtoMissing')}</p>`;
  if (A.mix) {
    const m = mixParts(A.mix.f);
    html += `<p class="cmp">${t('mixHead', { bot, cls, spot: esc(spotName(spot, h)), n: A.mix.n })}</p>`;
    html += `<div class="mixbar">${m.r ? `<span class="bg-raise" style="width:${m.r}%"></span>` : ''}`
      + `${m.c ? `<span class="bg-call" style="width:${m.c}%"></span>` : ''}${m.f ? `<span class="bg-fold" style="width:${m.f}%"></span>` : ''}</div>`;
    html += legend(m);
    if (A.inMix) html += `<p class="note">${t('partOfMix', { p: Math.round((100 * A.mix.mine) / A.mix.n) })}</p>`;
    else if (!A.same) html += `<p class="note">${t('neverDoes', { bot })}</p>`;
  }
  if (spot && d.grids[spot]) {
    html += `<div class="range"><h3>${t('rangeHead', { bot, spot: esc(spotName(spot, h)) })}</h3>${renderRange(d, spot, cls)}`
      + `<p class="note">${t('rangeNote')}</p></div>`;
  }
  const key = mistakeKey(h, q);
  const go = !S.hand ? `<button class="btn primary" data-act="next">${t('next')}</button>`
    : `<button class="btn primary" data-act="continue">${t(S.cur[1] + 1 < h.q.length ? 'cont' : 'toResult')}</button>`;
  html += `<div class="followup">${go}`
    + `<button class="btn" data-act="toggle-mistake">${t(hasMistake(key) ? 'removeMistake' : 'addMistake')}</button>`
    + `${S.flash ? `<span class="flash">${esc(S.flash)}</span>` : ''}</div>`;
  if (S.hand && S.cur[1] === 0) html += `<p class="note">${t('handNote', { bot })}</p>`;
  return html;
}

const MARK = { ok: '✓', mix: '≈', bad: '✗' };

// Your answers, shown next to the bot's own actions in the hand log.
function handNotes(h) {
  const notes = {};
  if (!S.hand) return notes;
  for (const [qi, r] of Object.entries(S.hand.results)) {
    const q = h.q[qi];
    notes[q[0]] = `<span class="badge ${r.v}">${MARK[r.v]} ${esc(t('youDid', { a: yourActText(r.kind, r.to, q) }))}</span>`;
  }
  return notes;
}

function renderSummary(d, h) {
  const bot = d.bot;
  const res = S.hand.results;
  const answered = Object.values(res);
  const m = answered.filter((r) => r.v === 'ok').length;
  const cols = t('sumCols');
  let rows = '';
  h.q.forEach((q, qi) => {
    const a = h.a[q[0]];
    const r = res[qi];
    rows += `<tr><td>${t(`street${a[1]}`)}</td><td>${r ? esc(yourActText(r.kind, r.to, q)) : `<span class="muted">${t('skipped')}</span>`}</td>`
      + `<td>${actText(a)}</td><td class="v ${r ? r.v : ''}">${r ? MARK[r.v] : ''}</td></tr>`;
  });
  const net = h.net[h.hero];
  let html = `<h2>${t('summaryHead', { m, n: answered.length, bot })}</h2>`
    + `<p class="cmp">${t('summaryNet', { bot, x: `<span class="num ${net > 0 ? 'win' : net < 0 ? 'lose' : ''}">${net > 0 ? '+' : ''}${bb(net)}</span>` })}</p>`
    + `<table class="sum"><thead><tr><th>${cols[0]}</th><th>${cols[1]}</th><th>${esc(cols[2].replace('{bot}', bot))}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
  const lastBot = h.a.reduce((k, a, i) => (a[0] === h.hero ? i : k), -1);
  if (h.a[lastBot][2] === 'f' && !h.q.some((q) => q[0] === lastBot)) html += `<p class="note">${t('autoFoldNote', { bot })}</p>`;
  html += `<div class="followup"><button class="btn primary" data-act="next">${t('nextHand')}</button>`
    + `<button class="btn" data-act="replay">${t('replayHand')}</button></div>`;
  return html;
}

function renderStats() {
  const d = S.data[S.bot];
  const mine = stats()[S.bot] || {};
  let rows = '';
  let tn = 0;
  let tm = 0;
  for (let st = 0; st < 4; st++) {
    const [n, m] = mine[st] || [0, 0];
    tn += n; tm += m;
    rows += `<tr><td>${t(`street${st}`)}</td><td>${n}</td><td>${n ? `${m} (${Math.round((100 * m) / n)}%)` : '–'}</td></tr>`;
  }
  rows += `<tr><td><b>${t('total')}</b></td><td><b>${tn}</b></td><td><b>${tn ? `${tm} (${Math.round((100 * tm) / tn)}%)` : '–'}</b></td></tr>`;
  $('stats').innerHTML = `<h2>${t('statsHead', { bot: d ? d.bot : '' })}</h2>`
    + `<table class="stats"><thead><tr><th>${t('colStreet')}</th><th>${t('colPlayed')}</th><th>${t('colMatched')}</th></tr></thead><tbody>${rows}</tbody></table>`
    + `<p><button class="ghost" id="reset" type="button">${t(S.resetArmed ? 'resetConfirm' : 'reset')}</button></p>`;
}

function renderSync() {
  const el = $('sync');
  if (!el) return;
  const n = countMistakes();
  let html = `<h2>${t('syncHead')}</h2><p class="note">${t('syncIntro', { n })}</p>`
    + `<div class="actions"><button class="btn" type="button" data-act="export-mistakes">${t('exportBtn')}</button>`
    + `<button class="btn" type="button" data-act="import-mistakes">${t('importBtn')}</button>`
    + '<input type="file" id="import-file" accept=".json,application/json" hidden></div>';
  if (!SYNC.supported) html += `<p class="note">${t('syncUnsupported')}</p>`;
  else if (SYNC.state === 'on') {
    const time = SYNC.last ? SYNC.last.toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
    html += `<p class="sync-on">${t('syncOn', { name: esc(SYNC.handle.name), time })}</p>`
      + `<div class="actions"><button class="btn ghost" type="button" data-act="sync-now">${t('syncNowBtn')}</button>`
      + `<button class="btn ghost" type="button" data-act="sync-disconnect">${t('syncOffBtn')}</button></div>`;
  } else if (SYNC.state === 'ask' || SYNC.state === 'error') {
    if (SYNC.state === 'error') html += `<p class="err">${t('syncError', { err: esc(SYNC.err) })}</p>`;
    html += `<div class="actions"><button class="btn primary" type="button" data-act="sync-reconnect">${t('syncAgainBtn', { name: esc(SYNC.handle ? SYNC.handle.name : '') })}</button>`
      + `<button class="btn ghost" type="button" data-act="sync-disconnect">${t('syncOffBtn')}</button></div>`;
    if (SYNC.state === 'ask') html += `<p class="note">${t('syncAsk')}</p>`;
  } else {
    html += `<div class="actions"><button class="btn" type="button" data-act="sync-connect">${t('syncBtn')}</button></div>`
      + `<p class="note">${t('syncHow')}</p>`;
  }
  if (S.syncMsg) html += `<p class="flash">${esc(S.syncMsg)}</p>`;
  el.innerHTML = html;
}

const ISSUES = 'https://github.com/ziyang-arch/pokerlab/issues/new';
// A new-issue link with the hand on screen and the page version filled in, so a report can be traced.
function issueUrl() {
  const h = S.cur && S.data[S.bot] ? S.data[S.bot].hands[S.cur[0]] : null;
  const app = document.querySelector('script[src*="app.js"]');
  const v = ((app && app.src.match(/v=([0-9a-f]+)/)) || [])[1] || '-';
  const info = [`bot=${S.bot}`, `format=${S.format}`, `mode=${S.mode}`,
    `street=${S.format === 'hand' ? S.handStreet : S.street}`,
    h && `hand=${h.id}`, h && `decision=${S.cur[1] + 1}`, `lang=${lang}`, `app=${v}`].filter(Boolean).join(' · ');
  return `${ISSUES}?body=${encodeURIComponent(`${t('issueBody')}\n\n\n---\n${t('issueInfo')} ${info}\n`)}`;
}

function repoBase() {
  // On GitHub Pages (user.github.io/repo/), link to the rendered Markdown on github.com.
  const host = location.hostname;
  if (host.endsWith('.github.io')) {
    const user = host.split('.')[0];
    const repo = location.pathname.split('/').filter(Boolean)[0];
    if (repo) return `https://github.com/${user}/${repo}/blob/main/`;
  }
  return '';
}

function renderStatic() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('title');
  $('title').textContent = t('title');
  $('tagline').textContent = t('tagline');
  $('lang').textContent = lang === 'zh' ? 'EN' : '中文';
  $('home').textContent = t('home');
  $('home').title = t('homeTitle');
  $('lbl-bot').textContent = t('lblBot');
  $('lbl-street').textContent = t(S.format === 'hand' ? 'lblReach' : 'lblStreet');
  $('lbl-mode').textContent = t('lblMode');
  $('bot').innerHTML = S.index.map((e) => {
    const fmt = lang === 'zh' ? (e.key === 'pluribus' ? '6 人桌 · 100bb' : '单挑 · 200bb') : e.format;
    return `<option value="${e.key}"${e.key === S.bot ? ' selected' : ''}>${esc(e.bot)} · ${esc(fmt)}</option>`;
  }).join('');
  $('street').innerHTML = S.format === 'hand'
    ? Object.keys(HAND_STREETS).map((k) => `<option value="${k}"${k === S.handStreet ? ' selected' : ''}>${t(`hs_${k}`)}</option>`).join('')
    : Object.keys(STREET_SETS).map((k) => `<option value="${k}"${k === S.street ? ' selected' : ''}>${t(`s_${k}`)}</option>`).join('');
  const nm = (mistakes()[S.bot] || []).length;
  $('mode').innerHTML = `<option value="random"${S.mode === 'random' ? ' selected' : ''}>${t('m_random')}</option>`
    + `<option value="mistakes"${S.mode === 'mistakes' ? ' selected' : ''}>${t('m_mistakes', { n: nm })}</option>`
    + `<option value="gto"${S.mode === 'gto' ? ' selected' : ''}>${t('m_gto', { n: (S.data[S.bot] || {}).gtoCount || 0 })}</option>`;
  $('lbl-format').textContent = t('lblFormat');
  $('format').innerHTML = ['hand', 'spot']
    .map((k) => `<option value="${k}"${k === S.format ? ' selected' : ''}>${t(`f_${k}`)}</option>`).join('');
  $('session').textContent = t(S.format === 'hand' ? 'sessionHands' : 'session',
    { m: S.session.m, n: S.session.n, pool: S.pool.length.toLocaleString() });
  $('how-head').textContent = t('howHead');
  $('how').textContent = t('how');
  $('keys').textContent = t('keys');
  const base = repoBase();
  $('learn').innerHTML = `<h2>${t('learnHead')}</h2><div class="learn-links">${t('links')
    .map(([path, label]) => `<a href="${base}${path}">${esc(label)}</a>`).join('')}</div>`;
  $('credits').textContent = t('credits');
  $('issue').textContent = t('issue');
  $('issue').href = issueUrl();
  $('issue-hint').textContent = t('issueHint');
}

function render() {
  renderStatic();
  const d = S.data[S.bot];
  if (!d) return;
  renderStats();
  renderSync();
  if (!S.cur) {
    const empty = { mistakes: 'emptyMistakes', gto: 'emptyGto' }[S.mode] || (S.format === 'hand' ? 'emptyHands' : 'emptyPool');
    $('hand').innerHTML = `<p class="empty-state">${t(empty)}</p>`;
    $('panel').innerHTML = '';
    return;
  }
  const h = d.hands[S.cur[0]];
  const q = h.q[S.cur[1]];
  if (S.hand) {
    // Whole hand: cards stay hidden until the end; after each answer the log stops at the bot's action.
    const notes = handNotes(h);
    let view;
    if (S.hand.done) view = renderHand(h, null, { notes });
    else if (S.ans) view = renderHand(h, q[0] + 1, { pending: false, notes });
    else view = renderHand(h, q[0], { notes });
    $('hand').innerHTML = view;
    $('hand').classList.toggle('revealed', S.hand.done);
    $('panel').innerHTML = S.hand.done ? renderSummary(d, h) : S.ans ? renderFeedback(d, h, q) : renderDecision(h, q);
    return;
  }
  $('hand').innerHTML = renderHand(h, S.ans ? null : q[0]);
  $('hand').classList.toggle('revealed', !!S.ans);
  $('panel').innerHTML = S.ans ? renderFeedback(d, h, q) : renderDecision(h, q);
}

/* ---------- events ---------- */
function customSubmit(e) {
  e.preventDefault();
  const d = S.data[S.bot];
  const h = d.hands[S.cur[0]];
  const q = h.q[S.cur[1]];
  const [, , call, stack, sb] = q;
  let v = parseFloat($('custom-bb').value);
  if (!Number.isFinite(v)) return;
  if (call === 0) {
    if (v < Math.min(1, stack) || v > stack + 1e-9) { S.err = t('errBet', { max: bb(stack) }); render(); return; }
    answer('bet', r2(v));
  } else {
    const maxTo = r2(stack + (sb - call));
    if (v <= sb || v > maxTo + 1e-9) { S.err = t('errRaise', { min: bb(sb), max: bb(maxTo) }); render(); return; }
    v = r2(v);
    answer('raise', v);
  }
}

function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'continue' || (act === 'skip' && S.hand)) { advance(); return; }
  if (act === 'replay') { replayHand(); return; }
  if (act === 'next' || act === 'skip') { next(); return; }
  if (act === 'toggle-mistake') {
    const h = S.data[S.bot].hands[S.cur[0]];
    const key = mistakeKey(h, h.q[S.cur[1]]);
    setMistake(key, !hasMistake(key));
    S.flash = '';
    render();
    return;
  }
  const tools = {
    'export-mistakes': exportMistakes,
    'import-mistakes': () => $('import-file').click(),
    'sync-connect': syncConnect,
    'sync-reconnect': syncReconnect,
    'sync-now': syncNow,
    'sync-disconnect': syncDisconnect,
  };
  if (tools[act]) { tools[act](); return; }
  if (act === 'bet' || act === 'raise') { answer(act, parseFloat(el.dataset.to)); return; }
  if (GROUP[act]) answer(act);
}

function onKey(e) {
  const tgt = e.target;
  if ((tgt instanceof Element && tgt.matches('input, select, textarea')) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  const go = k === 'enter' || k === ' ' || k === 'n';
  if (S.ans || (S.hand && S.hand.done)) {
    if (go) { e.preventDefault(); if (S.ans && S.hand) advance(); else next(); }
    return;
  }
  if (!S.cur) return;
  const panel = $('panel');
  const click = (sel) => { const b = panel.querySelector(sel); if (b) { e.preventDefault(); b.click(); } };
  if (k === 'f') click('[data-act="fold"]');
  else if (k === 'c' || k === 'x') click('[data-act="call"], [data-act="check"]');
  else if (k === 's') click('[data-act="skip"]');
  else if (/^[1-9]$/.test(k)) {
    const b = panel.querySelectorAll('.size')[Number(k) - 1];
    if (b) { e.preventDefault(); b.click(); }
  }
}

async function init() {
  renderStatic();
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  document.addEventListener('submit', (e) => { if (e.target.id === 'custom') customSubmit(e); });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'import-file' && e.target.files[0]) importMistakes(e.target.files[0]);
  });
  // Coming back to the tab: pick up changes another tab or computer wrote to the synced file.
  window.addEventListener('focus', () => { if (SYNC.state === 'on') syncNow(); });
  syncInit();
  $('lang').addEventListener('click', () => { lang = lang === 'zh' ? 'en' : 'zh'; save('lang', lang); render(); });
  $('bot').addEventListener('change', (e) => { S.bot = e.target.value; save('bot', S.bot); S.mode = 'random'; loadBot().catch(fail); });
  $('street').addEventListener('change', (e) => {
    if (S.format === 'hand') { S.handStreet = e.target.value; save('handStreet', S.handStreet); } else { S.street = e.target.value; save('street', S.street); }
    buildPool(); next();
  });
  $('mode').addEventListener('change', (e) => { S.mode = e.target.value; buildPool(); next(); });
  $('format').addEventListener('change', (e) => { S.format = e.target.value; save('format', S.format); buildPool(); next(); });
  document.addEventListener('click', (e) => {
    if (e.target.id !== 'reset') { if (S.resetArmed) { S.resetArmed = false; renderStats(); } return; }
    if (!S.resetArmed) { S.resetArmed = true; renderStats(); return; }
    const all = stats(); delete all[S.bot]; save('stats', all);
    S.resetArmed = false; S.session = { n: 0, m: 0 }; render();
  });
  try {
    S.index = await fetchJson('web/data/index.json', { cache: 'no-cache' }); // always revalidate: it versions the data
    if (!S.index.some((e) => e.key === S.bot)) S.bot = S.index[0].key;
    await loadBot();
  } catch (err) { fail(err); }
}
function fail(err) {
  console.error(err);
  $('hand').innerHTML = `<p class="err">${esc(t('loadError'))}</p>`;
}

init();
