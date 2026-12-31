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
// Whole hands, 打到: the street a hand must be played to (by anyone: boardStreet below).
const HAND_STREETS = { all: [0, 1, 2, 3], flop: [1, 2, 3], turn: [2, 3], river: [3] };
// The last street of a hand's board (0 preflop .. 3 river): whole-hand practice's 打到 filter is on this, so a hand
// counts whether or not the bot was still in it. Filtering on the bot's own decisions would give answers away:
// in hands where it decides on the flop, it never folds before the flop.
const boardStreet = (h) => ({ 0: 0, 3: 1, 4: 2, 5: 3 })[h.b.length / 2] ?? 0;
const PRE_GROUPS = ['PP', 'pp', 'BW', 'As', 'SC', 'X']; // hand-strength filter, see pokerlab/handtype.py
const POST_GROUPS = ['S', 'T', 'M', 'D', 'A'];
const GROUP = { f: 'fold', x: 'passive', c: 'passive', b: 'aggressive', r: 'aggressive',
  fold: 'fold', check: 'passive', call: 'passive', bet: 'aggressive', raise: 'aggressive' };
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };

const T = {
  zh: {
    title: '扑克 AI 训练场',
    tagline: '坐在超人 AI 的座位上做决定，再看它当时是怎么打的。',
    home: '← 主页', homeTitle: '回到我的个人主页',
    lblBot: '对象', lblStreet: '街', lblMode: '模式',
    prosGroup: '{bot} 牌局里的职业玩家（数据里的化名）', proOpt: '{n} 手 · 入池 {v}% · 加注 {p}%',
    gtoMissingPro: '这一手没有 GTO 解：求解器只算了 {of} 的决定。',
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
    errBet: '下注要在 1bb 到 {max} 之间', errRaise: '加注要大于 {min}，最多 {max}', errRaiseMin: '加注至少到 {min}，最多 {max}',
    same: '✓ 和 {bot} 同类动作', diff: '✗ 和 {bot} 不同', inMix: '≈ 不一样，但也在 {bot} 的混合策略里',
    youDid: '你：{a}', botDid: '{bot}：{a}',
    sizeCmp: '尺度：你 {a}% · {bot} {b}%（占底池）', sizeNoteRaise: '加注按“加注幅度 ÷ 跟注后底池”算。',
    mixHead: '{bot} 拿 {cls} 在「{spot}」的全部记录（{n} 次）：',
    seatFew: '{bot} 在 {pos} 面对加注时拿 {cls} 只有 {k} 次，太少，所以用 HJ、CO、BTN 三个位置合并的记录。',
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
    statsLog: '练习报告里有 {n} 个逐题记录的回答（{date}起）；更早的练习只有上面的总数。',
    statsLogNone: '从现在起每个回答都会逐题记进练习报告；更早的练习只有上面的总数。', statsReport: '查看练习报告 →',
    streak: '连续练习 <b>{n}</b> 天', streakToday: '，今天还没练：答一题就接上', streakShort: ' · 连续 {n} 天',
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
    disclaimer: '个人学习项目，仅供练习：不涉及真钱，请不要在真钱牌局中边打边用。与 Pluribus、DeepStack 的作者及其所属机构（Meta、卡内基梅隆大学、阿尔伯塔大学等）无关。',
    spot: { 'vs open: BB': 'BB 面对一个加注', 'vs open: all': '面对一个加注（不在大盲）', 'vs open: SB': '小盲面对一个加注',
      'vs open: IP': '有位置面对一个加注（HJ/CO/BTN 合并）', 'vs open: HJ': 'HJ 面对一个加注', 'vs open: CO': 'CO 面对一个加注',
      'vs open: BTN': 'BTN 面对一个加注', 'vs 3-bet: as opener': '开池后面对 3-bet', rfi: '{pos} 率先入池' },
    sample: '（随机抽样 {n} 手）',
    lblFormat: '练法', f_hand: '整手（从头打到尾）', f_spot: '单题',
    lblReach: '打到', hs_all: '全部手牌', hs_flop: '至少到翻牌', hs_turn: '至少到转牌', hs_river: '至少到河牌',
    sessionHands: '本次 {m}/{n} 一致 · 可练 {pool} 手',
    step: '第 {k} 个决定',
    cont: '继续这一手 →', toResult: '看这一手的结果 →', nextHand: '下一手 →', replayHand: '重打这一手',
    prevHead: '前面几步的分析', prevStep: '第 {k} 步 · {street}　你：{a}　{bot}：{b}',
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
    gBs: '下注 {x}',
    leakOnly: '只练：{c}', leakClear: '不再只练这一类',
    lblStrength: '牌力', st_all: '全部牌力', stPre: '翻前起手牌', stPost: '翻后牌力',
    g_PP: '大对子 TT+', g_pp: '中小对子 22–99', g_BW: '大牌（两张都 ≥ T）', g_As: '同花 A（A2s–A9s）',
    g_SC: '同花连张（含隔一张）', g_X: '其他起手牌',
    g_S: '强成牌（两对以上）', g_T: '超对 / 顶对', g_M: '中小对子', g_D: '听牌（没成对）', g_A: '空气（高牌）',
    mc_hc: '高牌', mc_board: '只用公共牌', mc_up: '低于牌面的口袋对', mc_mpp: '牌面中间的口袋对', mc_bp: '底对',
    mc_mp: '中对', mc_tp: '顶对', mc_tpk: '顶对（踢脚 {k}）', mc_op: '超对', mc_2p: '两对', mc_trips: '明三条',
    mc_set: '暗三条', mc_st: '顺子', mc_fl: '同花', mc_fh: '葫芦', mc_quads: '四条', mc_sf: '同花顺',
    dr_nfd: '坚果同花听牌', dr_fd: '同花听牌', dr_oe: '两头顺子听牌', dr_gs: '卡顺听牌',
    anHead: '牌面分析', anHand: '你的牌', anOdds: '底池赔率', anEq: '胜率', anOuts: 'Outs', anMdf: '防守频率',
    anPreHand: '{cls}，属于“{g}”',
    anOddsTxt: '要跟 {c}，跟完底池是 {t}：胜率至少要 {n}% 才不亏（{c} ÷ {t}）。',
    anNoBet: '没人下注：可以过牌免费看牌，也可以主动下注。',
    anEqTxt: '对对手此刻的范围约 {e}%（求解器估算，按发完公共牌摊牌算）。',
    anEqOk: '{e}% ≥ {n}%：只看直接赔率，跟注就不亏。',
    anEqBad: '{e}% < {n}%：只看直接赔率，跟注会亏，要靠后面多赢回来（隐含赔率）。',
    anOutsGroup: '成{x} {n} 张',
    anOutsP1: '共 {n} 张，下一张就中的概率 {a}%。',
    anOutsP2: '共 {n} 张，下一张就中的概率 {a}%；转牌和河牌两张里中的概率 {b}%（要看到两张牌才算）。',
    anOutsRule: '速算：outs × 2 ≈ 下一张中的概率，outs × 4 ≈ 两张里中的概率。有些 outs 帮你的同时也可能帮对手。',
    anNoOuts: '没有能让这手牌明显变好的牌。',
    anMdfTxt: '对手下注 {b} 进 {p} 的底池：你的整个范围至少要继续 {m}%，否则对手拿任何牌诈唬都能赚（最小防守频率）。',
    whyHead: '为什么这么打',
    whyMix: 'GTO 拿这手牌混着打：{a} {p}%，{b} {q}%。两种打法的 EV 只差 {x}，几乎一样好；混着用，对手就猜不透你的牌。',
    whyMixWide: 'GTO 拿这手牌混着打：{a} {p}%，{b} {q}%。按这里的求解两者 EV 相差 {x}，这个差距多半来自求解的误差。',
    whyMain: 'GTO 拿这手牌 {p}% 的时候{a}。',
    whyValue: '价值：对对手范围的胜率有 {e}%，领先，下注能让更差的牌付钱。',
    whySemi: '半诈唬：现在胜率只有 {e}%，但有 {n} 张 outs。对手弃牌你直接赢；被跟注了，后面还可能追上。',
    whyBluff: '诈唬：没有成对，摊牌赢面不大（胜率 {e}%），这一注主要是让对手弃掉更好的牌。',
    whyThin: '中等牌力也下注：让更差的对子和高牌付钱，也不让对手的听牌免费看牌。',
    whySlow: '慢打：牌很强（胜率 {e}%），过牌能让对手的诈唬和更差的牌留在底池里。',
    whyControl: '控池：胜率 {e}%，有一定的摊牌价值，过牌争取便宜摊牌；这时下注，更好的牌会跟、更差的牌会弃。',
    whyFree: '免费看牌：没有成对但有听牌（胜率 {e}%，{n} 张 outs），过牌能免费看下一张。',
    whyGiveUp: '放弃主动：胜率低（{e}%），outs 也不多，下注很难让对手弃掉更好的牌。',
    whyCallOk: '跟注：胜率 {e}% 高于需要的 {n}%。',
    whyCallStrong: '牌很强却不加注：让对手手里的诈唬继续下注。',
    whyCallImplied: '胜率 {e}% 低于直接赔率要的 {n}%，GTO 仍然跟注：后面的街还能赢更多（隐含赔率），而且整个范围要防守得够多，否则对手可以随便诈唬。',
    whyFoldOuts: '弃牌：胜率 {e}% 不到需要的 {n}%，outs 也补不上差距。',
    whyFold: '弃牌：胜率 {e}% 不到需要的 {n}%，也没什么 outs。',
    whyRange: '对照：你的整个范围在这里{mix}。',
    whyBotOk: '{bot} 选了{a}：GTO 拿这手牌也会这样打（{p}%）。',
    whyBotSmall: '{bot} 选了{a}：GTO 很少这样打（{p}%），但 EV 只少 {x}，几乎一样好。',
    whyBotBad: '{bot} 选了{a}：GTO 很少这样打（{p}%），按这里的求解少赢 {x}。可能的原因：{bot} 每一步都自己实时搜索，它估计的双方范围和能用的下注尺寸都和这里的求解不同；这里的求解本身也有约 {acc}% 底池的误差。',
    whyOutsOnly: '只算听牌：下一张中的概率 {a}%，跟注需要 {n}%。',
    whyOutsEnough: '光靠 outs 就够跟注。',
    whyOutsShort: '光靠 outs 不够，要靠隐含赔率，或者这手牌现在已经领先。',
    whyNoGto: '这一步没有 GTO 解（多人底池或还没计算），下面只按赔率和 outs 分析。',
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
    // the table and the action line
    logHead: '行动线',
    tagF: '弃牌', tagX: '过牌', tagC: '跟注', tagB: '下注', tagR: '加注', tagAllin: '全下', tagTurn: '轮到你', tagActs: '待行动',
    srTable: '牌桌，{street}：{board}底池 {pot}。', srBoard: '公共牌 {c}，', srSeat: '{pos} {name}{you}：{parts}。',
    srYou: '（你）', srStack: '后手 {x}', srBet: '本街已下 {x}', srCards: '手牌 {c}', srFolded: '已弃牌', srAllin: '全下',
    srNet: '结果 {x}', srTurn: '轮到你。', srTurnOf: '轮到 {pos}。', srButton: '庄家位：{pos}。',
    foldMany: '弃牌', // several players folding in a row, one chip: "HJ CO 弃牌"
    // phones: the button the filters fold away behind, with the choices in use in short
    filtersBtn: '筛选', fs_hand: '整手', fs_spot: '单题', fsReach: '{x}', fsAllStreets: '全部街',
    fs_mistakes: '错题本', fs_gto: '有 GTO 解',
    navView: '练习、挑战赛和练习报告', navFilters: '筛选', // names of the two navigation landmarks, for screen readers
  },
  en: {
    title: 'Poker AI trainer',
    tagline: "Sit in a superhuman AI's seat, decide, then see what it did.",
    home: '← Home', homeTitle: 'Back to my homepage',
    lblBot: 'Player', lblStreet: 'Street', lblMode: 'Mode',
    prosGroup: "The pros in {bot}'s games (the data's pseudonyms)", proOpt: '{n} hands · VPIP {v}% · PFR {p}%',
    gtoMissingPro: 'No GTO answer: the solver ran on the decisions of {of} only.',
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
    errBet: 'A bet must be between 1bb and {max}', errRaise: 'A raise must be above {min} and at most {max}', errRaiseMin: 'A raise must be to at least {min} and at most {max}',
    same: '✓ Same kind of action as {bot}', diff: '✗ Different from {bot}', inMix: '≈ Different, but part of {bot}\'s mix',
    youDid: 'You: {a}', botDid: '{bot}: {a}',
    sizeCmp: 'Size: you {a}% · {bot} {b}% of the pot', sizeNoteRaise: 'Raises are measured as the raise increment ÷ the pot after calling.',
    mixHead: 'All of {bot}\'s hands with {cls} in "{spot}" ({n}):',
    seatFew: '{bot} held {cls} facing an open from the {pos} only {k} times, too few: these are HJ, CO and BTN together.',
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
    statsLog: 'The practice report has {n} answers logged one by one (since {date}); earlier practice has only the totals above.',
    statsLog_1: 'The practice report has 1 answer logged one by one (since {date}); earlier practice has only the totals above.',
    statsLogNone: 'From now on every answer is logged for the practice report; earlier practice has only the totals above.',
    statsReport: 'Open the practice report →',
    streak: 'Practised <b>{n}</b> days in a row', streak_1: 'Practised <b>1</b> day in a row', streakToday: '; not yet today: one answer keeps it going', streakShort: ' · {n} days in a row',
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
    disclaimer: 'A personal study project, for practice only: no real money is involved, and it is not for use during real-money games. Not affiliated with the authors of Pluribus or DeepStack or their institutions (Meta, Carnegie Mellon University, the University of Alberta and others).',
    spot: { 'vs open: BB': 'BB facing an open', 'vs open: all': 'facing an open (not BB)', 'vs open: SB': 'SB facing an open',
      'vs open: IP': 'facing an open in position (HJ/CO/BTN together)', 'vs open: HJ': 'HJ facing an open',
      'vs open: CO': 'CO facing an open', 'vs open: BTN': 'BTN facing an open', 'vs 3-bet: as opener': 'opener facing a 3-bet', rfi: '{pos} first in' },
    sample: ' (random sample of {n} hands)',
    lblFormat: 'Practice', f_hand: 'Whole hands', f_spot: 'Single spots',
    lblReach: 'Reaches', hs_all: 'all hands', hs_flop: 'the flop', hs_turn: 'the turn', hs_river: 'the river',
    sessionHands: 'Session {m}/{n} matched · {pool} hands',
    step: 'Decision {k}',
    cont: 'Continue the hand →', toResult: 'See how the hand ended →', nextHand: 'Next hand →', replayHand: 'Replay this hand',
    prevHead: 'The earlier steps', prevStep: 'Step {k} · {street} — You: {a} · {bot}: {b}',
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
    gBs: 'bet {x}',
    leakOnly: 'Only: {c}', leakClear: 'Stop practising only this kind',
    lblStrength: 'Hand', st_all: 'All hands', stPre: 'Preflop starting hands', stPost: 'Postflop strength',
    g_PP: 'Big pairs TT+', g_pp: 'Small pairs 22–99', g_BW: 'Broadways (both T+)', g_As: 'Suited aces A2s–A9s',
    g_SC: 'Suited connectors and gappers', g_X: 'Other starting hands',
    g_S: 'Strong (two pair+)', g_T: 'Overpair / top pair', g_M: 'Smaller pairs', g_D: 'Draws (no pair)', g_A: 'Air (high card)',
    mc_hc: 'high card', mc_board: 'playing the board', mc_up: 'pocket pair below the board',
    mc_mpp: 'pocket pair between board cards', mc_bp: 'bottom pair', mc_mp: 'middle pair', mc_tp: 'top pair',
    mc_tpk: 'top pair, {k} kicker', mc_op: 'overpair', mc_2p: 'two pair', mc_trips: 'trips', mc_set: 'set',
    mc_st: 'straight', mc_fl: 'flush', mc_fh: 'full house', mc_quads: 'quads', mc_sf: 'straight flush',
    dr_nfd: 'nut flush draw', dr_fd: 'flush draw', dr_oe: 'open-ended straight draw', dr_gs: 'gutshot',
    anHead: 'Analysis', anHand: 'Your hand', anOdds: 'Pot odds', anEq: 'Equity', anOuts: 'Outs', anMdf: 'Defence',
    anPreHand: '{cls}: {g}',
    anOddsTxt: 'Calling {c} makes the pot {t}: you need at least {n}% equity to break even ({c} ÷ {t}).',
    anNoBet: 'Nobody has bet: you can check for a free card or bet.',
    anEqTxt: "About {e}% against the opponent's range here (solver estimate, all cards dealt).",
    anEqOk: '{e}% ≥ {n}%: on direct odds alone, calling does not lose.',
    anEqBad: '{e}% < {n}%: on direct odds alone, calling loses; it needs to win more later (implied odds).',
    anOutsGroup: '{x}: {n}',
    anOutsP1: '{n} in all: {a}% to hit on the next card.',
    anOutsP2: '{n} in all: {a}% on the next card, {b}% by the river (if you see both cards).',
    anOutsRule: 'Shortcut: outs × 2 ≈ the chance on one card, outs × 4 ≈ on two. Some outs can also help the opponent.',
    anNoOuts: 'No card makes this hand much better.',
    anMdfTxt: 'The opponent bet {b} into {p}: your whole range must continue at least {m}% of the time, or any two cards bluff profitably (minimum defence frequency).',
    whyHead: 'Why',
    whyMix: 'GTO mixes with this hand: {a} {p}%, {b} {q}%. The two are within {x} in EV, nearly as good; mixing keeps your hand hidden.',
    whyMixWide: 'GTO mixes with this hand: {a} {p}%, {b} {q}%. By this solve they differ by {x} in EV, a gap that most likely comes from the solve\'s own error.',
    whyMain: 'GTO plays this hand: {a} {p}% of the time.',
    whyValue: "Value: {e}% equity against the opponent's range, ahead; a bet gets paid by worse hands.",
    whySemi: 'Semi-bluff: only {e}% equity now, but {n} outs. A fold wins at once; after a call you can still outdraw.',
    whyBluff: 'Bluff: no pair, so showdown is a long shot ({e}%); the bet is mainly there to fold out better hands.',
    whyThin: 'A medium hand that still bets: worse pairs and high cards pay, and draws do not see a free card.',
    whySlow: "Slow play: a strong hand ({e}%), and a check keeps the opponent's bluffs and worse hands in.",
    whyControl: 'Pot control: {e}% equity and some showdown value; a check aims for a cheap showdown, while a bet would be called by better and fold out worse.',
    whyFree: 'Free card: no pair but a draw ({e}% equity, {n} outs); a check sees the next card for free.',
    whyGiveUp: 'Giving up: low equity ({e}%) and few outs, so a bet rarely folds out better hands.',
    whyCallOk: 'Call: {e}% equity is more than the {n}% needed.',
    whyCallStrong: ' Strong, yet no raise: let the opponent keep bluffing.',
    whyCallImplied: 'Equity {e}% is below the {n}% the direct odds need, yet GTO calls: there is more to win on later streets (implied odds), and the range has to defend enough or any bluff profits.',
    whyFoldOuts: 'Fold: {e}% equity is short of the {n}% needed, and the outs do not make up for it.',
    whyFold: 'Fold: {e}% equity is short of the {n}% needed, with few outs.',
    whyRange: 'For comparison, your whole range here: {mix}.',
    whyBotOk: '{bot} chose {a}: GTO plays this hand that way too ({p}%).',
    whyBotSmall: '{bot} chose {a}: GTO rarely does ({p}%), but it costs only {x}, nearly as good.',
    whyBotBad: '{bot} chose {a}: GTO rarely does ({p}%), and by this solve it gives up {x}. Possible reasons: {bot} runs its own real-time search at every decision, with its own estimate of both ranges and its own bet sizes; this solve also has an error of about {acc}% of the pot.',
    whyOutsOnly: 'Counting the draw only: {a}% to hit on the next card, against the {n}% a call needs. ',
    whyOutsEnough: 'The outs alone justify a call.',
    whyOutsShort: 'The outs alone do not; a call needs implied odds or a hand that is already ahead.',
    whyNoGto: 'No GTO answer here (multiway pot, or not solved yet), so this goes by odds and outs only.',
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
    // the table and the action line
    logHead: 'Action',
    tagF: 'Fold', tagX: 'Check', tagC: 'Call', tagB: 'Bet', tagR: 'Raise', tagAllin: 'All-in', tagTurn: 'To act', tagActs: 'To act',
    srTable: 'Table, {street}: {board}pot {pot}.', srBoard: 'board {c}, ', srSeat: '{pos} {name}{you}: {parts}.',
    srYou: ' (you)', srStack: 'stack {x}', srBet: '{x} in front on this street', srCards: 'cards {c}', srFolded: 'folded', srAllin: 'all-in',
    srNet: 'result {x}', srTurn: 'Your turn.', srTurnOf: '{pos} to act.', srButton: 'Button: {pos}.',
    foldMany: 'fold',
    filtersBtn: 'Filters', fs_hand: 'Whole hands', fs_spot: 'Single spots', fsReach: 'reaches {x}', fsAllStreets: 'all streets',
    fs_mistakes: 'Mistakes', fs_gto: 'GTO spots',
    navView: 'Practice, challenge and practice report', navFilters: 'Filters',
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
  loading: {}, // loads in flight, by name ('index', or a bot's key): see loadOnce
  bot: load('bot', 'pluribus'),
  street: load('street', 'all'),
  handStreet: load('handStreet', 'flop'),
  strength: load('strength', 'all'), // 'all' or a group from PRE_GROUPS / POST_GROUPS
  leak: null, // a spot category to practise, from a challenge report (web/tourney.js)
  mode: 'random',
  format: load('format', 'hand'), // 'hand': play a whole hand, decision by decision; 'spot': single decisions
  pool: [],
  pos: 0,
  cur: null, // [hand index, quiz index]
  ans: null,
  hand: null, // whole-hand play: { results: {quiz index: {kind, to, v}}, done }
  syncMsg: '',
  session: { n: 0, m: 0 },
  err: null, // a message key and its values, e.g. ['errBet', { max: '99bb' }]
  customVal: '', // the custom size typed before an error, written back into the box
  flash: '', // a message key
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
/* Every practice answer, for a report on how you practise: {bot: [[time (ms), hand id, action index (q[0]),
   kind, to (bb, or null), 'h' whole hand | 's' single spot], ...]}, oldest first, at most PRACTICE_LOG_MAX
   per bot. The rest (Pluribus's action and chart, the GTO answer, the grade) is worked out again from the
   data when the report is drawn. Skipped decisions are not answers and are not kept. */
const PRACTICE_LOG_MAX = 20000;
function practiceLog() { return load('practiceLog', {}); }
function logAnswer(h, q, kind, to) {
  const all = practiceLog();
  const list = all[S.bot] || (all[S.bot] = []);
  list.push([Date.now(), h.id, q[0], kind, to == null ? null : r2(to), S.format === 'hand' ? 'h' : 's']);
  if (list.length > PRACTICE_LOG_MAX) list.splice(0, list.length - PRACTICE_LOG_MAX);
  save('practiceLog', all);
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
// The seats' names, small blind first (tables of other sizes than the bots': your own hands only, web/handhistory.js)
const positions = (n) => (n === 2 ? POSHU : n === 6 ? POS6 : HandHistory.seats(n).map(([nm]) => nm));
const split = (s) => (s.match(/../g) || []);
function cardHtml(c) {
  if (!c || c[0] === '?') return '<span class="c back">??</span>';
  const rank = c[0] === 'T' ? '10' : c[0];
  const cls = c[1] === 'c' ? 'c_' : c[1];
  return `<span class="c ${cls}">${rank}${SUIT[c[1]]}</span>`;
}
const cardsHtml = (s) => `<span class="cards">${split(s).map(cardHtml).join('')}</span>`;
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
/* A load shared while it is in flight (S.loading[name]): a second caller gets the same promise rather than fetch and
   parse the file again. The page can open straight into the challenge or the practice report while init is still
   loading the index and the hands: web/tourney.js tourneyLib waits for S.loading.index and S.loading.pluribus (both
   files used to be downloaded and kept twice). A failed load is forgotten, so that the next caller tries again. */
function loadOnce(name, f) {
  if (!S.loading[name]) S.loading[name] = f().finally(() => { delete S.loading[name]; });
  return S.loading[name];
}
const loadIndex = () => loadOnce('index', () => fetchJson('web/data/index.json', { cache: 'no-cache' })); // always revalidate: it versions the data
// A bot's hands (entry: its line in index.json), loaded once (S.loading[key] meanwhile) into S.data[key], with byId and gtoCount
function botData(entry) {
  const key = entry.key;
  if (S.data[key]) return Promise.resolve(S.data[key]);
  return loadOnce(key, async () => {
    const d = await fetchJson(`web/${entry.file}${entry.v ? `?v=${entry.v}` : ''}`); // v: content hash
    d.byId = new Map(d.hands.map((h, i) => [h.id, i]));
    d.gtoCount = d.hands.reduce((n, h) => n + h.q.filter((q) => h.g && h.g[q[0]]).length, 0);
    S.data[key] = d;
    return d;
  });
}
async function loadBot() {
  if (!S.data[S.bot]) {
    setHtml($('hand'), `<p class="muted">${t('loading')}</p>`);
    $('panel').innerHTML = ''; setHtml($('log'), ''); $('more').innerHTML = '';
    const entry = S.index.find((e) => e.key === S.bot) || S.index[0];
    S.bot = entry.key;
    await botData(entry);
    if (S.bot !== entry.key) return; // another bot was chosen meanwhile: its own load draws it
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
      if (!h.q.length || boardStreet(h) < reach[0]) return; // played to that street, by anyone (boardStreet)
      if (S.mode === 'gto' && !h.g) return;
      if (S.strength !== 'all' && !(PRE_GROUPS.includes(S.strength) ? h.pg === S.strength
        : h.q.some((q) => reach.includes(h.a[q[0]][1]) && strengthOk(h, q)))) return;
      // practising one kind of spot (a leak from a challenge report): hands with a decision of that kind
      if (S.leak && !h.q.some((q) => leakOk(h, q))) return;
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
      if (qi >= 0 && want.includes(h.a[h.q[qi][0]][1]) && strengthOk(h, h.q[qi])) pool.push([hi, qi]);
    }
  } else {
    const gtoOnly = S.mode === 'gto';
    d.hands.forEach((h, hi) => h.q.forEach((q, qi) => {
      if (want.includes(h.a[q[0]][1]) && (!gtoOnly || (h.g && h.g[q[0]])) && strengthOk(h, q)) pool.push([hi, qi]);
    }));
  }
  S.pool = shuffle(pool);
  S.pos = 0;
}
function next() {
  S.ans = null; S.err = ''; S.flash = ''; S.customVal = '';
  if (S.mode === 'mistakes') buildPool(); // the list changes as you answer
  const had = inPanel();
  if (!S.pool.length) { S.cur = null; render(); return; }
  if (S.pos >= S.pool.length) { shuffle(S.pool); S.pos = 0; }
  S.cur = [...S.pool[S.pos++]];
  S.hand = S.format === 'hand' ? { results: {}, done: false, open: [] } : null;
  render();
  focusPanel(had, 'h2');
  scrollToPlay($('main'));
}

/* Whole-hand play: go on to the bot's next decision in the same hand, or to the end of the hand. */
function advance() {
  const h = S.data[S.bot].hands[S.cur[0]];
  S.ans = null; S.err = ''; S.flash = ''; S.customVal = '';
  if (S.cur[1] + 1 < h.q.length) S.cur[1] += 1;
  else S.hand.done = true;
  const had = inPanel();
  render();
  focusPanel(had, 'h2');
  scrollToPlay($('main'));
}
function replayHand() {
  S.cur[1] = 0;
  S.ans = null; S.err = ''; S.flash = ''; S.customVal = '';
  S.hand = { results: {}, done: false, open: [] };
  const had = inPanel();
  render();
  focusPanel(had, 'h2');
  scrollToPlay($('main'));
}
/* Keyboard focus. #panel is drawn anew after every step, which would drop the focus to the top of the page.
   If it was in the panel, it goes back there: after an answer to the way on, after moving on to the new
   decision's heading (not a button, so that a second Enter does not act on the new spot). */
const inPanel = () => $('panel').contains(document.activeElement);
function focusPanel(had, sel) {
  const el = had && $('panel').querySelector(sel);
  if (el) el.focus({ preventScroll: true });
}
/* Scrolling. The table never changes height and the decision, the verdict and the summary all take the
   same place (the top of the right-hand column on a wide screen, just under the table on a phone), so
   nothing has to move unless the page was scrolled down, e.g. to read an analysis. */
// After continuing: the table and the next decision, if the page is scrolled past their top.
function scrollToPlay(el) {
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 8;
  if (window.scrollY > top + 1) window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}
// After answering: the verdict where the decision was, brought back into view if it went out of it.
function keepInView(el) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.top >= 0 && r.top <= window.innerHeight * 0.6) return;
  const wide = window.matchMedia('(min-width: 1024px)').matches; // phones: keep the bottom of the table in sight
  window.scrollTo({ top: Math.max(0, r.top + window.scrollY - (wide ? 8 : window.innerHeight * 0.2)), behavior: 'smooth' });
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
  const grid = spotGrid(d, h, spot);
  if (grid) {
    const f = grid[handClass(h.h[h.hero])];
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
  logAnswer(h, q, kind, to);
  const key = mistakeKey(h, q);
  // (messages are kept as keys, so that they follow a language switch)
  if (!same && !inMix && !gtoOk && !hasMistake(key)) { setMistake(key, true); S.flash = 'autoAdded'; }
  if (same && S.mode === 'mistakes' && hasMistake(key)) { setMistake(key, false); S.flash = 'removed'; }
  // (whole-hand play keeps the whole answer, to show this step's analysis again later: renderPrevSteps)
  if (S.hand) S.hand.results[S.cur[1]] = { kind, to, v: same ? 'ok' : gtoOk || inMix ? 'mix' : 'bad', ans: S.ans };
  S.err = ''; S.customVal = '';
  const had = inPanel();
  render();
  focusPanel(had, '.btn.primary');
  keepInView($('panel'));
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

/* The sizes on offer at quiz spot q: bets where the street has no bet yet, else raises. The big blind's option
   preflop (nothing to call, but the street has the big blind's bet) is a raise too, to at least twice the bet. least: the
   smallest bet, a big blind (1 unless the amounts are in another unit: a hand typed in). */
const bbOption = (q) => q[2] === 0 && q[4] > 0;
function presets(q, least = 1) {
  const [, pot, call, stack, sb] = q;
  const out = [];
  if (call === 0 && !bbOption(q)) {
    for (const p of [0.25, 0.33, 0.5, 0.75, 1, 1.5, 2]) {
      const to = r2(pot * p);
      if (to >= least && to < stack) out.push({ label: `${Math.round(p * 100)}%`, to });
    }
    out.push({ label: t('allin'), to: stack });
    return { kind: 'bet', list: out };
  }
  if (stack <= call) return { kind: 'raise', list: [] };
  const maxTo = r2(stack + (sb - call));
  const seen = new Set();
  const add = (label, to) => {
    to = r2(to);
    if ((call > 0 ? to > sb : to >= 2 * sb) && to < maxTo && !seen.has(to)) { seen.add(to); out.push({ label, to }); }
  };
  for (const m of [2, 2.5, 3, 4]) add(`${m}x`, sb * m);
  add(t('potRaise'), sb + pot + call);
  out.sort((x, y) => x.to - y.to);
  out.push({ label: t('allin'), to: maxTo });
  return { kind: 'raise', list: out };
}

/* ---------- rendering ---------- */
// The street on show when hand h is cut at action `upto` (null: all of it), as the table and the action line cut it.
function streetAt(h, upto, pending, street) {
  if (upto == null) return { 0: 0, 3: 1, 4: 2, 5: 3 }[split(h.b).length];
  return street != null ? street : h.a[pending ? upto : upto - 1][1];
}
// A hand shown down, in words: "一对 5", "two pair, 5s and 4s".
const hcText = (cat, top) => t('hc')[cat].replace('{0}', top[0] || '').replace('{1}', top[1] || '');

/* The table at one moment of hand h, cut the same way as renderHand: after actions 0..upto-1, or after all
   of them, with every card shown, when upto is null. pending: the bot is about to act at `upto`; street:
   the street on show, when h.a ends before it (the challenge's engine view); toAct: the seat about to act, when it
   is not the hero's (a hand typed in, web/entry.js). Per seat: chips behind (stack), chips in front on this street
   (bet), all chips put in (invested; antes too, where the hand has them: h.dead), folded, all-in, its last
   action on this street, and its cards when they are shown. Amounts in bb. At a quiz spot q (pending at
   q[0]), the bot's seat has stack q[3], the pot is q[1], the top bet is q[4] and the bot's bet q[4] - q[2]. */
function tableState(h, upto, { pending = true, street = null, toAct = h.hero } = {}) {
  const n = h.p.length;
  const pos = positions(n);
  const reveal = upto == null;
  const board = split(h.b);
  const acts = reveal ? h.a : h.a.slice(0, upto);
  const st = streetAt(h, upto, pending, street);
  const seats = h.p.map((name, s) => {
    const blind = Math.min(h.bl[s] || 0, h.s[s]);
    return { s, name, pos: pos[s], hero: s === h.hero, start: h.s[s], invested: blind + (h.dead ? h.dead[s] : 0), bet: st === 0 ? blind : 0,
      folded: false, allin: false, last: null, cards: reveal || s === h.hero ? h.h[s] : null, net: null };
  });
  for (const a of acts) {
    const p = seats[a[0]];
    p.invested += a[3];
    if (a[1] === st) { p.bet += a[3]; p.last = a; }
    if (a[2] === 'f') p.folded = true;
    if (a[6]) p.allin = true;
  }
  let pot = 0;
  let top = 0;
  for (const p of seats) {
    p.invested = r2(p.invested);
    p.bet = r2(p.bet);
    p.stack = r2(p.start - p.invested);
    if (p.stack <= 0.005 && !p.folded) p.allin = true;
    if (reveal && h.net) p.net = h.net[p.s] || 0;
    pot += p.invested;
    top = Math.max(top, p.bet);
  }
  pot = r2(pot);
  const bets = r2(seats.reduce((x, p) => x + p.bet, 0));
  return {
    n, street: st, reveal, seats, pot, // pot: every chip put in so far, the bets in front included
    collected: r2(pot - bets), // what sits in the middle: the pot before this street's bets
    top, // the highest bet on this street
    board: board.slice(0, [0, 3, 4, 5][st]),
    button: n === 2 ? 0 : n - 1, // seats run SB, BB, ..., BTN; heads-up the SB has the button
    toAct: !reveal && pending ? toAct : null,
  };
}

/* ---------- the table: a poker-client picture of one moment of the hand (tableState) ---------- */
/* Seats go round an oval clockwise in the order they act, with the bot's seat (yours) at the bottom, so
   6-max and heads-up both come out right: the seat r places after yours sits at angle 90° + r·360°/n
   (screen coordinates: 0° points right, 90° straight down). Each seat carries its unit vector as --ux/--uy;
   style.css turns it into the place of the seat (radii --rx/--ry), of the chips in front of it (--bx/--by)
   and of the dealer button (--dx/--dy), so the same markup draws a wide table on a laptop and a tall one
   on a phone. The picture is aria-hidden; a sentence summary stands in for it. */
function pcHtml(c) { // a playing card on the felt (bigger than the inline .c used in text); null or '??': its back
  if (!c || c[0] === '?') return '<span class="pc back"></span>';
  return `<span class="pc ${c[1] === 'c' ? 'c_' : c[1]}"><b>${c[0] === 'T' ? '10' : c[0]}</b><i>${SUIT[c[1]]}</i></span>`;
}
const cardText = (c) => `${c[0] === 'T' ? '10' : c[0]}${SUIT[c[1]]}`;
const signedBb = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${bb(Math.abs(x))}`;
// A little pile of chips: more of them for a bigger amount (the number next to it is the exact one).
function chipsHtml(x) {
  const k = x <= 1 ? 1 : x <= 3 ? 2 : x <= 10 ? 3 : x <= 30 ? 4 : 5;
  return `<span class="chips${x >= 30 ? ' big' : ''}">${'<i></i>'.repeat(k)}</span>`;
}
const unitVar = (a) => `--ux:${Math.cos(a).toFixed(3)};--uy:${Math.sin(a).toFixed(3)}`;

/* Same arguments as renderHand, so the table always shows the moment the action line stops at.
   meta: the caption instead of the hand id. */
function renderTable(h, upto, { pending = true, street = null, meta = null, toAct = h.hero } = {}) {
  const T = tableState(h, upto, { pending, street, toAct });
  const n = T.n;
  const sd = new Map();
  if (T.reveal) {
    for (const [s, cat, top, won] of h.sd) {
      sd.set(s, { desc: hcText(cat, top), won });
    }
  }
  const verb = { f: 'tagF', x: 'tagX', c: 'tagC', b: 'tagB', r: 'tagR' };
  const comma = lang === 'zh' ? '，' : ', ';
  let seats = '';
  let bets = '';
  let button = '';
  const sr = [t('srTable', { street: t(`street${T.street}`), pot: bb(T.pot),
    board: T.board.length ? t('srBoard', { c: T.board.map(cardText).join(' ') }) : '' })];
  T.seats.forEach((p) => {
    const r = (p.s - h.hero + n) % n;
    const a = Math.PI / 2 + (2 * Math.PI * r) / n;
    const turn = T.toAct === p.s;
    const res = T.reveal && p.net != null && h.net[p.s] != null; // null: not known (a challenge hand that stopped early)
    // which side of the table the seat is on (a phone puts its chips beside it); seats along the top
    // have their cards below the name plate, in front of them
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const side = ux < -0.2 ? 'sl' : ux > 0.2 ? 'sr' : 'sc';
    const cls = ['tb-seat', p.hero && 'hero', turn && 'turn', p.folded && 'out', res && p.net > 0 && 'won',
      r === 0 && 'me', side, uy < -0.8 && 'up', uy > 0.2 && 'lo'].filter(Boolean).join(' ');
    // cards: yours face up, the others face down while they are in the hand and gone once they fold;
    // at the end of the hand every seat's cards are shown
    let cards = '';
    if (p.cards) cards = split(p.cards).map(pcHtml).join('');
    else if (!p.folded) cards = pcHtml(null) + pcHtml(null);
    // under the name: chips behind and what the seat did on this street; at the end, its result
    let line;
    if (res) line = `<span class="net ${p.net > 0 ? 'win' : p.net < 0 ? 'lose' : ''}">${p.net ? signedBb(p.net) : '±0'}</span>`;
    else {
      const tag = turn ? `<span class="ttag turn">${t(p.hero ? 'tagTurn' : 'tagActs')}</span>`
        : p.folded ? `<span class="ttag k-f">${t('tagF')}</span>`
          : p.last ? `<span class="ttag k-${p.last[2]}">${t(verb[p.last[2]])}</span>` : '';
      line = `<span class="stk">${p.allin ? t('tagAllin') : bb(p.stack)}</span>${tag}`;
    }
    const show = sd.get(p.s);
    // chips in front of the seat, and the dealer button: on the felt (a wide table), or beside the name
    // plate (a phone's narrow one; style.css shows one or the other)
    const bet = !T.reveal && p.bet > 0 ? `${chipsHtml(p.bet)}<b>${bb(p.bet)}</b>` : '';
    seats += `<div class="${cls}" style="${unitVar(a)}"><div class="hole">${cards}</div><div class="plate">`
      + `<div class="l1"><span class="tpos">${p.pos}</span><span class="nm" title="${esc(p.name)}">${esc(p.name)}</span></div>`
      + `<div class="l2">${line}</div>${show ? `<div class="l3${show.won ? ' win' : ''}" title="${esc(show.desc)}">${esc(show.desc)}</div>` : ''}`
      + `${bet ? `<div class="pbet">${bet}</div>` : ''}${p.s === T.button ? '<span class="pbtn">D</span>' : ''}</div></div>`;
    if (bet) bets += `<div class="tb-bet ${side}${r === 0 ? ' me' : ''}" style="${unitVar(a)}">${bet}</div>`;
    // the dealer button turns from the seat towards the nearer of the table's top and bottom, clear of
    // the side seats' cards (above their plates) and of the chips (towards the middle); at the top and the
    // bottom it turns a little further, clear of a name plate that grows a line at the end of the hand
    const turnBy = (Math.abs(ux) < 0.2 ? 1 : Math.sign(ux * uy) || 1) * (n === 2 ? 0.5 : Math.abs(ux) < 0.2 ? 0.42 : 0.3);
    if (p.s === T.button) button = `<div class="tb-btn" style="${unitVar(a + turnBy)}">D</div>`;
    // the same seat in words
    const bits = [];
    if (p.cards) bits.push(t('srCards', { c: split(p.cards).map(cardText).join(' ') }));
    if (p.folded) bits.push(t('srFolded'));
    if (res) bits.push(t('srNet', { x: p.net ? signedBb(p.net) : '0' }));
    else if (!p.folded) {
      bits.push(p.allin ? t('srAllin') : t('srStack', { x: bb(p.stack) }));
      if (p.last) bits.push(actText(p.last));
      else if (p.bet > 0) bits.push(t('srBet', { x: bb(p.bet) }));
    }
    if (show) bits.push(show.desc + (show.won ? ` ${t('wins')}` : ''));
    // (the challenge already names your seat "you"; in a hand somebody shared, web/hands.js, the seat is not yours)
    sr.push(t('srSeat', { pos: p.pos, name: p.name, you: p.hero && ![t('tYouName'), t('mhHero')].includes(p.name) ? t('srYou') : '', parts: bits.join(comma) }));
  });
  sr.push(t('srButton', { pos: T.seats[T.button].pos }));
  if (T.toAct != null) sr.push(T.toAct === h.hero ? t('srTurn') : t('srTurnOf', { pos: T.seats[T.toAct].pos }));
  let board = '';
  for (let k = 0; k < 5; k++) board += T.board[k] ? pcHtml(T.board[k]) : '<span class="pc slot"></span>';
  const stack = new Set(h.s).size === 1 ? bb(h.s[0]) : '';
  const caption = meta != null ? esc(meta) : t(n === 2 ? 'handMetaHu' : 'handMeta', { id: esc(h.id), stack });
  return `<div class="hand-meta">${caption}</div>`
    + `<div class="tbl n${n}${T.reveal ? ' revealed' : ''}" aria-hidden="true"><div class="tb-rail"></div><div class="tb-felt"></div>`
    + `<div class="tb-mid"><div class="tb-board">${board}</div>`
    + `<div class="tb-pot">${T.reveal || T.collected > 0 ? chipsHtml(T.reveal ? T.pot : T.collected) : ''}<span>${t('pot')} <b>${bb(T.pot)}</b></span></div></div>`
    + `${bets}${button}${seats}</div>`
    + `<p class="sr-only">${esc(sr.join(' '))}</p>`;
}

/* The action line: the hand street by street, up to action `upto` (all of it, with the showdown and the
   result, when upto is null). pending: end with the bot's "?" (it is about to act at `upto`); otherwise end
   just after action upto - 1. notes: {action index: html} shown with an action (your answer in whole-hand
   play); street: the street being played (when h.a ends there). Players go by position, as on the table;
   a hover shows the name. Other players folding one after another share a chip ("HJ CO 弃牌"); the bot's
   own actions always have a chip of their own. */
function renderHand(h, upto, { pending = true, notes = {}, street = null, toAct = h.hero, head = true } = {}) {
  const n = h.p.length;
  const pos = positions(n);
  const reveal = upto == null;
  const board = split(h.b);
  const acts = reveal ? h.a : h.a.slice(0, upto);
  const last = streetAt(h, upto, pending, street);
  let html = head ? `<h2 class="log-head">${t('logHead')}</h2>` : ''; // (head false: inside another heading, e.g. the challenge's original hand)
  let pot = h.bl.reduce((acc, b, s) => acc + Math.min(b, h.s[s]) + (h.dead ? h.dead[s] : 0), 0);
  const live = new Set(h.p.map((_, i) => i));
  const otherFold = (j, st) => j < acts.length && acts[j][1] === st && acts[j][2] === 'f' && acts[j][0] !== h.hero && !notes[j];
  let i = 0;
  for (let st = 0; st <= last; st++) {
    const bd = board.slice(0, [0, 3, 4, 5][st]);
    html += `<section class="street"><header><span class="sname">${t(`street${st}`)}</span>`;
    if (bd.length) html += `<span class="board cards">${bd.map(cardHtml).join('')}</span>`;
    html += `<span class="pot">${t('potPlayers', { pot: bb(pot), n: live.size })}</span></header><ol class="acts">`;
    while (i < acts.length && acts[i][1] === st) {
      if (otherFold(i, st) && otherFold(i + 1, st)) { // a run of folds: one chip, the names in its hover
        const run = [];
        for (; otherFold(i, st); i++) { run.push(acts[i][0]); pot += acts[i][3]; live.delete(acts[i][0]); }
        html += `<li class="k-f" title="${esc(run.map((s) => `${pos[s]} ${h.p[s]}`).join(lang === 'zh' ? '、' : ', '))}">`
          + `<span class="pos">${run.map((s) => pos[s]).join(' ')}</span><span class="act">${t('foldMany')}</span></li>`;
        continue;
      }
      const a = acts[i];
      html += `<li class="k-${a[2]}${a[0] === h.hero ? ' hero' : ''}" title="${esc(h.p[a[0]])}"><span class="pos">${pos[a[0]]}</span>`
        + `<span class="act">${actText(a)}</span>${notes[i] || ''}</li>`;
      pot += a[3];
      if (a[2] === 'f') live.delete(a[0]);
      i++;
    }
    if (!reveal && pending && st === last) {
      html += `<li class="${toAct === h.hero ? 'hero ' : ''}you" title="${esc(h.p[toAct])}"><span class="pos">${pos[toAct]}</span><span class="act">?</span></li>`;
    }
    html += '</ol></section>';
  }
  if (reveal && (h.sd.length || h.net.some(Boolean))) { // how it ended: one chip per player with a result, the hands shown down first (names on hover, as above)
    const sd = new Map(h.sd.map(([s, cat, top]) => [s, hcText(cat, top)]));
    const seats = h.p.map((_, s) => s).filter((s) => sd.has(s) || h.net[s])
      .sort((x, y) => (sd.has(y) - sd.has(x)) || (h.net[y] - h.net[x]));
    html += `<div class="result"><h3>${h.sd.length ? `${t('showdown')} · ` : ''}${t('result')}</h3><ol class="acts">`;
    for (const s of seats) {
      const v = h.net[s] || 0;
      html += `<li class="${s === h.hero ? 'hero' : ''}" title="${esc(h.p[s])}"><span class="pos">${pos[s]}</span>`
        + `${sd.has(s) ? `${cardsHtml(h.h[s])}<span>${esc(sd.get(s))}</span>` : ''}`
        + `<b class="num ${v > 0 ? 'win' : v < 0 ? 'lose' : ''}">${signedBb(v)}</b></li>`;
    }
    html += '</ol></div>';
  }
  return html;
}

// A key hint inside a button, for the keyboard shortcuts (hidden on touch screens).
const kbd = (k) => `<kbd aria-hidden="true">${k}</kbd>`;

function renderDecision(h, q) {
  const [idx, pot, call, stack, sb] = q;
  const pos = positions(h.p.length)[h.hero];
  const street = h.a[idx][1];
  // Which decision of the hand this is, without how many there are: the total would tell you whether the bot
  // folds here (its last decision) or plays on.
  const step = S.hand ? `<span class="step">${t('step', { k: S.cur[1] + 1 })}</span>` : '';
  let html = `<h2 tabindex="-1">${t('yourTurn', { pos })} ${cardsHtml(h.h[h.hero])}${step}</h2>`;
  html += `<div class="facts"><span>${t('pot')} <b>${bb(pot)}</b></span><span>${t('toCall')} <b>${bb(call)}</b></span>`
    + `<span>${t('stack')} <b>${bb(stack)}</b></span></div>`;
  if (call > 0 && (street > 0 || sb > 1)) html += `<p class="hint">${t('potOdds', { p: Math.round((100 * call) / (pot + call)) })}</p>`;
  html += '<div class="actions">';
  if (call > 0) {
    html += `<button class="btn fold" data-act="fold">${t('bFold')}${kbd('F')}</button>`;
    const allin = stack <= call;
    html += `<button class="btn passive${allin ? ' allin' : ''}" data-act="call">${t(allin ? 'bCallAllin' : 'bCall', { x: bb(Math.min(call, stack)) })}${kbd('C')}</button>`;
  } else {
    html += `<button class="btn passive" data-act="check">${t('bCheck')}${kbd('X')}</button>`;
  }
  html += `<button class="btn ghost skip" data-act="skip">${t(S.hand ? 'skipStep' : 'bSkip')}${kbd('S')}</button></div>`;
  const ps = presets(q);
  if (ps.list.length) {
    html += `<div class="sizes-label">${t(ps.kind === 'bet' ? 'betSizes' : 'raiseSizes')}</div><div class="sizes">`;
    ps.list.forEach((p, i) => {
      html += `<button class="size" data-act="${ps.kind}" data-to="${p.to}" title="${i + 1}"><span>${esc(p.label)}</span><small>${bb(p.to)}</small>${i < 9 ? kbd(i + 1) : ''}</button>`;
    });
    // any size to the cent (step any), checked by customSubmit rather than the browser (novalidate)
    html += `</div><form class="custom" id="custom" novalidate><input id="custom-bb" type="number" inputmode="decimal" step="any" min="0" placeholder="${t('custom')}"`
      + `${S.err && S.customVal ? ` value="${esc(S.customVal)}"` : ''}>`
      + `<button class="btn" type="submit">${t('go')}</button>${S.err ? `<span class="err">${esc(t(...S.err))}</span>` : ''}</form>`;
  }
  return html;
}

function mixParts(f) {
  const n = Object.values(f).reduce((x, y) => x + y, 0) || 1;
  const g = { aggressive: 0, passive: 0, fold: 0 };
  for (const [k, v] of Object.entries(f)) g[GROUP[k]] += v;
  return { r: (100 * g.aggressive) / n, c: (100 * g.passive) / n, f: (100 * g.fold) / n };
}

/* The bot's chart at quiz spot `spot` of hand h ({hand class: {action: count}}), or null, for the seats it is made
   from (pokerlab/stats.py), as the challenge's engine reads it (web/engine.js gridMix): the data's 'vs open: all'
   counts every seat facing an open, the big blind too, and the big blind has its own chart ('vs open: BB'), so the
   other seats get it less the big blind's hands; 'vs 3-bet: as opener' counts the opener's answers only, so a seat
   that limped or called before facing two raises gets none. */
const NOT_BB = new WeakMap(); // the bot's data -> its 'vs open: all' less the big blind's hands
/* The chart a quiz spot is read from: its own (q[5]), except facing an open, as web/engine.js gridMix reads it: the small
   blind's chart; for HJ, CO and BTN the seat's own, or the three seats' together for a hand the seat saw fewer than 5
   times (seatSeen: how often it did, for the note under the chart). */
const seatCount = (d, chart, cls) => Object.values((d.grids[chart] || {})[cls] || {}).reduce((x, y) => x + y, 0);
function chartOf(d, h, spot) {
  if (spot !== 'vs open: all' || !d.grids || !d.grids['vs open: SB']) return spot;
  const pos = positions(h.p.length)[h.hero];
  if (pos === 'SB') return 'vs open: SB';
  return seatCount(d, `vs open: ${pos}`, handClass(h.h[h.hero])) >= 5 ? `vs open: ${pos}` : 'vs open: IP';
}
function spotGrid(d, h, spot) {
  spot = chartOf(d, h, spot);
  const grid = spot && d.grids ? d.grids[spot] : null;
  if (!grid) return null;
  if (spot === 'vs 3-bet: as opener') {
    const open = h.a.find((a) => a[1] === 0 && (a[2] === 'r' || a[2] === 'b')); // the first raise preflop
    return open && open[0] === h.hero ? grid : null;
  }
  const bbGrid = spot === 'vs open: all' ? d.grids['vs open: BB'] : null;
  if (!bbGrid) return grid;
  let g = NOT_BB.get(d);
  if (!g) {
    g = {};
    for (const [cls, cell] of Object.entries(grid)) {
      const less = bbGrid[cls] || {};
      const left = Object.entries(cell).map(([k, v]) => [k, v - (less[k] || 0)]).filter(([, v]) => v > 0);
      if (left.length) g[cls] = Object.fromEntries(left);
    }
    NOT_BB.set(d, g);
  }
  return g;
}

function renderRange(grid, cls) {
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

/* ---------- spot categories (PokerEngine.spotCategory, used by the challenge report) ---------- */
const CAT_PRE = {
  zh: { 'pre-open-early': '翻前：前位首个入池（UTG/HJ）', 'pre-open-late': '翻前：后位首个入池（CO/BTN）',
    'pre-open-sb': '翻前：小盲首个入池', 'pre-vs-open-bb': '翻前：大盲面对加注', 'pre-vs-open': '翻前：面对加注（不在大盲）',
    'pre-vs-3bet': '翻前：面对 3-bet', 'pre-other': '翻前：其他（溜入、冷 3-bet、4-bet 以上）' },
  en: { 'pre-open-early': 'Preflop: first in, early (UTG/HJ)', 'pre-open-late': 'Preflop: first in, late (CO/BTN)',
    'pre-open-sb': 'Preflop: first in from the SB', 'pre-vs-open-bb': 'Preflop: BB facing an open', 'pre-vs-open': 'Preflop: facing an open (not BB)',
    'pre-vs-3bet': 'Preflop: facing a 3-bet', 'pre-other': 'Preflop: other (limps, cold 3-bets, 4-bets+)' },
};
const CAT_POST = {
  zh: { cbet: '有主动权，没人下注（c-bet 机会）', lead: '没有主动权，没人下注', vsbet: '面对下注', vsraise: '面对加注' },
  en: { cbet: 'with the initiative, nobody has bet (c-bet spot)', lead: 'without the initiative, nobody has bet', vsbet: 'facing a bet', vsraise: 'facing a raise' },
};
function catLabel(c) {
  if (!c) return '';
  if (CAT_PRE[lang][c]) return CAT_PRE[lang][c];
  const [kind, street] = c.split('-');
  const st = { flop: 1, turn: 2, river: 3 }[street];
  return CAT_POST[lang][kind] && st ? `${t(`street${st}`)}${lang === 'zh' ? '：' : ': '}${CAT_POST[lang][kind]}` : c;
}

/* ---------- hand strength and the analysis under each answer ---------- */
// q[6] (scripts/build_web.py, pokerlab/handtype.py): [group, made hand, top-pair kicker, draws, outs]
function strengthOk(h, q) {
  return (S.strength === 'all' || !q[6] || q[6][0] === S.strength) && leakOk(h, q);
}
function leakOk(h, q) {
  return !S.leak || typeof PokerEngine === 'undefined' || PokerEngine.spotCategory(h, q) === S.leak;
}
const rankName = (v) => (v === 10 ? '10' : RANKS[14 - v]);
function handText(h, q) {
  const [g, code, kick, dr] = q[6];
  if (!code) return t('anPreHand', { cls: handClass(h.h[h.hero]), g: t(`g_${g}`) });
  const made = code === 'tp' && kick ? t('mc_tpk', { k: rankName(kick) }) : t(`mc_${code}`);
  return [made, ...(dr ? dr.split('+').map((x) => t(`dr_${x}`)) : [])].join(' + ');
}
function outsInfo(lab, street) {
  const groups = lab[4] || [];
  const n = groups.reduce((s, [, cards]) => s + cards.length / 2, 0);
  const unseen = street === 1 ? 47 : 46;
  return { groups, n, a: n / unseen, b: street === 1 ? 1 - ((47 - n) * (46 - n)) / (47 * 46) : null };
}
// A solver action without the pot share, for sentences.
function gtoShort(x) {
  return x[0] === 'b' ? t('gBs', { x: bb(x[1]) }) : gtoLabel(x, 1);
}
const pc = (x) => Math.round(100 * x);
const evGap = (x) => (x < 0.01 ? '<0.01bb' : bb(x));

/* Plain-language reasons, from the numbers on screen: the solver's mix and EVs for this hand, its
   equity against the opponent's range, the price of a call and the outs. Rules of thumb, not a proof. */
function whyLines(d, q, node, { e, need, out, lab, street }) {
  const lines = [];
  const n = out ? out.n : 0;
  const drawing = !!lab[3] || n >= 6;
  if (!node) {
    if (street > 0 && need != null && n) {
      lines.push(t('whyNoGto'));
      lines.push(t('whyOutsOnly', { a: pc(out.a), n: pc(need) }) + t(out.a >= need ? 'whyOutsEnough' : 'whyOutsShort'));
    }
    return lines;
  }
  const [top, second] = node.f.map((_, i) => i).sort((i, j) => node.f[j] - node.f[i]);
  if (second !== undefined && node.f[second] >= 0.2) {
    const gap = Math.abs(node.l[top] - node.l[second]);
    lines.push(t((100 * gap) / q[1] < 2 ? 'whyMix' : 'whyMixWide', { a: gtoShort(node.a[top]), p: pc(node.f[top]),
      b: gtoShort(node.a[second]), q: pc(node.f[second]), x: evGap(gap) }));
  } else lines.push(t('whyMain', { a: gtoShort(node.a[top]), p: pc(node.f[top]) }));
  if (e != null) {
    const k = node.a[top][0];
    const v = { e: pc(e), n, need: need != null ? pc(need) : 0 };
    const noPair = lab[0] === 'A' || lab[0] === 'D';
    if ('brA'.includes(k)) {
      if (e >= 0.6) lines.push(t('whyValue', v));
      else if (noPair) lines.push(t(street < 3 && drawing ? 'whySemi' : 'whyBluff', v));
      else lines.push(t('whyThin', v));
    } else if (k === 'x') {
      if (e >= 0.7) lines.push(t('whySlow', v));
      else if (noPair && street < 3 && drawing) lines.push(t('whyFree', v));
      else if (e >= 0.4) lines.push(t('whyControl', v));
      else lines.push(t('whyGiveUp', v));
    } else if (k === 'c' && need != null) {
      if (e >= need) lines.push(t('whyCallOk', { e: pc(e), n: pc(need) }) + (e >= 0.7 ? t('whyCallStrong') : ''));
      else lines.push(t('whyCallImplied', { e: pc(e), n: pc(need) }));
    } else if (k === 'f' && need != null) {
      lines.push(t(n >= 4 ? 'whyFoldOuts' : 'whyFold', { e: pc(e), n: pc(need) }));
    }
  }
  lines.push(t('whyRange', { mix: node.a.map((x, i) => `${gtoShort(x)} ${pc(node.r[i])}%`).join(lang === 'zh' ? '，' : ', ') }));
  const ti = node.t;
  if (ti != null && node.a[ti]) {
    const v = { bot: d.bot, a: gtoShort(node.a[ti]), p: pc(node.f[ti]), x: bb(node.l[ti]), acc: node.x };
    if (v.p >= 10) lines.push(t('whyBotOk', v));
    else if ((100 * node.l[ti]) / q[1] < 2) lines.push(t('whyBotSmall', v));
    else lines.push(t('whyBotBad', v));
  }
  return lines;
}

function renderAnalysis(d, h, q, A) {
  const lab = q[6];
  if (!lab) return '';
  const street = h.a[q[0]][1];
  const [, pot, call, , top] = q;
  const node = A.gto ? A.gto.node : null;
  const e = node && node.e != null ? node.e : null;
  const need = call > 0 ? call / (pot + call) : null;
  const row = (k, v) => `<div class="an-row"><span class="an-k">${k}</span><span class="an-v">${v}</span></div>`;
  let html = `<div class="analysis"><h3>${t('anHead')}</h3>`;
  html += row(t('anHand'), `${cardsHtml(h.h[h.hero])} ${esc(handText(h, q))}`);
  html += row(t('anOdds'), esc(need != null ? t('anOddsTxt', { c: bb(call), t: bb(pot + call), n: pc(need) }) : t('anNoBet')));
  if (e != null) {
    let v = esc(t('anEqTxt', { e: pc(e) }));
    if (need != null) v += ` <b>${esc(t(e >= need ? 'anEqOk' : 'anEqBad', { e: pc(e), n: pc(need) }))}</b>`;
    html += row(t('anEq'), v);
  }
  let out = null;
  if (street === 1 || street === 2) {
    out = outsInfo(lab, street);
    const name = (k) => t(`mc_${k}`);
    const v = !out.n ? esc(t('anNoOuts'))
      : out.groups.map(([k, cards]) => `<span class="outs-g">${esc(t('anOutsGroup', { x: name(k), n: cards.length / 2 }))} `
        + `<span class="mini">${cardsHtml(cards)}</span></span>`).join('')
        + `<span class="outs-p">${esc(t(out.b != null ? 'anOutsP2' : 'anOutsP1', { n: out.n, a: pc(out.a), b: out.b != null ? pc(out.b) : 0 }))}</span>`
        + `<span class="note">${esc(t('anOutsRule'))}</span>`;
    html += row(t('anOuts'), v);
  }
  if (street > 0 && call > 0 && top - call === 0) { // facing a bet with nothing in yet on this street
    html += row(t('anMdf'), esc(t('anMdfTxt', { b: bb(call), p: bb(pot - call), m: pc((pot - call) / pot) })));
  }
  const why = whyLines(d, q, node, { e, need, out, lab, street });
  if (why.length) html += `<h4>${t('whyHead')}</h4><ul class="why">${why.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `${html}</div>`;
}

// The way on after an answer: the next spot, or the rest of the hand.
function goButton(h) {
  return !S.hand ? `<button class="btn primary" data-act="next">${t('next')}</button>`
    : `<button class="btn primary" data-act="continue">${t(S.cur[1] + 1 < h.q.length ? 'cont' : 'toResult')}</button>`;
}

// The verdict, in the place the decision was: what you did, what the bot did, and the buttons to go on.
function renderVerdict(d, h, q) {
  const A = S.ans;
  const a = h.a[q[0]];
  const bot = d.bot;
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
  const key = mistakeKey(h, q);
  html += `<div class="followup">${goButton(h)}`
    + `<button class="btn" data-act="toggle-mistake">${t(hasMistake(key) ? 'removeMistake' : 'addMistake')}</button>`
    + `${S.flash ? `<span class="flash">${esc(t(S.flash))}</span>` : ''}</div>`;
  if (S.hand && S.cur[1] === 0) html += `<p class="note">${t('handNote', { bot })}</p>`;
  return html;
}

// Under the action line: the GTO answer, the analysis, the bot's own mix and range, and the way on again (not for
// an earlier step's analysis, buttons false). A: the answer (S.ans for the decision on show).
function renderStudy(d, h, q, A = S.ans, buttons = true) {
  const [idx, , , , , spot] = q;
  const a = h.a[idx];
  const bot = d.bot;
  const cls = handClass(h.h[h.hero]);
  let html = '';
  if (A.gto) html += renderGto(d, h, A);
  else if (a[1] > 0) html += `<p class="note gto-missing">${d.of ? t('gtoMissingPro', { of: d.of }) : t('gtoMissing')}</p>`;
  html += renderLayers(h, q, A);
  html += renderAnalysis(d, h, q, A);
  let mr = '';
  if (A.mix) {
    const m = mixParts(A.mix.f);
    const chart = chartOf(d, h, spot);
    mr += `<p class="cmp">${t('mixHead', { bot, cls, spot: esc(spotName(chart, h)), n: A.mix.n })}</p>`;
    if (chart === 'vs open: IP') {
      const pos = positions(h.p.length)[h.hero];
      mr += `<p class="note">${t('seatFew', { bot, pos, cls, k: seatCount(d, `vs open: ${pos}`, cls) })}</p>`;
    }
    mr += `<div class="mixbar">${m.r ? `<span class="bg-raise" style="width:${m.r}%"></span>` : ''}`
      + `${m.c ? `<span class="bg-call" style="width:${m.c}%"></span>` : ''}${m.f ? `<span class="bg-fold" style="width:${m.f}%"></span>` : ''}</div>`;
    mr += legend(m);
    if (A.inMix) mr += `<p class="note">${t('partOfMix', { p: Math.round((100 * A.mix.mine) / A.mix.n) })}</p>`;
    else if (!A.same) mr += `<p class="note">${t('neverDoes', { bot })}</p>`;
  }
  const grid = spotGrid(d, h, spot);
  if (grid) {
    mr += `<div class="range"><h3>${t('rangeHead', { bot, spot: esc(spotName(chartOf(d, h, spot), h)) })}</h3>${renderRange(grid, cls)}`
      + `<p class="note">${t('rangeNote')}</p></div>`;
  }
  if (mr) html += `<div class="mixrange">${mr}</div>`;
  if (html && buttons) html += `<div class="followup end">${goButton(h)}</div>`;
  return html;
}

/* ---------- two layers: theory (GTO) and practice (the pros' statistics) ---------- */
Object.assign(T.zh, {
  lyHead: '两层评价：理论和实战',
  lyTheory: '理论（GTO）', lyPractice: '实战（对手的统计打法）', lyOutcome: '这一次',
  lyLoading: '正在载入职业玩家模型…',
  lyMultiway: '多人底池：实战层只算单挑面对下注的局面。',
  lyNoGto: '这一题没有 GTO 解',
  lyOdds: '按职业玩家在这条线上的统计范围，你的胜率约 {eq}，跟注需要 {need}：跟注比弃牌 {ev}。',
  lyCallGood: '✓ 跟注是对的', lyCallBad: '✗ 跟注少赢 {x}', lyFoldGood: '✓ 弃牌是对的（跟注会少赢 {x}）', lyFoldBad: '✗ 弃牌放弃了 {x}',
  lyRaise: '加注：实战层暂时只评跟注和弃牌',
  lyClose: '≈ 差不多：跟注和弃牌相差 {x}，不到底池的 2%',
  lyRight: '跟注正确的概率约 {p}：对手在诈唬，或者拿的牌比你差。',
  lyRightEarly: '你最后领先的概率约 {p}（只算发完牌，不算之后的下注）。',
  lyWin: '对手拿的是 {cards}：跟注会赢', lyLose: '对手拿的是 {cards}：跟注会输', lyTie: '对手拿的是 {cards}：跟注会平分',
  lyActualEq: '对手拿的是 {cards}：这时你对它的胜率是 {p}',
  lyRange: '对手的范围（职业玩家的统计）：{list}',
  lyGroups: { N: '顺子以上', S: '两对到三条', T: '顶对或超对', M: '小对子', D: '听牌', H: 'A 高', K: 'K 高', A: '其他空气牌' },
  lyNote: '理论层假设对手打得平衡（GTO）；实战层按职业玩家在这条线上实际怎么打来估计对手的范围，两层结论可能相反，比如对手群体诈唬比 GTO 多时，抓诈唬在实战里是对的。“这一次”只是一次的结果，不决定对错。',
  lyLater: '这一手打完后，这里会显示对手的真实底牌。',
});
Object.assign(T.en, {
  lyHead: 'Two layers: theory and practice',
  lyTheory: 'Theory (GTO)', lyPractice: 'Practice (how opponents really play)', lyOutcome: 'This time',
  lyLoading: 'Loading the pros model…',
  lyMultiway: 'Multiway pot: the practical layer covers heads-up spots facing a bet only.',
  lyNoGto: 'no GTO answer for this spot',
  lyOdds: 'Against the range the pros\' statistics give the opponent on this line, your equity is about {eq} and a call needs {need}: calling is worth {ev} against folding.',
  lyCallGood: '✓ the call is right', lyCallBad: '✗ the call loses {x}', lyFoldGood: '✓ the fold is right (a call would lose {x})', lyFoldBad: '✗ the fold gives up {x}',
  lyRaise: 'Raise: the practical layer grades calls and folds only for now',
  lyClose: '≈ close: calling and folding differ by {x}, under 2% of the pot',
  lyRight: 'A call is right about {p} of the time: the opponent is bluffing or holds less than you.',
  lyRightEarly: 'You end up ahead about {p} of the time (the cards to come only, not the betting).',
  lyWin: 'The opponent held {cards}: a call wins', lyLose: 'The opponent held {cards}: a call loses', lyTie: 'The opponent held {cards}: a call splits',
  lyActualEq: 'The opponent held {cards}: your equity against it here is {p}',
  lyRange: 'The opponent\'s range (the pros\' statistics): {list}',
  lyGroups: { N: 'straight or better', S: 'two pair to a set', T: 'top pair or overpair', M: 'a smaller pair', D: 'a draw', H: 'ace-high', K: 'king-high', A: 'other air' },
  lyNote: 'Theory assumes a balanced opponent (GTO); practice estimates the range from how the pros really played this line, and the two can disagree: when opponents bluff more than GTO, catching bluffs is right in practice. "This time" is one result and does not decide right or wrong.',
  lyLater: 'The opponent\'s real cards show here once the hand is over.',
});
const PRACT = new Map(); // spot -> PokerEngine.practical (it does not depend on your answer)
// The practical layer at a quiz spot of Pluribus's: null where it does not apply, 'loading' while the pros model loads
function practicalOf(h, q) {
  if (S.bot !== 'pluribus' || typeof PokerEngine === 'undefined' || !PokerEngine.practical || h.a[q[0]][1] === 0) return null;
  if (!TOUR.lib) {
    if (!TOUR.loading) tourneyLib().then((ok) => { if (ok && TOUR.view === 'train') render(); });
    return 'loading';
  }
  const key = `${h.id}|${q[0]}`;
  if (!PRACT.has(key)) PRACT.set(key, PokerEngine.practical(TOUR.lib, h, q[0]));
  return PRACT.get(key);
}
/* Under GTO's answer, for a decision facing a bet after the flop, heads-up: your choice by theory (GTO, as above), by
   practice (against the range the pros' statistics give the opponent on this line) and how it went this time (the
   opponent's real cards: in whole-hand play only once the hand is over, as they would give later steps away). */
function renderLayers(h, q, A) {
  const P = practicalOf(h, q);
  if (!P) return '';
  const head = `<div class="layers"><h3>${t('lyHead')}</h3>`;
  if (P === 'loading') return `${head}<p class="muted">${t('lyLoading')}</p></div>`;
  if (P.multiway) return `${head}<p class="note">${t('lyMultiway')}</p></div>`;
  const theory = A.gto && A.gto.you >= 0 ? gtoVerdict(A.gto.node, A.gto.you, A.gto.pot) : t('lyNoGto');
  const v = PokerEngine.practicalVerdict(P, A.kind);
  const practice = !v ? t('lyRaise') : v === 'close' ? t('lyClose', { x: bb(Math.abs(P.ev)) })
    : A.kind === 'call' ? (v === 'right' ? t('lyCallGood') : t('lyCallBad', { x: bb(-P.ev) }))
      : v === 'right' ? t('lyFoldGood', { x: bb(-P.ev) }) : t('lyFoldBad', { x: bb(P.ev) });
  const p = `${Math.round(100 * P.eq)}%`;
  const reveal = !S.hand || S.hand.done;
  let outcome = t('lyLater');
  if (reveal && P.actual) {
    const cards = cardsHtml(P.actual.hole);
    outcome = P.actual.win != null ? t(P.actual.win === 1 ? 'lyWin' : P.actual.win === 0 ? 'lyLose' : 'lyTie', { cards })
      : t('lyActualEq', { cards, p: `${Math.round(100 * P.actual.eq)}%` });
  } else if (reveal) outcome = '';
  const g = t('lyGroups');
  const list = Object.entries(P.groups).filter(([, x]) => x >= 0.005).map(([k, x]) => `${g[k]} ${Math.round(100 * x)}%`).join(' · ');
  return `${head}<table class="stats layers-t"><tbody>`
    + `<tr><th>${t('lyTheory')}</th><td>${esc(theory)}</td></tr>`
    + `<tr><th>${t('lyPractice')}</th><td>${esc(practice)}</td></tr>`
    + (outcome ? `<tr><th>${t('lyOutcome')}</th><td>${outcome}</td></tr>` : '')
    + '</tbody></table>'
    + `<p class="cmp">${esc(t('lyOdds', { eq: p, need: `${Math.round(100 * P.need)}%`, ev: signedBb(P.ev) }))}</p>`
    + `<p class="cmp">${esc(t(P.street === 3 ? 'lyRight' : 'lyRightEarly', { p }))}</p>`
    + `<p class="note">${esc(t('lyRange', { list }))}</p><p class="note">${t('lyNote')}</p></div>`;
}

/* Whole-hand play: the analyses of the decisions already answered before the one on show (all of them once the
   hand is over), each folded under a line with the street, your answer, the bot's action and the verdict. The open
   ones stay open when the page is drawn again (S.hand.open, kept by the toggle listener in init). Drawing them
   again logs nothing: answer() does that once. */
function renderPrevSteps(d, h) {
  if (!S.hand) return '';
  const upto = S.hand.done ? h.q.length : S.cur[1];
  const open = new Set(S.hand.open || []);
  let items = '';
  for (let qi = 0; qi < upto; qi++) {
    const r = S.hand.results[qi];
    if (!r || !r.ans) continue; // skipped
    const q = h.q[qi];
    const a = h.a[q[0]];
    const line = t('prevStep', { k: qi + 1, street: t(`street${a[1]}`), a: esc(yourActText(r.kind, r.to, q)), bot: d.bot, b: actText(a) });
    items += `<details data-qi="${qi}"${open.has(qi) ? ' open' : ''}><summary><span class="badge ${r.v}">${MARK[r.v]}</span> ${line}</summary>`
      + `<div class="prev-body">${renderStudy(d, h, q, r.ans, false)}</div></details>`;
  }
  return items ? `<section class="prev-steps"><h3>${t('prevHead')}</h3>${items}</section>` : '';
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
  let html = `<h2 tabindex="-1">${t('summaryHead', { m, n: answered.length, bot })}</h2>`
    + `<p class="cmp">${t('summaryNet', { bot, x: `<span class="num ${net > 0 ? 'win' : net < 0 ? 'lose' : ''}">${signedBb(net)}</span>` })}</p>`
    + `<table class="sum"><thead><tr><th>${cols[0]}</th><th>${cols[1]}</th><th>${esc(cols[2].replace('{bot}', bot))}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
  const lastBot = h.a.reduce((k, a, i) => (a[0] === h.hero ? i : k), -1);
  if (h.a[lastBot][2] === 'f' && !h.q.some((q) => q[0] === lastBot)) html += `<p class="note">${t('autoFoldNote', { bot })}</p>`;
  html += `<div class="followup"><button class="btn primary" data-act="next">${t('nextHand')}</button>`
    + `<button class="btn" data-act="replay">${t('replayHand')}</button></div>`;
  return html;
}

/* The practice log's size and first time, for the line under My results. Read again only when the stored text
   changes (render() draws My results after every answer, and the log can be about 1 MB). */
const LOG_INFO = { key: '', n: 0, first: null };
// A day as a number, by the clock here (Date.UTC: every day is as long, summer time or not)
const dayNo = (ms) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
/* Days in a row with a practice answer, from the log (oldest first): { streak, today: whether today counts already }.
   A run ends when a day has gone by without one, so yesterday's still stands while today has none. */
function streakOf(list, now = Date.now()) {
  const today = dayNo(now);
  let streak = 0;
  let next = today; // the day that would carry the run on, going back
  let first = null; // the newest day counted
  for (let i = list.length - 1; i >= 0; i--) {
    const d = dayNo(Array.isArray(list[i]) && Number.isFinite(list[i][0]) ? list[i][0] : NaN);
    if (d > next) continue; // (a day counted already, or a clock that was ahead)
    if (!streak && d === today - 1) next = d;
    if (d !== next) break;
    first = first ?? d;
    streak += 1; next -= 1;
  }
  return { streak, today: first === today };
}
function logInfo() {
  let raw = null;
  try { raw = localStorage.getItem(`${STORE}practiceLog`); } catch { raw = null; }
  const key = `${S.bot}|${raw ? raw.length : 0}|${dayNo(Date.now())}`;
  if (key !== LOG_INFO.key) {
    let list = [];
    try { const all = raw ? JSON.parse(raw) : null; if (all && Array.isArray(all[S.bot])) list = all[S.bot]; } catch { list = []; }
    Object.assign(LOG_INFO, { key, n: list.length, first: Array.isArray(list[0]) && Number.isFinite(list[0][0]) ? list[0][0] : null, ...streakOf(list) });
  }
  return LOG_INFO;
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
    + statsReportLine()
    + `<p><button class="ghost" id="reset" type="button">${t(S.resetArmed ? 'resetConfirm' : 'reset')}</button></p>`;
}

// Under My results: the way to the practice report (it has no tab of its own: tourney.js tourneyTabs), and how much
// of My results it has answer by answer (the report is Pluribus's: web/practice.js PR.bot)
function statsReportLine() {
  if (S.bot !== 'pluribus') return '';
  const L = logInfo();
  const loc = lang === 'zh' ? 'zh-CN' : 'en';
  const date = L.first ? new Date(L.first).toLocaleDateString(loc, { month: 'short', day: 'numeric' }) : '';
  const text = L.n ? t(L.n === 1 && T[lang].statsLog_1 ? 'statsLog_1' : 'statsLog', { n: L.n.toLocaleString(loc), date }) : t('statsLogNone');
  return (L.streak ? `<p class="cmp">${t(L.streak === 1 && T[lang].streak_1 ? 'streak_1' : 'streak', { n: L.streak })}${L.today ? '' : t('streakToday')}</p>` : '')
    + `<p class="stats-report"><button class="btn" type="button" data-view="report">${t('statsReport')}</button></p>`
    + `<p class="note">${esc(text)}</p>`;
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
  $('lbl-strength').textContent = t('lblStrength');
  if (![...PRE_GROUPS, ...POST_GROUPS].includes(S.strength)) S.strength = 'all';
  const gopt = (k) => `<option value="${k}"${k === S.strength ? ' selected' : ''}>${t(`g_${k}`)}</option>`;
  $('strength').innerHTML = `<option value="all"${S.strength === 'all' ? ' selected' : ''}>${t('st_all')}</option>`
    + `<optgroup label="${t('stPre')}">${PRE_GROUPS.map(gopt).join('')}</optgroup>`
    + `<optgroup label="${t('stPost')}">${POST_GROUPS.map(gopt).join('')}</optgroup>`;
  /* The bots, then the human pros of their games (index.json group 'pros', from scripts/build_web.py build_pros),
     each with how much of their play there is and how loose it is */
  const loc = lang === 'zh' ? 'zh-CN' : 'en';
  const botOpt = (e) => {
    const what = e.group === 'pros'
      ? t('proOpt', { n: e.style.hands.toLocaleString(loc), v: Math.round(100 * e.style.vpip), p: Math.round(100 * e.style.pfr) })
      : lang === 'zh' ? (e.format === '6-max, 100bb' ? '6 人桌 · 100bb' : '单挑 · 200bb') : e.format;
    return `<option value="${e.key}"${e.key === S.bot ? ' selected' : ''}>${esc(e.bot)} · ${esc(what)}</option>`;
  };
  const pros = S.index.filter((e) => e.group === 'pros');
  $('bot').innerHTML = S.index.filter((e) => e.group !== 'pros').map(botOpt).join('')
    + (pros.length ? `<optgroup label="${esc(t('prosGroup', { bot: pros[0].of }))}">${pros.map(botOpt).join('')}</optgroup>` : '');
  $('street').innerHTML = S.format === 'hand'
    ? Object.keys(HAND_STREETS).map((k) => `<option value="${k}"${k === S.handStreet ? ' selected' : ''}>${t(`hs_${k}`)}</option>`).join('')
    : Object.keys(STREET_SETS).map((k) => `<option value="${k}"${k === S.street ? ' selected' : ''}>${t(`s_${k}`)}</option>`).join('');
  const nm = (mistakes()[S.bot] || []).length;
  $('mode').innerHTML = `<option value="random"${S.mode === 'random' ? ' selected' : ''}>${t('m_random')}</option>`
    + `<option value="mistakes"${S.mode === 'mistakes' ? ' selected' : ''}>${t('m_mistakes', { n: nm })}</option>`
    + (S.data[S.bot] && !S.data[S.bot].gtoCount && S.mode !== 'gto' ? '' // (a pro's hands: no GTO answers)
      : `<option value="gto"${S.mode === 'gto' ? ' selected' : ''}>${t('m_gto', { n: (S.data[S.bot] || {}).gtoCount || 0 })}</option>`);
  $('lbl-format').textContent = t('lblFormat');
  $('format').innerHTML = ['hand', 'spot']
    .map((k) => `<option value="${k}"${k === S.format ? ' selected' : ''}>${t(`f_${k}`)}</option>`).join('');
  $('leak-chip').innerHTML = S.leak ? `${esc(t('leakOnly', { c: catLabel(S.leak) }))} `
    + `<button class="ghost" data-act="clear-leak" title="${esc(t('leakClear'))}">✕</button>` : '';
  // Phones fold the filters away behind one button, which names the choices in use (the leak chip stays out).
  const entry = S.index.find((e) => e.key === S.bot);
  const used = [t(`fs_${S.format}`), entry ? entry.bot : '',
    S.format === 'hand' ? (S.handStreet === 'all' ? t('hs_all') : t('fsReach', { x: t(`hs_${S.handStreet}`) }))
      : S.street === 'all' ? t('fsAllStreets') : t(`s_${S.street}`),
    S.strength !== 'all' ? t(`g_${S.strength}`) : '', S.mode !== 'random' ? t(`fs_${S.mode}`) : ''];
  $('filters-btn').innerHTML = `<b>${t('filtersBtn')}</b> <span>${esc(used.filter(Boolean).join(' · '))}</span> <i aria-hidden="true">▾</i>`;
  $('filters').setAttribute('aria-label', t('navFilters'));
  document.querySelector('.tabs').setAttribute('aria-label', t('navView'));
  $('session').textContent = t(S.format === 'hand' ? 'sessionHands' : 'session',
    { m: S.session.m, n: S.session.n, pool: S.pool.length.toLocaleString() }) + (logInfo().streak > 1 ? t('streakShort', { n: LOG_INFO.streak }) : '');
  $('how-head').textContent = t('howHead');
  $('how').textContent = t('how');
  $('keys').textContent = t('keys');
  const base = repoBase();
  $('learn').innerHTML = `<h2>${t('learnHead')}</h2><div class="learn-links">${t('links')
    .map(([path, label]) => `<a href="${base}${path}">${esc(label)}</a>`).join('')}</div>`;
  $('credits').innerHTML = `${esc(t('credits'))}<br>${esc(t('disclaimer'))}`;
  $('issue').textContent = t('issue');
  $('issue').href = issueUrl();
  $('issue-hint').textContent = t('issueHint');
}

// Write html into el unless it already shows it: drawing the table anew would restart the turn ring's pulse.
function setHtml(el, html) {
  if (el.lastHtml === html) return false;
  el.lastHtml = html;
  el.innerHTML = html;
  return true;
}
/* For screen readers, a live region that stays in the page (#live; the challenge has #t-live): the table in
   words, after an answer with the verdict in front, then a message (a size that cannot be played, "added to
   your mistakes"). Each part is said when it changes, so redrawing the same screen says nothing. */
function liveSay(el, main, msg = '') {
  if (!el) return;
  if (el.children.length !== 2) el.innerHTML = '<span></span><span></span>';
  const [a, b] = el.children;
  const m = msg ? ` ${msg}` : '';
  if (a.textContent !== main) a.textContent = main;
  if (b.textContent !== m) b.textContent = m;
}
// renderTable's sentence, taken out of a region just drawn (once is enough); null when it was not drawn anew.
function takeSentence(box) {
  const p = box && box.querySelector('.tbl ~ .sr-only');
  if (!p) return null;
  p.remove();
  return p.textContent;
}

function render() {
  renderStatic();
  const d = S.data[S.bot];
  if (!d) return;
  renderStats();
  renderSync();
  $('main').classList.toggle('empty', !S.cur);
  if (!S.cur) {
    const empty = { mistakes: 'emptyMistakes', gto: 'emptyGto' }[S.mode] || (S.format === 'hand' ? 'emptyHands' : 'emptyPool');
    setHtml($('hand'), `<p class="empty-state">${t(empty)}</p>`);
    $('panel').innerHTML = ''; setHtml($('log'), ''); $('more').innerHTML = '';
    S.sentence = '';
    liveSay($('live'), t(empty));
    return;
  }
  const h = d.hands[S.cur[0]];
  const q = h.q[S.cur[1]];
  /* The moment on show, the same on the table and in the action line: before the bot acts; after an answer
     in whole-hand play, just after the bot's own action (cards still hidden); after an answer to a single
     spot, and at the end of a whole hand, all of it. */
  const done = !!(S.hand && S.hand.done);
  const upto = done || (S.ans && !S.hand) ? null : S.ans ? q[0] + 1 : q[0];
  const opts = { pending: !S.ans, notes: handNotes(h) };
  if (setHtml($('hand'), renderTable(h, upto, opts))) S.sentence = takeSentence($('hand')) || '';
  setHtml($('log'), renderHand(h, upto, opts));
  $('panel').innerHTML = done ? renderSummary(d, h) : S.ans ? renderVerdict(d, h, q) : renderDecision(h, q);
  $('more').innerHTML = (S.ans && !done ? renderStudy(d, h, q) : '') + renderPrevSteps(d, h);
  // what changed, in words: the verdict (or the hand's summary) and then the table
  const said = (sel) => [...$('panel').querySelectorAll(sel)].map((el) => el.innerText.trim().replace(/\s*\n\s*/g, ' ')).join(' ');
  const head = done ? said('h2, h2 + .cmp') : S.ans ? said('.verdict, .verdict + .cmp') : '';
  liveSay($('live'), [head, S.sentence].filter(Boolean).join(' '),
    S.err ? t(...S.err) : S.flash ? t(S.flash) : '');
}

/* ---------- events ---------- */
function customSubmit(e) {
  e.preventDefault();
  const d = S.data[S.bot];
  const h = d.hands[S.cur[0]];
  const q = h.q[S.cur[1]];
  const [, , call, stack, sb] = q;
  const typed = $('custom-bb').value;
  let v = parseFloat(typed);
  if (!Number.isFinite(v)) return;
  // a size that cannot be played: say why, keep what was typed and the focus in the box
  const refuse = (err) => { S.err = err; S.customVal = typed; render(); const box = $('custom-bb'); if (box) box.focus({ preventScroll: true }); };
  if (call === 0 && !bbOption(q)) {
    if (v < Math.min(1, stack) || v > stack + 1e-9) { refuse(['errBet', { max: bb(stack) }]); return; }
    answer('bet', r2(v));
  } else {
    // rounded first, so that the size checked is the size played; at the big blind's option a raise goes to at
    // least twice the bet (all-in may be less)
    v = r2(v);
    const maxTo = r2(stack + (sb - call));
    const low = call > 0 ? v <= sb : v < 2 * sb - 1e-9 && v !== maxTo;
    if (low || v > maxTo + 1e-9) { refuse([call > 0 ? 'errRaise' : 'errRaiseMin', { min: bb(call > 0 ? sb : 2 * sb), max: bb(maxTo) }]); return; }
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
    const had = inPanel();
    render();
    focusPanel(had, '[data-act="toggle-mistake"]');
    return;
  }
  const tools = {
    'export-mistakes': exportMistakes,
    'import-mistakes': () => $('import-file').click(),
    'sync-connect': syncConnect,
    'sync-reconnect': syncReconnect,
    'sync-now': syncNow,
    'sync-disconnect': syncDisconnect,
    'clear-leak': () => { S.leak = null; buildPool(); next(); },
  };
  if (tools[act]) { tools[act](); return; }
  if (act === 'bet' || act === 'raise') { answer(act, parseFloat(el.dataset.to)); return; }
  if (GROUP[act]) answer(act);
}

function onKey(e) {
  // web/tourney.js has its own keys; the practice report (web/practice.js) and my hands have none of these
  if (document.body.classList.contains('in-tourney') || document.body.classList.contains('in-preport')
    || document.body.classList.contains('in-hands') // (my hands, web/hands.js: none either)
    || document.body.classList.contains('in-wiki')) return; // (knowledge, web/wiki.js: its own keys)
  const tgt = e.target;
  if ((tgt instanceof Element && tgt.matches('input, select, textarea')) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  // Enter or Space on a focused button, link or summary is that control's own (e.g. 加入错题本)
  if ((k === 'enter' || k === ' ') && tgt instanceof Element && tgt.closest('button, a, summary')) return;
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
  // whole-hand play: which earlier steps' analyses are open, for the next drawing (renderPrevSteps). A toggle event
  // does not bubble, so it is caught on the way down.
  $('more').addEventListener('toggle', (e) => {
    const el = e.target;
    if (!S.hand || !el.matches || !el.matches('.prev-steps details')) return;
    const qi = Number(el.dataset.qi);
    S.hand.open = (S.hand.open || []).filter((x) => x !== qi);
    if (el.open) S.hand.open.push(qi);
  }, true);
  document.addEventListener('submit', (e) => { if (e.target.id === 'custom') customSubmit(e); });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'import-file' && e.target.files[0]) importMistakes(e.target.files[0]);
  });
  // Coming back to the tab: pick up changes another tab or computer wrote to the synced file.
  window.addEventListener('focus', () => { if (SYNC.state === 'on') syncNow(); });
  syncInit();
  $('lang').addEventListener('click', () => { lang = lang === 'zh' ? 'en' : 'zh'; save('lang', lang); render(); });
  $('filters-btn').addEventListener('click', () => { // only shown on phones (style.css)
    $('filters-btn').setAttribute('aria-expanded', String(document.body.classList.toggle('filters-open')));
  });
  $('bot').addEventListener('change', (e) => { S.bot = e.target.value; save('bot', S.bot); S.mode = 'random'; loadBot().catch(fail); });
  $('street').addEventListener('change', (e) => {
    if (S.format === 'hand') { S.handStreet = e.target.value; save('handStreet', S.handStreet); } else { S.street = e.target.value; save('street', S.street); }
    buildPool(); next();
  });
  $('mode').addEventListener('change', (e) => { S.mode = e.target.value; buildPool(); next(); });
  $('strength').addEventListener('change', (e) => { S.strength = e.target.value; save('strength', S.strength); buildPool(); next(); });
  $('format').addEventListener('change', (e) => { S.format = e.target.value; save('format', S.format); buildPool(); next(); });
  document.addEventListener('click', (e) => {
    if (e.target.id !== 'reset') { if (S.resetArmed) { S.resetArmed = false; renderStats(); } return; }
    if (!S.resetArmed) { S.resetArmed = true; renderStats(); return; }
    const all = stats(); delete all[S.bot]; save('stats', all);
    S.resetArmed = false; S.session = { n: 0, m: 0 }; render();
  });
  try {
    S.index = await loadIndex();
    if (!S.index.some((e) => e.key === S.bot)) S.bot = S.index[0].key;
    await loadBot();
  } catch (err) { fail(err); }
}
function fail(err) {
  console.error(err);
  $('main').classList.add('empty');
  setHtml($('hand'), `<p class="err">${esc(t('loadError'))}</p>`);
  liveSay($('live'), t('loadError'));
}

init();
