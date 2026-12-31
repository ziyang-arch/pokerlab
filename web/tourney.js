/* Challenge mode (挑战赛): play a fixed number of hands blind in Pluribus's seat against the pros of the
   recorded games, then read a report of your play. The engine (web/engine.js, global PokerEngine) deals,
   plays the other seats and computes the report; this file draws the lobby, the table and the report.
   It runs after web/app.js and uses its helpers (t, esc, bb, cardsHtml, renderHand, presets, ...).

   Saved in localStorage: `tourney` (the challenge in progress, a plain object from the engine) and
   `tourneyHistory` (finished challenges, newest first, so their reports can be opened again). A report prints
   (or saves as a PDF) on its own, and challenges go to and from JSON files: see "printing" and "files" below. */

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
  // opponent styles (engine T.style, web/data/styles.json from scripts/calibrate_styles.js)
  tOpp: '对手',
  tOppGroups: { pros: 'Pluribus 的牌局', stakes: '2009 年 PokerStars · 按级别', kinds: '2009 年 PokerStars · 全桌一种类型' },
  tOppNames: { pros: '当年的职业玩家', nl25: '25NL 牌桌', nl200: '200NL 牌桌', nl1000: '1000NL 牌桌', tag: '全桌紧凶',
    lag: '全桌松凶', nit: '全桌极紧', tp: '全桌紧弱', lp: '全桌松弱' },
  tKindNames: { tag: '紧凶', lag: '松凶', nit: '极紧', tp: '紧弱', lp: '松弱' },
  tOppIntro: '对手换成 2009 年 PokerStars 真实牌局里的一类玩家：每个座位从第一个动作起就按这类玩家弃牌、跟注、加注的频率来打，拿的还是原牌局的底牌。'
    + '级别牌桌的每个座位按这个级别的玩家组成随机分到一种类型，写在座位上。这里没有 Pluribus 的成绩可比，报告主要和“职业玩家模型坐你的位置”比。',
  tOppTableHead: '各种对手的风格（真实统计）',
  tOppCols: ['对手', '入池', '翻前加注', '3bet', '被 3bet 后弃牌', '翻牌持续下注', '面对持续下注弃牌', '看到翻牌后摊牌', '组成'],
  tOppPlayers: '{n} 名玩家',
  tOppNote: '数据：HandHQ（PokerStars 2009 年的手牌记录，由 PHH 数据集公开，CC BY 4.0）。这些手牌看不到底牌，所以只能统计频率：'
    + '用 6 人满桌、开局筹码 40bb 以上的决定；玩家按入池率和翻前加注率分类（在一个级别打了 150 手以上才进类型的模型，20 手以上按手数计入级别的组成）。'
    + '每个模型保留职业玩家模型对牌力强弱的判断，再把每个局面里弃牌、跟注、加注的比例调到这类玩家的水平。整桌都是同一类人时，'
    + '摊牌率比他们在真实牌局里低几个百分点，面对持续下注弃牌高几个百分点。',
  tOppLine: '对手：{x}',
  rSummaryB: '共 {d} 个决定。对手从第一个动作起就由这类玩家的模型来打，不看牌谱。',
  rGtoNoneB: '对手不照牌谱打，所以这场没有 GTO 解过的局面。',
  rReviewSumB: '第 {i} 手{cards}：你\u00a0{a}，职业玩家模型\u00a0{b}',
  rStatsColTable: '这桌对手',
  tlPluB: '职业玩家模型坐你的位置', tlEndPluB: '模型',
  tlRunB: '到这一手为止：你 {you}，按全下胜率 {ev}，职业玩家模型 {plu}',
  tlRangeB: '你的盈亏{hi}，{lo}，结束时 {end}；职业玩家模型坐你的位置结束时 {plu}。',
  tlRange1B: '这一手你 {end}，职业玩家模型坐你的位置 {plu}。',
  tlSameB: '每一手的结果都和职业玩家模型一样，两条线重合。',
  tlVsNoneB: '对手不照牌谱打，没有 GTO 能评的决定。',
  txWhyStyle: '对手风格（{x}）这个网站没有',
  tView: '看报告',
  tBar: '第 {k} 场 · 第 {i} / {n} 手 · 筹码 {stack}（{sum}）{rb}',
  tHandMeta: '第 {i} / {n} 手 · 6 人桌 · 你的筹码 {stack} · 对手各 100bb',
  tLobby: '← 大厅',
  tTurn: '轮到你：{pos}',
  tMin: '最小',
  tErrMin: '至少要到 {x}', tErrMax: '最多 {x}', tErrIllegal: '现在不能这样打',
  tResult: '这一手 {x}', tResultEV: '按全下时的胜率算 {x}',
  tCover: '其他人最多只能跟到 {c}：你多出的 {x} 没人能跟。全下时真正有风险的只有 {c}，多出的部分会退回给你。',
  tAllinCover: '有效 {c}',
  tReturned: '你全下的筹码里有 {x} 没人能跟，已经退回给你：只有别人跟得起的部分算输赢。',
  tPlayedOut: '你弃牌之后，其他人由职业玩家模型接着打完了这一手（这一手已经离开了 Pluribus 的原始记录），怎么结束的见行动线和牌桌。',
  tSimFrom: '以下是模拟',
  rPrac: '实战：按职业玩家的统计范围，胜率 {eq}，跟注需要 {need}（跟注比弃牌 {ev}）{v}',
  rPracV: { right: '✓', close: '≈ 差不多', wrong: '✗' },
  rPracRiver: '；对手拿 {cards}，跟注{r}', rPracR: { 1: '会赢', 0: '会输', 0.5: '会平分' },
  tOrigHead: '原始牌局里这一手是怎么打的',
  tOrigNote: '这一手离开了原始记录，之后别人的动作是模拟的。下面是 Pluribus 和职业玩家当时真实的打法（包括 Pluribus 弃牌之后），原始记录里 Pluribus 这一手 {x}。',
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
    + '标红、前面带“!”的格子和你差得最明显（|z| ≥ 2）。', farSr: '差得多：',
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
  rReview: '逐手回顾', rReviewSum: '第 {i} 手{cards}：你\u00a0{a}，Pluribus\u00a0{b}', rLeft: '你在这里换了打法，之后对手由模型来打',
  // what each hand was: your seat, the board, the opponents who played and their cards (reviewSeenHtml), the whole hand
  rSeat: '位置 {pos}', rBoard: '公共牌 {cards}', rOpp: '对手\u00a0{list}', rOppNone: '没有对手入池', rFate: '（{x}）',
  rFoldAt: ['翻前弃牌', '翻牌弃牌', '转牌弃牌', '河牌弃牌'], rShowWon: '摊牌赢了', rShowLost: '摊牌输了', rTook: '赢下底池',
  rWhole: '整手牌', rWholeSr: '：第 {i} 手', rHoles: '底牌',
  rYou: '你', rGto: 'GTO', rEvLoss: '少赢 {x}', rNoDecisions: '这一手你没有做决定。',
  rBack: '← 回大厅', rAgain: '再打一场',
  rPartial: '详细的风格报告（数据统计、频率对比、漏洞）还在做；现在先显示分数和每手的结果。',
  aF: '弃牌', aX: '过牌', aC: '跟注', aB: '下注 {x}', aR: '加注到 {x}',
  // the chips timeline and the grade of every hand (tlHtml, tlDraw)
  tlHead: '筹码走势和每手评价',
  tlCaption: '横轴是第几手，纵轴是到这一手为止的盈亏（bb，0 = 起始筹码）。',
  tlCaption2: '图下面的色条是每一手的评价，线上的圆点是其中最严重的几手；空心的按频率评，没那么确定。',
  tlYou: '你的筹码', tlEV: '你，按全下时的胜率', tlPlu: 'Pluribus，同一副牌', tlDots: '最严重的几手',
  tlEndYou: '你', tlEndEV: '按胜率', tlEndPlu: 'Pluribus',
  tlStrip: '评价', tlHand: '手', tlRebuy: '买入', tlDQ: 'DQ',
  tlAria: '筹码走势图。左右方向键逐手查看，Enter 打开那一手的回顾。',
  tlTipHead: '第 {i} 手', tlTipNet: '这一手 {x}', tlTipStack: '打完这一手：筹码 {x}', tlTipBroke: '输光了，重新买入 {x}', tlTipDQ: '输光了，出局（DQ）',
  tlTipLuck: '全下运气 {x}', tlTipDup: '比 Pluribus {x}（按全下胜率）',
  tlTipOpen: '点一下打开这一手的回顾', tlTipKey: '按 Enter 打开这一手的回顾', tlTipBtn: '打开第 {i} 手的回顾 ↓',
  tlRun: '到这一手为止：你 {you}，按全下胜率 {ev}，Pluribus {plu}',
  tlRange: '你的盈亏{hi}，{lo}，结束时 {end}；Pluribus 拿同样的牌结束时 {plu}。',
  tlHi: '最高到 {x}（第 {i} 手）', tlHiNone: '一直没有高过起始筹码', tlLo: '最低到 {x}（第 {i} 手）', tlLoNone: '一直没有低于起始筹码',
  tlRange1: '这一手你 {end}，Pluribus 拿同样的牌 {plu}。',
  tlSame: '每一手的结果都和 Pluribus 一样，两条线重合。',
  tlWorst: '输得最多的一手是第 {i} 手（{x}）', tlRebuyList: '第 {list} 手输光后重新买入', tlStopped: '第 {i} 手输光后没有再买入（DQ）',
  tlLuckDown: '全下时的运气让你少了 {x}', tlLuckUp: '全下时的运气让你多了 {x}',
  tlCounts: '每手评价：', tlCountF: '（{sw}按频率 {n}）',
  tlNoData: '这份报告没有逐个决定的数据，没法给每一手评价。',
  tlNoPlu: '这份报告里没有 Pluribus 的翻前频率：翻前只按职业玩家模型来评，所以翻前的决定评不到“最佳”。',
  tlAccLine: 'GTO 能评的 {n} 个决定里，评为最佳或合理的：你 {a}，Pluribus {b}。',
  tlMore: '评价规则，和 Pluribus 逐级比较',
  tlVsHead: '同样的 {n} 个决定，GTO 给你和 Pluribus 的评价', tlVsCols: ['评价', '你', 'Pluribus'], tlAcc: '准确率',
  tlVsSkip: '另有 {n} 个决定，GTO 的解对你不适用（你的下注尺度和它算过的差太多，或者你的筹码比 100bb 少太多），没有算在里面。',
  tlVsNone: '这场没有 GTO 能评的决定（要单挑翻后、还在牌谱上，尺度和筹码也要和 GTO 算的差不多），没法在同样的决定上和 Pluribus 比。',
  tlNote: '每个决定按 GTO 算的少赢多少评，按当时底池的比例：不到 0.5% 是最佳；不到 2%、或者 GTO 自己至少 10% 的时候也这样打，是合理；'
    + '不到 8% 是小失误，不到 25% 是失误，再多是大错。一手的评价取它最差的那个决定。GTO 没有解的决定（翻前、多人底池、你离开牌谱以后，'
    + '还有下注尺度和 GTO 算过的差太多、或者你的筹码不到 80bb 的时候）按 Pluribus 和职业玩家多常这样打来评，标“按频率”、用空心标记：'
    + '没那么确定，最差只评到失误。准确率是评为最佳或合理的决定所占的比例。',
  gNames: { best: '最佳', good: '合理', inaccuracy: '小失误', mistake: '失误', blunder: '大错', none: '无决定', na: '未评' },
  gByFreq: '按频率',
  gwBest: '按 GTO 没有少赢', gwLoss: '少赢 {x}，底池的 {p}', gwMix: 'GTO 自己 {f} 的时候也这样打，少赢 {x}',
  // how often Pluribus's chart has your choice ({f}: a share, or a count when it saw the hand fewer than 20 times)
  gwPlu: 'Pluribus 拿这手牌{f}这样打', gwPluFew: 'Pluribus 拿这手牌{f}这样打，职业玩家 {q}',
  gwPluRare: 'Pluribus 拿这手牌几乎不这样打（{p}），职业玩家 {q}',
  gwPluSame: '和 Pluribus 这一手的选择一样，不过它拿这手牌{f}这样打（职业玩家 {q}）',
  gwF: ' {p} 的时候', gwFOnly: '只有 {p} 的时候', gwN: ' {n} 次里有 {k} 次', gwNAll: ' {n} 次都', gwNOnly: ' {n} 次里只有 {k} 次', gwN0: ' {n} 次里一次也没有',
  gwNBare: '{n} 次里 {k} 次',
  gwPros: '职业玩家 {q} 的时候这样打', gwProsFew: '职业玩家只有 {q} 这样打', gwRare: '很少有人这样打（{who}）',
  gwProsSame: '和 Pluribus 这一手的选择一样，不过职业玩家只有 {q} 这样打',
  gwSame: '和 Pluribus 的选择一样', gwSameSize: '和 Pluribus 一样{v}，尺度不同（它{a}）', gwVerb: { bet: '下注', raise: '加注' },
  gwWho: 'Pluribus {p}，职业玩家 {q}', gwWhoPros: '职业玩家 {q}',
  gwNoSize: 'GTO 没有算过这个尺度（最接近的是{a}）', gwNoStack: 'GTO 按 100bb 算，你这一手开始时只有 {s}',
  pF: '弃牌', pX: '过牌', pC: '跟注', pB: '下注 {x}', pR: '加注到 {x}', // Pluribus's recorded action (past tense in English)
  // the report on paper, and challenges as JSON files (txFile, tourneyImport)
  rPrint: '打印 / 存成 PDF', rPrintHead: '挑战赛第 {k} 场报告 · {n} 手',
  txExport: '导出这场（.json）', txExportAll: '导出全部战绩（.json）', txImport: '导入战绩（.json）',
  txExported: '已导出：{name}', txExportedAll: '已导出 {n} 场：{name}',
  txImported: '导入了 {k} 场', txNone: '没有导入新的场次', txSkipped: '{j} 场已经有了，跳过', txRejected: '{m} 场不能导入',
  txCapNew: '文件里有 {d} 场比最近 {cap} 场还早，没有导入（战绩只保存最近 {cap} 场）',
  txCapOld: '这里最早的 {d} 场移出了战绩（只保存最近 {cap} 场）',
  txEntry: '第 {j} 条（第 {k} 场 · {len} 手）', txEntryBare: '第 {j} 条', txMore: '还有 {n} 条',
  txWhyShape: '不是一场挑战赛的完整记录', txWhyUnknown: '里面有这个网站的牌库里没有的牌局', txWhyUnfinished: '这场还没打完',
  txWhyNewer: '来自更新版本的引擎（{v}）', txWhyReplay: '没法重放（{err}）',
  txFailed: '导入失败：{why}。战绩没有改动。',
  txBadJson: '这不是有效的 JSON 文件', txNotOurs: '这不是 PokerLab 的挑战赛战绩文件',
  txMistakes: '这是错题本文件，要在练习页下面的“错题本备份与同步”里导入',
  txNewer: '文件来自更新版本的 PokerLab（格式版本 {v}），刷新页面再试', txEmpty: '文件里没有挑战赛',
  txRead: '读不了这个文件（{err}）', txQuota: '浏览器的本地存储空间不够', txWrite: '写不进浏览器的本地存储（{err}）',
  txNoLib: '挑战赛的数据还没载入',
  txWhyReplayHand: '第 {i} 手保存的动作在这里重放不出来',
  // an import that would push challenges out of the history asks first
  txCanImport: '文件里有 {k} 场可以导入',
  txAskWarn: '导入后，这里最早的 {d} 场会移出战绩（只保存最近 {cap} 场），移出后就找不回来了。想留着它们，先点“导出全部战绩”备份。',
  txAskOk: '导入，移出最早的 {d} 场', txAskNo: '取消', txCancelled: '取消了导入，战绩没有改动',
  tHistLine: '第 {k} 场 · {n} 手', // the history on a phone, one challenge per item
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
  tOpp: 'Opponents',
  tOppGroups: { pros: "Pluribus's games", stakes: 'PokerStars 2009 · by stake', kinds: 'PokerStars 2009 · one kind at every seat' },
  tOppNames: { pros: 'The pros of the time', nl25: '25NL table', nl200: '200NL table', nl1000: '1000NL table', tag: 'All tight-aggressive',
    lag: 'All loose-aggressive', nit: 'All nits', tp: 'All tight-passive', lp: 'All loose-passive' },
  tKindNames: { tag: 'TAG', lag: 'LAG', nit: 'Nit', tp: 'Tight-passive', lp: 'Loose-passive' },
  tOppIntro: 'The opponents are a kind of player from real PokerStars games of 2009: from the first action each seat folds, calls and raises as often as '
    + "such players did, holding the cards of the original hand. At a stake's table each seat is dealt a kind from that stake's mix of players, "
    + 'shown at the seat. There is no Pluribus result to compare with: the report compares you with the pros model in your seat.',
  tOppTableHead: 'How the opponents play (real statistics)',
  tOppCols: ['Opponents', 'VPIP', 'PFR', '3-bet', 'Fold to 3-bet', 'Flop c-bet', 'Fold to c-bet', 'WTSD', 'Made of'],
  tOppPlayers: '{n} players',
  tOppNote: "Data: HandHQ (PokerStars hand histories of 2009, published by the PHH dataset, CC BY 4.0). Nobody's cards are shown there, so only "
    + 'frequencies count: decisions in six-handed hands at six-max tables by players who began the hand with 40bb or more; players sorted by VPIP '
    + "and PFR (150 hands at a stake for a kind's model, 20 to count in a stake's mix, by hands played). Each model keeps the pros model's sense "
    + 'of which hands are strong and moves its fold, call and raise rates in each spot to those of its players. At a table of one kind it goes '
    + 'to showdown a few points less often, and folds to c-bets a few points more often, than its players did in their mixed games.',
  tOppLine: 'Opponents: {x}',
  rSummaryB: "{d} decisions. The opponents played their kind's model from the first action, not the record.",
  rGtoNoneB: 'The opponents did not follow the record, so no spot of this session was solved by GTO.',
  rReviewSumB: 'Hand {i}{cards}: you\u00a0{a}, the pros model\u00a0{b}',
  rStatsColTable: 'This table',
  tlPluB: 'The pros model in your seat', tlEndPluB: 'model',
  tlRunB: 'So far: you {you}, all-in adjusted {ev}, the pros model {plu}',
  tlRangeB: 'Your result {hi}, {lo}, and ended at {end}; the pros model in your seat ended at {plu}.',
  tlRange1B: 'In this one hand you got {end}; the pros model in your seat got {plu}.',
  tlSameB: 'Every hand ended as it did for the pros model, so the two lines coincide.',
  tlVsNoneB: 'The opponents did not follow the record, so no decision could be graded by GTO.',
  txWhyStyle: 'opponents this site does not have ({x})',
  tView: 'Report',
  tBar: 'Session {k} · hand {i} / {n} · {stack} in chips ({sum}){rb}',
  tHandMeta: 'Hand {i} / {n} · 6-max · your chips {stack} · opponents 100bb each',
  tLobby: '← Lobby',
  tTurn: 'Your turn: {pos}',
  tMin: 'min',
  tErrMin: 'At least {x}', tErrMax: 'At most {x}', tErrIllegal: 'Not allowed here',
  tResult: 'This hand {x}', tResultEV: 'All-in adjusted {x}',
  tCover: 'The others can match at most {c}: the {x} beyond it cannot be called. All in, only {c} is at risk; the rest comes back to you.',
  tAllinCover: '{c} effective',
  tReturned: '{x} of your all-in could not be matched and came back to you: only what the others could match was at stake.',
  tPlayedOut: 'After your fold the pros model played the others to the end (the hand had left Pluribus\'s record): the action line and the table show how it ended.',
  tSimFrom: 'simulated from here',
  rPrac: 'Practice: against the pros\' statistical range, equity {eq}, a call needs {need} (a call {ev} against folding) {v}',
  rPracV: { right: '✓', close: '≈ close', wrong: '✗' },
  rPracRiver: '; the opponent held {cards}, a call {r}', rPracR: { 1: 'wins', 0: 'loses', 0.5: 'splits' },
  tOrigHead: 'How this hand was really played',
  tOrigNote: 'This hand left the record, and the others\' play after that is simulated. Below is how Pluribus and the pros really played it (after a Pluribus fold too); in the record Pluribus made {x} on it.',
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
    + 'postflop, its one recorded action. Red cells marked "!" differ from yours the most (|z| ≥ 2).', farSr: 'far off: ',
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
  rReview: 'Hand by hand', rReviewSum: 'Hand {i}{cards}: you\u00a0{a}, Pluribus\u00a0{b}', rLeft: 'you played differently here; the model played the others from then on',
  rSeat: 'Seat {pos}', rBoard: 'Board {cards}', rOpp: 'vs\u00a0{list}', rOppNone: 'no opponent played', rFate: ' ({x})',
  rFoldAt: ['folded preflop', 'folded on the flop', 'folded on the turn', 'folded on the river'], rShowWon: 'won at showdown', rShowLost: 'lost at showdown', rTook: 'took the pot',
  rWhole: 'The whole hand', rWholeSr: ': hand {i}', rHoles: 'Hole cards',
  rYou: 'you', rGto: 'GTO', rEvLoss: '{x} lost', rNoDecisions: 'You made no decision in this hand.',
  rBack: '← Lobby', rAgain: 'Play another',
  rPartial: 'The full style report (stats, frequencies, leaks) is still being built; for now, the scores and each hand\'s result.',
  aF: 'fold', aX: 'check', aC: 'call', aB: 'bet {x}', aR: 'raise to {x}',
  tlHead: 'Your chips over the session, and a grade for every hand',
  tlCaption: 'Across: the hands. Up and down: your result so far (bb, 0 = your starting chips).',
  tlCaption2: 'The strip under the chart grades every hand, and the dots on your line mark the worst few; hollow ones are graded by frequency and less certain.',
  tlYou: 'Your chips', tlEV: 'You, all-in adjusted', tlPlu: 'Pluribus, same cards', tlDots: 'the worst few hands',
  tlEndYou: 'you', tlEndEV: 'all-in adj.', tlEndPlu: 'Pluribus',
  tlStrip: 'Grade', tlHand: 'hand', tlRebuy: 'rebuy', tlDQ: 'DQ',
  tlAria: 'Chips chart. Left and right arrow keys step through the hands, Enter opens one in the review below.',
  tlTipHead: 'Hand {i}', tlTipNet: 'this hand {x}', tlTipStack: 'after this hand: {x} in chips', tlTipBroke: 'out of chips, bought in again for {x}', tlTipDQ: 'out of chips: disqualified (DQ)',
  tlTipLuck: 'all-in luck {x}', tlTipDup: '{x} vs. Pluribus (all-in adjusted)',
  tlTipOpen: 'Click to open this hand below', tlTipKey: 'Enter opens this hand below', tlTipBtn: 'Open hand {i} below ↓',
  tlRun: 'So far: you {you}, all-in adjusted {ev}, Pluribus {plu}',
  tlRange: 'Your result {hi}, {lo}, and ended at {end}; with the same cards, Pluribus ended at {plu}.',
  tlHi: 'peaked at {x} (hand {i})', tlHiNone: 'never rose above your starting chips', tlLo: 'bottomed out at {x} (hand {i})', tlLoNone: 'never fell below your starting chips',
  tlRange1: 'In this one hand you got {end}; with the same cards, Pluribus got {plu}.',
  tlSame: 'Every hand ended as it did for Pluribus, so the two lines coincide.',
  tlWorst: 'The costliest hand was hand {i} ({x})', tlRebuyList: 'you bought in again after running out at hands {list}', tlStopped: 'you ran out at hand {i} and stopped (DQ)',
  tlLuckDown: 'all-in luck cost you {x}', tlLuckUp: 'all-in luck gave you {x}',
  tlCounts: 'Hands by grade:', tlCountF: ' ({sw}{n} by frequency)',
  tlNoData: 'This report has no data on single decisions, so the hands cannot be graded.',
  tlNoPlu: 'This report has no preflop frequencies for Pluribus: preflop decisions are graded by the pros model alone, so none of them can be graded best.',
  tlAccLine: 'Of the {n} decisions GTO can grade, best or good: you {a}, Pluribus {b}.',
  tlMore: 'How the grades work, and you vs. Pluribus grade by grade',
  tlVsHead: 'The same {n} decisions, graded by GTO for you and for Pluribus', tlVsCols: ['Grade', 'You', 'Pluribus'], tlAcc: 'Accuracy',
  tlVsSkip: '{n} more decisions have a GTO answer that does not fit yours (your bet size is far from any it tried, or you had far less than 100bb), so they are left out.',
  tlVsNone: 'No decision this session could be graded by GTO (it takes heads-up postflop play still on the record, at sizes and stacks close to what GTO solved), so there is no comparison with Pluribus on the same decisions.',
  tlNote: 'Each decision is graded by the EV it gives up by GTO, as a share of the pot then: under 0.5% is best; under 2%, or a play GTO itself makes at least 10% of the time, is good; '
    + 'under 8% an inaccuracy, under 25% a mistake, more a blunder. A hand takes the grade of its worst decision. Decisions GTO has no answer for (preflop, multiway pots, after you left the record, '
    + 'and bet sizes far from any GTO tried or stacks under 80bb) are graded by how often Pluribus and the pros make that choice: marked "by frequency", with a hollow marker, '
    + 'they are less certain and never worse than a mistake. Accuracy is the share of decisions graded best or good.',
  gNames: { best: 'best', good: 'good', inaccuracy: 'inaccuracy', mistake: 'mistake', blunder: 'blunder', none: 'no decision', na: 'not graded' },
  gByFreq: 'by frequency',
  gwBest: 'no EV given up by GTO', gwLoss: '{x} lost, {p} of the pot', gwMix: 'GTO itself plays this {f} of the time; {x} lost',
  gwPlu: 'Pluribus played this hand this way{f}', gwPluFew: 'Pluribus played this hand this way{f}; the pros {q}',
  gwPluRare: 'Pluribus almost never played this hand this way ({p}); the pros {q}',
  gwPluSame: 'what Pluribus did in this hand, though it played this hand this way{f} (the pros {q})',
  gwF: ' {p} of the time', gwFOnly: ' only {p} of the time', gwN: ' {k} of {n} times', gwNAll: ' all {n} times', gwNOnly: ' only {k} of {n} times', gwN0: ' in none of {n} times',
  gwNBare: '{k} of {n} times',
  gwPros: 'the pros play it this way {q} of the time', gwProsFew: 'the pros play it this way only {q} of the time', gwRare: 'hardly anyone plays it this way ({who})',
  gwProsSame: 'what Pluribus did in this hand, though the pros play it this way only {q} of the time',
  gwSame: 'the same choice as Pluribus', gwSameSize: '{v} like Pluribus, at another size (it {a})', gwVerb: { bet: 'bet', raise: 'raised' },
  gwWho: 'Pluribus {p}, the pros {q}', gwWhoPros: 'the pros {q}',
  gwNoSize: 'GTO did not try this size (the nearest: {a})', gwNoStack: 'GTO assumes 100bb; you started this hand with {s}',
  pF: 'folded', pX: 'checked', pC: 'called', pB: 'bet {x}', pR: 'raised to {x}',
  rPrint: 'Print / save as PDF', rPrintHead: 'Challenge session {k} report · {n} hands',
  txExport: 'Export this challenge (.json)', txExportAll: 'Export all (.json)', txImport: 'Import (.json)',
  txExported: 'Exported: {name}', txExportedAll: 'Exported {n} session{s}: {name}',
  txImported: 'Imported {k} session{s}', txNone: 'Nothing new imported', txSkipped: 'skipped {j} already here', txRejected: '{m} could not be imported',
  txCapNew: '{d} from the file are older than your newest {cap} and were left out (the history keeps the newest {cap})',
  txCapOld: 'the oldest {d} here were dropped (the history keeps the newest {cap})',
  txEntry: 'entry {j} (session {k} · {len} hands)', txEntryBare: 'entry {j}', txMore: '{n} more',
  txWhyShape: 'not the full record of a challenge', txWhyUnknown: "it has hands this site's library does not have", txWhyUnfinished: 'the session is not finished',
  txWhyNewer: 'made by a newer engine ({v})', txWhyReplay: 'cannot be replayed ({err})',
  txFailed: 'Import failed: {why}. Your history is unchanged.',
  txBadJson: 'not a valid JSON file', txNotOurs: 'not a PokerLab challenges file',
  txMistakes: 'this is a mistakes file: import it under "Back up and sync your mistakes" on the practice page',
  txNewer: 'the file comes from a newer version of PokerLab (format version {v}); reload the page and try again', txEmpty: 'the file has no challenges',
  txRead: 'could not read the file ({err})', txQuota: "the browser's storage is full", txWrite: "could not write to the browser's storage ({err})",
  txNoLib: 'the challenge data has not loaded',
  txWhyReplayHand: 'the saved actions of hand {i} do not replay here',
  txCanImport: '{k} session{s} from the file can be imported',
  txAskWarn: 'Importing drops the oldest {d} here (the history keeps the newest {cap}), and they cannot be brought back. To keep them, use "Export all" first.',
  txAskOk: 'Import, dropping the oldest {d}', txAskNo: 'Cancel', txCancelled: 'Import cancelled; your history is unchanged',
  tHistLine: 'session {k} · {n} hands',
});

const TOUR = {
  view: load('view', 'train'), // 'train', 'tourney' or 'report' (the practice report, web/practice.js)
  state: 'lobby', // 'lobby' | 'play' | 'report'
  lib: null,
  loading: false,
  err: '', // a message key
  T: load('tourney', null), // the challenge in progress
  run: null, // PokerEngine.playHand() for the current hand
  v: null, // run.view()
  length: load('tourneyLength', 100),
  stack: load('tourneyStack', 100), // your chips at the start of a challenge
  style: load('tourneyStyle', 'pros'), // the opponents: 'pros' (Pluribus's games), or a table of web/data/styles.json
  number: null,
  armed: '', // which two-click confirmation is armed: 'abandon' | 'replace'
  report: null, // { T, data, item } on the report screen (item: its entry in the history)
  actErr: null, // a message key and its values (kept as a key, so that it follows a language switch)
  customVal: '', // the custom size typed before an error, written back into the box
  msg: null, // the lobby's message after an export or an import: { err, parts: [[key, values]], list: [...] }
  ask: null, // an import waiting for a yes, because it would push challenges out of the history: { add, why, j, msg }
  rmsg: null, // the report's message after an export: [key, values]
};
// Finished challenges kept, newest first. One of 200 hands takes about 28,000 characters, so 50 of them take 1.4M
// (2.8 MB as UTF-16): inside the 5 MB a site gets in Safari, and Chrome allows 5.2M characters.
const HIST_CAP = 50;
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
    // the practice page's index and Pluribus's hands, waited for while the page is still loading them (app.js
    // loadOnce), so that the challenge's library holds the same hands as practice: one download, one copy. Only
    // when practice has not loaded them and is not loading them (another bot, or its load failed) a copy of its own.
    const index = S.index.length ? S.index : await loadIndex();
    const e = index.find((x) => x.key === 'pluribus');
    if (!e || !e.sim) { TOUR.err = 'tNoEngine'; return false; }
    const [main, sim, styles] = await Promise.all([S.data.pluribus || S.loading.pluribus || fetchJson(`web/${e.file}${e.v ? `?v=${e.v}` : ''}`),
      fetchJson(`web/${e.sim}${e.simv ? `?v=${e.simv}` : ''}`),
      // the opponent styles: without them, the pros only
      e.styles ? fetchJson(`web/${e.styles}${e.stylesv ? `?v=${e.stylesv}` : ''}`).catch((err) => { console.error(err); return null; }) : null]);
    TOUR.lib = PokerEngine.library(main, sim, styles);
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
// (against the same opponents: the same hands against another table are another challenge)
const oppKey = (T) => (T && T.style) || 'pros';
function playedNumbers(length) {
  return new Set(tHistory().filter((x) => x.length === length && oppKey(x.T) === TOUR.style).map((x) => x.number));
}
const oppName = (T) => t('tOppNames')[oppKey(T)] || oppKey(T);
// The tables the page can offer: the pros, then the stakes' tables and the one-kind tables of web/data/styles.json
function oppTables() {
  const S = TOUR.lib && TOUR.lib.style;
  if (!S) return { stakes: [], kinds: [] };
  const keys = Object.keys(S.tables);
  const kinds = Object.keys(S.kinds);
  return { stakes: keys.filter((k) => !kinds.includes(k)), kinds: keys.filter((k) => kinds.includes(k)) };
}
// A tracker stat from a reference's spots (pokerlab/stats.py), as the engine's report reads them
function refShare(ref, spots, yes) {
  let y = 0;
  let n = 0;
  for (const sp of spots) for (const [k, v] of Object.entries((ref && ref[sp]) || {})) { n += v; if (yes.includes(k)) y += v; }
  return n ? y / n : null;
}
const OPP_STATS = [[['VPIP'], ['yes']], [['PFR'], ['yes']], [['vs open: all'], ['raise']], [['vs 3-bet: as opener'], ['fold']],
  [['flop c-bet'], ['bet']], [['vs flop c-bet'], ['fold']], [['WTSD'], ['yes']]];
// The lobby's table of the opponents: each one's tracker stats from the players it is made of, the chosen one marked
function oppTableHtml() {
  const S = TOUR.lib.style;
  const { stakes, kinds } = oppTables();
  const row = (key, ref, made) => `<tr class="${key === TOUR.style ? 'on' : ''}"><td>${esc(t('tOppNames')[key] || key)}</td>`
    + OPP_STATS.map(([sp, yes]) => `<td class="num">${pct(refShare(ref, sp, yes))}</td>`).join('') + `<td class="small">${made}</td></tr>`;
  const mixText = (mix) => Object.entries(mix).filter(([, w]) => w >= 0.005).sort((a, b) => b[1] - a[1])
    .map(([k, w]) => `${esc(t('tKindNames')[k] || k)} ${pct(w)}`).join(' · ');
  const players = (k) => Object.values(S.kinds[k].players || {}).reduce((x, y) => x + y, 0);
  const c = t('tOppCols');
  return `<h3>${t('tOppTableHead')}</h3><div class="t-scroll"><table class="stats t-opps"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>`
    + row('pros', TOUR.lib.ref.pros, '13 · 2019')
    + stakes.map((k) => row(k, S.tables[k].ref && S.tables[k].ref.spots, mixText(S.tables[k].mix))).join('')
    + kinds.map((k) => row(k, S.kinds[k].ref && S.kinds[k].ref.spots, t('tOppPlayers', { n: players(k) }))).join('')
    + `</tbody></table></div><p class="note">${t('tOppNote')}</p>`;
}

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
  TOUR.T = PokerEngine.newTourney(TOUR.lib, { length: TOUR.length, number: TOUR.number, stack: TOUR.stack,
    style: TOUR.style !== 'pros' ? TOUR.style : null });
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
// A finished challenge's entry in the history (also made for an imported one): when it ended, the lobby's numbers, T
function histEntry(T, data, at) {
  const dup = data && data.scores && data.scores.duplicate;
  return { at, length: T.length, number: T.number, chips: tourneySum(T), dup: dup ? dup.diff : null,
    busted: !!T.busted, played: handsOf(T).length, rebuys: (T.rebuys || []).length, T };
}
function tourneyAfterHand() {
  if (PokerEngine.isOver(TOUR.T)) {
    const T = TOUR.T;
    const data = tourneyReport(TOUR.lib, T);
    const hist = tHistory();
    const item = histEntry(T, data, Date.now());
    hist.unshift(item);
    save('tourneyHistory', hist.slice(0, HIST_CAP));
    TOUR.T = null; TOUR.run = null; TOUR.v = null; saveTourney();
    TOUR.report = { T, data, item }; TOUR.rmsg = null;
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
  TOUR.report = { T: item.T, data: tourneyReport(TOUR.lib, item.T), item }; TOUR.rmsg = null;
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
  loadBot().then(() => trainFocus()).catch(fail);
}
/* After a button that leaves a report for practice (练这类题, a report's 去练习): the button is gone, so the keyboard
   goes to the practice panel's heading once the spot is drawn (as the practice report's 再练这题 does), unless it has
   been put somewhere else meanwhile */
function trainFocus(tries = 50) {
  const a = document.activeElement; // (the button, hidden with its page, may keep the focus until the next frame)
  if (TOUR.view !== 'train' || (a && a !== document.body && a.isConnected && a.getClientRects().length)) return;
  const h2 = $('panel').querySelector('h2');
  if (h2) h2.focus({ preventScroll: true });
  else if (tries > 0) setTimeout(() => trainFocus(tries - 1), 100); // (the hands are still loading)
}

/* ---------- drawing ---------- */
const VIEW_HASH = { tourney: '#tourney', report: '#report', hands: '#hands', wiki: '#wiki' }; // (practice has none)
function setView(v) {
  TOUR.view = v; save('view', v);
  TOUR.msg = null; TOUR.ask = null; TOUR.rmsg = null;
  tourneyBody(); // (here too: the practice view is not drawn by tourneyRender, and a report's classes must not stay)
  $('tourney').hidden = v !== 'tourney';
  $('preport').hidden = v !== 'report';
  $('myhands').hidden = v !== 'hands'; // (my hands: web/hands.js)
  $('wiki').hidden = v !== 'wiki'; // (knowledge: web/wiki.js)
  const hash = VIEW_HASH[v] || '';
  if (location.hash !== hash && history.replaceState) history.replaceState(null, '', hash || location.pathname + location.search);
  const entered = v === 'tourney' ? tourneyEnter() : v === 'report' ? practiceEnter() : v === 'hands' ? handsEnter() : v === 'wiki' ? wikiEnter() : render();
  tourneyTabs();
  tourneyLive();
  return entered; // (the challenge and the report: a promise, settled once drawn)
}
/* Four tabs: practice, the challenge, my hands (web/hands.js) and knowledge (web/wiki.js), the last two named in their
   own files. The practice report has none:
   it opens from My results (app.js statsReportLine) or #report, and while it is on show the practice tab stays lit,
   the way back to practice. */
function tourneyTabs() {
  for (const [v, id, key] of [['train', 'tab-train', 'tabTrain'], ['tourney', 'tab-tourney', 'tabTourney'], ['hands', 'tab-hands', 'tabHands'], ['wiki', 'tab-wiki', 'tabWiki']]) {
    const cur = TOUR.view === v || (v === 'train' && TOUR.view === 'report');
    $(id).textContent = t(key);
    $(id).classList.toggle('on', cur);
    if (cur) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current');
  }
}
async function tourneyEnter() {
  tourneyRender();
  await tourneyLib();
  tourneyRender();
}

// The body's classes for the challenge view: in-tourney; t-page, the lobby and the report, pages of text whose footer
// takes their width; t-report-on, a report on the page, which then prints alone (style.css @media print)
function tourneyBody() {
  const on = TOUR.view === 'tourney';
  document.body.classList.toggle('in-tourney', on);
  // the practice report (web/practice.js): its own page; p-report-on, a report on the page, is set there
  document.body.classList.toggle('in-preport', TOUR.view === 'report');
  if (TOUR.view !== 'report') document.body.classList.remove('p-report-on');
  document.body.classList.toggle('in-hands', TOUR.view === 'hands'); // my hands (web/hands.js): a page of its own
  document.body.classList.toggle('in-wiki', TOUR.view === 'wiki'); // knowledge (web/wiki.js): one too
  document.body.classList.toggle('t-page', on && !(TOUR.state === 'play' && TOUR.v));
  document.body.classList.toggle('t-report-on', on && TOUR.state === 'report' && !!TOUR.report && !!TOUR.lib && !TOUR.err);
}
function tourneyRender() {
  tourneyTabs();
  tourneyBody();
  if (TOUR.view !== 'tourney') return;
  const box = $('tourney');
  // keyboard focus in the hand's panel, which is drawn anew: it goes back to the new panel's heading or verdict
  const had = !!$('t-panel') && $('t-panel').contains(document.activeElement);
  if (TOUR.err) { box.innerHTML = `<section class="card-box"><p class="empty-state">${t(TOUR.err)}</p></section>`; return; }
  if (!TOUR.lib) { box.innerHTML = `<section class="card-box"><p class="muted">${t('tLoading')}</p></section>`; return; }
  if (TOUR.state === 'play' && TOUR.v) box.innerHTML = playHtml();
  else if (TOUR.state === 'broke' && TOUR.T) box.innerHTML = brokeHtml();
  else if (TOUR.state === 'report' && TOUR.report) {
    box.innerHTML = reportHtml(TOUR.report.T, TOUR.report.data, TOUR.report.item ? TOUR.report.item.at : null);
    tlMount(box);
  }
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
  const styles = !!lib.style;
  if (TOUR.style !== 'pros' && !(styles && lib.style.tables[TOUR.style])) TOUR.style = 'pros'; // (a table this page does not have)
  const count = PokerEngine.tourneyCount(lib, TOUR.length);
  const played = playedNumbers(TOUR.length);
  if (TOUR.number == null || TOUR.number > count) {
    TOUR.number = 1;
    for (let k = 1; k <= count; k++) if (!played.has(k)) { TOUR.number = k; break; }
  }
  let html = `<section class="card-box t-lobby"><h2>${t('tHead')}</h2><p>${t('tIntro')}</p>`
    + `<p class="note">${t(TOUR.style === 'pros' ? 'tIntro2' : 'tOppIntro')}</p>`;
  if (TOUR.T) {
    const T = TOUR.T;
    html += `<div class="t-resume"><h3>${t('tResumeHead')}</h3>`
      + `<p>${t('tResumeTxt', { k: T.number, len: T.length, i: T.i, stack: stackText(T), sum: sgn(tourneySum(T)), rb: rebuyText(T) })}`
      + `${T.style ? ` ${t('tOppLine', { x: esc(oppName(T)) })}` : ''}</p>`
      + `<div class="actions"><button class="btn primary" data-tact="resume">${t('tResume')}</button>`
      + `<button class="btn" data-tact="abandon">${t(TOUR.armed === 'abandon' ? 'tAbandonAsk' : 'tAbandon')}</button></div></div>`;
  }
  html += '<div class="t-setup">';
  if (styles) { // the opponents: the pros, a stake's table, or a table of one kind
    const { stakes, kinds } = oppTables();
    const opt = (k) => `<option value="${k}"${k === TOUR.style ? ' selected' : ''}>${esc(t('tOppNames')[k] || k)}</option>`;
    const g = t('tOppGroups');
    html += `<label class="t-field"><span class="t-label">${t('tOpp')}</span><select id="t-style">`
      + `<optgroup label="${esc(g.pros)}">${opt('pros')}</optgroup>`
      + (stakes.length ? `<optgroup label="${esc(g.stakes)}">${stakes.map(opt).join('')}</optgroup>` : '')
      + (kinds.length ? `<optgroup label="${esc(g.kinds)}">${kinds.map(opt).join('')}</optgroup>` : '')
      + '</select></label>';
  }
  html += `<div class="t-field"><span class="t-label">${t('tLength')}</span><span class="seg">`;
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
  // (from Pluribus's own results: against the pros only)
  const rate = PokerEngine.bustRate && TOUR.style === 'pros' ? PokerEngine.bustRate(lib, TOUR.length, TOUR.stack) : null;
  if (rate != null) {
    html += `<p class="note">${t(rate > 0 ? 'tBustRate' : 'tBustRateNone', { s: bb(TOUR.stack), len: TOUR.length, p: pct(rate) })}</p>`;
  }
  if (TOUR.armed === 'replace' && TOUR.T) html += `<p class="err">${t('tReplaceAsk', { k: TOUR.T.number })}</p>`;
  if (styles) html += oppTableHtml();
  const hist = tHistory();
  // the history's heading, with its files beside it: export all (when there is something), import
  html += `<div class="t-hhead"><h3>${t('tHistory')}</h3><div class="t-tools">`
    + `${hist.length ? `<button class="ghost" type="button" data-tact="export-all">${t('txExportAll')}</button>` : ''}`
    + `<button class="ghost" type="button" data-tact="import">${t('txImport')}</button>`
    + '<input type="file" id="t-import-file" accept=".json,application/json" hidden></div></div>';
  if (TOUR.msg) html += txMsgHtml(TOUR.msg);
  if (TOUR.ask) html += txMsgHtml(TOUR.ask.msg);
  if (!hist.length) html += `<p class="muted">${t('tHistEmpty')}</p>`;
  else {
    const c = t('tHistCols');
    const rows = hist.map((x, i) => ({
      date: tWhen(x.T, x.at) ? ymd(tWhen(x.T, x.at)) : '–', n: x.busted ? `${x.played}/${x.length}` : `${x.length}`, number: x.number,
      tags: (x.busted ? ` <span class="tag">${t('tDQ')}</span>` : '') + (x.rebuys ? ` <span class="tag">${t('tRebuyTag', { n: x.rebuys + 1 })}</span>` : '')
        + (x.T && x.T.style ? ` <span class="tag">${esc(oppName(x.T))}</span>` : ''),
      chips: sgn(x.chips), cls: x.chips >= 0 ? 'win' : 'lose', dup: x.dup == null ? '–' : sgn(x.dup),
      go: `<button class="ghost" type="button" data-tact="report" data-i="${i}">${t('tView')}</button>`,
    }));
    // a table; on a phone, where the table would not fit, a list instead, each with its 看报告 in sight (style.css).
    // (The table still sits in a box that scrolls sideways, so a narrow window does not zoom the page out to fit it.)
    html += `<div class="t-scroll t-hwide"><table class="stats t-hist"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>`
      + rows.map((r) => `<tr><td>${r.date}</td><td>${r.n}${r.tags}</td><td>${r.number}</td>`
        + `<td class="num ${r.cls}">${r.chips}</td><td class="num">${r.dup}</td><td>${r.go}</td></tr>`).join('')
      + '</tbody></table></div>'
      + `<ul class="t-hlist">${rows.map((r) => `<li><div><p>${r.date} · ${t('tHistLine', { k: r.number, n: r.n })}${r.tags}</p>`
        + `<p class="muted">${c[3]} <span class="${r.cls}">${r.chips}</span> · ${c[4]} ${r.dup}</p></div>${r.go}</li>`).join('')}</ul>`;
  }
  return `${html}</section>`;
}

// The engine's view as a hand record, so app.js's renderHand can draw it (other hands stay hidden until the end).
function viewRecord(v, heroStack = null) {
  const done = !!v.done;
  return {
    // (at a style table each seat is named by its kind of player)
    id: '', p: v.names.map((x, s) => (s === v.hero ? t('tYouName') : v.styles && v.styles[s] ? t('tKindNames')[v.styles[s]] || v.styles[s] : x)),
    b: v.board, hero: v.hero, a: v.log, q: [],
    h: done ? v.holes : v.holes.map((c, s) => (s === v.hero ? c : '????')),
    s: v.names.map((_, s) => (s === v.hero && heroStack != null ? heroStack : 100)), // your chips carry over
    bl: v.names.map((_, s) => (s === 0 ? 0.5 : s === 1 ? 1 : 0)),
    sd: (v.result && v.result.showdown) || [],
    // netAll is null when you folded off the record in a replay (the live hand plays on: engine playOut): only your own result is known
    net: (v.result && v.result.netAll) || v.names.map((_, s) => (s === v.hero && v.result ? v.result.net : null)),
  };
}

function playHtml() {
  const T = TOUR.T;
  const v = TOUR.v;
  const i = T.i + 1;
  const sum = tourneySum(T);
  const stack = tourneyStack(T); // your chips when this hand started (T.stack changes when it is finished)
  let html = `<section class="card-box t-bar"><span>${t('tBar', { k: T.number, i, n: T.length, stack: stackText(T), sum: sgn(sum), rb: rebuyText(T) })}`
    + `${T.style ? ` · ${esc(oppName(T))}` : ''}</span>`
    + `<button class="ghost" data-tact="lobby">${t('tLobby')}</button></section>`;
  const meta = t('tHandMeta', { i, n: T.length, stack: stack == null ? bb(100) : bb(stack) });
  const rec = viewRecord(v, stack);
  // the table and the action line show the same moment, as in practice (app.js render)
  const upto = v.done ? null : v.log.length;
  // (the first action off the record by another player: your own move there is yours, not the model's)
  // (at a style table every move of the others is the model's: no mark)
  const simAt = v.done && v.offAt != null && !v.styles ? v.log.findIndex((a, j) => j >= v.offAt && a[0] !== v.hero) : -1;
  const sim = simAt >= 0 ? { [simAt]: ` <span class="tag">${t('tSimFrom')}</span>` } : {};
  const opts = v.done ? { meta, notes: sim } : { pending: !!v.legal, street: v.street, meta };
  // this hand takes your last chip: the challenge ends with it
  const bust = v.done && stack != null && v.result && stack + (v.result.net || 0) <= 0.005;
  html += `<div class="play"><section id="t-hand" class="card-box table-box">${renderTable(rec, upto, opts)}</section>`
    + `<div class="side"><section id="t-panel" class="card-box panel">${v.done ? resultHtml(v, i === T.length, bust ? i : null) : v.legal ? actionsHtml(v) : ''}</section>`
    + `<section class="card-box log">${renderHand(rec, upto, opts)}</section></div></div>`;
  return html;
}

function actionsHtml(v) {
  const pos = positions(v.names.length)[v.hero];
  return `<h2 tabindex="-1">${t('tTurn', { pos })} ${cardsHtml(v.holes[v.hero])}</h2>${moveHtml(v.legal)}<p class="note">${t('tKeys')}</p>`;
}
/* What a move at the table needs: the facts, fold, check or call, the sizes and a box for any other size, for the engine's
   legal moves L. A hand typed in (web/entry.js) has the same buttons, in the stakes' own unit: on, the data attribute
   their clicks are told by; form, the box's id; amount, an amount as the buttons write it; least, the smallest bet;
   step, what the sizes on offer are rounded to; hint, the box's placeholder; err and val, why the size last typed cannot
   be played, and that size; odds, false for no pot odds (a hand being typed in may still be going on: no help with it). */
function moveHtml(L, { on = 'tact', form = 't-custom', amount = bb, least = 1, step = 0.01, hint = t('custom'), err = TOUR.actErr, val = TOUR.customVal, odds = true } = {}) {
  let html = `<div class="facts"><span>${t('pot')} <b>${amount(L.pot)}</b></span><span>${t('toCall')} <b>${amount(L.toCall)}</b></span>`
    + `<span>${t('stack')} <b>${amount(L.stack)}</b></span></div>`;
  if (odds && L.toCall > 0) html += `<p class="hint">${t('potOdds', { p: Math.round((100 * L.call) / (L.pot + L.call)) })}</p>`;
  // deeper than everyone left (your chips carried over; theirs are the record's): what an all-in really risks
  const deep = L.kind && L.cover != null && L.maxTo > L.cover + 0.005;
  if (deep) html += `<p class="hint">${t('tCover', { c: amount(L.cover), x: amount(r2(L.maxTo - L.cover)) })}</p>`;
  html += '<div class="actions">';
  if (!L.canCheck) html += `<button class="btn fold" data-${on}="fold">${t('bFold')}${kbd('F')}</button>`;
  if (L.canCheck) html += `<button class="btn passive" data-${on}="check">${t('bCheck')}${kbd('X')}</button>`;
  else html += `<button class="btn passive${L.call >= L.stack ? ' allin' : ''}" data-${on}="call">${t(L.call >= L.stack ? 'bCallAllin' : 'bCall', { x: amount(L.call) })}${kbd('C')}</button>`;
  html += '</div>';
  if (L.kind && L.maxTo > 0) {
    const ps = presets([0, L.pot, L.toCall, L.stack, L.streetBet], least);
    const seen = new Set();
    const list = ps.list.slice(0, -1).map((p) => ({ label: p.label, to: r2(Math.round(p.to / step) * step) })) // (its last is all in: below)
      .filter((p) => p.to >= L.minTo - 1e-9 && p.to < L.maxTo - 1e-9 && !seen.has(p.to) && seen.add(p.to));
    if (L.minTo < L.maxTo && !list.some((p) => Math.abs(p.to - L.minTo) < 1e-9)) list.unshift({ label: t('tMin'), to: L.minTo });
    list.push({ label: t('allin'), to: L.maxTo, note: deep ? t('tAllinCover', { c: amount(L.cover) }) : '' });
    html += `<div class="sizes-label">${t(L.kind === 'bet' ? 'betSizes' : 'raiseSizes')}</div><div class="sizes">`;
    list.forEach((p, k) => {
      html += `<button class="size" data-${on}="${L.kind}" data-to="${p.to}" title="${k + 1}"><span>${esc(p.label)}</span>`
        + `<small>${amount(p.to)}${p.note ? ` · ${esc(p.note)}` : ''}</small>${k < 9 ? kbd(k + 1) : ''}</button>`;
    });
    // any size to the cent; the engine checks it and says why it cannot be played (novalidate: not the browser)
    html += `</div><form class="custom" id="${form}" novalidate><input id="${form}-bb" type="number" inputmode="decimal" step="any" min="${L.minTo}" max="${L.maxTo}" placeholder="${hint}"`
      + `${err && val ? ` value="${esc(val)}"` : ''}><button class="btn" type="submit">${t('go')}</button></form>`;
  }
  if (err) html += `<p class="err">${esc(t(...err))}</p>`;
  return html;
}
// F, C or X and 1-9 press the buttons of a move (moveHtml) in the panel
function moveKey(e, panel, on = 'tact') {
  const k = e.key.toLowerCase();
  const b = k === 'f' ? panel.querySelector(`[data-${on}="fold"]`)
    : k === 'c' || k === 'x' ? panel.querySelector(`[data-${on}="call"], [data-${on}="check"]`)
      : /^[1-9]$/.test(k) ? panel.querySelectorAll('.size')[Number(k) - 1] : null;
  if (b) { e.preventDefault(); b.click(); }
}

/* After a hand that left the record: the hand as it was really played (the record has every seat's actions to the end,
   after a Pluribus fold too, and every result), folded away under the result. */
function origHtml(v) {
  // (at a style table the record's players are not the ones you played: their hand is not this one)
  const rec = v.offAt != null && !v.styles && TOUR.lib ? TOUR.lib.byId.get(v.id) : null;
  if (!rec) return '';
  return `<details class="t-orig"><summary>${t('tOrigHead')}</summary><p class="note">${t('tOrigNote', { x: sgn(rec.net[rec.hero]) })}</p>`
    + `<div class="log">${renderHand(rec, null, { head: false })}</div></details>`;
}
function resultHtml(v, last, bustAt = null) {
  const r = v.result || {};
  const net = r.net || 0;
  let html = `<div class="verdict ${net > 0 ? 'ok' : net < 0 ? 'bad' : 'mix'}" tabindex="-1">${t('tResult', { x: sgn(net) })}`
    + `${r.reason && t('tReason')[r.reason] ? ` · ${t('tReason')[r.reason]}` : ''}</div>`;
  if (r.netEV != null && Math.abs(r.netEV - net) >= 0.01) html += `<p class="cmp">${t('tResultEV', { x: sgn(r.netEV) })}</p>`;
  if (r.returned > 0) html += `<p class="note">${t('tReturned', { x: bb(r.returned) })}</p>`;
  // your fold off the record: the others played on (engine playOut) to show how the hand ended
  if (v.foldAt != null && v.offAt != null && v.offAt <= v.foldAt && v.log.length > v.foldAt + 1) html += `<p class="note">${t('tPlayedOut')}</p>`;
  html += origHtml(v);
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
// Pluribus's recorded action, after its name (English: "Pluribus raised to 6bb")
function pluActName(x) {
  if (!x) return '–';
  const [k, to] = x;
  return { fold: t('pF'), check: t('pX'), call: t('pC'), bet: t('pB', { x: bb(to) }), raise: t('pR', { x: bb(to) }) }[k] || k;
}
const fmtZ = (z) => (z == null ? '–' : (Math.round(10 * z) / 10).toFixed(1).replace('-', '−'));
const signedPct = (x) => (x == null ? '–' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.round(100 * Math.abs(x))}%`);
/* one cell of raise / call / fold: a small bar and the three numbers; when |z| >= 2 on some action, red, bold and
   marked "!" (the mark and the weight for colour-blind readers and grey paper; screen readers hear 差得多) */
function mixCell(m, n, z) {
  if (!m) return '–';
  const tot = (m.r || 0) + (m.c || 0) + (m.f || 0) || 1;
  const w = (x) => (100 * (x || 0)) / tot;
  const far = z && Math.max(Math.abs(z.r || 0), Math.abs(z.c || 0), Math.abs(z.f || 0)) >= 2;
  return `<div class="mixbar sm">${m.r ? `<span class="bg-raise" style="width:${w(m.r)}%"></span>` : ''}`
    + `${m.c ? `<span class="bg-call" style="width:${w(m.c)}%"></span>` : ''}${m.f ? `<span class="bg-fold" style="width:${w(m.f)}%"></span>` : ''}</div>`
    + `<span class="small${far ? ' lose far' : ''}">${far ? `<b class="far-mark" aria-hidden="true">!</b><span class="sr-only">${esc(t('farSr'))}</span>` : ''}`
    + `${Math.round(w(m.r))} / ${Math.round(w(m.c))} / ${Math.round(w(m.f))}${n != null ? ` (${n})` : ''}</span>`;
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

// One decision in the hand review, in a hand you started with `stack` bb
function decisionHtml(d, stack = null) {
  const g = gradeDecision(d, stack);
  let line = `${gradeBadge(g.grade, g.basis, true)} <b>${t(`street${d.street}`)}</b> · ${t('rYou')} ${esc(actName(d.you))}`;
  if (d.onRecord && d.pluribus) line += ` · Pluribus ${esc(pluActName(d.pluribus))}`;
  if (d.gto && d.gto.a) {
    line += ` · ${t('rGto')} ${esc(d.gto.a.map((x, k) => `${gtoShort(x)} ${pc(d.gto.f[k])}%`).join(lang === 'zh' ? '，' : ', '))}`;
  }
  line += ` · <span class="tl-why">${esc(gradeReason(d, g))}</span>`;
  if (d.onRecord && d.followed === false) line += ` <span class="tag">${t('rLeft')}</span>`;
  // the second layer, beside GTO's (app.js renderLayers): against the range the pros' statistics give the opponent
  const P = d.prac;
  const v = P && PokerEngine.practicalVerdict ? PokerEngine.practicalVerdict(P, d.you[0]) : null;
  if (v) {
    line += `<div class="small tl-why">${esc(t('rPrac', { eq: pct(P.eq), need: pct(P.need), ev: sgn(P.ev), v: t('rPracV')[v] }))}`
      + `${P.actual && P.actual.win != null ? t('rPracRiver', { cards: cardsHtml(P.actual.hole), r: t('rPracR')[P.actual.win] }) : ''}</div>`;
  }
  return `<li>${line}</li>`;
}

/* A finished hand as you saw it at the table: the engine's view at its end, replayed from the challenge's seed and your
   saved actions against the model it was played against (engine playHand, on a one-hand copy of the challenge; with
   playOut, as live, so after your fold the others play on). Null if it cannot be replayed. Kept per saved hand. */
const RV_CACHE = new WeakMap();
function reviewView(T, e) {
  if (!e || !e.id || !Array.isArray(e.acts) || !TOUR.lib || !TOUR.lib.byId.has(e.id)) return null;
  if (RV_CACHE.has(e)) return RV_CACHE.get(e);
  let v = null;
  try {
    const one = { seed: T.seed, ids: [e.id], i: 0, busted: false, broke: false, stack: e.stack ?? null, style: T.style, sv: T.sv,
      cur: { id: e.id, acts: e.acts.map((a) => a.slice()), mv: e.mv ?? 1 } }; // (no mv: version 1, as the engine's report reads it)
    const run = PokerEngine.playHand(TOUR.lib, one);
    v = run && run.done ? run.view() : null;
  } catch { v = null; }
  RV_CACHE.set(e, v);
  return v;
}
/* Under a hand in the review: your seat, the board as far as it went, and the opponents who played (any action but a
   fold) with their cards and how their hand ended. Everything is over by the report, so it gives nothing away. */
function reviewSeenHtml(v) {
  const pos = positions(v.names.length);
  const r = v.result || {};
  const sd = new Map((r.showdown || []).map((x) => [x[0], x[3]])); // seat -> 1 if it won at showdown
  const parts = [t('rSeat', { pos: pos[v.hero] })];
  if (v.board) parts.push(t('rBoard', { cards: cardsHtml(v.board) }));
  const opps = v.names.map((_, s) => s).filter((s) => s !== v.hero && v.log.some((a) => a[0] === s && a[2] !== 'f'));
  const list = opps.map((s) => {
    const f = v.log.find((a) => a[0] === s && a[2] === 'f');
    const fate = f ? t('rFoldAt')[f[1]] : sd.has(s) ? t(sd.get(s) ? 'rShowWon' : 'rShowLost') : t('rTook');
    const who = v.styles && v.styles[s] ? t('tKindNames')[v.styles[s]] || v.styles[s] : v.names[s];
    return `<span class="pr-opp" title="${esc(who)}">${pos[s]} ${cardsHtml(v.holes[s])}<span class="muted">${esc(t('rFate', { x: fate }))}</span></span>`;
  });
  parts.push(list.length ? t('rOpp', { list: list.join(lang === 'zh' ? '，' : ', ') }) : t('rOppNone'));
  return parts.join(' · ');
}
/* 整手牌: every seat's hole cards, then the action line with the showdown and the result, as the table showed it when
   the hand was over (the first move the model made for the others marked), and how the hand was really played if it
   left the record. Closed on screen; not printed (style.css .pr-hand). */
function reviewWholeHtml(v, stack, i) {
  const rec = viewRecord(v, stack);
  const pos = positions(v.names.length);
  const holes = rec.p.map((nm, s) => `<li class="${s === v.hero ? 'hero' : ''}" title="${esc(nm)}"><span class="pos">${pos[s]}</span>`
    + `${cardsHtml(v.holes[s])}</li>`).join('');
  const simAt = v.offAt != null && !v.styles ? v.log.findIndex((a, j) => j >= v.offAt && a[0] !== v.hero) : -1;
  const notes = simAt >= 0 ? { [simAt]: ` <span class="tag">${t('tSimFrom')}</span>` } : {};
  return `<details class="pr-hand"><summary>${t('rWhole')}<span class="sr-only">${esc(t('rWholeSr', { i }))}</span></summary>`
    + `<div class="pr-hand-body"><section class="street"><header><span class="sname">${t('rHoles')}</span></header>`
    + `<ol class="acts">${holes}</ol></section>${renderHand(rec, null, { head: false, notes })}${origHtml(v)}</div></details>`;
}

/* ---------- the report: a grade for every decision and every hand ---------- */
/* Five grades, best to worst, each with a basis: 'ev' when GTO covers the decision (heads-up postflop, still on
   the record), else 'freq': how often Pluribus and the pros make that choice, which is less certain and never a
   blunder. The EV thresholds are shares of the pot. Over the 14,933 solver options in the data the median option
   gives up 0.6% of the pot, the 75th percentile 3.1% and the 90th 9.9%; 95% of Pluribus's own choices give up
   under 1.6%, 99% under 5.9%. GTO's answer counts only where it answers your decision: not for a bet or raise
   far from every size the solver tried (the engine matches it to the nearest one), and not in a hand you started
   much shorter than the record's 100bb (the solves assume 100bb); those are graded by frequency too. */
const GRADES = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
const GRADE_MARK = { best: MARK.ok, good: MARK.ok, inaccuracy: MARK.mix, mistake: MARK.bad, blunder: MARK.bad };
const REC_STACK = 100; // bb: every stack in the record, the depth GTO's solves assume
const actGroup = (kind) => (kind === 'fold' ? 'f' : kind === 'check' || kind === 'call' ? 'c' : 'r');
// By GTO: `loss` (bb) given up in a pot of `pot`; f = how often GTO itself plays the same action there
function evGrade(loss, f, pot) {
  const x = (100 * loss) / pot;
  if (x < 0.5) return 'best';
  if (x < 2 || Math.round(100 * f) >= 10) return 'good'; // the practice mode's "not wrong" (app.js gtoAnswer)
  return x < 8 ? 'inaccuracy' : x < 25 ? 'mistake' : 'blunder';
}
// Why GTO's answer does not fit your decision, or null if it does: 'stack' when you started the hand with under
// 80% of the record's stack, 'size' when your bet or raise is over 35% away from the solver size it was matched to
function gtoGap(d, stack) {
  if (stack != null && stack < 0.8 * REC_STACK) return 'stack';
  const near = d.gto && d.gto.you >= 0 ? d.gto.a[d.gto.you] : null;
  const sized = d.you && (d.you[0] === 'bet' || d.you[0] === 'raise');
  return sized && near && near[1] > 0 && Math.abs(d.you[1] - near[1]) > 0.35 * near[1] ? 'size' : null;
}
// One decision of PokerEngine.report, in a hand you started with `stack` bb (null: not known): { grade, basis, and
// the numbers behind it: x (% of the pot) and f (GTO's frequency); p and n (Pluribus's chart), q (the pros model);
// same (what Pluribus did in this hand); gap (why GTO's answer was not used) }
function gradeDecision(d, stack = null) {
  const gap = d.evLoss != null && d.pot > 0 ? gtoGap(d, stack) : null;
  if (d.evLoss != null && d.pot > 0 && !gap) {
    const f = d.gto && d.gto.you >= 0 ? d.gto.f[d.gto.you] || 0 : 0;
    return { grade: evGrade(d.evLoss, f, d.pot), basis: 'ev', x: (100 * d.evLoss) / d.pot, f };
  }
  const k = actGroup(d.you && d.you[0]);
  const q = (d.pros && d.pros[k]) || 0; // the pros model's share of your action group (fold / check-call / bet-raise)
  const byPros = q >= 0.25 ? 'good' : q >= 0.08 ? 'inaccuracy' : 'mistake';
  const same = !!(d.pluribus && actGroup(d.pluribus[0]) === k); // Pluribus's recorded action (only while on the record)
  const base = { basis: 'freq', q, same, gap, stack: gap === 'stack' ? stack : null };
  if (d.street === 0) { // preflop: Pluribus's chart for this hand, if it saw the hand at least 5 times
    const p = d.plu && d.plu.n >= 5 ? d.plu[k] || 0 : null;
    if (p == null) return { ...base, grade: byPros };
    return { ...base, grade: p >= 0.5 ? 'best' : p >= 0.1 ? 'good' : q >= 0.25 ? 'inaccuracy' : 'mistake', p, n: d.plu.n };
  }
  return { ...base, grade: same ? 'good' : byPros };
}
// Pluribus's own choice on a decision GTO covers, by the same rule (null if there is none)
function pluribusGrade(d) {
  const g = d.gto;
  if (!g || g.bot == null || g.bot < 0 || g.l[g.bot] == null || !(d.pot > 0)) return null;
  return evGrade(g.l[g.bot], g.f[g.bot] || 0, d.pot);
}
// A hand you started with `stack` bb: its worst decision's grade (on a tie, one graded by GTO, then the costlier),
// and that decision is its key moment. 'none': no decision of yours; 'na': a report without the decisions.
function gradeHand(h, stack = null) {
  if (!Array.isArray(h.decisions)) return { grade: 'na', basis: null, d: null, g: null };
  let key = null;
  for (const d of h.decisions) {
    const g = gradeDecision(d, stack);
    const r = GRADES.indexOf(g.grade);
    const kr = key ? GRADES.indexOf(key.g.grade) : -1;
    if (r > kr || (r === kr && g.basis === 'ev' && (key.g.basis !== 'ev' || d.evLoss > key.d.evLoss))) key = { d, g };
  }
  return key ? { grade: key.g.grade, basis: key.g.basis, d: key.d, g: key.g } : { grade: 'none', basis: null, d: null, g: null };
}

const share = (x) => (x > 0 && x < 0.005 ? '<1%' : pct(x)); // a frequency (0-1)
// a share of the pot, already in %: cut rather than rounded, so it never reads as the other side of a grade's line
const potShare = (x) => (x > 0 && x < 0.1 ? '<0.1%' : `${x < 10 ? (Math.floor(10 * x) / 10).toFixed(1) : Math.floor(x)}%`);
// How often Pluribus's chart has your choice for this hand: a count when it saw the hand fewer than 20 times, else a
// share; `only` for a rare one ("only 1 of 7 times")
function pluFreq(g, only) {
  const k = Math.round(g.p * g.n);
  if (k === 0) return t('gwN0', { n: g.n });
  if (g.n < 20) return t(only ? 'gwNOnly' : k === g.n ? 'gwNAll' : 'gwN', { n: g.n, k });
  return t(only ? 'gwFOnly' : 'gwF', { p: share(g.p) });
}
const pluBare = (g) => (g.n < 20 ? t('gwNBare', { n: g.n, k: Math.round(g.p * g.n) }) : share(g.p));
// The reason for a grade, in a few words
function gradeReason(d, g) {
  if (g.basis === 'ev') {
    if (g.grade === 'best' && d.evLoss < 0.005) return t('gwBest');
    if (g.grade === 'good' && g.x >= 2) return t('gwMix', { f: share(g.f), x: bb(d.evLoss) });
    return t('gwLoss', { x: bb(d.evLoss), p: potShare(g.x) });
  }
  const q = share(g.q);
  const fine = g.grade === 'best' || g.grade === 'good';
  let s;
  if (g.p != null) { // preflop, by Pluribus's chart for this hand (and the pros where it rarely plays this way)
    if (fine) s = t('gwPlu', { f: pluFreq(g, false) });
    else if (g.same) s = t('gwPluSame', { f: pluFreq(g, true), q });
    else if (g.grade === 'inaccuracy') s = t('gwPluFew', { f: pluFreq(g, true), q });
    else s = g.q >= 0.08 ? t('gwPluRare', { p: pluBare(g), q }) : t('gwRare', { who: t('gwWho', { p: pluBare(g), q }) });
  } else if (g.same && d.street > 0) { // postflop: Pluribus's choice in this hand, maybe at another size
    const sized = d.you[0] === 'bet' || d.you[0] === 'raise';
    s = sized && d.followed === false ? t('gwSameSize', { v: t('gwVerb')[d.you[0]], a: pluActName(d.pluribus) }) : t('gwSame');
  } else if (g.same && !fine) s = t('gwProsSame', { q });
  else if (fine) s = t('gwPros', { q });
  else s = g.grade === 'inaccuracy' ? t('gwProsFew', { q }) : t('gwRare', { who: t('gwWhoPros', { q }) });
  const sep = lang === 'zh' ? '；' : '; ';
  if (g.gap === 'size') s += sep + t('gwNoSize', { a: gtoShort(d.gto.a[d.gto.you]) });
  if (g.gap === 'stack') s += sep + t('gwNoStack', { s: bb(g.stack) });
  return s;
}
// A hand's key moment in one line: the street, your action, the reference (GTO's own choice, or Pluribus's), the reason
function keyMoment(d, g) {
  const parts = [`${t(`street${d.street}`)}${lang === 'zh' ? '：' : ': '}${t('rYou')} ${actName(d.you)}`];
  if (g.basis === 'ev' && d.gto && d.gto.a) {
    const top = d.gto.f.indexOf(Math.max(...d.gto.f));
    if (top >= 0 && top !== d.gto.you) parts.push(`${t('rGto')} ${gtoShort(d.gto.a[top])} ${pc(d.gto.f[top])}%`);
  } else if (d.onRecord && d.pluribus) parts.push(`Pluribus ${pluActName(d.pluribus)}`);
  parts.push(gradeReason(d, g));
  return parts.join(' · ');
}
// A grade: its marker (filled: by GTO; hollow: by frequency), the trainer's mark and the word
function gradeBadge(grade, basis, tag = false) {
  const freq = basis === 'freq';
  return `<span class="tl-g g-${grade}${freq ? ' f' : ''}"><i class="tl-sw"></i>${GRADE_MARK[grade] ? `${GRADE_MARK[grade]} ` : ''}`
    + `${esc(t('gNames')[grade])}${freq && tag ? ` <span class="tl-freq">${t('gByFreq')}</span>` : ''}</span>`;
}

/* ---------- the report: the chips timeline ---------- */
// Everything the timeline, its summary and the hand review show, from the report and the challenge (no DOM).
// (against a style table the third line is the pros model in your seat, h.base, and its texts the *B ones: tlTxt)
const tlTxt = (k, D = TL.data) => (D && D.base ? `${k}B` : k);
function tlData(T, R) {
  const hs = handsOf(T);
  const styled = !!(R.table || T.style);
  const rebuys = R.rebuys || T.rebuys || [];
  const dq = R.busted ? R.bustedAt : null;
  const start = (k) => (hs[k] && hs[k].stack != null ? hs[k].stack : null); // your chips when hand k started (null in old saves)
  let you = 0;
  let ev = 0;
  let plu = 0;
  const pts = R.review.map((h, k) => {
    const net = h.net || 0;
    you += net; ev += h.netEV ?? net; plu += (styled ? h.base : h.pluribusNet) ?? 0;
    const i = h.i ?? k;
    const s0 = start(k);
    return { k, i, h, net, you, ev, plu, start: s0, stack: s0 == null ? null : Math.max(0, r2(s0 + net)),
      luck: h.netEV == null ? 0 : net - h.netEV, dup: h.netEV == null || h.pluribusEV == null ? null : h.netEV - h.pluribusEV,
      rebuy: rebuys.includes(i + 1), dq: dq === i + 1, ...gradeHand(h, s0) };
  });
  const counts = Object.fromEntries([...GRADES, 'none', 'na'].map((g) => [g, 0]));
  const byFreq = Object.fromEntries(GRADES.map((g) => [g, 0])); // of those, how many graded by frequency
  pts.forEach((p) => { counts[p.grade] += 1; if (p.basis === 'freq') byFreq[p.grade] += 1; });
  // you and Pluribus on the same decisions: those where GTO's answer fits yours and has Pluribus's own choice
  const ds = R.review.flatMap((h, k) => (h.decisions || []).map((d) => ({ d, g: gradeDecision(d, start(k)), pg: pluribusGrade(d) })));
  const solved = ds.filter((x) => x.g.basis === 'ev' && x.pg);
  const tally = (f) => { const c = Object.fromEntries(GRADES.map((g) => [g, 0])); solved.forEach((x) => { c[f(x)] += 1; }); return c; };
  const vs = { n: solved.length, skipped: ds.filter((x) => x.g.gap && x.pg).length, you: tally((x) => x.g.grade), plu: tally((x) => x.pg) };
  const acc = (c) => (solved.length ? (c.best + c.good) / solved.length : null);
  vs.accYou = acc(vs.you);
  vs.accPlu = acc(vs.plu);
  const pre = ds.filter((x) => x.d.street === 0);
  return { pts, rebuys, dq, stack0: R.stack0 ?? T.stack0 ?? null, counts, byFreq, vs, same: pts.every((p) => Math.abs(p.you - p.plu) < 0.005),
    base: styled,
    graded: R.review.some((h) => Array.isArray(h.decisions)), // false: a report without the decisions (no PokerEngine.report)
    noPlu: pre.length > 0 && !pre.some((x) => 'plu' in x.d) }; // an engine without Pluribus's preflop charts in the report
}
// One or two plain sentences from the numbers: high, low (against the start, 0) and end; the costliest hand; rebuys
// or DQ; all-in luck
function tlFacts(D) {
  const P = D.pts;
  const last = P[P.length - 1];
  let [hi, lo, worst] = [P[0], P[0], P[0]];
  for (const p of P) {
    if (p.you > hi.you) hi = p;
    if (p.you < lo.you) lo = p;
    if (p.net < worst.net) worst = p;
  }
  const range = P.length === 1 ? t(tlTxt('tlRange1', D), { end: sgn(last.you), plu: sgn(last.plu) })
    : t(tlTxt('tlRange', D), { hi: hi.you > 0 ? t('tlHi', { x: sgn(hi.you), i: hi.i + 1 }) : t('tlHiNone'),
      lo: lo.you < 0 ? t('tlLo', { x: sgn(lo.you), i: lo.i + 1 }) : t('tlLoNone'), end: sgn(last.you), plu: sgn(last.plu) });
  const out = [range + (D.same ? `${lang === 'zh' ? '' : ' '}${t(tlTxt('tlSame', D))}` : '')];
  const parts = [];
  if (worst.net < 0) parts.push(t('tlWorst', { i: worst.i + 1, x: sgn(worst.net) }));
  if (D.rebuys.length) parts.push(t('tlRebuyList', { list: D.rebuys.join(lang === 'zh' ? '、' : ', ') }));
  if (D.dq) parts.push(t('tlStopped', { i: D.dq }));
  const luck = last.you - last.ev;
  if (Math.abs(luck) >= 0.5) parts.push(t(luck < 0 ? 'tlLuckDown' : 'tlLuckUp', { x: bb(Math.abs(luck)) }));
  if (parts.length) {
    const s = parts.join(lang === 'zh' ? '；' : '; ');
    out.push(`${s.charAt(0).toUpperCase()}${s.slice(1)}${lang === 'zh' ? '。' : '.'}`);
  }
  return out;
}
// The running totals under a hand in the review (the chart's numbers, readable without it)
function tlRunText(p) {
  const parts = [t(tlTxt('tlRun'), { you: sgn(p.you), ev: sgn(p.ev), plu: sgn(p.plu) })];
  if (p.stack != null) parts.push(t('tlTipStack', { x: bb(p.stack) }));
  if (Math.abs(p.luck) >= 0.005) parts.push(t('tlTipLuck', { x: sgn(p.luck) }));
  if (p.dup != null) parts.push(t('tlTipDup', { x: sgn(p.dup) }));
  return parts.join(' · ');
}
function tlVsHtml(V) {
  const skip = V.skipped ? `<p class="note">${t('tlVsSkip', { n: V.skipped })}</p>` : '';
  if (!V.n) return `<div class="tl-vs"><p class="note">${t(tlTxt('tlVsNone'))}</p>${skip}</div>`;
  const rows = GRADES.map((g) => `<tr><td>${gradeBadge(g, 'ev')}</td><td class="num">${V.you[g]}</td><td class="num">${V.plu[g]}</td></tr>`).join('');
  return `<div class="tl-vs"><p class="tl-vs-h">${t('tlVsHead', { n: V.n })}</p><table class="stats tl-vst"><thead><tr>`
    + `${t('tlVsCols').map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows}<tr class="tl-acc"><td>${t('tlAcc')}</td>`
    + `<td class="num">${pct(V.accYou)}</td><td class="num">${pct(V.accPlu)}</td></tr></tbody></table>${skip}</div>`;
}
/* The timeline's section of the report; the chart itself is drawn by tlMount once the section is on the page.
   Under the chart: the strip's legend with the hands in each grade, the sentences from the numbers and the share of
   decisions graded best or good for you and Pluribus; the rules and the grade-by-grade comparison fold away. */
function tlHtml(D) {
  const key = (cls, label) => `<span class="tl-key"><i class="tl-lk ${cls}"></i>${esc(label)}</span>`;
  let html = `<section class="tl" aria-labelledby="tl-head"><h3 id="tl-head">${t('tlHead')}</h3>`
    + `<p class="note tl-cap">${t('tlCaption')}${D.graded ? `${lang === 'zh' ? '' : ' '}${t('tlCaption2')}` : ''}</p>`
    + `<div class="tl-legend">${key('tl-you', t('tlYou'))}${key('tl-ev', t('tlEV'))}${key('tl-plu', t(tlTxt('tlPlu', D)))}`
    + '<span class="tl-key tl-dotkey" hidden></span></div>' // tlDraw fills it with the kinds of dots it draws
    + `<div class="tl-chart" tabindex="0" role="slider" aria-label="${esc(t('tlAria'))}" aria-valuemin="1"`
    + ` aria-valuemax="${D.pts.length}" aria-valuenow="1"></div>`;
  const facts = `<div class="tl-facts">${tlFacts(D).map((s) => `<p class="cmp">${esc(s)}</p>`).join('')}</div>`;
  if (!D.graded) return `${html}<p class="note">${t('tlNoData')}</p>${facts}</section>`;
  // the strip's legend, with the number of hands in each grade (and of those, how many graded by frequency)
  const count = (g) => `<span><i class="tl-sw g-${g}"></i>${esc(t('gNames')[g])} <b>${D.counts[g]}</b>`
    + `${D.byFreq[g] ? `<span class="tl-cf">${t('tlCountF', { sw: `<i class="tl-sw g-${g} f"></i>`, n: D.byFreq[g] })}</span>` : ''}</span>`;
  html += `<div class="tl-counts"><span>${t('tlCounts')}</span>${[...GRADES, 'none'].map(count).join('')}`
    + `${D.counts.na ? `<span><i class="tl-sw g-na"></i>${esc(t('gNames').na)} <b>${D.counts.na}</b></span>` : ''}</div>`;
  if (D.noPlu) html += `<p class="note">${t('tlNoPlu')}</p>`;
  html += facts;
  if (D.vs.n) html += `<p class="cmp">${t('tlAccLine', { n: D.vs.n, a: pct(D.vs.accYou), b: pct(D.vs.accPlu) })}</p>`;
  return `${html}<details class="tl-more"><summary>${t('tlMore')}</summary><div class="tl-sum"><p class="note">${t('tlNote')}</p>`
    + `${tlVsHtml(D.vs)}</div></details></section>`;
}

/* The chart: inline SVG at the box's own width, drawn again when the box changes width, so its text stays at
   its real size on a phone. One y axis, the result so far in bb; one band per hand along x; the grade strip
   under the plot. A crosshair snaps to the nearest hand on hover, touch and the arrow keys. */
const TL = { data: null, geo: null, ro: null, w: 0, at: null, shown: false, via: 'mouse', gesture: null, docBound: false, print: false };
let tlCanvas = null;
function tlTextWidth(s, font) {
  tlCanvas = tlCanvas || document.createElement('canvas');
  const c = tlCanvas.getContext('2d');
  c.font = font;
  return c.measureText(s).width;
}
// Round ticks for the y axis: about n steps of 1, 2, 2.5 or 5 times a power of ten, with 0 always among them
function tlTicks(lo, hi, n) {
  if (hi - lo < 2) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw - 1e-9);
  const out = [];
  for (let k = Math.floor(lo / step); k <= Math.ceil(hi / step); k++) out.push(Math.round(k * step * 100) / 100);
  return out;
}

// (width: draw at this width instead of the box's, for the printed page)
function tlDraw(el, width = null) {
  const D = TL.data;
  const W = Math.floor(width ?? el.clientWidth);
  if (!D || !W) return;
  TL.w = W;
  const P = D.pts;
  const N = P.length;
  const font = `11px ${getComputedStyle(el).fontFamily}`;
  const tw = (s, bold = false) => tlTextWidth(s, bold ? `600 ${font}` : font);
  const f1 = (v) => Math.round(v * 10) / 10;
  const crisp = (v) => Math.round(v) + 0.5;
  const wide = W >= 560;
  let lo = 0;
  let hi = 0;
  for (const p of P) { lo = Math.min(lo, p.you, p.ev, p.plu); hi = Math.max(hi, p.you, p.ev, p.plu); }
  const plotH = Math.round(Math.max(150, Math.min(220, W * 0.28)));
  const yt = tlTicks(lo, hi, Math.max(3, Math.min(6, Math.floor(plotH / 45))));
  const ylab = yt.map((v, j) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}${j === yt.length - 1 ? 'bb' : ''}`);
  const last = P[N - 1];
  // on a wide chart each line ends in a short name and its value (one decimal; the axis has the unit)
  const v1 = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.round(Math.abs(v) * 10) / 10}`;
  const ends = wide ? [['you', 'tlEndYou'], ['ev', 'tlEndEV'], ['plu', tlTxt('tlEndPlu')]].map(([k, name]) => ({ v: last[k], s: `${t(name)} ${v1(last[k])}` })) : [];
  const L = Math.ceil(Math.max(...ylab.map(tw), tw(t('tlStrip')), tw(t('tlHand')))) + 8;
  const Rm = ends.length ? Math.ceil(Math.max(...ends.map((e) => tw(e.s, true)))) + 16 : 6;
  const marks = [...D.rebuys.map((k) => ({ k, s: t('tlRebuy') })), ...(D.dq ? [{ k: D.dq, s: t('tlDQ') }] : [])];
  const top = marks.length ? 20 : 8;
  const pw = W - L - Rm;
  const band = pw / N;
  const stripH = !D.graded ? 0 : wide ? 12 : 10; // no strip in a report without the decisions
  const sy = top + plotH + 8; // the grade strip (or, without one, the gap above the hand numbers)
  const H = sy + stripH + 20;
  const x = (k) => L + (k + 0.5) * band;
  const [y0, y1] = [yt[0], yt[yt.length - 1]];
  const y = (v) => top + ((y1 - v) / (y1 - y0)) * plotH;
  let s = `<svg class="tl-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">`;
  // gridlines; the zero line (your starting chips) a step stronger
  yt.forEach((v, j) => {
    const yy = crisp(y(v));
    s += `<line class="${v === 0 ? 'tl-zero' : 'tl-grid'}" x1="${L}" x2="${L + pw}" y1="${yy}" y2="${yy}"/>`
      + `<text x="${L - 6}" y="${yy + 4}" text-anchor="end">${esc(ylab[j])}</text>`;
  });
  // rebuys and the DQ: a dashed line after the hand you ran out at, named above the plot where the name fits
  let free = -Infinity;
  for (const m of marks) {
    const idx = P.findIndex((p) => p.i + 1 === m.k);
    if (idx < 0) continue;
    const mx = crisp(L + (idx + 1) * band);
    s += `<line class="tl-mark" x1="${mx}" x2="${mx}" y1="${top - 4}" y2="${sy + stripH}"/>`;
    const w = tw(m.s);
    const lx = Math.min(Math.max(mx - w / 2, 0), W - w);
    if (lx >= free + 6) { s += `<text class="tl-ml" x="${f1(lx)}" y="${top - 8}">${esc(m.s)}</text>`; free = lx + w; }
  }
  // the lines, from 0 before the first hand: Pluribus, then you all-in adjusted, then your chips on top
  const path = (key) => `M${L},${f1(y(0))}${P.map((p, k) => `L${f1(x(k))},${f1(y(p[key]))}`).join('')}`;
  s += `<path class="tl-l tl-plu" d="${path('plu')}"/><path class="tl-l tl-ev" d="${path('ev')}"/><path class="tl-l tl-you" d="${path('you')}"/>`;
  /* dots on your line for the worst few hands, so the line stays readable: every blunder and mistake graded by GTO,
     then a few graded by frequency (3 on a narrow chart, 6 on a wide one); blunders first, then by the EV lost (by
     GTO) or the pot (by frequency). At most one per 70px of plot and never closer than 24px: the strip below has
     every hand. */
  const worse = (a, b) => (b.grade === 'blunder') - (a.grade === 'blunder') || (a.basis === 'ev' ? 0 : 1) - (b.basis === 'ev' ? 0 : 1)
    || (a.basis === 'ev' ? b.d.evLoss - a.d.evLoss : b.d.pot - a.d.pot);
  const kept = [];
  let nFreq = 0;
  for (const p of P.filter((q) => q.grade === 'mistake' || q.grade === 'blunder').sort(worse)) {
    if (kept.length >= Math.max(3, Math.floor(pw / 70))) break;
    const cx = x(p.k);
    if ((p.basis === 'freq' && nFreq >= (wide ? 6 : 3)) || kept.some((q) => Math.abs(q.cx - cx) < 24)) continue;
    kept.push({ p, cx, cy: y(p.you) });
    if (p.basis === 'freq') nFreq += 1;
  }
  for (const { p, cx, cy } of [...kept].reverse()) { // the worst drawn last, on top
    const r = p.grade === 'blunder' ? 5 : 4;
    s += `<circle class="tl-ring" cx="${f1(cx)}" cy="${f1(cy)}" r="${r + 2}"/>`
      + `<circle class="tl-dot g-${p.grade}${p.basis === 'freq' ? ' f' : ''}" cx="${f1(cx)}" cy="${f1(cy)}" r="${p.basis === 'freq' ? r - 1 : r}"/>`;
  }
  // the legend's key for the dots: the kinds drawn (filled: by GTO; hollow: by frequency)
  const dotKey = el.parentElement && el.parentElement.querySelector('.tl-dotkey');
  if (dotKey) {
    const kinds = ['mistake', 'blunder', 'mistake f'].filter((c) => kept.some(({ p }) => `${p.grade}${p.basis === 'freq' ? ' f' : ''}` === c));
    dotKey.innerHTML = kinds.length ? `${kinds.map((c) => `<i class="tl-dk g-${c}"></i>`).join('')}${esc(t('tlDots'))}` : '';
    dotKey.hidden = !kinds.length;
  }
  // the end labels, top to bottom; where two would touch, they move apart and a short leader ties each to its line
  const ex = L + pw;
  const lab = ends.map((e) => ({ ...e, y0: y(e.v) })).sort((a, b) => a.y0 - b.y0);
  lab.forEach((e, j) => { e.y = j ? Math.max(e.y0, lab[j - 1].y + 13) : e.y0; });
  for (let j = lab.length - 1; j >= 0; j--) lab[j].y = Math.min(lab[j].y, j < lab.length - 1 ? lab[j + 1].y - 13 : top + plotH + 4);
  for (const e of lab) {
    if (Math.abs(e.y - e.y0) > 1) s += `<line class="tl-lead" x1="${ex + 2}" y1="${f1(e.y0)}" x2="${ex + 8}" y2="${f1(e.y)}"/>`;
    s += `<text class="tl-end" x="${ex + 10}" y="${f1(e.y + 4)}">${esc(e.s)}</text>`;
  }
  /* the grade strip: one cell per hand (at most 24px wide), with a gap between cells where they are wide enough for
     one. A grade by frequency is hollow: an outline, or on a cell under 5px its top and bottom edges; a hand
     without a decision is a grey stub. */
  const gap = band >= 6 ? 2 : band >= 3 ? 1 : 0;
  const cw = Math.min(band - gap, 24);
  if (stripH) {
    const edge = Math.round(stripH / 4);
    s += `<g${gap ? '' : ' shape-rendering="crispEdges"'}>`;
    P.forEach((p, k) => {
      const a = f1(x(k) - cw / 2);
      const w = f1(f1(x(k) + cw / 2) - a);
      const cell = (yy, h, cls = '') => `<rect class="tl-cell${cls} g-${p.grade}" x="${a}" y="${yy}" width="${w}" height="${h}"/>`;
      if (p.grade === 'none' || p.grade === 'na') s += cell(sy + stripH / 2 - 1.5, 3);
      else if (p.basis !== 'freq') s += `<rect class="tl-cell g-${p.grade}" x="${a}" y="${sy}" width="${w}" height="${stripH}"${band >= 8 ? ' rx="2"' : ''}/>`;
      else if (cw >= 5) s += `<rect class="tl-cell f g-${p.grade}" x="${f1(a + 0.75)}" y="${sy + 0.75}" width="${f1(w - 1.5)}" height="${stripH - 1.5}"${band >= 8 ? ' rx="1.5"' : ''}/>`;
      else s += cell(sy, edge, ' fe') + cell(sy + stripH - edge, edge, ' fe');
    });
    s += `</g><text x="${L - 6}" y="${sy + stripH - 1}" text-anchor="end">${esc(t('tlStrip'))}</text>`;
  }
  // hand numbers under the strip, as far apart as their width needs
  const xy = sy + stripH + 15;
  const minGap = tw(String(N)) + 16;
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((st) => st * band >= minGap) || 1000;
  const ticks = [];
  for (let k = step; k <= N; k += step) ticks.push(k);
  if (!ticks.length || (ticks[0] - 1) * band >= minGap) ticks.unshift(1);
  for (const k of ticks) {
    const cx = x(k - 1);
    s += `<text x="${f1(cx)}" y="${xy}" text-anchor="${cx + tw(String(k)) / 2 > W ? 'end' : 'middle'}">${k}</text>`;
  }
  s += `<text x="${L - 6}" y="${xy}" text-anchor="end">${esc(t('tlHand'))}</text>`;
  // the hover layer: crosshair, the hand's cell, a point on each line
  s += `<g class="tl-hover" visibility="hidden"><line class="tl-cross" x1="0" x2="0" y1="${top}" y2="${sy + stripH + 3}"/>`
    + `${stripH ? `<rect class="tl-hcell" x="0" y="${sy - 2}" width="4" height="${stripH + 4}" rx="2"/>` : ''}`
    + '<circle class="tl-hp tl-plu" r="4"/><circle class="tl-hp tl-ev" r="4"/><circle class="tl-hp tl-you" r="4"/></g></svg>';
  el.innerHTML = `${s}<div class="tl-tip" hidden></div>`;
  TL.geo = { W, H, L, top, band, cw, N, x, y };
  if (TL.shown && TL.at != null) tlShow(el, TL.at);
}

function tlTipHtml(p) {
  const row = (cls, v, label) => `<div class="tl-tip-r"><i class="tl-lk ${cls}"></i><b>${sgn(v)}</b> <span>${esc(label)}</span></div>`;
  let html = `<div class="tl-tip-h"><b>${t('tlTipHead', { i: p.i + 1 })}</b> · ${t('tlTipNet', { x: sgn(p.net) })}</div>`
    + row('tl-you', p.you, t('tlYou')) + row('tl-ev', p.ev, t('tlEV')) + row('tl-plu', p.plu, t(tlTxt('tlPlu')));
  const chips = [];
  if (p.stack != null) chips.push(t('tlTipStack', { x: bb(p.stack) }));
  if (p.rebuy) chips.push(t('tlTipBroke', { x: bb(TL.data.stack0 || 0) }));
  if (p.dq) chips.push(t('tlTipDQ'));
  if (chips.length) html += `<div class="tl-tip-s">${chips.join(' · ')}</div>`;
  if (p.grade !== 'na') html += `<div class="tl-tip-g">${gradeBadge(p.grade, p.basis, true)}${p.d ? ` <span>${esc(keyMoment(p.d, p.g))}</span>` : ''}</div>`;
  const luck = [];
  if (Math.abs(p.luck) >= 0.005) luck.push(t('tlTipLuck', { x: sgn(p.luck) }));
  if (p.dup != null) luck.push(t('tlTipDup', { x: sgn(p.dup) }));
  if (luck.length) html += `<div class="tl-tip-s">${luck.join(' · ')}</div>`;
  // by touch, a button opens the hand (a second tap on a band 1-3px wide would land on another hand)
  if (TL.via === 'touch') return `${html}<button type="button" class="btn tl-open">${t('tlTipBtn', { i: p.i + 1 })}</button>`;
  return `${html}<div class="tl-tip-hint">${t(TL.via === 'key' ? 'tlTipKey' : 'tlTipOpen')}</div>`;
}
// The crosshair and the tooltip at hand k (0-based in the timeline)
function tlShow(el, k) {
  const D = TL.data;
  const G = TL.geo;
  const hov = el.querySelector('.tl-hover');
  if (!D || !G || !hov) return;
  k = Math.max(0, Math.min(G.N - 1, k));
  TL.at = k;
  TL.shown = true;
  const p = D.pts[k];
  const cx = G.x(k);
  hov.setAttribute('visibility', 'visible');
  const cr = hov.querySelector('.tl-cross');
  cr.setAttribute('x1', Math.round(cx) + 0.5);
  cr.setAttribute('x2', Math.round(cx) + 0.5);
  const cell = hov.querySelector('.tl-hcell');
  if (cell) {
    const w = Math.max(G.cw, 2) + 4;
    cell.setAttribute('x', cx - w / 2);
    cell.setAttribute('width', w);
  }
  for (const key of ['you', 'ev', 'plu']) {
    const c = hov.querySelector(`.tl-hp.tl-${key}`);
    c.setAttribute('cx', cx);
    c.setAttribute('cy', G.y(p[key]));
  }
  const tip = el.querySelector('.tl-tip');
  tip.innerHTML = tlTipHtml(p);
  tip.hidden = false;
  tip.style.width = '';
  tip.style.maxWidth = '';
  // beside the crosshair, on the side with room; where neither side has room for it, on the wider side, wrapped
  let phone = G.W < 480;
  if (!phone) {
    const [right, left] = [G.W - cx - 16, cx - 16];
    let tw = tip.offsetWidth;
    if (tw > right && tw > left) {
      if (Math.max(right, left) >= 200) { tip.style.maxWidth = `${Math.floor(Math.max(right, left))}px`; tw = tip.offsetWidth; } else phone = true;
    }
    tip.style.left = `${Math.round(Math.max(0, tw <= right ? cx + 16 : cx - 16 - tw))}px`;
    tip.style.top = `${G.top}px`;
  }
  if (phone) { // the whole width, above the chart if that is on screen (a finger hides what is under it), else below
    tip.style.width = `${G.W}px`;
    tip.style.left = '0px';
    const th = tip.offsetHeight;
    tip.style.top = `${el.getBoundingClientRect().top - th - 6 >= 0 ? -th - 6 : G.H + 6}px`;
  }
  el.setAttribute('aria-valuenow', k + 1);
  el.setAttribute('aria-valuetext', [t('tlTipHead', { i: p.i + 1 }), t('tlTipNet', { x: sgn(p.net) }), `${t('tlYou')} ${sgn(p.you)}`,
    t('gNames')[p.grade], p.d ? keyMoment(p.d, p.g) : ''].filter(Boolean).join(' · '));
}
function tlHide(el) {
  TL.shown = false;
  const hov = el.querySelector('.tl-hover');
  if (hov) hov.setAttribute('visibility', 'hidden');
  const tip = el.querySelector('.tl-tip');
  if (tip) tip.hidden = true;
}
// Open hand k in the review list below and bring it into view
function tlOpen(k) {
  const p = TL.data && TL.data.pts[k];
  const item = p && document.getElementById(`t-hand-${p.i + 1}`);
  if (!item) return;
  const chart = document.querySelector('.tl-chart');
  if (chart) tlHide(chart);
  if (item.tagName === 'DETAILS') item.open = true;
  document.querySelectorAll('.t-review .tl-target').forEach((x) => x.classList.remove('tl-target'));
  item.classList.add('tl-target');
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  item.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  const sm = item.querySelector('summary');
  if (sm) sm.focus({ preventScroll: true });
}
function tlKey(e) {
  const el = e.currentTarget;
  const k = TL.at ?? 0;
  const to = { ArrowLeft: k - 1, ArrowDown: k - 1, ArrowRight: k + 1, ArrowUp: k + 1, PageDown: k - 10, PageUp: k + 10, Home: 0, End: Infinity }[e.key];
  if (to != null) {
    e.preventDefault();
    TL.via = 'key';
    tlShow(el, to);
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    tlOpen(k);
  } else if (e.key === 'Escape') tlHide(el);
}
// After the report is on the page: draw the chart, follow its width, and listen to the pointer and the keys.
function tlMount(box) {
  if (TL.ro) { TL.ro.disconnect(); TL.ro = null; }
  const el = box.querySelector('.tl-chart');
  if (!el || !TL.data) return;
  TL.shown = false;
  TL.at = null;
  TL.gesture = null;
  TL.print = false;
  tlDraw(el);
  const handAt = (e) => Math.max(0, Math.min(TL.geo.N - 1, Math.floor((e.clientX - el.getBoundingClientRect().left - TL.geo.L) / TL.geo.band)));
  const via = (e) => (e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'mouse');
  const inTip = (e) => !!(e.target.closest && e.target.closest('.tl-tip'));
  /* Mouse: the crosshair follows the pointer and a click opens the hand it is on (the click's own position can round
     to the next hand). Touch: a tap shows a hand, a sideways drag scrubs, the tooltip's button opens the hand. The
     tooltip shows when the finger lifts or moves sideways: a vertical swipe is the page scrolling (pointercancel),
     and leaves the tooltip as it was. */
  el.addEventListener('pointerdown', (e) => {
    if (inTip(e)) return;
    TL.via = via(e);
    TL.gesture = TL.via === 'touch' ? { id: e.pointerId, shown: TL.shown, at: TL.at } : null;
  });
  el.addEventListener('pointermove', (e) => {
    if (inTip(e) || (via(e) === 'touch' && !(TL.gesture && TL.gesture.id === e.pointerId))) return;
    TL.via = via(e);
    tlShow(el, handAt(e));
  });
  el.addEventListener('pointerup', (e) => {
    if (inTip(e) || !TL.gesture || TL.gesture.id !== e.pointerId) return;
    TL.gesture = null;
    TL.via = 'touch';
    tlShow(el, handAt(e));
  });
  el.addEventListener('pointercancel', (e) => {
    const g = TL.gesture;
    if (!g || g.id !== e.pointerId) return;
    TL.gesture = null;
    if (g.shown && g.at != null) tlShow(el, g.at); else tlHide(el);
  });
  el.addEventListener('pointerleave', (e) => { if (via(e) === 'mouse' && document.activeElement !== el) tlHide(el); });
  el.addEventListener('click', (e) => {
    if (inTip(e)) { if (e.target.closest('.tl-open') && TL.at != null) tlOpen(TL.at); return; }
    if (TL.via !== 'touch') tlOpen(TL.shown && TL.at != null ? TL.at : handAt(e));
  });
  el.addEventListener('keydown', tlKey);
  el.addEventListener('focus', () => { if (!TL.shown) { TL.via = 'key'; tlShow(el, TL.at ?? 0); } });
  el.addEventListener('blur', (e) => { if (!el.contains(e.relatedTarget)) tlHide(el); }); // not when the tooltip's button takes focus
  if (!TL.docBound) { // a tap anywhere else puts the tooltip away
    TL.docBound = true;
    document.addEventListener('pointerdown', (e) => {
      const c = document.querySelector('.tl-chart');
      if (TL.shown && c && !c.contains(e.target)) tlHide(c);
    });
  }
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (!el.isConnected) { ro.disconnect(); return; }
      if (!TL.print && Math.floor(el.clientWidth) !== TL.w) tlDraw(el); // (while printing, the page's drawing stays)
    });
    ro.observe(el);
    TL.ro = ro;
  }
}

// The report's buttons for paper and files (at its top, beside the heading, and at its end, beside ← 回大厅)
function reportTools(cls) {
  return `<button class="${cls}" type="button" data-tact="print">${t('rPrint')}</button>`
    + `<button class="${cls}" type="button" data-tact="export">${t('txExport')}</button>`;
}
// What an export from the report did, under both rows of its buttons (kept in TOUR.rmsg, so it is drawn again in the
// other language)
const reportMsgHtml = () => `<p class="flash t-msg"${TOUR.rmsg ? '' : ' hidden'}>${TOUR.rmsg ? esc(tKey(TOUR.rmsg)) : ''}</p>`;
// A challenge's report; `at`: when it ended (its time in the history), for the printed page's first line
function reportHtml(T, R, at = null) {
  R = R || {};
  const n = R.hands || T.length;
  const when = tWhen(T, at);
  let html = '<section class="card-box t-report">'
    + `<p class="t-print-head">${esc(t('title'))} · ${t('rPrintHead', { k: T.number, n })}${when ? ` · ${ymd(when)}` : ''}`
    + ` · <a href="${SITE_URL}">${SITE_URL}</a></p>` // (a link in a saved PDF)
    // the way back, at the top as at the end (a report is long; style.css .p-back, as the practice report's)
    + `<div class="p-back"><button class="ghost" type="button" data-tact="lobby">${t('rBack')}</button></div>`
    + `<div class="t-rhead"><h2>${t('rHead', { k: T.number, n })}</h2><div class="t-tools">${reportTools('ghost')}</div></div>`
    + `${T.style ? `<p class="t-opp"><b>${t('tOppLine', { x: esc(oppName(T)) })}</b></p>` : ''}`
    + reportMsgHtml();
  if (R.busted) {
    const pk = R.scores && R.scores.chips ? R.scores.chips.pluribusBustAt : null;
    html += `<div class="verdict bad">${t('rBust', { at: R.bustedAt, n, len: T.length })}</div>`
      + (T.style ? '' : `<p class="cmp">${t('rBustPlu', { x: pk ? t('rBustPluAt', { k: pk }) : t('rBustPluOk', { len: T.length }) })}</p>`);
  }
  if (R.rebuys && R.rebuys.length) {
    html += `<p class="note">${t('rRebuys', { n: R.rebuys.length, list: R.rebuys.join(lang === 'zh' ? '、' : ', '), inv: bb(R.invested),
      end: bb(R.stackEnd), net: sgn(R.stackEnd - R.invested) })}</p>`;
  } else if (R.stack0 != null) html += `<p class="note">${t('rStackLine', { a: bb(R.stack0), b: bb(R.stackEnd) })}</p>`;
  if (R.decisions != null) html += `<p class="note">${t(T.style ? 'rSummaryB' : 'rSummary', { d: R.decisions, off: R.offRecord || 0 })}</p>`;
  TL.data = R.review && R.review.length ? tlData(T, R) : null; // drawn by tlMount once on the page
  if (TL.data) html += tlHtml(TL.data);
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
      : `<div class="tile"><div class="tile-head">${t('rGtoScore')}</div><div class="small">${t(T.style ? 'rGtoNoneB' : 'rGtoNone')}</div></div>`;
  }
  html += '</div>';
  const luck = sc.luck || R.luck;
  if (luck && luck.chipsSe) html += `<p class="note">${t('rLuck', { n, x: bb(luck.chipsSe) })}</p>`;
  if (R.partial) html += `<p class="note">${t('rPartial')}</p>`;

  if (R.style) html += styleHtml(R.style);

  if (R.stats && R.stats.length) {
    const tab = R.stats.some((s) => 'table' in s); // against a style table: its players' stats too
    const c = t('rStatsCols').slice();
    if (tab) c.splice(4, 0, t('rStatsColTable'));
    html += `<h3>${t('rStats')}</h3><div class="t-scroll"><table class="stats"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>`;
    for (const s of R.stats) {
      html += `<tr><td>${esc(t('statNames')[s.key] || s.key)}</td><td class="num"><b>${pct(s.you)}</b></td>`
        + `<td class="num">${pct(s.pluribus)}</td><td class="num">${pct(s.pros)}</td>${tab ? `<td class="num">${pct(s.table)}</td>` : ''}`
        + `<td class="num">${s.n ?? '–'}</td></tr>`;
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
    const hs = handsOf(T);
    R.review.forEach((h, k) => {
      const p = TL.data && TL.data.pts[k];
      const s0 = hs[k] && hs[k].stack != null ? hs[k].stack : null; // your chips when the hand started
      const id = `t-hand-${(h.i ?? k) + 1}`; // the timeline opens a hand by this id
      const other = T.style ? h.base : h.pluribusNet; // against a style table: the pros model in your seat
      const diff = (h.net || 0) - (other || 0);
      const v = hs[k] && hs[k].id === h.id ? reviewView(T, hs[k]) : null; // the hand as it was dealt and played
      const cards = v ? ` ${cardsHtml(v.holes[v.hero])}` : '';
      const label = `<span>${t(T.style ? 'rReviewSumB' : 'rReviewSum', { i: (h.i ?? k) + 1, cards, a: sgn(h.net || 0), b: sgn(other || 0) })}</span>`;
      const sum = `${p && p.grade !== 'na' ? `<span class="tl-sl">${gradeBadge(p.grade, p.basis)}${label}</span>` : label}`
        + `<span class="num ${diff >= 0 ? 'win' : 'lose'}">${sgn(diff)}</span>`;
      if (!h.decisions) { html += `<div class="t-row" id="${id}">${sum}</div>`; return; }
      html += `<details id="${id}"><summary>${sum}</summary>${v ? `<p class="t-seen">${reviewSeenHtml(v)}</p>` : ''}`
        + `${p ? `<p class="tl-run">${esc(tlRunText(p))}</p>` : ''}`;
      html += h.decisions.length ? `<ul class="t-dec">${h.decisions.map((d) => decisionHtml(d, s0)).join('')}</ul>` : `<p class="muted small">${t('rNoDecisions')}</p>`;
      html += `${v ? reviewWholeHtml(v, s0, (h.i ?? k) + 1) : ''}</details>`;
    });
    html += '</div>';
  }
  html += `<div class="followup"><button class="btn" data-tact="lobby">${t('rBack')}</button>${reportTools('btn')}</div>`
    + `${reportMsgHtml()}</section>`;
  return html;
}

/* ---------- printing (打印 / 存成 PDF) ---------- */
/* The report's button calls window.print(); the browser's own Print works the same way. style.css (@media print)
   shows the report alone, on the light palette. Paper cannot be clicked, so beforeprint opens every <details> in the
   report (each hand, the grading rules) and draws the chart at a page's width, and afterprint puts back what was open
   and the screen's drawing. A saved PDF is named after the page's title, so the title is the file's name meanwhile. */
const SITE_URL = 'https://ziyang-arch.github.io/pokerlab/';
const PRINT_W = 700; // px: an A4 page is 703px wide inside 12mm margins, Letter 725px; the chart then fills the width
const TPRINT = { details: null, open: null, title: null, y: 0 };
function tourneyBeforePrint() {
  const on = TOUR.view === 'tourney' && TOUR.state === 'report' && TOUR.report && document.body.classList.contains('t-report-on');
  const box = on ? document.querySelector('#tourney .t-report') : null;
  if (!box || TPRINT.details) return;
  TPRINT.y = window.scrollY; // (the browser may move the page while it prints; afterprint puts it back)
  TPRINT.details = [...box.querySelectorAll('details')].filter((d) => !d.closest('.pr-hand')); // (each hand's whole hand stays shut: not printed)
  TPRINT.open = TPRINT.details.filter((d) => d.open);
  TPRINT.details.forEach((d) => { d.open = true; });
  TPRINT.title = document.title;
  document.title = txName(TOUR.report.T, TOUR.report.item && TOUR.report.item.at).replace(/\.json$/, '');
  const el = box.querySelector('.tl-chart');
  if (el && TL.data) { tlHide(el); TL.print = true; tlDraw(el, PRINT_W); }
}
// (e: the afterprint event; without it, the fallback on the next tap, when the page stays where the reader is)
function tourneyAfterPrint(e) {
  if (!TPRINT.details) return;
  TPRINT.details.forEach((d) => { d.open = TPRINT.open.includes(d); });
  document.title = TPRINT.title;
  TPRINT.details = null; TPRINT.open = null; TPRINT.title = null;
  TL.print = false;
  const el = document.querySelector('#tourney .tl-chart');
  if (el && TL.data) tlDraw(el);
  if (e && e.type === 'afterprint') window.scrollTo(0, TPRINT.y);
}

/* ---------- files: challenges as JSON (导出 / 导入) ----------
   One format for one challenge (from its report) and for all of them (from the lobby), for analysis, keeping, and
   moving to another device:
     { format: 'pokerlab-challenges', version: 1, exported: ISO time, site, engine: PokerEngine.VERSION,
       lang: the language of the reason texts, challenges: [{
         at (when it ended, ms since 1970), length, number, stack0 (starting chips), busted (DQ), played (hands),
         rebuys (how many),
         summary: the report's headline numbers: chips, duplicate, baseline, gto (as report.scores has them);
           grades (hands per grade: best, good, inaccuracy, mistake, blunder; none: no decision; na: not graded) and
           gradedByFrequency (how many of those by frequency); accuracy: { n, you, pluribus, skipped, byGrade } on
           the n decisions GTO grades for both of you (the share graded best or good),
         record: the history's T, untouched: what an import reads,
         report: PokerEngine.report(record), with a grade on every hand of its review and on each decision }] }
   A challenge whose report cannot be made has summary and report null, and error (why).
   Amounts are in bb, shares 0-1; the numbers come from the functions that draw the report. Hands count from 0 (i, a
   decision's i, a leak's hands); the page shows hand i + 1, a review hand's `hand`. bustedAt, pluribusBustAt and
   rebuys count from 1, as the page does.
     An action is [kind, the amount bet or raised to] (0 for fold, check and call).
     record: app 'pokerlab', kind 'challenge', v (engine version), length, number, seed, ids (its hands, in order),
       i (hands played), started, finished (ISO times), stack0, stack (chips at the end), busted, bustedAt, rebuys
       (the hands you ran out of chips at), hands: [{ i, id, stack (your chips as it began), acts (your actions),
       net (your result), netEV (all-in adjusted), bot, botEV (Pluribus's on the same cards), base (the pros model
       in your seat, over 24 runs), off (where the hand left the record, an index into its actions; null: it did
       not), mv (the version of the pros model it was played against; none: version 1) }]; against a style table also
       style (the table, a key of web/data/styles.json's tables) and sv (the version of the styles)
     report.review, one per hand: { i, hand, id, net, netEV, pluribusNet, pluribusEV, base, offRecordAt, grade,
       basis ('ev': by GTO, 'freq': by frequency), reason (the key moment), key (that decision's index), decisions:
       [{ i, street (0 preflop to 3 river), category (the kind of spot), you (your action), pluribus (its recorded
       action while on the record, else null), onRecord, followed (you made its play), pot, toCall, pros ({ r, c,
       f }: the pros model's mix of bet-raise, check-call, fold), plu (Pluribus's preflop chart for the hand; n: how
       often it saw it), gto (null, or the solver's node: a (its options, [f|x|c|b|r|A (all-in), amount]), f (how
       often GTO takes each, with this hand), l (bb each gives up), you, bot (your option and Pluribus's, indexes
       into a), acc (the solve's exploitability, % of the pot)), evLoss (bb yours gave up), excess (beyond what
       Pluribus's gave up), grade, basis, reason, gap ('size' or 'stack': why GTO's answer did not fit) }] };
       report also has scores, stats, freq, leaks and style (see PokerEngine.report).
   An import checks the format and version, then each record: an engine challenge, finished, with hands from this
   site's library, and every saved action replayed by PokerEngine.report. One already in the history (same length,
   number, finish time and hands) is skipped; when the history's limit would push challenges out, it asks first. */
const TX_FORMAT = 'pokerlab-challenges';
const TX_VERSION = 1;
const DAY = 864e5; // ms
const p2 = (x) => String(x).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; // local
const hm = (d) => `${p2(d.getHours())}${p2(d.getMinutes())}`; // local
// When a challenge ended: its time in the history, else the engine's finish (or start) time; null if neither
function tWhen(T, at = null) {
  for (const ms of [at, Date.parse((T && (T.finished || T.started)) || '')]) {
    if (Number.isFinite(ms) && !Number.isNaN(new Date(ms).getTime())) return new Date(ms);
  }
  return null;
}
// File names: one challenge by its number, length and finish time (so two plays of one on a day differ), all of them
// by the export's time
function txName(T, at) {
  const d = tWhen(T, at) || new Date();
  return `pokerlab-challenge-${T.number}-${T.length}-${ymd(d)}-${hm(d)}.json`;
}
const txNameAll = (d = new Date()) => `pokerlab-challenges-${ymd(d)}-${hm(d)}.json`;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isQuota = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
const errText = (err) => String((err && err.message) || err);

// One history entry as the file has it (see above)
function txItem(x) {
  const T = x.T;
  const R = tourneyReport(TOUR.lib, T); // a report of its own: the grades are written into it
  const D = R.review && R.review.length ? tlData(T, R) : null;
  for (const p of D ? D.pts : []) {
    const { decisions, ...h } = p.h;
    for (const d of Array.isArray(decisions) ? decisions : []) {
      const g = gradeDecision(d, p.start);
      Object.assign(d, { grade: g.grade, basis: g.basis, reason: gradeReason(d, g) }, g.gap ? { gap: g.gap } : {});
    }
    // (the hand's own fields, then its grade, then its decisions)
    R.review[p.k] = { ...h, hand: p.i + 1, grade: p.grade, basis: p.basis, reason: p.d ? keyMoment(p.d, p.g) : null,
      key: p.d ? decisions.indexOf(p.d) : null, decisions };
  }
  const sc = R.scores || {};
  const G = D && D.graded ? D : null;
  return {
    at: x.at ?? null, length: T.length, number: T.number, stack0: T.stack0 ?? null, busted: !!T.busted,
    played: handsOf(T).length, rebuys: (T.rebuys || []).length,
    summary: { chips: sc.chips || null, duplicate: sc.duplicate || null, baseline: sc.baseline || null, gto: sc.gto || null,
      grades: G && G.counts, gradedByFrequency: G && G.byFreq,
      accuracy: G && { n: G.vs.n, you: G.vs.accYou, pluribus: G.vs.accPlu, skipped: G.vs.skipped, byGrade: { you: G.vs.you, pluribus: G.vs.plu } } },
    record: T, report: R,
  };
}
function txFile(items) {
  return { format: TX_FORMAT, version: TX_VERSION, exported: new Date().toISOString(), site: SITE_URL, engine: PokerEngine.VERSION, lang,
    challenges: items.map((x) => {
      try { return txItem(x); } catch (err) { // keep the record, which is what an import needs, and the same fields
        console.error(err);
        const T = isObj(x && x.T) ? x.T : {};
        return { at: (x && x.at) ?? null, length: T.length ?? null, number: T.number ?? null, stack0: T.stack0 ?? null,
          busted: !!T.busted, played: Array.isArray(T.hands) ? T.hands.length : null, rebuys: Array.isArray(T.rebuys) ? T.rebuys.length : 0,
          summary: null, record: x && x.T, report: null, error: errText(err) };
      }
    }) };
}
// JSON people can read too: the outer `depth` levels one key or item per line, deeper ones on one line each (each
// hand of the report and of the record gets a line), so the file stays about as small as compact JSON
function jsonText(v, depth, ind = '') {
  if (depth <= 0 || v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  const inner = `${ind} `;
  const arr = Array.isArray(v);
  const lines = arr ? v.map((x) => jsonText(x, depth - 1, inner))
    : Object.keys(v).filter((k) => v[k] !== undefined && typeof v[k] !== 'function').map((k) => `${JSON.stringify(k)}: ${jsonText(v[k], depth - 1, inner)}`);
  const [a, b] = arr ? '[]' : '{}';
  return lines.length ? `${a}\n${lines.map((l) => inner + l).join(',\n')}\n${ind}${b}` : a + b;
}
// Download as a file, like the mistakes (app.js exportMistakes)
function txDownload(name, data) {
  const blob = new Blob([jsonText(data, 5)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); // (a phone may ask first and read the file after that)
}
// This challenge, from its report: the message goes beside both rows of buttons (no drawing: the keyboard stays on
// the button), and to screen readers
function tourneyExport() {
  const rep = TOUR.report;
  if (!rep || !TOUR.lib) return;
  const when = tWhen(rep.T, rep.item && rep.item.at);
  const item = rep.item || { at: when ? when.getTime() : null, T: rep.T };
  const name = txName(rep.T, item.at);
  txDownload(name, txFile([item]));
  TOUR.rmsg = ['txExported', { name }];
  const say = tKey(TOUR.rmsg);
  document.querySelectorAll('#tourney .t-msg').forEach((el) => { el.textContent = say; el.hidden = false; });
  txSay(say);
}
// Every finished challenge, from the lobby
function tourneyExportAll() {
  const hist = tHistory();
  if (!hist.length || !TOUR.lib) return;
  const name = txNameAll();
  txDownload(name, txFile(hist));
  txShow({ parts: [['txExportedAll', { n: hist.length, s: hist.length === 1 ? '' : 's', name }]] }, 'export-all');
}

// Why a record cannot be imported ([key, values]), or null: it must be a finished engine challenge whose hands this
// site has, and its numbers numbers (they are drawn into the page)
const ACT_KINDS = new Set(['fold', 'check', 'call', 'bet', 'raise']);
function txCheck(T) {
  if (!isObj(T) || T.app !== 'pokerlab' || T.kind !== 'challenge') return ['txWhyShape'];
  if (isNum(T.v) && T.v > PokerEngine.VERSION) return ['txWhyNewer', { v: T.v }];
  const int = Number.isInteger;
  const numOrNull = (x) => x == null || isNum(x);
  const date = (x) => typeof x === 'string' && Number.isFinite(Date.parse(x));
  const hand = (h) => isObj(h) && int(h.i) && h.i >= 0 && typeof h.id === 'string' && isNum(h.net)
    && ['netEV', 'bot', 'botEV', 'base', 'stack'].every((k) => numOrNull(h[k])) && (h.off == null || int(h.off))
    && Array.isArray(h.acts) && h.acts.every((a) => Array.isArray(a) && ACT_KINDS.has(a[0]) && numOrNull(a[1]));
  const ok = int(T.length) && T.length > 0 && int(T.number) && T.number > 0
    && int(T.seed) && T.seed >= 0 // (each hand is dealt from it)
    && Array.isArray(T.ids) && T.ids.length === T.length && T.ids.every((id) => typeof id === 'string')
    && Array.isArray(T.hands) && T.hands.length > 0 && T.hands.length <= T.length && T.hands.every(hand)
    // the hands in the order played, each the one the challenge dealt there
    && T.i === T.hands.length && T.hands.every((h, k) => h.i === k && T.ids[k] === h.id)
    && numOrNull(T.stack0) && numOrNull(T.stack) && (T.bustedAt == null || int(T.bustedAt))
    && (T.rebuys == null || (Array.isArray(T.rebuys) && T.rebuys.every(int)))
    && date(T.started) && (T.finished == null || date(T.finished));
  if (!ok) return ['txWhyShape'];
  if (!T.ids.every((id) => TOUR.lib.byId.has(id)) || !T.hands.every((h) => TOUR.lib.byId.has(h.id))) return ['txWhyUnknown'];
  // against a style table: one this page has, in a version it has
  if (T.style != null) {
    const S = TOUR.lib.style && PokerEngine.stylesAt(TOUR.lib, T.sv);
    if (typeof T.style !== 'string' || !(T.sv == null || int(T.sv)) || !S || !S.tables[T.style] || (T.sv != null && !TOUR.lib.styles[T.sv])) {
      return ['txWhyStyle', { x: String(T.style) }];
    }
  }
  if (!PokerEngine.isOver(T)) return ['txWhyUnfinished'];
  if (!date(T.finished)) return ['txWhyShape']; // (the engine sets it when the challenge ends)
  return null;
}
// The first hand (counted from 1) whose saved actions did not all replay, or null. The report replays each hand and
// stops quietly at an action the hand no longer allows; a record the engine made has one decision for each action.
function txUnreplayed(T, R) {
  const rv = (R && R.review) || [];
  const k = T.hands.findIndex((h, j) => !(rv[j] && Array.isArray(rv[j].decisions) && rv[j].decisions.length === h.acts.length));
  return k < 0 ? null : T.hands[k].i + 1;
}
// When an imported challenge ended: the file's time if it lies between the challenge's start and now (a day to spare
// for another device's clock), else the record's finish time
function txAt(at, T) {
  return isNum(at) && at >= Date.parse(T.started) - DAY && at <= Date.now() + DAY ? at : Date.parse(T.finished);
}
// The same challenge, from whichever device or file: its length and number, when it ended, and its hands
const txKey = (T) => JSON.stringify([T.length, T.number, T.finished || T.started || null, handsOf(T).map((h) => [h.id, h.net, h.acts])]);
/* An import in three steps, so that nothing changes until the last one: txParse reads a file and checks its records,
   txMerge works out the history with them in, and txSave writes it.
   txParse: { add: history entries to add, why: [[entry, record, reason]] for the records refused, j: twice in the
   file }, or { fail: reason } when the file as a whole is not one. */
function txParse(text) {
  let d;
  try { d = JSON.parse(text); } catch { return { fail: ['txBadJson'] }; }
  if (!isObj(d)) return { fail: ['txNotOurs'] };
  if (d.format !== TX_FORMAT) return { fail: [d.app === 'pokerlab' && d.kind === 'mistakes' ? 'txMistakes' : 'txNotOurs'] };
  if (d.version !== TX_VERSION) return { fail: isNum(d.version) && d.version > TX_VERSION ? ['txNewer', { v: d.version }] : ['txNotOurs'] };
  if (!Array.isArray(d.challenges)) return { fail: ['txNotOurs'] };
  if (!d.challenges.length) return { fail: ['txEmpty'] };
  const add = [];
  const why = [];
  const keys = new Set();
  let j = 0;
  d.challenges.forEach((c, n) => {
    const T = isObj(c) ? c.record : null;
    let bad = txCheck(T);
    let R = null;
    if (!bad) {
      try { R = txItem({ T }).report; } catch (err) { bad = ['txWhyReplay', { err: errText(err) }]; } // the report and its grades
    }
    const h = bad ? null : txUnreplayed(T, R);
    if (h) bad = ['txWhyReplayHand', { i: h }];
    if (bad) { why.push([n + 1, T, bad]); return; }
    const key = txKey(T);
    if (keys.has(key)) { j += 1; return; }
    keys.add(key);
    add.push(histEntry(T, R, txAt(c.at, T)));
  });
  return { add, why, j };
}
// The history with `add` in it, newest first, as many as it keeps (the same rule as a challenge just played): { hist,
// k: new ones in it, j: already there, capNew / capOld: new ones / ones already there that fall out }
function txMerge(add) {
  const hist = tHistory();
  const seen = new Set(hist.map((x) => (x && x.T ? txKey(x.T) : '')));
  const fresh = add.filter((x) => !seen.has(txKey(x.T)));
  const all = [...hist.map((x) => ({ x, old: true })), ...fresh.map((x) => ({ x, old: false }))]
    .sort((a, b) => (b.x.at || 0) - (a.x.at || 0));
  const kept = all.slice(0, HIST_CAP);
  const out = all.slice(HIST_CAP);
  const k = kept.filter((e) => !e.old).length;
  return { hist: kept.map((e) => e.x), k, j: add.length - fresh.length,
    capNew: out.filter((e) => !e.old).length, capOld: k ? out.filter((e) => e.old).length : 0 };
}
// Write it, in one go: null, or why not (nothing changes then, as when the browser's storage is full)
function txSave(m) {
  if (!m.k) return null;
  try { localStorage.setItem(STORE + 'tourneyHistory', JSON.stringify(m.hist)); } catch (err) {
    return isQuota(err) ? ['txQuota'] : ['txWrite', { err: errText(err) }];
  }
  return null;
}
async function tourneyImport(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  let p;
  try {
    const text = await file.text();
    p = (await tourneyLib()) ? txParse(text) : { fail: ['txNoLib'] };
  } catch (err) {
    p = { fail: ['txRead', { err: errText(err) }] };
  }
  input.value = ''; // so that the same file can be chosen again
  TOUR.ask = null; // (a new file replaces one waiting for a yes)
  if (p.fail) { txShow({ err: true, parts: [['txFailed', { why: p.fail }]] }, 'import'); return; }
  const m = txMerge(p.add);
  if (m.capOld) { // challenges already here would be gone for good: ask first (导入 / 取消; 导出全部战绩 keeps the question)
    TOUR.ask = { add: p.add, why: p.why, j: p.j, msg: txResult(p, m, true) };
    txShow(null, 'import');
    return;
  }
  txDone(p, m);
}
function txDone(p, m) {
  const fail = txSave(m);
  txShow(fail ? { err: true, parts: [['txFailed', { why: fail }]] } : txResult(p, m), 'import');
}
// What an import did (or, asking first, would do): imported, skipped, left out or dropped by the limit, refused and why
function txResult(p, m, ask = false) {
  const j = p.j + m.j;
  const s = m.k === 1 ? '' : 's';
  const parts = [ask ? ['txCanImport', { k: m.k, s }] : m.k ? ['txImported', { k: m.k, s }] : ['txNone']];
  if (j) parts.push(['txSkipped', { j }]);
  if (m.capNew) parts.push(['txCapNew', { d: m.capNew, cap: HIST_CAP }]);
  if (m.capOld && !ask) parts.push(['txCapOld', { d: m.capOld, cap: HIST_CAP }]);
  if (p.why.length) parts.push(['txRejected', { m: p.why.length }]);
  const list = p.why.map(([n, T, bad]) => [isObj(T) && Number.isInteger(T.number) && Number.isInteger(T.length)
    ? ['txEntry', { j: n, k: T.number, len: T.length }] : ['txEntryBare', { j: n }], bad]);
  return { err: !ask && !m.k && !j, end: true, parts, list, ask: ask ? ['txAskWarn', { d: m.capOld, cap: HIST_CAP }] : null };
}
// A message key with values; a value that is itself [key, values] is translated too (so it follows the language)
const tKey = ([k, v = {}]) => t(k, Object.fromEntries(Object.entries(v).map(([a, b]) => [a, Array.isArray(b) ? tKey(b) : b])));
function txLine(m) {
  const s = m.parts.map(tKey).join(lang === 'zh' ? '；' : '; ');
  return `${s}${m.end ? (lang === 'zh' ? '。' : '.') : ''}`;
}
const txText = (m) => (m.ask ? `${txLine(m)} ${tKey(m.ask)}` : txLine(m));
function txMsgHtml(m) {
  const sep = lang === 'zh' ? '：' : ': ';
  const list = (m.list || []).slice(0, 5).map(([who, why]) => `<li>${esc(tKey(who) + sep + tKey(why))}</li>`);
  if ((m.list || []).length > 5) list.push(`<li>${esc(t('txMore', { n: m.list.length - 5 }))}</li>`);
  const ask = m.ask ? `<p class="err">${esc(tKey(m.ask))}</p><div class="actions">`
    + `<button class="btn" type="button" data-tact="import-ok">${esc(t('txAskOk', { d: m.ask[1].d }))}</button>`
    + `<button class="btn" type="button" data-tact="import-no">${t('txAskNo')}</button></div>` : '';
  return `<div class="t-msgs${m.ask ? ' t-ask' : ''}"><p class="${m.err ? 'err' : 'flash'}">${esc(txLine(m))}</p>`
    + `${list.length ? `<ul>${list.join('')}</ul>` : ''}${ask}</div>`;
}
/* The lobby with its message (TOUR.msg; null: none, but say the question of an import waiting for a yes). The drawing
   replaces the button that was used, so the keyboard goes back to the new one (`focus`, its data-tact). */
function txShow(m, focus = null) {
  TOUR.msg = m;
  tourneyRender();
  const el = focus && $('tourney').querySelector(`[data-tact="${focus}"]`);
  if (el) el.focus({ preventScroll: true });
  const say = m || (TOUR.ask && TOUR.ask.msg);
  if (say) txSay(txText(say));
}
// Said by #t-live, after emptying it, so that the same message twice is said twice
let txSayT = 0;
function txSay(text) {
  const live = $('t-live');
  liveSay(live, '', '');
  clearTimeout(txSayT);
  txSayT = setTimeout(() => liveSay(live, '', text), 100);
}

/* ---------- events ---------- */
function tourneyClick(e) {
  // 导入's click on the file input below comes here too: nothing to do, and no drawing, which would replace the input
  // while its file picker is open (the file chosen would then go nowhere)
  if (e.target.id === 't-import-file') return;
  const tab = e.target.closest('[data-view]');
  if (tab) { // (a view's button in a page, such as an empty report's 去练习, is gone after it: see trainFocus)
    const entered = setView(tab.dataset.view);
    if (!tab.closest('.tabs')) { // a button in a page (an empty report's 去练习, My results' 查看练习报告): to the top
      window.scrollTo(0, 0);
      if (tab.dataset.view === 'train') trainFocus();
      else if (tab.dataset.view === 'report') { // no tab of its own: its heading, once the report is drawn
        Promise.resolve(entered).then(() => { const h = $('preport').querySelector('h2'); if (h && TOUR.view === 'report') h.focus({ preventScroll: true }); });
      } else { const b = $(`tab-${tab.dataset.view}`); if (b) b.focus({ preventScroll: true }); }
    }
    return;
  }
  const el = e.target.closest('[data-tact]');
  if (!el) { if (TOUR.armed) { TOUR.armed = ''; tourneyRender(); } return; }
  const a = el.dataset.tact;
  if (a === 'print') { window.print(); return; }
  if (a === 'export') { tourneyExport(); return; }
  if (a === 'import') { // a confirmation waiting for its second click lapses, as on any other click; then the picker
    if (TOUR.armed) { TOUR.armed = ''; tourneyRender(); }
    const f = $('t-import-file');
    if (f) f.click();
    return;
  }
  if (a !== 'abandon' && a !== 'start') TOUR.armed = '';
  if (a === 'export-all') { tourneyExportAll(); return; } // (an import waiting for a yes stays: this is its backup)
  if (a === 'import-ok' || a === 'import-no') {
    const ask = TOUR.ask;
    TOUR.ask = null;
    if (!ask) tourneyRender();
    else if (a === 'import-ok') txDone(ask, txMerge(ask.add)); // (merged again: the history as it is now)
    else txShow({ end: true, parts: [['txCancelled']] }, 'import');
    return;
  }
  TOUR.msg = null; TOUR.ask = null; // the lobby's messages about files last until the next thing done there
  if (a === 'length') { TOUR.length = Number(el.dataset.n); save('tourneyLength', TOUR.length); TOUR.number = null; tourneyRender(); return; }
  if (a === 'stack') { TOUR.stack = Number(el.dataset.n); save('tourneyStack', TOUR.stack); tourneyRender(); return; }
  if (a === 'start') { tourneyStart(); return; }
  if (a === 'resume') { tourneyResume(); return; }
  if (a === 'abandon') { tourneyAbandon(); return; }
  if (a === 'lobby') { TOUR.state = 'lobby'; TOUR.report = null; TOUR.rmsg = null; tourneyRender(); return; }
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
  moveKey(e, panel);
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
    if (e.target.id === 't-style') { TOUR.style = e.target.value; save('tourneyStyle', TOUR.style); TOUR.number = null; tourneyRender(); }
    if (e.target.id === 't-import-file') tourneyImport(e.target);
  });
  window.addEventListener('beforeprint', tourneyBeforePrint);
  window.addEventListener('afterprint', tourneyAfterPrint);
  document.addEventListener('pointerdown', () => { if (TPRINT.details) tourneyAfterPrint(); }, true); // (no afterprint came)
  $('lang').addEventListener('click', () => tourneyRender()); // app.js switches the language first
  if (location.hash === '#tourney') TOUR.view = 'tourney';
  tourneyBody();
  $('tourney').hidden = TOUR.view !== 'tourney';
  $('preport').hidden = TOUR.view !== 'report';
  tourneyTabs();
  if (TOUR.view === 'tourney') tourneyEnter(); // (the practice report starts itself: web/practice.js)
}
tourneyInit();
