/* Practice report (练习报告): a report on what you practised, like the challenge's report but more exact.

   Every practice answer is kept in this browser (web/app.js logAnswer): localStorage practiceLog = {bot: [[time (ms),
   hand id, action index (q[0]), kind fold|check|call|bet|raise, to (bb, or null), 'h' whole hand | 's' single spot],
   ...]}, oldest first; an entry imported from another browser's file has a 7th field, 'i'. This file works the rest
   out again from the data, the way the challenge report does for a decision still on the record, so practice and
   challenge answers are graded by the same rules:
   - Pluribus's own action at the spot: every practice spot is a decision it really faced;
   - the GTO answer where the spot is solved (heads-up postflop), your action matched to the nearest solver option
     (app.js gtoAnswer), and the EV each choice gives up;
   - the pros model's mix and Pluribus's preflop chart for the hand (PokerEngine.spotRefs, as the challenge's replay
     has them);
   then web/tourney.js's gradeDecision (and pluribusGrade for Pluribus's own choice). Each spot is worked out once (a
   spot answered twice is not worked out again), and each distinct answer at a spot once. An answer at a spot
   answered before is a repeat (the mistakes book, 再练这题, a spot dealt again): the headline shares, progress by
   day and the GTO comparison take first answers only, and the style's z counts Pluribus's one action at a spot once.
   It runs after web/tourney.js and uses its grading, drawing, printing and file helpers; the challenge library
   (tourneyLib: the pros model, every hand by id) is loaded when the report opens. The report compares with Pluribus,
   so it covers the Pluribus log. Sections: the head (how many answers over which days, why this is more exact and its
   limits, practice from before the log), progress by day, the GTO spots against Pluribus, grades, style by kind of
   spot, bet sizes, leaks, recent answers; print / save as PDF, JSON export and import ("files" below), and clearing
   the log. */
'use strict';

Object.assign(T.zh, {
  prHead: '练习报告', prBack: '← 回到练习',
  prLoading: '正在载入题库和职业玩家模型…',
  prLoadError: '载入数据失败了，刷新页面再试一次。',
  prComputeError: '计算这份报告时出错了。再试一次；还是不行的话，请点页面最下面的“反馈问题”告诉我们。',
  prRetry: '再试一次',
  prComputing: '正在计算 {n} 个回答…（{p}）',
  prPrintHead: '练习报告 · {n} 个回答',
  prLead: '{n} 个回答，从{from}到{to}，练了 {d} 天；{g} 个在有 GTO 解的题上（其中 {e} 个按 GTO 评）。',
  prLead1: '{n} 个回答，都在{from}；{g} 个在有 GTO 解的题上（其中 {e} 个按 GTO 评）。',
  prLeadRep: '其中 {r} 个是重做以前答过的题（错题本、再练这题，或者又抽到了）：下面的比例、每天的进步和 GTO 的比较只算每道题第一次的回答。',
  prExact: '这份报告比挑战赛的更准：练习的每一题都是 Pluribus 当年真正面对过的局面，它在那里怎么打的有记录；单挑翻后的题大多有 GTO 解，能直接算出你的选择少赢多少。评价的规则和挑战赛一样。',
  prLimits: '也有局限：Pluribus 在一道题上的动作只是它混合策略里的一次（翻前有它的频率表，翻后只有这一次）；GTO 只覆盖单挑翻后的题；求解本身也有误差，在这些题上平均约为底池的 {acc}。',
  prLimits0: '也有局限：Pluribus 在一道题上的动作只是它混合策略里的一次（翻前有它的频率表，翻后只有这一次）；GTO 只覆盖单挑翻后的题；求解本身也有误差。',
  prEarlier: '不在逐题记录里的练习（开始记录之前的，或者已经清空、超出上限的）只存了每条街的总数，没法逐题评，所以不在这份报告里：{list}。',
  prEarlierSt: '{street} {n} 题（和 Pluribus 同类 {p}）',
  prOther: '{bot} 的 {n} 个练习记录不在这份报告里：报告只和 Pluribus 比。',
  prUnknown: '{n} 个回答的题在现在的题库里找不到了或者变了（题库更新过），没有算进来。',
  prUnreadable: '记录里有 {n} 条读不出来（格式不对），没有算进来。',
  // the tiles
  prTAcc: '评为最佳或合理', prTAccEv: '按 GTO 评的 {a}（{n} 个）', prTAccFreq: '按频率评的 {a}（{n} 个）',
  prTSame: '和 Pluribus 同类动作', prTSamePre: '翻前 {a}', prTSamePost: '翻后 {a}',
  prTGto: '有 GTO 解的题，平均每题少赢', prTGtoBig: '底池的 {x}', prTGtoSub: 'Pluribus 在同样的 {n} 题上：底池的 {y}',
  prTGtoNone: '还没有按 GTO 评的回答',
  // progress by day
  prDaysHead: '每天的进步',
  prDaysCap: '横轴是练习的日子（没练的日子不占位置），纵轴是当天回答里的比例；下面的色条是当天回答的评价分布。只算每道题第一次的回答：重做以前答过的题不算在线和色条里（个数在提示和下面的表里），只重做的日子不在图上。不到 {low} 个回答的日子只能看个大概：线画成点线，圆点是空心的，色条窄一半。',
  prLnGood: '评为最佳或合理', prLnSame: '和 Pluribus 同类动作', prEndGood: '最佳/合理', prEndSame: '同 Pluribus',
  prLowKey: '不到 {low} 个回答的日子', prEndLow: '{name} {v}（这天 {n} 个回答）',
  prDaysAria: '每天的进步图。左右方向键逐天查看。',
  prTipN: '{n} 个回答', prTipLow: '不到 {low} 个回答：只能看个大概', prTipRep: '另有 {r} 个重做以前答过的题，不算在内',
  prTipEv: '按 GTO 评的 {n} 个，平均少赢底池的 {x}', prTipNoEv: '这天没有按 GTO 评的回答',
  prDaysTable: '按天的数字', prDaysCols: ['日期', '回答（第一次）', '最佳或合理', '同 Pluribus', 'GTO 平均少赢', '重做'],
  // the GTO spots
  prGtoHead: '有 GTO 解的题：你和 Pluribus 各少赢多少',
  prGtoCap: '只算按 GTO 评的回答，每道题第一次的，按回答的先后排；纵轴是累计少赢的 EV（bb）。Pluribus 的线是它当年在同样这些题上的选择，按同样的解算。',
  prGtoYou: '你', prGtoPlu: 'Pluribus，同样的题', prGtoAxis: '题',
  prGtoAria: '累计少赢的 EV 图。左右方向键逐题查看。',
  prGtoTipHead: '第 {k} 题 · {date}', prGtoTipCum: '累计', prGtoTipThis: '这一题：你少赢 {a}，Pluribus {b}',
  prGtoLine: '同样的 {n} 题：你一共少赢 {a}（平均每题底池的 {p}），Pluribus {b}（{q}）。',
  prGtoSkip: '另有 {n} 个回答在有 GTO 解的题上，但你的下注尺度和 GTO 算过的差得太多（超过 35%），按频率评，没算在这里。',
  prGtoRep: '另有 {n} 个按 GTO 评的回答是重做以前答过的题，没算在这里。',
  prGtoNone: '还没有按 GTO 评的回答。只有单挑翻后的题有 GTO 解：练习里选“有 GTO 解的题”模式，可以专门练这些。',
  prGtoTable: '按题的数字：少赢最多的 {k} 题', prGtoTableAll: '按题的数字',
  prGtoCols: ['题', '你这题少赢', 'Pluribus 这题', '你累计', 'Pluribus 累计', '日期', '手牌和类别'],
  prGtoTableNote: '少赢最多的几题就是图里你那条线跳得最高的地方。“题”是它在横轴上的位置。每一题的数字也在下面“最近的回答”里。',
  prGtoTableNoteAll: '“题”是它在横轴上的位置。',
  // grades
  prGradesHead: '评价', prCounts: '全部 {n} 个回答：',
  prLyHead: '两层评价：理论和实战',
  prLyLead: '{n} 个回答是单挑翻后面对下注时的跟注或弃牌：按理论（GTO）和按实战（对手的统计打法）分别评。',
  prLyCols: ['', '实战正确', '实战错误'], prLyRows: ['理论正确', '理论错误', '没有 GTO 解'],
  prLyAgree: '两层一致 {a}；理论错、实战对 {b}；理论对、实战错 {c}。两个选择相差不到底池 2% 的，两层都算对。',
  prLyRiver: '河牌的跟注：{n} 次，按对手的统计范围平均正确的概率 {p}，期望赢 {e} 次；这一次实际赢了 {w} 次。河牌的弃牌：{f} 次，其中 {k} 次跟注本来会赢。',
  prLyListA: '理论错、实战对（对手群体在这里诈唬偏多，或者跟得偏松）',
  prLyListB: '理论对、实战错',
  prLyItem: '{spot} · 你{act} · 实战：胜率 {eq}，需要 {need}，跟注 {ev}',
  prLyNone: '还没有这样的回答。单挑翻后面对下注的题才有实战层。',
  prLyNote: '实战层把对手可能的每一手牌按职业玩家模型在这条行动线上会怎么打来加权，算你对这个范围的胜率，和底池赔率比；转牌、翻牌只算发完牌的胜率，不算之后的下注。“这一次”只是一次的结果：长期看，跟注正确的次数应该接近期望。',
  prGradesCols: ['街', '依据', '回答', '准确率'], prBasis: { ev: '按 GTO', freq: '按频率' }, prAll: '全部',
  prGradesNote: '每个回答按 GTO 算的少赢多少评，按当时底池的比例：不到 0.5% 是最佳；不到 2%、或者 GTO 自己至少 10% 的时候也这样打，是合理；不到 8% 是小失误，不到 25% 是失误，再多是大错。'
    + '没有 GTO 解的题（翻前、多人底池，还有少数没解的单挑题），还有下注尺度和 GTO 算过的差得太多的回答，按 Pluribus 和职业玩家多常这样打来评（“按频率”，空心标记）：没那么确定，最差只评到失误。准确率是评为最佳或合理的比例。规则和挑战赛一样。这里算全部回答，重做的也算。',
  // style
  prStyleHead: '风格：每类题和 Pluribus 比',
  prStyleCols: ['题的类别', '你', 'Pluribus（同样的题）', 'GTO（有解的题）'],
  prStyleNote: '每格是下注加注 / 跟注或过牌 / 弃牌的比例，括号里是回答数。Pluribus 一列是它当年在同样这些题上的实际动作（每题一次）；GTO 一列是求解器拿你这手牌的频率，只算有解的题，下面一行小字是你在这些有解的题上的比例。'
    + '标红、前面带“!”的格子和你差得又多（至少 10 个百分点）又有把握（|z| ≥ 2）；GTO 一列是和你在有解的题上的比例比。',
  prStyleGtoYou: '你：{mix}',
  prLoose: '松紧：在能弃牌的 {n} 道翻前题里，你入池 {a}，Pluribus {b}（z = {z}）',
  prAgg: '激进：在你和 Pluribus 都没弃牌的 {n} 题里，你下注或加注 {a}，Pluribus {b}（z = {z}）',
  prStyleVerdict: '和 Pluribus 比，你打得{x}。', prAnd: '、',
  prLooser: '更松', prTighter: '更紧', prMoreAgg: '更激进', prLessAgg: '更被动',
  prStyleSame: '和 Pluribus 比，松紧和激进还看不出明显差别。',
  prStyleZ: 'z 表示有多确定：按每题的方差算（翻前用 Pluribus 的频率表，翻后至少按 10% / 90% 的混合算），绝对值到 2 才算有把握。一道题答了几次，Pluribus 在那里还是只有一次动作，所以这几次一起算（答 k 次，方差算 k + k² 份），重做不会让差别显得更有把握。上面的结论要差得够多（松紧 4 个百分点，激进 5 个），又有把握；“看不出明显差别”可能是证据还不够，也可能本来就差不多。',
  // bet sizes
  prSizeHead: '下注尺度',
  prSizeCap: '同样是你回答过的题：你下注或加注时的尺度，和 Pluribus 在这些题上下注或加注时的尺度。下注按占底池的比例算；加注按“加注幅度 ÷ 跟注后的底池”算（和练习里一样）。分布一栏里，条是中间一半的尺度，点是中位数。',
  prSizeCols: ['街', '谁', '中位数', '中间一半', '次数', '分布（0–200%）'],
  prSizeNone: '还没有下注或加注的回答。', prYou: '你',
  // leaks
  prLeaksHead: '漏洞',
  prLeakEv: '按 GTO 平均每题少赢底池的 {p}，Pluribus 在同样的题上 {q}（{n} 题，你一共比它多少赢 {x}）',
  prLeakFreq: '你{act} {a}，Pluribus {b}（{n} 题，z = {z}）',
  prLeakGto: '你{act} {a}，GTO {b}（{n} 题有解，z = {z}）',
  prLeakCheap: '按 GTO 算代价不大：每题只比 Pluribus 多少赢底池的 {p}（{n} 题）',
  prLeaksNote: '带 EV 的几条按 GTO 比 Pluribus 多少赢的排（同样的题，只算按 GTO 评的回答，平均每题至少多 1% 底池）；其余几条是频率上的差别（至少差 10 个百分点，|z| ≥ 2），z 越大越确定：翻后的类别有至少 8 题有解时和 GTO 的频率比，否则和 Pluribus 的实际动作比。按 GTO 算代价不大的差别（每题比 Pluribus 多少赢不到 1% 底池）排在最后，并注明。“练这类题”会让练习只出这一类题。',
  // recent answers
  prRecentHead: '最近的回答', prShown: '最近 {k} 个，共 {n} 个', prMore: '再显示 {k} 个', prRedo: '再练这题',
  prRedoAria: '再练这题：{spot}', prPractiseAria: '练这类题：{cat}',
  prMode: { h: '整手', s: '单题' }, prRepTag: '重做',
  prRowHand: '第 {id} 手 · {pos}',
  prRowOpp: '对手\u00a0{list}', prHandMore: '整手牌', prHandMoreSr: '：第 {id} 手', prHoles: '底牌',
  prRowGto: 'GTO：{mix}', prRowPlu: 'Pluribus 少赢 {b}（{g}）', prRowOff: '这个点偏离 GTO 的均衡路径，它的结论没那么可靠',
  // files and clearing
  prExport: '导出（.json）', prImport: '导入（.json）', prClear: '清空练习记录', prClearAsk: '再点一次，确认清空',
  prClearWarn: '会删掉这个浏览器里的 {n} 个练习记录（每条街的总成绩和错题本不受影响），删了就找不回来。想留着，先点“导出”。',
  prCleared: '清空了 {n} 个练习记录', prExported: '已导出 {n} 个回答：{name}',
  prImported: '从 {name} 导入了 {k} 个回答', prImpNone: '没有导入新的回答', prImpSkipped: '{j} 个已经有了，跳过',
  prImpRejected: '{m} 个不能导入（{why}）', prImpCapNew: '文件里有 {d} 个比最近 {cap} 个还早，没有导入（只保存最近 {cap} 个）',
  prImpCapOld: '这里最早的 {d} 个移出了记录（只保存最近 {cap} 个）',
  prImpFailed: '导入失败：{why}。练习记录没有改动',
  prWhy: { shape: '格式不对', unknown: '题库里没有这道题', illegal: '那道题不能这样打' }, prWhySep: '、',
  prWhyBadJson: '这不是有效的 JSON 文件', prWhyNotOurs: '这不是 PokerLab 的练习记录文件',
  prWhyChallenges: '这是挑战赛的战绩文件，要在挑战赛大厅里导入',
  prWhyMistakes: '这是错题本文件，要在练习页下面的“错题本备份与同步”里导入',
  prWhyNewer: '文件来自更新版本的 PokerLab（格式版本 {v}），刷新页面再试', prWhyEmpty: '文件里没有练习记录',
  prWhyBot: '这是 {bot} 的练习记录，这份报告只收 Pluribus 的', prWhyNoneOk: '没有一个回答能导入（{why}）',
  prWhyRead: '读不了这个文件（{err}）', prWhyNoLib: '题库还没载入',
  // the empty report
  prEmpty: '还没有逐题的练习记录。',
  prEmptyNote: '从这一版起，练习里的每个回答（整手和单题都算，跳过的不算）都会记在这个浏览器里，最多保存最近 20,000 个。练得越多，这份报告就越完整：每天的进步、按 GTO 和 Pluribus 的评价、每类题的风格、下注尺度、漏洞，还有每个回答的评价。',
  prGoPractise: '去练习 →', prEmptyImport: '在别的设备上导出过练习记录，可以在这里导入。',
});
Object.assign(T.en, {
  prHead: 'Practice report', prBack: '← Back to practice',
  prLoading: 'Loading the hands and the pros model…',
  prLoadError: 'Could not load the data. Reload the page and try again.',
  prComputeError: 'Something went wrong while working out this report. Try again; if it still fails, please tell us with "Report a problem" at the foot of the page.',
  prRetry: 'Try again',
  prComputing: 'Working through {n} answers… ({p})',
  prPrintHead: 'Practice report · {n} answers', prPrintHead_1: 'Practice report · 1 answer',
  prLead: '{n} answers from {from} to {to}, on {d} days; {g} at spots with a GTO answer ({e} of them graded by GTO).',
  prLead1: '{n} answers, all on {from}; {g} at spots with a GTO answer ({e} of them graded by GTO).',
  prLead1_1: '1 answer, on {from}; {g} at spots with a GTO answer ({e} of them graded by GTO).',
  prLeadRep: '{r} of them repeat spots you had answered before (the mistakes book, Practise again, or dealt again): the shares below, progress by day and the GTO comparison count only your first answer at each spot.',
  prLeadRep_1: '1 of them repeats a spot you had answered before (the mistakes book, Practise again, or dealt again): the shares below, progress by day and the GTO comparison count only your first answer at each spot.',
  prExact: 'This report is more exact than a challenge report: every practice spot is a decision Pluribus really faced, so what it did there is on record, and most heads-up postflop spots have a GTO answer that says what your choice gives up. Grades follow the challenge\'s rules.',
  prLimits: 'It has limits: Pluribus\'s action at a spot is one sample of a mixed strategy (preflop its chart gives the frequencies; postflop there is only that one action); GTO covers heads-up postflop spots only; and the solves have their own error, about {acc} of the pot on these spots.',
  prLimits0: 'It has limits: Pluribus\'s action at a spot is one sample of a mixed strategy (preflop its chart gives the frequencies; postflop there is only that one action); GTO covers heads-up postflop spots only; and the solves have their own error.',
  prEarlier: 'Practice not in the answer log (from before it began, or cleared, or beyond its limit) kept only totals per street, which cannot be graded answer by answer, so it is not in this report: {list}.',
  prEarlierSt: '{street} {n} ({p} like Pluribus)',
  prOther: 'The {n} answers on {bot} are not in this report, which compares with Pluribus only.',
  prOther_1: 'The 1 answer on {bot} is not in this report, which compares with Pluribus only.',
  prUnknown: '{n} answers are at spots the current data no longer has, or has changed (it was rebuilt), so they are left out.',
  prUnknown_1: '1 answer is at a spot the current data no longer has, or has changed (it was rebuilt), so it is left out.',
  prUnreadable: '{n} entries in the log cannot be read, so they are left out.',
  prUnreadable_1: '1 entry in the log cannot be read, so it is left out.',
  prTAcc: 'Graded best or good', prTAccEv: 'by GTO {a} ({n})', prTAccFreq: 'by frequency {a} ({n})',
  prTSame: 'Same kind of action as Pluribus', prTSamePre: 'preflop {a}', prTSamePost: 'postflop {a}',
  prTGto: 'GTO spots: EV given up per answer', prTGtoBig: '{x} of the pot', prTGtoSub: 'Pluribus on the same {n}: {y} of the pot',
  prTGtoNone: 'No answers graded by GTO yet',
  prDaysHead: 'Progress by day',
  prDaysCap: 'Across: the days you practised (days without practice take no room). Up and down: shares of that day\'s answers. The bars below split each day\'s answers by grade. Only your first answer at each spot counts: repeats of spots answered before are left out of the lines and bars (how many is in the tooltip and the table below), and a day of repeats only is not drawn. Read days with fewer than {low} answers roughly: their lines are dotted, their dots hollow and their bars half as wide.',
  prLnGood: 'graded best or good', prLnSame: 'same kind of action as Pluribus', prEndGood: 'best/good', prEndSame: 'like Pluribus',
  prLowKey: 'days with fewer than {low} answers', prEndLow: '{name} {v} ({n} answers that day)', prEndLow_1: '{name} {v} (1 answer that day)',
  prDaysAria: 'Progress chart. Left and right arrow keys step through the days.',
  prTipN: '{n} answers', prTipN_1: '1 answer', prTipLow: 'fewer than {low} answers: read it roughly',
  prTipRep: '{r} more repeated spots answered before, left out', prTipRep_1: '1 more repeated spot answered before, left out',
  prTipEv: '{n} graded by GTO: {x} of the pot given up on average', prTipNoEv: 'none graded by GTO this day',
  prDaysTable: 'The numbers by day', prDaysCols: ['Day', 'First answers', 'Best or good', 'Like Pluribus', 'GTO loss (avg)', 'Repeats'],
  prGtoHead: 'GTO spots: what you and Pluribus gave up',
  prGtoCap: 'Only the answers graded by GTO, your first at each spot, in the order you gave them. Up and down: the EV given up so far (bb). Pluribus\'s line is its own choice at the same spots, by the same solves.',
  prGtoYou: 'you', prGtoPlu: 'Pluribus, same spots', prGtoAxis: 'answer',
  prGtoAria: 'Chart of the EV given up. Left and right arrow keys step through the answers.',
  prGtoTipHead: 'Answer {k} · {date}', prGtoTipCum: 'so far', prGtoTipThis: 'this one: you gave up {a}, Pluribus {b}',
  prGtoLine: 'On the same {n} answers you gave up {a} in all ({p} of the pot per answer), Pluribus {b} ({q}).',
  prGtoLine_1: 'On that one answer you gave up {a} ({p} of the pot), Pluribus {b} ({q}).',
  prGtoSkip: '{n} more answers at solved spots used a bet size over 35% away from any size GTO tried; they are graded by frequency and left out here.',
  prGtoSkip_1: '1 more answer at a solved spot used a bet size over 35% away from any size GTO tried; it is graded by frequency and left out here.',
  prGtoRep: '{n} more answers graded by GTO repeated spots answered before and are left out here.',
  prGtoRep_1: '1 more answer graded by GTO repeated a spot answered before and is left out here.',
  prGtoNone: 'No answers graded by GTO yet. Only heads-up postflop spots are solved: the mode "Spots with a GTO answer" practises just those.',
  prGtoTable: 'The numbers by answer: the {k} that gave up the most', prGtoTableAll: 'The numbers by answer',
  prGtoCols: ['Answer', 'You gave up', 'Pluribus', 'You so far', 'Pluribus so far', 'Day', 'Hand and kind of spot'],
  prGtoTableNote: 'The answers that gave up the most are where your line in the chart jumps highest. "Answer" is its place along the chart. Every answer\'s numbers are also in "Recent answers" below.',
  prGtoTableNoteAll: '"Answer" is its place along the chart.',
  prGradesHead: 'Grades', prCounts: 'All {n} answers:',
  prLyHead: 'Two layers: theory and practice',
  prLyLead: '{n} answers are calls or folds facing a bet after the flop, heads-up: graded by theory (GTO) and by practice (how opponents really play) apart.',
  prLyCols: ['', 'Practice: right', 'Practice: wrong'], prLyRows: ['Theory: right', 'Theory: wrong', 'No GTO answer'],
  prLyAgree: 'The layers agree {a}; theory wrong, practice right {b}; theory right, practice wrong {c}. Where the choices differ by under 2% of the pot, both layers count either as right.',
  prLyRiver: 'River calls: {n}, right {p} of the time on average against the opponents\' statistical ranges, so {e} wins expected; {w} won this time. River folds: {f}, of which a call would have won {k}.',
  prLyListA: 'Theory wrong, practice right (opponents bluff more here, or call too loosely)',
  prLyListB: 'Theory right, practice wrong',
  prLyItem: '{spot} · you {act} · practice: equity {eq}, needs {need}, a call {ev}',
  prLyNone: 'No such answers yet. Only spots facing a bet after the flop, heads-up, have the practical layer.',
  prLyNote: 'The practical layer weights every hand the opponent could hold by how the pros model plays this line with it, and sets your equity against that range beside the price of a call; on the turn and the flop it counts the cards to come only, not the betting after. "This time" is one result: over many hands, the calls that win should come near the expected number.',
  prGradesCols: ['Street', 'Basis', 'Answers', 'Accuracy'], prBasis: { ev: 'by GTO', freq: 'by frequency' }, prAll: 'All',
  prGradesNote: 'Each answer is graded by the EV it gives up by GTO, as a share of the pot then: under 0.5% is best; under 2%, or a play GTO itself makes at least 10% of the time, is good; under 8% an inaccuracy, under 25% a mistake, more a blunder. '
    + 'Spots GTO has no answer for (preflop, multiway pots, and a few heads-up spots without a solve), and bet sizes far from any GTO tried, are graded by how often Pluribus and the pros make that choice ("by frequency", hollow markers): less certain, and never worse than a mistake. Accuracy is the share graded best or good. The rules are the challenge\'s. Every answer counts here, repeats too.',
  prStyleHead: 'Style: each kind of spot against Pluribus',
  prStyleCols: ['Kind of spot', 'You', 'Pluribus (same spots)', 'GTO (solved spots)'],
  prStyleNote: 'Each cell is bet or raise / call or check / fold, with the number of answers in brackets. The Pluribus column is what it actually did at these same spots (one action each); the GTO column is the solver\'s frequency with your hand, on solved spots only, with your own mix on those spots under it. '
    + 'Red cells marked "!" differ from yours both by a lot (10 points or more) and surely (|z| ≥ 2); in the GTO column, from yours on the solved spots.',
  prStyleGtoYou: 'you: {mix}',
  prLoose: 'Looseness: at {n} preflop spots where you could fold, you put money in {a} of the time, Pluribus {b} (z = {z})',
  prLoose_1: 'Looseness: at 1 preflop spot where you could fold, you put money in {a} of the time, Pluribus {b} (z = {z})',
  prAgg: 'Aggression: at {n} spots where neither you nor Pluribus folded, you bet or raised {a} of the time, Pluribus {b} (z = {z})',
  prAgg_1: 'Aggression: at 1 spot where neither you nor Pluribus folded, you bet or raised {a} of the time, Pluribus {b} (z = {z})',
  prStyleVerdict: 'Against Pluribus, you play {x}.', prAnd: ' and ',
  prLooser: 'looser', prTighter: 'tighter', prMoreAgg: 'more aggressively', prLessAgg: 'more passively',
  prStyleSame: 'Against Pluribus: no clear difference in looseness or aggression yet.',
  prStyleZ: 'z says how sure a gap is, from each spot\'s variance (preflop from Pluribus\'s chart, postflop at least that of a 10% / 90% mix); from 2 up it is fairly sure. A spot you answered several times still has one action of Pluribus\'s, so those answers count together (k answers: k + k² times one answer\'s variance), and repeats do not make a gap look surer. A verdict above needs a gap that is both large enough (4 points for looseness, 5 for aggression) and sure; "no clear difference" can mean too little evidence as well as none.',
  prSizeHead: 'Bet sizes',
  prSizeCap: 'At the spots you answered: your sizes when you bet or raised, and Pluribus\'s when it did. A bet is a share of the pot; a raise is the raise increment ÷ the pot after calling (as in practice). In the spread, the bar is the middle half of the sizes and the dot the median.',
  prSizeCols: ['Street', 'Who', 'Median', 'Middle half', 'Count', 'Spread (0–200%)'],
  prSizeNone: 'No answers with a bet or raise yet.', prYou: 'You',
  prLeaksHead: 'Leaks',
  prLeakEv: '{p} of the pot given up per answer by GTO, Pluribus {q} at the same spots ({n} answers; {x} more than Pluribus in all)',
  prLeakFreq: 'you {act} {a}, Pluribus {b} ({n} answers, z = {z})',
  prLeakGto: 'you {act} {a}, GTO {b} ({n} solved answers, z = {z})',
  prLeakCheap: 'by GTO it costs little: {p} of the pot per answer beyond Pluribus ({n} answers)',
  prLeaksNote: 'Leaks with an EV are ranked by what GTO says you gave up beyond Pluribus at the same spots (answers graded by GTO, at least 1% of the pot more per answer). The rest are frequency gaps (10 points or more, |z| ≥ 2; a bigger z is surer): postflop against GTO\'s mix where at least 8 answers of the kind are solved, otherwise against what Pluribus did. Gaps that GTO says cost little (under 1% of the pot per answer beyond Pluribus) come last, marked. "Practise these" makes practice deal only that kind of spot.',
  prRecentHead: 'Recent answers', prShown: 'The latest {k} of {n}', prMore: 'Show {k} more', prRedo: 'Practise again',
  prRedoAria: 'Practise again: {spot}', prPractiseAria: 'Practise these: {cat}',
  prMode: { h: 'whole hand', s: 'single spot' }, prRepTag: 'repeat',
  prRowHand: 'Hand {id} · {pos}',
  prRowOpp: 'vs\u00a0{list}', prHandMore: 'The whole hand', prHandMoreSr: ': hand {id}', prHoles: 'Hole cards',
  prRowGto: 'GTO: {mix}', prRowPlu: 'Pluribus gave up {b} ({g})', prRowOff: 'off GTO\'s equilibrium path, so its answer is less reliable here',
  prExport: 'Export (.json)', prImport: 'Import (.json)', prClear: 'Clear the log', prClearAsk: 'Click again to clear',
  prClearWarn: 'This deletes the {n} answers logged in this browser (the totals per street and your mistakes stay), for good. To keep them, export first.',
  prClearWarn_1: 'This deletes the 1 answer logged in this browser (the totals per street and your mistakes stay), for good. To keep it, export first.',
  prCleared: 'Cleared {n} logged answers', prExported: 'Exported {n} answers: {name}',
  prCleared_1: 'Cleared 1 logged answer', prExported_1: 'Exported 1 answer: {name}',
  prImported: 'Imported {k} answers from {name}', prImported_1: 'Imported 1 answer from {name}', prImpNone: 'Nothing new imported', prImpSkipped: 'skipped {j} already here',
  prImpRejected: '{m} could not be imported ({why})', prImpCapNew: '{d} from the file are older than your latest {cap} and were left out (the log keeps the latest {cap})',
  prImpCapNew_1: '1 from the file is older than your latest {cap} and was left out (the log keeps the latest {cap})',
  prImpCapOld: 'the oldest {d} here were dropped (the log keeps the latest {cap})', prImpCapOld_1: 'the oldest one here was dropped (the log keeps the latest {cap})',
  prImpFailed: 'Import failed: {why}. Your log is unchanged',
  prWhy: { shape: 'malformed', unknown: 'not a spot in the data', illegal: 'not a possible action there' }, prWhySep: ', ',
  prWhyBadJson: 'not a valid JSON file', prWhyNotOurs: 'not a PokerLab practice file',
  prWhyChallenges: 'this is a challenges file: import it in the challenge lobby',
  prWhyMistakes: 'this is a mistakes file: import it under "Back up and sync your mistakes" on the practice page',
  prWhyNewer: 'the file comes from a newer version of PokerLab (format version {v}); reload the page and try again', prWhyEmpty: 'the file has no answers',
  prWhyBot: 'these are answers on {bot}; this report takes Pluribus\'s only', prWhyNoneOk: 'no answer in it can be imported ({why})',
  prWhyRead: 'could not read the file ({err})', prWhyNoLib: 'the hands have not loaded',
  prEmpty: 'No practice answers logged yet.',
  prEmptyNote: 'From this version on, every practice answer (whole hands and single spots; skips do not count) is logged in this browser, the latest 20,000 kept. The more you practise, the fuller this report gets: progress by day, grades by GTO and by Pluribus, your style in each kind of spot, bet sizes, leaks, and a grade for every answer.',
  prGoPractise: 'Go practise →', prEmptyImport: 'Exported your answers on another device? Import them here.',
});

const PR_FORMAT = 'pokerlab-practice';
const PR_VERSION = 1;
const PR_LOW = 10; // a day with fewer answers is marked as rough (dotted steps, hollow dots, a column half as wide)
const PR_PAGE = 50; // recent answers shown at a time
const PR_KIND = { f: 'fold', x: 'check', c: 'call', b: 'bet', r: 'raise' };
const PR_LETTER = { fold: 'f', check: 'x', call: 'c', bet: 'b', raise: 'r' };
const PR_KINDS = new Set(Object.keys(PR_LETTER)); // a log entry's kinds (a Set, so that 'toString' and the like are not one)
const PR_SLICE = 40; // ms of work at a time while working through a long log, between which the page responds
const PR_GROUP = { f: 'f', x: 'c', c: 'c', b: 'r', r: 'r', A: 'r' }; // a solver option's group
const PR_BOTS = { pluribus: 'Pluribus', deepstack: 'DeepStack' }; // (a bot whose data the page has not loaded)
const PR_DIR = { f: ['fold-too-much', 'fold-too-little'], c: ['call-too-much', 'call-too-little'], r: ['too-aggressive', 'too-passive'] };
const PR = {
  bot: 'pluribus', // the report compares with Pluribus: its record, its chart, the pros of its games
  spots: new Map(), // `${hand id}|${action index}` -> the spot's facts (null: not in the data), see prSpot
  answers: new Map(), // `${spot}|${kind}|${to}` -> the answer as a graded decision, see prAnswer
  data: null, // { key, log, rows, A, others }: the report's numbers for the log as last read
  busy: null, // { done, total } while working through a long log
  job: 0, // the latest computation (an older one stops when a newer one starts)
  page: PR_PAGE, // recent answers on show
  armed: false, // 清空练习记录 waits for its second click
  msg: null, // what an export, an import or clearing did: { err, parts: [[key, values]] }
  err: '', // a message key: the data did not load
  timing: null, // ms of main-thread work, for checking the tab opens quickly: { log, rows, agg, html, charts, total }
};
const prN = (x) => Number(x).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en');
// t() with English singulars: a key's form `${key}_1` (T.en only) when its count is 1 ("1 answer", not "1 answers")
const prOne = (key, count) => (Number(count) === 1 && T[lang][`${key}_1`] != null ? `${key}_1` : key);
const tn = (key, count, vars) => t(prOne(key, count), vars);
const prZero = () => Object.fromEntries(GRADES.map((g) => [g, 0]));
const prSum = (c) => GRADES.reduce((n, g) => n + c[g], 0);
const prPvar = (p) => Math.max(p * (1 - p), 0.09); // the challenge's floor (engine.js pvar): at least a 10% / 90% mix
const prR1 = (x) => Math.round(10 * x) / 10;
const prR3 = (x) => Math.round(1000 * x) / 1000;
const prRcf = (m) => (m ? { r: prR3(m.r), c: prR3(m.c), f: prR3(m.f) } : null);
const prClampZ = (diff, v) => (v > 1e-9 ? prR1(Math.max(-9, Math.min(9, diff / Math.sqrt(v)))) : 0);
const prDayKey = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }; // local
const prDayDate = (k) => new Date(Math.floor(k / 10000), (Math.floor(k / 100) % 100) - 1, k % 100);
// A day: "12月3日" / "Dec 3" (with the year when it is not this year), "12/3" for the chart's axis
function prDateText(k, { weekday = false, short = false } = {}) {
  const d = prDayDate(k);
  if (short) return `${d.getMonth() + 1}/${d.getDate()}`;
  const year = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { ...(year ? { year: 'numeric' } : {}),
    month: lang === 'zh' ? 'long' : 'short', day: 'numeric', ...(weekday ? { weekday: 'short' } : {}) });
}
// An answer's time: "12-23 14:05" (the year in front when it is not this year)
function prWhen(ms) {
  const d = new Date(ms);
  const y = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}-` : '';
  return `${y}${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
// A bet or raise as a share of the pot (%): a bet of the pot, a raise's increment of the pot after calling, as the
// record measures Pluribus's (pokerlab/phh.py bet_fraction, raise_fraction) and the trainer yours
const prSize = (q, to) => 100 * (q[4] > 0 ? (to - q[4]) / (q[1] + q[2]) : to / q[1]);
/* A logged answer as [kind, to], read as the trainer offers it now. At the big blind's option (nothing to call, but
   the street has the big blind's bet) the trainer used to offer bets: a bet to more than the street's bet there is a
   raise, and one to no more than it a check. */
function prKind(q, kind, to) {
  if (kind !== 'bet' || !(q[2] === 0 && q[4] > 0)) return [kind, to];
  return isNum(to) && to > q[4] + 1e-9 ? ['raise', to] : ['check', null];
}
function prQuant(xs, p) { // xs sorted
  const i = (xs.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return xs[lo] + (xs[hi] - xs[lo]) * (i - lo);
}

/* ---------- each answer, graded ---------- */
// The facts of a spot, worked out once: the hand and its quiz entry, Pluribus's action, the GTO node, the references
function prSpot(lib, id, idx) {
  const key = `${id}|${idx}`;
  let s = PR.spots.get(key);
  if (s !== undefined) return s;
  s = null;
  const h = lib.byId.get(id);
  const q = h && Array.isArray(h.q) ? h.q.find((x) => x[0] === idx) : null;
  if (q) {
    const a = h.a[idx];
    const node = h.g && h.g[idx] ? h.g[idx] : null;
    let gmix = null; // GTO's mix with this hand, by group
    if (node) {
      gmix = { r: 0, c: 0, f: 0 };
      node.a.forEach((o, j) => { gmix[PR_GROUP[o[0]]] += node.f[j]; });
    }
    // the practical layer (app.js renderLayers; cached with the practice view's): heads-up after the flop, facing a bet
    const prac = a[1] > 0 && PokerEngine.practical ? (PRACT.has(key) ? PRACT.get(key) : PRACT.set(key, PokerEngine.practical(lib, h, idx)).get(key)) : null;
    s = { key, h, q, a, prac: prac && !prac.multiway ? prac : null, street: a[1], pos: positions(h.p.length)[h.hero], refs: PokerEngine.spotRefs(lib, h, q),
      node, gmix, plu: [PR_KIND[a[2]], a[4]] };
  }
  PR.spots.set(key, s);
  return s;
}
/* An answer at spot s as a decision of the challenge's report (PokerEngine.report review, see web/tourney.js), graded
   by gradeDecision at the record's 100bb; worked out once for each kind and size at a spot. */
function prAnswer(s, kind, to) {
  const key = `${s.key}|${kind}|${to ?? ''}`;
  let x = PR.answers.get(key);
  if (x) return x;
  const { q, a, node } = s;
  const sized = kind === 'bet' || kind === 'raise';
  const amt = sized && isNum(to) ? to : 0;
  // Pluribus's very play: the same action, and a bet or raise within 20% of its size, or all-in like it (as the
  // challenge's engine keeps a hand on the record)
  const followed = PR_LETTER[kind] === a[2]
    && (!sized || Math.abs(amt - a[4]) <= 0.2 * a[4] + 1e-9 || (amt >= r2(q[3] + (q[4] - q[2])) - 1e-9 && a[6] === 1));
  const m = node ? gtoAnswer(s.h, q, kind, amt) : null;
  const d = { street: s.street, category: s.refs.category, you: [kind, amt], onRecord: true, followed, pluribus: s.plu,
    pot: q[1], toCall: q[2], gto: m ? { a: node.a, f: node.f, l: node.l, you: m.you, bot: node.t, acc: node.x } : null,
    evLoss: m && m.you >= 0 ? node.l[m.you] : null, pros: s.refs.pros, plu: s.refs.plu };
  const botLoss = node && node.t != null && node.l[node.t] != null ? node.l[node.t] : null;
  if (d.evLoss != null && botLoss != null) d.excess = r2(d.evLoss - botLoss);
  x = { d, g: gradeDecision(d, REC_STACK), pg: pluribusGrade(d), botLoss, k: actGroup(kind), kp: actGroup(s.plu[0]) };
  x.same = x.k === x.kp;
  PR.answers.set(key, x);
  return x;
}
const prLogKey = (log) => { const [a, z] = [log[0], log[log.length - 1]]; return JSON.stringify([log.length, a && a[0], z && z[0], z && z[1], z && z[2]]); };
// The log as stored: this bot's entries, the other bots' counts ([bot, entries]), and its key (prLogKey)
function prReadLog() {
  const t0 = performance.now();
  const all = practiceLog();
  const log = Array.isArray(all[PR.bot]) ? all[PR.bot] : [];
  const others = Object.entries(all).filter(([b, l]) => b !== PR.bot && Array.isArray(l) && l.length).map(([b, l]) => [b, l.length]);
  return { log, others, key: prLogKey(log), ms: performance.now() - t0 };
}
const prYield = () => new Promise((res) => setTimeout(res, 0)); // a new task: the page can respond and draw meanwhile

/* The log, graded and added up. A long log is worked through in slices of PR_SLICE ms (a spot new to the page can take
   a few ms: the pros model's equity check), so the page keeps responding; between them it shows 正在计算 … (x%).
   The adding up is a task of its own, and so is the drawing (practiceEnter). */
async function prCompute(read = null) {
  const job = ++PR.job;
  const { log, others, key, ms } = read || prReadLog();
  if (PR.data && PR.data.key === key) { PR.data.others = others; PR.timing = { log: ms, rows: 0, agg: 0 }; return PR.data; }
  const lib = TOUR.lib;
  const rows = [];
  let unknown = 0;
  let unreadable = 0;
  const seen = new Set(); // spots answered so far: an answer at one of them is a repeat
  const own = [0, 1, 2, 3].map(() => ({ n: 0, same: 0 })); // answers this browser logged itself, by street (prOwn)
  let mark = performance.now();
  let work = 0;
  for (let i = 0; i < log.length; i++) {
    const e = log[i];
    // only an entry as app.js logs it and an import lets in: anything else in storage (an edit by hand, a bug) is
    // counted and left out, so that it never reaches the page as a date, a size or a kind of action
    const bad = prCheckEntry(e);
    const s = bad ? null : prSpot(lib, e[1], e[2]);
    if (s) {
      const [kind, to] = prKind(s.q, e[3], e[4]);
      rows.push({ i, e, s, kind, to, rep: seen.has(s.key), x: prAnswer(s, kind, to) });
      seen.add(s.key);
    } else if (bad === 'shape') unreadable += 1;
    else unknown += 1; // a spot the data no longer has, or an action it no longer offers there (the data was rebuilt)
    if (Array.isArray(e) && e[6] !== 'i') prOwn(own, lib, e);
    if (performance.now() - mark > PR_SLICE) { // a slice done: draw how far it is, let the page breathe
      work += performance.now() - mark;
      PR.busy = { done: i + 1, total: log.length };
      prRender();
      await prYield();
      if (job !== PR.job) return null;
      mark = performance.now();
    }
  }
  work += performance.now() - mark;
  await prYield();
  if (job !== PR.job) return null;
  const t2 = performance.now();
  const A = prAggregate(rows);
  A.unknown = unknown;
  A.unreadable = unreadable;
  PR.busy = null;
  PR.data = { key, log, rows, A, others, own };
  PR.timing = { log: ms, rows: work, agg: performance.now() - t2 };
  return PR.data;
}
/* An answer this browser logged itself (not imported from a file), counted by street as app.js bumpStats counted it
   in the per-street totals (the same kind of action as Pluribus's, by the kind logged): "earlier practice" is those
   totals less these. A spot the data no longer has still has its hand, and so its street. */
function prOwn(own, lib, e) {
  const h = typeof e[1] === 'string' ? lib.byId.get(e[1]) : null;
  const a = h && Number.isInteger(e[2]) ? h.a[e[2]] : null;
  if (!a || !own[a[1]] || !PR_KINDS.has(e[3])) return;
  own[a[1]].n += 1;
  own[a[1]].same += actGroup(e[3]) === actGroup(PR_KIND[a[2]]);
}

/* ---------- the report's numbers ---------- */
function prAggregate(rows) {
  const A = { n: rows.length, repeats: 0, grades: { ev: prZero(), freq: prZero() },
    streets: [0, 1, 2, 3].map(() => ({ n: 0, same: 0, ev: prZero(), freq: prZero() })),
    fresh: { n: 0, good: 0, same: 0, pre: 0, preSame: 0, grades: { ev: prZero(), freq: prZero() } }, // first answers
    gtoSpots: 0, solver: { n: 0, x: 0 },
    vs: { pts: [], skipped: 0, repeats: 0, you: prZero(), plu: prZero(), lossYou: 0, lossPlu: 0, xYou: 0, xPlu: 0 },
    loose: { n: 0, y: 0, x: 0, v: 0 }, agg: { n: 0, y: 0, x: 0, v: 0 },
    sizes: [0, 1, 2, 3].map(() => ({ you: [], plu: [] })), first: null, last: null };
  const days = new Map();
  const cats = new Map();
  const kAt = new Map(); // spot -> answers there so far
  const kAgg = new Map(); // spot -> answers there so far in the aggression measure
  for (const r of rows) {
    const { e, s, x } = r;
    const { d, g, pg } = x;
    const st = s.street;
    const good = g.grade === 'best' || g.grade === 'good';
    // every answer: the grades, by street
    A.grades[g.basis][g.grade] += 1;
    const sr = A.streets[st];
    sr.n += 1; sr.same += x.same; sr[g.basis][g.grade] += 1;
    if (A.first == null || e[0] < A.first) A.first = e[0];
    if (A.last == null || e[0] > A.last) A.last = e[0];
    if (s.node) { A.gtoSpots += 1; A.solver.n += 1; A.solver.x += s.node.x; }
    const dk = prDayKey(e[0]);
    let D = days.get(dk);
    if (!D) days.set(dk, D = { key: dk, n: 0, rep: 0, good: 0, same: 0, ev: 0, evX: 0, counts: prZero() });
    /* The headline shares, progress by day and the GTO comparison take your first answer at each spot only: a repeat
       (the mistakes book, 再练这题, a spot dealt again) may come after you saw what Pluribus and GTO did there. */
    const V = A.vs;
    if (r.rep) {
      A.repeats += 1; D.rep += 1;
      if (g.basis === 'ev' && pg) V.repeats += 1;
    } else {
      const F = A.fresh;
      F.n += 1; F.good += good; F.same += x.same; F.grades[g.basis][g.grade] += 1;
      if (st === 0) { F.pre += 1; F.preSame += x.same; }
      D.n += 1; D.good += good; D.same += x.same; D.counts[g.grade] += 1;
      if (g.basis === 'ev') { D.ev += 1; D.evX += g.x; }
      // you and Pluribus at the same spots, both graded by GTO (an answer GTO's sizes do not fit is left out)
      if (g.basis === 'ev' && pg) {
        V.you[g.grade] += 1; V.plu[pg] += 1;
        V.lossYou += d.evLoss; V.lossPlu += x.botLoss; V.xYou += g.x; V.xPlu += (100 * x.botLoss) / d.pot;
        V.pts.push({ r, you: V.lossYou, plu: V.lossPlu });
      } else if (g.gap && pg) V.skipped += 1;
    }
    // by kind of spot: your mix, Pluribus's actions at the same spots, GTO's mix with your hands where solved
    let C = cats.get(d.category);
    if (!C) cats.set(d.category, C = { category: d.category, n: 0, you: { r: 0, c: 0, f: 0 }, plu: { r: 0, c: 0, f: 0 },
      v: { r: 0, c: 0, f: 0 }, gN: 0, gYou: { r: 0, c: 0, f: 0 }, gRef: { r: 0, c: 0, f: 0 }, gV: { r: 0, c: 0, f: 0 },
      evN: 0, evLoss: 0, botLoss: 0, exX: 0, xYou: 0 });
    /* A gap between you and Pluribus at the same spots is measured against the variance it would have if you played
       Pluribus's mixed strategy and its recorded action were one sample of it: p (1 - p) for your answer and as much
       for its action, with p its chart's frequency preflop (a hand it saw at least 5 times), else its recorded action
       under the challenge's floor. That action is one sample however often you answer the spot: k answers there
       count (k + k²) p (1 - p), so the j-th answer at a spot adds 2j p (1 - p). */
    const chart = st === 0 && s.refs.plu && s.refs.plu.n >= 5 ? s.refs.plu : null;
    const j = (kAt.get(s.key) || 0) + 1;
    kAt.set(s.key, j);
    C.n += 1; C.you[x.k] += 1; C.plu[x.kp] += 1;
    for (const k of 'rcf') C.v[k] += 2 * j * prPvar(chart ? chart[k] : +(x.kp === k));
    if (s.gmix) { // against GTO, as the challenge's compare: GTO's mix is the expectation (each answer its own sample)
      C.gN += 1; C.gYou[x.k] += 1;
      for (const k of 'rcf') { C.gRef[k] += s.gmix[k]; C.gV[k] += prPvar(s.gmix[k]); }
    }
    if (g.basis === 'ev' && x.botLoss != null) {
      C.evN += 1; C.evLoss += d.evLoss; C.botLoss += x.botLoss; C.xYou += g.x; C.exX += (100 * (d.evLoss - x.botLoss)) / d.pot;
    }
    // style: looseness (preflop, where folding is a choice) and aggression (neither of you folded, a raise was
    // possible), with each spot's Pluribus action counted once as above
    if (st === 0 && s.q[2] > 0) {
      const y = x.k !== 'f';
      const p = chart ? 1 - chart.f : +(x.kp !== 'f');
      A.loose.n += 1; A.loose.y += y; A.loose.x += x.kp !== 'f'; A.loose.v += 2 * j * prPvar(p);
    }
    if (x.k !== 'f' && x.kp !== 'f' && s.q[3] > s.q[2]) {
      const ja = (kAgg.get(s.key) || 0) + 1;
      kAgg.set(s.key, ja);
      const p = chart && chart.r + chart.c > 0 ? chart.r / (chart.r + chart.c) : +(x.kp === 'r');
      A.agg.n += 1; A.agg.y += x.k === 'r'; A.agg.x += x.kp === 'r'; A.agg.v += 2 * ja * prPvar(p);
    }
    // bet sizes, yours and Pluribus's at the same spots
    if ((r.kind === 'bet' || r.kind === 'raise') && isNum(r.to)) A.sizes[st].you.push(prSize(s.q, r.to));
    if (s.a[2] === 'b' || s.a[2] === 'r') A.sizes[st].plu.push(prSize(s.q, s.a[4]));
  }
  A.days = [...days.values()].sort((p, q) => p.key - q.key); // every day (the table)
  A.chartDays = A.days.filter((D) => D.n); // days with a first answer (the chart)
  A.cats = PokerEngine.CATEGORIES.filter((c) => cats.has(c)).map((c) => prCatDone(cats.get(c)));
  A.leaks = prLeaks(A.cats);
  A.style = prStyle(A);
  A.sizes = A.sizes.map((x) => ({ you: prDist(x.you), plu: prDist(x.plu) }));
  A.layers = prLayers(rows);
  return A;
}
/* Two layers (app.js renderLayers): your calls and folds facing a bet after the flop, heads-up, first answers only, by
   theory (graded by GTO: best or good is right; no solve, no theory) and by practice (s.prac, PokerEngine.practicalVerdict:
   right or close, within 2% of the pot, against the opponent's statistical range), with how the river calls went this time. */
function prLayers(rows) {
  const L = { n: 0, tab: { tr: [0, 0], tw: [0, 0], tn: [0, 0] }, river: { calls: 0, exp: 0, won: 0, folds: 0, foldWin: 0 }, a: [], b: [] };
  for (const r of rows) {
    const P = r.s.prac;
    const v = PokerEngine.practicalVerdict(P, r.kind);
    if (r.rep || !v) continue;
    const call = r.kind === 'call';
    const right = v !== 'wrong'; // (close: under 2% of the pot either way, as GTO's good)
    const g = r.x.g;
    const theory = g.basis === 'ev' ? (g.grade === 'best' || g.grade === 'good') : null;
    L.n += 1;
    L.tab[theory == null ? 'tn' : theory ? 'tr' : 'tw'][right ? 0 : 1] += 1;
    if (theory === false && right) L.a.push(r);
    if (theory === true && !right) L.b.push(r);
    if (P.street === 3 && P.actual) {
      if (call) { L.river.calls += 1; L.river.exp += P.eq; L.river.won += P.actual.win; } else { L.river.folds += 1; L.river.foldWin += P.actual.win === 1 ? 1 : 0; }
    }
  }
  return L;
}
function prLayersHtml(A) {
  const L = A.layers;
  const head = `<section class="pr-sec"><h3>${t('prLyHead')}</h3>`;
  if (!L || !L.n) return `${head}<p class="muted">${t('prLyNone')}</p></section>`;
  const c = t('prLyCols');
  const rn = t('prLyRows');
  const rows = [['tr', 0], ['tw', 1], ['tn', 2]].filter(([k]) => L.tab[k][0] + L.tab[k][1])
    .map(([k, j]) => `<tr><td>${rn[j]}</td><td class="num">${prN(L.tab[k][0])}</td><td class="num">${prN(L.tab[k][1])}</td></tr>`).join('');
  let html = `${head}<p>${t('prLyLead', { n: prN(L.n) })}</p><div class="t-scroll"><table class="stats pr-ly"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead>`
    + `<tbody>${rows}</tbody></table></div>`;
  html += `<p class="cmp">${t('prLyAgree', { a: prN(L.tab.tr[0] + L.tab.tw[1]), b: prN(L.tab.tw[0]), c: prN(L.tab.tr[1]) })}</p>`;
  const R = L.river;
  if (R.calls || R.folds) {
    html += `<p class="cmp">${t('prLyRiver', { n: prN(R.calls), p: R.calls ? pct(R.exp / R.calls) : '–', e: prN(Math.round(R.exp * 10) / 10),
      w: prN(R.won), f: prN(R.folds), k: prN(R.foldWin) })}</p>`;
  }
  const item = (r) => {
    const P = r.s.prac;
    const spot = `${t('prRowHand', { id: r.s.h.id, pos: r.s.pos })} · ${t(`street${r.s.street}`)}`;
    return `<li>${esc(t('prLyItem', { spot, act: actName([r.kind, r.to]), eq: pct(P.eq), need: pct(P.need), ev: signedBb(P.ev) }))}`
      + ` <button class="ghost" type="button" data-pact="redo" data-id="${esc(r.s.h.id)}" data-idx="${r.s.q[0]}"`
      + ` aria-label="${esc(t('prRedoAria', { spot }))}">${t('prRedo')}</button></li>`;
  };
  const list = (key, xs) => (xs.length ? `<h4>${t(key)}</h4><ul class="pr-ly-list">${xs.slice(-8).reverse().map(item).join('')}</ul>` : '');
  html += list('prLyListA', L.a) + list('prLyListB', L.b);
  return `${html}<p class="note">${t('prLyNote')}</p></section>`;
}
function prDist(list) {
  if (!list.length) return null;
  const xs = list.sort((a, b) => a - b);
  return { n: xs.length, median: prQuant(xs, 0.5), p25: prQuant(xs, 0.25), p75: prQuant(xs, 0.75), min: xs[0], max: xs[xs.length - 1] };
}
// One kind of spot: shares, and z for each action group against Pluribus (paired) and GTO
function prCatDone(C) {
  const sh = (o, n) => ({ r: o.r / n, c: o.c / n, f: o.f / n });
  const out = { category: C.category, n: C.n, you: sh(C.you, C.n), plu: sh(C.plu, C.n), z: {}, gto: null, ev: null };
  for (const k of 'rcf') out.z[k] = prClampZ(C.you[k] - C.plu[k], C.v[k]);
  if (C.gN) {
    out.gto = { n: C.gN, you: sh(C.gYou, C.gN), mix: sh(C.gRef, C.gN), z: {} };
    for (const k of 'rcf') out.gto.z[k] = prClampZ(C.gYou[k] - C.gRef[k], C.gV[k]);
  }
  if (C.evN) {
    out.ev = { n: C.evN, loss: r2(C.evLoss), plu: r2(C.botLoss), excess: r2(C.evLoss - C.botLoss), xYou: C.xYou / C.evN, xExcess: C.exX / C.evN };
  }
  return out;
}
// The action whose gap is surest, and which way it goes
function prDirection(z) {
  let k = 'r';
  for (const x of 'rcf') if (Math.abs(z[x]) > Math.abs(z[k])) k = x;
  return { dir: PR_DIR[k][z[k] > 0 ? 0 : 1], z: z[k], action: k };
}
// A gap worth flagging: large (10 points or more) and sure (|z| >= 2)
const prFar = (you, ref, z, k) => Math.abs(you[k] - ref[k]) >= 0.1 && Math.abs(z[k]) >= 2;
/* Leaks: kinds of spot where GTO says you gave up at least 1% of the pot per answer more than Pluribus did at the same
   spots (5 answers graded by GTO at least, 1bb in all), ranked by that excess; then the surest large gaps in how often
   you fold, call or raise (8 answers at least), ranked by |z|: postflop against GTO's mix where at least 8 answers of
   the kind are solved (as the challenge's report), else against Pluribus's actions at the same spots. A postflop gap
   whose answers graded by GTO cost under the EV leak's 1% of the pot per answer beyond Pluribus is marked cheap and
   comes last. One leak per kind of spot. */
function prLeaks(cats) {
  const leaks = [];
  for (const c of cats) {
    const ev = c.ev;
    if (ev && ev.n >= 5 && ev.xExcess >= 1 && ev.excess >= 1) {
      const l = { kind: 'ev', category: c.category, n: ev.n, evLoss: ev.loss, pluribusLoss: ev.plu, excess: ev.excess,
        xYou: ev.xYou, xExcess: ev.xExcess };
      if (c.gto && c.gto.n >= 5) {
        const dir = prDirection(c.gto.z);
        if (Math.abs(dir.z) >= 1) Object.assign(l, dir, { ref: 'gto' });
      }
      leaks.push(l);
      continue;
    }
    const post = !c.category.startsWith('pre');
    const m = post && c.gto && c.gto.n >= 8 ? { ref: 'gto', n: c.gto.n, you: c.gto.you, them: c.gto.mix, z: c.gto.z }
      : { ref: 'pluribus', n: c.n, you: c.you, them: c.plu, z: c.z };
    if (m.n < 8) continue;
    const dir = prDirection(m.z);
    if (!prFar(m.you, m.them, m.z, dir.action)) continue;
    const l = { kind: 'freq', category: c.category, ...m, ...dir };
    if (post && ev && ev.n >= 5 && ev.xExcess < 1) l.cheap = { n: ev.n, xExcess: ev.xExcess, excess: ev.excess };
    leaks.push(l);
  }
  const rank = (l) => (l.kind === 'ev' ? 0 : l.cheap ? 2 : 1);
  return leaks.sort((a, b) => rank(a) - rank(b) || (a.kind === 'ev' ? b.excess - a.excess : Math.abs(b.z) - Math.abs(a.z)));
}
// Looseness and aggression against Pluribus at the same spots; a verdict only for a gap both large and sure
function prStyle(A) {
  const m = (o) => (o.n ? { n: o.n, you: o.y / o.n, plu: o.x / o.n, gap: (o.y - o.x) / o.n, z: prClampZ(o.y - o.x, o.v) } : null);
  const loose = m(A.loose);
  const agg = m(A.agg);
  return { loose, agg,
    looseness: loose && Math.abs(loose.gap) >= 0.04 && Math.abs(loose.z) >= 2 ? (loose.gap > 0 ? 'loose' : 'tight') : null,
    aggression: agg && Math.abs(agg.gap) >= 0.05 && Math.abs(agg.z) >= 2 ? (agg.gap > 0 ? 'aggressive' : 'passive') : null };
}

/* ---------- drawing ---------- */
function prBody() {
  document.body.classList.toggle('p-report-on', TOUR.view === 'report' && !!TOUR.lib && !!PR.data && !PR.busy && !PR.err);
}
function prRender() {
  prBody();
  if (TOUR.view !== 'report') return;
  const box = $('preport');
  const focus = document.activeElement && box.contains(document.activeElement) && document.activeElement.dataset
    ? document.activeElement.dataset.pact : null;
  prChartsOff();
  if (PR.err) {
    box.innerHTML = `<section class="card-box"><p class="empty-state">${t(PR.err)}</p>`
      + `<p><button class="btn" type="button" data-pact="retry">${t('prRetry')}</button></p></section>`;
  } else if (!TOUR.lib || !PR.data || PR.busy) {
    // loading, or working through a long log: a status line, its text changed in place as it counts (so it is heard)
    const b = PR.busy;
    const text = b ? t('prComputing', { n: prN(b.total), p: pct(b.done / b.total) }) : t('prLoading');
    const line = box.querySelector('p.pr-status');
    if (line) line.textContent = text;
    else box.innerHTML = `<section class="card-box"><p class="muted pr-status" role="status">${esc(text)}</p></section>`;
  } else if (!PR.data.rows.length) {
    box.innerHTML = prEmptyHtml();
  } else {
    const t0 = performance.now();
    box.innerHTML = prReportHtml();
    const t1 = performance.now();
    prMountCharts(box);
    if (PR.timing) Object.assign(PR.timing, { html: t1 - t0, charts: performance.now() - t1 });
  }
  const el = focus && box.querySelector(`[data-pact="${focus}"]`);
  if (el) el.focus({ preventScroll: true });
}

// The report's buttons for paper and files (at its top beside the heading, and at its end, with 清空 there)
function prTools(cls, end) {
  return `<button class="${cls}" type="button" data-pact="print">${t('rPrint')}</button>`
    + `<button class="${cls}" type="button" data-pact="export">${t('prExport')}</button>`
    + `<button class="${cls}" type="button" data-pact="import">${t('prImport')}</button>`
    + (end ? `<button class="${cls} pr-clear" type="button" data-pact="clear">${t(PR.armed ? 'prClearAsk' : 'prClear')}</button>` : '');
}
const prImportInput = () => '<input type="file" id="pr-import-file" accept=".json,application/json" hidden>';
// A message: its parts [key, values, count], each in the language on show (the singular form for a count of 1)
function prMsgText(m) {
  const s = m.parts.map(([k, v, c]) => tKey([c == null ? k : prOne(k, c), v])).join(lang === 'zh' ? '；' : '; ');
  return `${s}${lang === 'zh' ? '。' : '.'}`;
}
const prMsgHtml = () => `<p class="${PR.msg && PR.msg.err ? 'err' : 'flash'} t-msg"${PR.msg ? '' : ' hidden'}>${PR.msg ? esc(prMsgText(PR.msg)) : ''}</p>`;
const prWarnText = () => { const n = PR.data ? PR.data.log.length : 0; return tn('prClearWarn', n, { n: prN(n) }); };
const prWarnHtml = () => `<p class="err pr-warn"${PR.armed ? '' : ' hidden'}>${PR.armed ? esc(prWarnText()) : ''}</p>`;

/* Practice that is not in the log, by street: [{ street, answers, same }]. The per-street totals (app.js stats) count
   every answer given in this browser, so this is them less the answers in the log this browser gave itself (prOwn;
   an answer imported from another browser's file was never in its totals). */
function prEarlier() {
  const st = stats()[PR.bot] || {};
  const own = PR.data && PR.data.own;
  return [0, 1, 2, 3].map((s) => {
    const [n, m] = Array.isArray(st[s]) ? st[s] : [0, 0];
    const o = own ? own[s] : { n: 0, same: 0 };
    const en = Math.max(0, n - o.n);
    return { street: s, answers: en, same: Math.min(en, Math.max(0, m - o.same)) };
  });
}
function prEarlierHtml() {
  const parts = prEarlier().filter((x) => x.answers)
    .map((x) => t('prEarlierSt', { street: t(`street${x.street}`), n: prN(x.answers), p: pct(x.same / x.answers) }));
  return parts.length ? `<p class="note">${t('prEarlier', { list: parts.join(lang === 'zh' ? '，' : ', ') })}</p>` : '';
}
// Log entries the report leaves out: at spots the data no longer has (or no longer as they were), or not readable
function prLeftOutHtml(A) {
  return (A.unknown ? `<p class="note">${tn('prUnknown', A.unknown, { n: prN(A.unknown) })}</p>` : '')
    + (A.unreadable ? `<p class="note">${tn('prUnreadable', A.unreadable, { n: prN(A.unreadable) })}</p>` : '');
}
function prOthersHtml() {
  return (PR.data ? PR.data.others : []).map(([b, n]) => {
    const e = S.index.find((x) => x.key === b);
    return `<p class="note">${tn('prOther', n, { bot: esc(e ? e.bot : PR_BOTS[b] || b), n: prN(n) })}</p>`;
  }).join('');
}

function prEmptyHtml() {
  return '<section class="card-box t-report p-report pr-empty">'
    // (no tab of its own: the way back to practice, and the heading focus lands on when the report opens)
    + `<div class="p-back"><button class="ghost" type="button" data-view="train">${t('prBack')}</button></div><div class="t-rhead"><h2 tabindex="-1">${t('prHead')}</h2><div class="t-tools"><button class="ghost" type="button" data-pact="import">${t('prImport')}</button>${prImportInput()}</div></div>`
    + `${prMsgHtml()}<p><b>${t('prEmpty')}</b></p><p class="note">${t('prEmptyNote')}</p>${prEarlierHtml()}${prOthersHtml()}`
    + `${PR.data ? prLeftOutHtml(PR.data.A) : ''}`
    + `<div class="followup"><button class="btn primary" type="button" data-view="train">${t('prGoPractise')}</button></div>`
    + `<p class="note">${t('prEmptyImport')}</p></section>`;
}

function prTile(head, big, sub) {
  return `<div class="tile"><div class="tile-head">${head}</div><div class="big">${big}</div>${sub ? `<div class="small">${sub}</div>` : ''}</div>`;
}
// The head: how many answers, over which days, how many solved, how many repeats (also said when the report is drawn)
function prLeadText(A) {
  const days = A.days;
  const lead = { n: prN(A.n), from: prDateText(days[0].key), to: prDateText(days[days.length - 1].key), d: days.length,
    g: prN(A.gtoSpots), e: prN(prSum(A.grades.ev)) };
  return `${days.length === 1 ? tn('prLead1', A.n, lead) : t('prLead', lead)}`
    + `${A.repeats ? `${lang === 'zh' ? '' : ' '}${tn('prLeadRep', A.repeats, { r: prN(A.repeats) })}` : ''}`;
}
function prReportHtml() {
  const { A } = PR.data;
  const sep = lang === 'zh' ? '' : ' ';
  let html = '<section class="card-box t-report p-report">'
    + `<p class="t-print-head">${esc(t('title'))} · ${tn('prPrintHead', A.n, { n: prN(A.n) })} · ${ymd(new Date())}`
    + ` · <a href="${SITE_URL}">${SITE_URL}</a></p>`
    + `<div class="p-back"><button class="ghost" type="button" data-view="train">${t('prBack')}</button></div><div class="t-rhead"><h2 tabindex="-1">${t('prHead')}</h2><div class="t-tools">${prTools('ghost', false)}${prImportInput()}</div></div>${prMsgHtml()}`;
  html += `<p class="pr-lead">${esc(prLeadText(A))}</p>`;
  // tiles, on first answers: accuracy, like Pluribus, EV given up on the GTO spots
  const F = A.fresh;
  const evN = prSum(F.grades.ev);
  const frN = prSum(F.grades.freq);
  const goodOf = (c) => c.best + c.good;
  const accSub = [evN ? t('prTAccEv', { a: pct(goodOf(F.grades.ev) / evN), n: prN(evN) }) : '',
    frN ? t('prTAccFreq', { a: pct(goodOf(F.grades.freq) / frN), n: prN(frN) }) : ''].filter(Boolean).join(' · ');
  const postN = F.n - F.pre;
  const sameSub = [F.pre ? t('prTSamePre', { a: pct(F.preSame / F.pre) }) : '', postN ? t('prTSamePost', { a: pct((F.same - F.preSame) / postN) }) : '']
    .filter(Boolean).join(' · ');
  const V = A.vs;
  const vn = V.pts.length;
  html += '<div class="tiles">' + prTile(t('prTAcc'), pct(F.good / F.n), accSub) + prTile(t('prTSame'), pct(F.same / F.n), sameSub)
    + (vn ? prTile(t('prTGto'), t('prTGtoBig', { x: potShare(V.xYou / vn) }), t('prTGtoSub', { n: prN(vn), y: potShare(V.xPlu / vn) }))
      : prTile(t('prTGto'), '–', t('prTGtoNone'))) + '</div>';
  // the solves' error: the mean over the solved spots answered (none answered: no number)
  const lim = A.solver.n ? t('prLimits', { acc: `${prR1(A.solver.x / A.solver.n)}%` }) : t('prLimits0');
  html += `<p class="note">${t('prExact')}${sep}${lim}</p>`;
  html += prEarlierHtml() + prOthersHtml() + prLeftOutHtml(A);
  html += prDaysHtml(A) + prGtoHtml(A) + prGradesHtml(A) + prLayersHtml(A) + prStyleHtml(A) + prSizesHtml(A) + prLeaksHtml(A) + prRecentHtml();
  html += `<div class="followup">${prTools('btn', true)}</div>${prWarnHtml()}${prMsgHtml()}</section>`;
  return html;
}

const prKey = (cls, label) => `<span class="tl-key"><i class="tl-lk ${cls}"></i>${esc(label)}</span>`;
const prSw = (g) => `<i class="tl-sw pr-sw g-${g}"></i>`;
/* The key to a day with few answers: its marks as the chart draws them, in the muted ink as they stand for every
   series and grade: a dotted line, a hollow dot, a column half as wide */
const prLowKey = () => '<span class="tl-key"><svg class="pr-lowkey" width="34" height="12" viewBox="0 0 34 12" aria-hidden="true" focusable="false">'
  + `<path d="M2,6H20"/><circle cx="11" cy="6" r="3"/><rect x="28" y="0.5" width="4" height="11" rx="1"/></svg>${esc(t('prLowKey', { low: PR_LOW }))}</span>`;
// The table has every day; the chart, the days with a first answer (a day of repeats only has no shares to draw)
function prDaysHtml(A) {
  const D = A.chartDays;
  const c = t('prDaysCols');
  const share = (x, k) => (x.n ? pct(x[k] / x.n) : '–');
  const rows = [...A.days].reverse().map((x) => `<tr${x.n < PR_LOW ? ' class="pr-lowrow"' : ''}><td>${esc(prDateText(x.key))}</td>`
    + `<td class="num">${x.n}</td><td class="num">${share(x, 'good')}</td><td class="num">${share(x, 'same')}</td>`
    + `<td class="num">${x.ev ? potShare(x.evX / x.ev) : '–'}</td><td class="num">${x.rep}</td>${GRADES.map((g) => `<td class="num">${x.counts[g]}</td>`).join('')}</tr>`).join('');
  // (the heading, caption, legend and chart are one figure, kept together on paper)
  return '<section class="pr-sec" aria-labelledby="pr-days-h"><div class="pr-fig">'
    + `<h3 id="pr-days-h">${t('prDaysHead')}</h3><p class="note tl-cap">${t('prDaysCap', { low: PR_LOW })}</p>`
    + `<div class="tl-legend">${prKey('tl-you', t('prLnGood'))}${prKey('tl-plu', t('prLnSame'))}`
    + `<span class="tl-key pr-gkeys">${GRADES.map((g) => `<span>${prSw(g)}${esc(t('gNames')[g])}</span>`).join('')}</span>`
    + `${D.some((x) => x.n < PR_LOW) ? prLowKey() : ''}</div>`
    + `<div class="pr-chart" id="pr-days" tabindex="0" role="slider" aria-label="${esc(t('prDaysAria'))}" aria-valuemin="1"`
    + ` aria-valuemax="${D.length}" aria-valuenow="${D.length}"></div></div>`
    + `<details class="tl-more pr-table"><summary>${t('prDaysTable')}</summary><div class="t-scroll"><table class="stats pr-dt"><thead><tr>`
    + `${c.map((x) => `<th>${x}</th>`).join('')}${GRADES.map((g) => `<th>${esc(t('gNames')[g])}</th>`).join('')}</tr></thead>`
    + `<tbody>${rows}</tbody></table></div></details></section>`;
}

function prGtoHtml(A) {
  const V = A.vs;
  const n = V.pts.length;
  const skip = (V.skipped ? `<p class="note">${tn('prGtoSkip', V.skipped, { n: prN(V.skipped) })}</p>` : '')
    + (V.repeats ? `<p class="note">${tn('prGtoRep', V.repeats, { n: prN(V.repeats) })}</p>` : '');
  const head = `<h3 id="pr-gto-h">${t('prGtoHead')}</h3>`;
  if (!n) return `<section class="pr-sec" aria-labelledby="pr-gto-h">${head}<p class="note">${t('prGtoNone')}</p>${skip}</section>`;
  // (the heading, caption, legend, chart and the line of totals are one figure, kept together on paper)
  const html = `<section class="pr-sec" aria-labelledby="pr-gto-h"><div class="pr-fig">${head}<p class="note tl-cap">${t('prGtoCap')}</p>`
    + `<div class="tl-legend">${prKey('tl-you', t('prGtoYou'))}${prKey('tl-plu', t('prGtoPlu'))}</div>`
    + `<div class="pr-chart" id="pr-gto" tabindex="0" role="slider" aria-label="${esc(t('prGtoAria'))}" aria-valuemin="1"`
    + ` aria-valuemax="${n}" aria-valuenow="${n}"></div>`
    + `<p class="cmp">${tn('prGtoLine', n, { n: prN(n), a: bb(r2(V.lossYou)), p: potShare(V.xYou / n), b: bb(r2(V.lossPlu)), q: potShare(V.xPlu / n) })}</p></div>`;
  const acc = (c) => (c.best + c.good) / n;
  return `${html}<div class="pr-vs">${tlVsHtml({ n, skipped: 0, you: V.you, plu: V.plu, accYou: acc(V.you), accPlu: acc(V.plu) })}</div>`
    + `${prGtoTableHtml(A)}${skip}</section>`;
}
/* The GTO chart's numbers (its table, for reading without the tooltip, and on paper): the answers that gave up the
   most, which are the chart's biggest steps, in the chart's order with the running totals there; all of them when
   there are no more than PR_TOP. Every answer's own numbers are also in the recent answers. */
const PR_TOP = 20;
function prGtoTableHtml(A) {
  const P = A.vs.pts;
  const all = P.length <= PR_TOP;
  if (!A.vsTop) { // (worked out once for the log)
    const ks = P.map((_, k) => k);
    A.vsTop = all ? ks : ks.sort((a, b) => P[b].r.x.d.evLoss - P[a].r.x.d.evLoss || a - b).slice(0, PR_TOP).sort((a, b) => a - b);
  }
  const c = t('prGtoCols');
  const rows = A.vsTop.map((k) => {
    const { r } = P[k];
    return `<tr><td class="num">${prN(k + 1)}</td><td class="num"><b>${bb(r.x.d.evLoss)}</b></td><td class="num">${bb(r.x.botLoss)}</td>`
      + `<td class="num">${bb(r2(P[k].you))}</td><td class="num">${bb(r2(P[k].plu))}</td><td>${esc(prDateText(prDayKey(r.e[0])))}</td>`
      + `<td class="pr-lt-spot">${t('prRowHand', { id: esc(r.s.h.id), pos: r.s.pos })} · ${esc(catLabel(r.x.d.category))}</td></tr>`;
  }).join('');
  return `<details class="tl-more pr-table"><summary>${all ? t('prGtoTableAll') : t('prGtoTable', { k: PR_TOP })}</summary>`
    + `<div class="t-scroll"><table class="stats pr-lt"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr></thead>`
    + `<tbody>${rows}</tbody></table></div><p class="note">${t(all ? 'prGtoTableNoteAll' : 'prGtoTableNote')}</p></details>`;
}

function prGradesHtml(A) {
  const tot = (g) => A.grades.ev[g] + A.grades.freq[g];
  const count = (g) => `<span>${prSw(g)}${esc(t('gNames')[g])} <b>${prN(tot(g))}</b>`
    + `${A.grades.freq[g] ? `<span class="tl-cf">${t('tlCountF', { sw: `<i class="tl-sw g-${g} f"></i>`, n: prN(A.grades.freq[g]) })}</span>` : ''}</span>`;
  // the answers and the accuracy first, then the count of each grade (on a phone they stay in view, the counts scroll)
  const rows = [];
  const row = (label, basis, c, cls = '') => {
    const n = prSum(c);
    if (!n) return;
    rows.push(`<tr${cls ? ` class="${cls}"` : ''}><td>${label}</td><td>${basis}</td><td class="num">${prN(n)}</td>`
      + `<td class="num"><b>${pct((c.best + c.good) / n)}</b></td>${GRADES.map((g) => `<td class="num">${prN(c[g])}</td>`).join('')}</tr>`);
  };
  const b = t('prBasis');
  for (let st = 0; st < 4; st++) {
    row(t(`street${st}`), b.ev, A.streets[st].ev);
    row(t(`street${st}`), b.freq, A.streets[st].freq);
  }
  const both = Object.fromEntries(GRADES.map((g) => [g, tot(g)]));
  row(t('prAll'), b.ev, A.grades.ev, 'pr-total');
  row(t('prAll'), b.freq, A.grades.freq, 'pr-total');
  row(t('prAll'), '', both, 'pr-total pr-all');
  const c = t('prGradesCols');
  // (the heading, the counts and the table, short, are kept together on paper)
  return `<section class="pr-sec"><div class="pr-fig"><h3>${t('prGradesHead')}</h3>`
    + `<div class="tl-counts"><span>${t('prCounts', { n: prN(A.n) })}</span>${GRADES.map(count).join('')}</div>`
    + `<div class="t-scroll"><table class="stats pr-gt"><thead><tr>${c.map((x) => `<th>${x}</th>`).join('')}`
    + `${GRADES.map((g) => `<th><span class="pr-th">${prSw(g)}${esc(t('gNames')[g])}</span></th>`).join('')}</tr></thead>`
    + `<tbody>${rows.join('')}</tbody></table></div></div><p class="note">${t('prGradesNote')}</p></section>`;
}

function prStyleHtml(A) {
  const st = A.style;
  const parts = [];
  if (st.looseness) parts.push(t(st.looseness === 'loose' ? 'prLooser' : 'prTighter'));
  if (st.aggression) parts.push(t(st.aggression === 'aggressive' ? 'prMoreAgg' : 'prLessAgg'));
  // (the heading, the verdict and its numbers are kept together on paper)
  let html = `<section class="pr-sec"><div class="pr-fig"><h3>${t('prStyleHead')}</h3>`
    + `<p class="t-style"><b>${parts.length ? t('prStyleVerdict', { x: parts.join(t('prAnd')) }) : t('prStyleSame')}</b></p>`;
  if (st.loose) html += `<p class="cmp">${tn('prLoose', st.loose.n, { n: prN(st.loose.n), a: pct(st.loose.you), b: pct(st.loose.plu), z: fmtZ(st.loose.z) })}</p>`;
  if (st.agg) html += `<p class="cmp">${tn('prAgg', st.agg.n, { n: prN(st.agg.n), a: pct(st.agg.you), b: pct(st.agg.plu), z: fmtZ(st.agg.z) })}</p>`;
  html += `<p class="note">${t('prStyleZ')}</p></div>`;
  // a cell is red (and marked) only where the gap is both large and sure
  const flag = (you, ref, z) => Object.fromEntries([...'rcf'].map((k) => [k, prFar(you, ref, z, k) ? z[k] : 0]));
  const names = t('actNames');
  const counts = (m, n) => esc(['r', 'c', 'f'].map((k) => `${names[k]} ${Math.round(m[k] * n)}`).join(' · '));
  const pcts = (m) => ['r', 'c', 'f'].map((k) => Math.round(100 * m[k])).join(' / ');
  // the GTO cell: GTO's mix, and under it yours on the same solved spots, which its flag compares with
  const gtoCell = (g) => `${mixCell(g.mix, g.n, flag(g.you, g.mix, g.z))}<div class="small muted">${esc(t('prStyleGtoYou', { mix: pcts(g.you) }))}</div>`;
  /* On a phone the table is a block for each kind of spot (style.css): its name on a line, then you, Pluribus and GTO
     side by side, each cell named by its data-label; the roles keep it a table for screen readers */
  const cols = t('prStyleCols');
  const cell = (j, title) => `<td role="cell" data-label="${esc(cols[j])}"${title ? ` title="${title}"` : ''}>`;
  const rows = A.cats.map((c) => `<tr role="row"><td role="cell">${esc(catLabel(c.category))}</td>${cell(1, counts(c.you, c.n))}${mixCell(c.you, c.n)}</td>`
    + `${cell(2, counts(c.plu, c.n))}${mixCell(c.plu, c.n, flag(c.you, c.plu, c.z))}</td>`
    + `${cell(3, c.gto ? counts(c.gto.you, c.gto.n) : '')}${c.gto ? gtoCell(c.gto) : '–'}</td></tr>`).join('');
  return `${html}<div class="t-scroll"><table class="stats t-freq pr-st" role="table"><thead role="rowgroup"><tr role="row">`
    + `${cols.map((x) => `<th role="columnheader">${x}</th>`).join('')}</tr></thead>`
    + `<tbody role="rowgroup">${rows}</tbody></table></div><p class="note">${t('prStyleNote')}</p></section>`;
}

function prSizesHtml(A) {
  const head = `<h3>${t('prSizeHead')}</h3>`;
  if (!A.sizes.some((x) => x.you || x.plu)) return `<section class="pr-sec">${head}<p class="note">${t('prSizeNone')}</p></section>`;
  const MAX = 200; // the spread's scale: 0-200% of the pot, a bigger size at its end
  const at = (v) => (100 * Math.max(0, Math.min(v, MAX))) / MAX;
  const p = (v) => `${Math.round(v)}%`;
  const rows = [];
  // each street: your row and Pluribus's; the key beside a name is the spread's marks, a bar (the middle half) and a
  // dot (the median). On a phone (style.css) the street is a line of its own and each spread a line under its numbers.
  A.sizes.forEach((x, st) => {
    if (!x.you && !x.plu) return;
    [[x.you, 'tl-you', t('prYou')], [x.plu, 'tl-plu', 'Pluribus']].forEach(([m, cls, who], j) => {
      const tr = `<tr${j ? '' : ' class="pr-st0"'}><td>${j ? '' : t(`street${st}`)}</td><td><span class="pr-who"><i class="pr-bd ${cls}"></i>${esc(who)}</span></td>`;
      if (!m) { rows.push(`${tr}<td class="num">–</td><td class="num">–</td><td class="num">0</td><td class="pr-tcell"></td></tr>`); return; }
      const track = `<span class="pr-track" aria-hidden="true"><i class="pr-iqr ${cls}" style="left:${prR1(at(m.p25))}%;width:${prR1(Math.max(at(m.p75) - at(m.p25), 0))}%"></i>`
        + `<b class="pr-med ${cls}" style="left:${prR1(at(m.median))}%"></b></span>`;
      rows.push(`${tr}<td class="num"><b>${p(m.median)}</b></td><td class="num">${m.n > 1 ? `${p(m.p25)}–${p(m.p75)}` : '–'}</td>`
        + `<td class="num">${prN(m.n)}</td><td class="pr-tcell">${track}</td></tr>`);
    });
  });
  const c = t('prSizeCols');
  const ticks = [0, 50, 100, 150, 200].map((v) => `<i style="left:${v / 2}%">${v}%${v === MAX ? '+' : ''}</i>`).join('');
  // (the second column's heading is for screen readers: the names say who; the table, short, stays whole on paper)
  return `<section class="pr-sec"><div class="pr-fig">${head}<p class="note">${t('prSizeCap')}</p><div class="t-scroll"><table class="stats pr-sz"><thead><tr>`
    + `${c.map((x, j) => `<th>${j === 1 ? `<span class="sr-only">${x}</span>` : x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>`
    + `<tfoot><tr><td colspan="5"></td><td class="pr-tcell"><span class="pr-ticks" aria-hidden="true">${ticks}</span></td></tr></tfoot></table></div></div></section>`;
}

function prLeaksHtml(A) {
  const line = (l) => {
    const dir = l.dir ? t('dirNames')[l.dir] || '' : '';
    let s = `<b>${esc(catLabel(l.category))}</b>${dir ? ` · ${esc(dir)}` : ''} <span class="muted">— `;
    if (l.kind === 'ev') s += esc(t('prLeakEv', { p: potShare(l.xYou), q: potShare(Math.max(0, l.xYou - l.xExcess)), n: prN(l.n), x: bb(l.excess) }));
    else {
      s += esc(t(l.ref === 'gto' ? 'prLeakGto' : 'prLeakFreq', { act: t('actNames')[l.action], a: pct(l.you[l.action]), b: pct(l.them[l.action]), n: prN(l.n), z: fmtZ(l.z) }));
      if (l.cheap) s += esc(`${lang === 'zh' ? '；' : '; '}${t('prLeakCheap', { p: potShare(Math.max(0, l.cheap.xExcess)), n: prN(l.cheap.n) })}`);
    }
    // (the button's name says which kind of spot: a list of them reads as more than "练这类题" again and again)
    return `<li>${s}</span> <button class="ghost" type="button" data-pact="practise" data-cat="${esc(l.category)}"`
      + ` aria-label="${esc(t('prPractiseAria', { cat: catLabel(l.category) }))}">${t('rPractise')}</button></li>`;
  };
  return `<section class="pr-sec"><h3>${t('prLeaksHead')}</h3>`
    + (A.leaks.length ? `<ol class="t-leaks">${A.leaks.map(line).join('')}</ol>` : `<p class="muted">${t('rLeaksNone')}</p>`)
    + `<p class="note">${t('prLeaksNote')}</p></section>`;
}

// One answer in the list: grade and time; the hand; your action and Pluribus's; the reason and GTO's numbers
function prAnswerHtml(r) {
  const { e, s, x } = r;
  const { d, g } = x;
  const mode = [t('prMode')[e[5]], r.rep ? t('prRepTag') : ''].filter(Boolean).map(esc).join(' · ');
  let html = '<li class="pr-ans"><div class="pr-ans-main">'
    + `<div class="pr-a1">${gradeBadge(g.grade, g.basis, true)}<span class="pr-when">${esc(prWhen(e[0]))}${mode ? ` · ${mode}` : ''}</span></div>`
    + `<div class="pr-a2">${t('prRowHand', { id: esc(s.h.id), pos: s.pos })} ${cardsHtml(s.h.h[s.h.hero])}`
    + ` · ${esc(catLabel(d.category))}</div>`
    + `<div class="pr-a2 pr-seen">${prSeenHtml(s)}</div>`
    + `<div class="pr-a3">${esc(t('youDid', { a: yourActText(r.kind, r.to, s.q) }))} · <b>${esc(t('botDid', { bot: 'Pluribus', a: actText(s.a) }))}</b></div>`;
  const why = [gradeReason(d, g)];
  if (d.gto) why.push(t('prRowGto', { mix: d.gto.a.map((o, k) => `${gtoShort(o)} ${pc(d.gto.f[k])}%`).join(lang === 'zh' ? '，' : ', ') }));
  if (d.gto && x.pg) why.push(t('prRowPlu', { b: bb(x.botLoss), g: t('gNames')[x.pg] }));
  if (d.gto && s.node.o) why.push(t('prRowOff')); // (as the practice view says under GTO's answer)
  // (the button's name says which spot: the list has one on every answer)
  const spot = `${t('prRowHand', { id: s.h.id, pos: s.pos })} · ${t(`street${s.street}`)}`;
  html += `<div class="pr-a4 tl-why">${esc(why.join(' · '))}</div>${prWholeHandHtml(r)}</div>`
    + `<button class="ghost pr-redo" type="button" data-pact="redo" data-id="${esc(s.h.id)}" data-idx="${s.q[0]}"`
    + ` aria-label="${esc(t('prRedoAria', { spot }))}">${t('prRedo')}</button></li>`;
  return html;
}
/* What was on the table at the decision: the board so far, and the opponents still in the hand with their cards (every
   hole card is in the record). Shown after the answer only, so it gives nothing away. */
function prSeenHtml(s) {
  const { h, q } = s;
  const pos = positions(h.p.length);
  const folded = new Set(h.a.slice(0, q[0]).filter((a) => a[2] === 'f').map((a) => a[0]));
  const opps = h.p.map((_, i) => i).filter((i) => i !== h.hero && !folded.has(i));
  const parts = [];
  const n = [0, 3, 4, 5][s.street];
  if (n) parts.push(`${t(`street${s.street}`)} ${cardsHtml(h.b.slice(0, 2 * n))}`);
  if (opps.length) {
    const list = opps.map((i) => `<span class="pr-opp" title="${esc(h.p[i])}">${pos[i]} ${cardsHtml(h.h[i])}</span>`);
    parts.push(t('prRowOpp', { list: list.join(lang === 'zh' ? '，' : ', ') }));
  }
  return parts.join(' · ');
}
/* 整手牌: every seat's hole cards, then the whole action line with the showdown and the result (renderHand, as in
   practice once a hand is over), with your answer marked where it was given. Closed on screen; not printed. */
function prWholeHandHtml(r) {
  const { s } = r;
  const { h } = s;
  const pos = positions(h.p.length);
  const holes = h.p.map((nm, i) => `<li class="${i === h.hero ? 'hero' : ''}" title="${esc(nm)}"><span class="pos">${pos[i]}</span>`
    + `${cardsHtml(h.h[i])}</li>`).join('');
  const notes = { [s.q[0]]: `<span class="badge pr-you">${esc(t('youDid', { a: yourActText(r.kind, r.to, s.q) }))}</span>` };
  const line = renderHand(h, null, { notes }).replace(/^<h2 class="log-head">[^<]*<\/h2>/, '');
  return `<details class="pr-hand"><summary>${t('prHandMore')}<span class="sr-only">${esc(t('prHandMoreSr', { id: h.id }))}</span></summary>`
    + `<div class="pr-hand-body"><section class="street"><header><span class="sname">${t('prHoles')}</span></header>`
    + `<ol class="acts">${holes}</ol></section>${line}</div></details>`;
}
function prRecentHtml() {
  const rows = PR.data.rows;
  const k = Math.min(PR.page, rows.length);
  const items = [];
  for (let i = rows.length - 1; i >= rows.length - k; i--) items.push(prAnswerHtml(rows[i]));
  return '<section class="pr-sec pr-recent" id="pr-recent" aria-labelledby="pr-recent-h">'
    + `<h3 id="pr-recent-h">${t('prRecentHead')}</h3><p class="note">${t('prShown', { k: prN(k), n: prN(rows.length) })}</p>`
    + `<ul class="pr-answers">${items.join('')}</ul>`
    + (k < rows.length ? `<div class="followup"><button class="btn" type="button" data-pact="more">${t('prMore', { k: prN(Math.min(PR_PAGE, rows.length - k)) })}</button></div>` : '')
    + '</section>';
}
// 再显示: the next page under the ones on show (only the list is drawn again; the keyboard goes to the first new answer)
function prMore() {
  const sec = $('pr-recent');
  if (!sec || !PR.data) return;
  const before = Math.min(PR.page, PR.data.rows.length);
  PR.page += PR_PAGE;
  sec.outerHTML = prRecentHtml();
  const first = $('pr-recent').querySelectorAll('.pr-ans')[before];
  const btn = first && first.querySelector('[data-pact="redo"]');
  if (btn) btn.focus({ preventScroll: true });
  const n = PR.data.rows.length;
  txSay(t('prShown', { k: prN(Math.min(PR.page, n)), n: prN(n) })); // (said: the keyboard is now on the first new answer)
}

/* ---------- the charts ---------- */
/* Inline SVG at the box's own width (drawn again when it changes), with the challenge timeline's marks and classes
   (style.css .tl-*): one y axis each, a crosshair that snaps to the nearest day or answer on hover, touch and the
   arrow keys, and a tooltip with every number there. Each chart's numbers are also in the page: the days in a table
   under the chart; the GTO spots in a table of the answers that gave up the most (the chart's biggest steps) with the
   running totals there, the totals under the chart, and every answer's own numbers in the recent answers. */
const PR_CHARTS = [];
let prDocBound = false;
function prChartsOff() {
  for (const c of PR_CHARTS) if (c.ro) c.ro.disconnect();
  PR_CHARTS.length = 0;
}
function prMountCharts(box) {
  prChartsOff();
  const A = PR.data.A;
  const days = box.querySelector('#pr-days');
  if (days && A.chartDays.length) PR_CHARTS.push(prChart(days, prDaysSpec(A.chartDays)));
  const gto = box.querySelector('#pr-gto');
  if (gto && A.vs.pts.length) PR_CHARTS.push(prChart(gto, prGtoSpec(A.vs.pts)));
}
function prChart(el, spec) {
  const c = { el, spec, geo: null, at: null, shown: false, via: 'mouse', gesture: null, w: 0, print: false, ro: null };
  prDraw(c);
  const at = (e) => {
    const G = c.geo;
    return Math.max(0, Math.min(G.N - 1, Math.floor((e.clientX - el.getBoundingClientRect().left - G.L) / G.band)));
  };
  const via = (e) => (e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'mouse');
  // touch: a tap shows a day, a sideways drag scrubs, a vertical swipe scrolls the page (pointercancel) and leaves the
  // tooltip as it was; mouse: the crosshair follows the pointer
  el.addEventListener('pointerdown', (e) => { c.via = via(e); c.gesture = c.via === 'touch' ? { id: e.pointerId, shown: c.shown, at: c.at } : null; });
  el.addEventListener('pointermove', (e) => {
    if (!c.geo || (via(e) === 'touch' && !(c.gesture && c.gesture.id === e.pointerId))) return;
    c.via = via(e);
    prShow(c, at(e));
  });
  el.addEventListener('pointerup', (e) => {
    if (!c.geo || !c.gesture || c.gesture.id !== e.pointerId) return;
    c.gesture = null; c.via = 'touch';
    prShow(c, at(e));
  });
  el.addEventListener('pointercancel', (e) => {
    const g = c.gesture;
    if (!g || g.id !== e.pointerId) return;
    c.gesture = null;
    if (g.shown && g.at != null) prShow(c, g.at); else prHide(c);
  });
  el.addEventListener('pointerleave', (e) => { if (via(e) === 'mouse' && document.activeElement !== el) prHide(c); });
  el.addEventListener('keydown', (e) => {
    if (!c.geo) return;
    const k = c.at ?? c.geo.N - 1;
    const big = Math.max(1, Math.round(c.geo.N / 10));
    const to = { ArrowLeft: k - 1, ArrowDown: k - 1, ArrowRight: k + 1, ArrowUp: k + 1, PageDown: k - big, PageUp: k + big, Home: 0, End: Infinity }[e.key];
    if (to != null) { e.preventDefault(); c.via = 'key'; prShow(c, to); } else if (e.key === 'Escape') prHide(c);
  });
  el.addEventListener('focus', () => { if (!c.shown && c.geo) { c.via = 'key'; prShow(c, c.at ?? c.geo.N - 1); } });
  el.addEventListener('blur', () => prHide(c));
  if (!prDocBound) { // a tap anywhere else puts the tooltip away
    prDocBound = true;
    document.addEventListener('pointerdown', (e) => { for (const x of PR_CHARTS) if (x.shown && !x.el.contains(e.target)) prHide(x); });
  }
  if (typeof ResizeObserver === 'function') {
    c.ro = new ResizeObserver(() => {
      if (!el.isConnected) { c.ro.disconnect(); return; }
      if (!c.print && Math.floor(el.clientWidth) !== c.w) prDraw(c); // (while printing, the page's drawing stays)
    });
    c.ro.observe(el);
  }
  return c;
}
function prDraw(c, width = null) {
  const W = Math.floor(width ?? c.el.clientWidth);
  if (!W) return;
  c.w = W;
  c.geo = c.spec.draw(c.el, W);
  if (c.shown && c.at != null) prShow(c, c.at);
}
function prHide(c) {
  c.shown = false;
  const hov = c.el.querySelector('.tl-hover');
  if (hov) hov.setAttribute('visibility', 'hidden');
  const tip = c.el.querySelector('.tl-tip');
  if (tip) tip.hidden = true;
}
// The crosshair, the points and the tooltip at position k
function prShow(c, k) {
  const G = c.geo;
  const el = c.el;
  const hov = el.querySelector('.tl-hover');
  if (!G || !hov) return;
  k = Math.max(0, Math.min(G.N - 1, k));
  c.at = k;
  c.shown = true;
  const h = c.spec.hover(k);
  hov.setAttribute('visibility', 'visible');
  const cr = hov.querySelector('.tl-cross');
  cr.setAttribute('x1', Math.round(h.x) + 0.5);
  cr.setAttribute('x2', Math.round(h.x) + 0.5);
  const cell = hov.querySelector('.tl-hcell');
  if (cell && h.cell) { cell.setAttribute('x', h.cell[0]); cell.setAttribute('width', h.cell[1]); }
  for (const [cls, y] of Object.entries(h.ys)) {
    const p = hov.querySelector(`.tl-hp.${cls}`);
    if (p) { p.setAttribute('cx', h.x); p.setAttribute('cy', y); }
  }
  const tip = el.querySelector('.tl-tip');
  tip.innerHTML = c.spec.tip(k);
  tip.hidden = false;
  tip.style.width = '';
  tip.style.maxWidth = '';
  // beside the crosshair, on the side with room; on a phone the whole width, above the chart if that is on screen
  let phone = G.W < 480;
  if (!phone) {
    const [right, left] = [G.W - h.x - 16, h.x - 16];
    let tw = tip.offsetWidth;
    if (tw > right && tw > left) {
      if (Math.max(right, left) >= 200) { tip.style.maxWidth = `${Math.floor(Math.max(right, left))}px`; tw = tip.offsetWidth; } else phone = true;
    }
    tip.style.left = `${Math.round(Math.max(0, tw <= right ? h.x + 16 : h.x - 16 - tw))}px`;
    tip.style.top = `${G.top}px`;
  }
  if (phone) {
    tip.style.width = `${G.W}px`;
    tip.style.left = '0px';
    const th = tip.offsetHeight;
    tip.style.top = `${el.getBoundingClientRect().top - th - 6 >= 0 ? -th - 6 : G.H + 6}px`;
  }
  el.setAttribute('aria-valuenow', k + 1);
  el.setAttribute('aria-valuetext', c.spec.aria(k));
}
// Shared by both charts: the text measure, crisp hairlines, one decimal
function prCanvas(el) {
  const font = `11px ${getComputedStyle(el).fontFamily}`;
  return { tw: (s, bold = false) => tlTextWidth(s, bold ? `600 ${font}` : font), f1: (v) => Math.round(v * 10) / 10, crisp: (v) => Math.round(v) + 0.5 };
}
// End labels at the right of the plot, top to bottom; where two would touch they move apart, a short leader to each
function prEnds(ends, ex, y, top, bottom, f1) {
  let s = '';
  const lab = ends.map((e) => ({ ...e, y0: y(e.v) })).sort((a, b) => a.y0 - b.y0);
  lab.forEach((e, j) => { e.y = j ? Math.max(e.y0, lab[j - 1].y + 13) : e.y0; });
  for (let j = lab.length - 1; j >= 0; j--) lab[j].y = Math.min(lab[j].y, j < lab.length - 1 ? lab[j + 1].y - 13 : bottom);
  for (const e of lab) {
    e.y = Math.max(e.y, top);
    if (Math.abs(e.y - e.y0) > 1) s += `<line class="tl-lead" x1="${ex + 2}" y1="${f1(e.y0)}" x2="${ex + 8}" y2="${f1(e.y)}"/>`;
    s += `<text class="tl-end${e.cls ? ` ${e.cls}` : ''}" x="${ex + 10}" y="${f1(e.y + 4)}">${esc(e.s)}</text>`;
  }
  return s;
}
/* Labels along x, as far apart as their width needs. Days: positions 0, step, 2 step, ... and the last where it fits.
   Counts (count: true): the 1st, then the step-th, 2 step-th, ... (1, 50, 100, ...), as the challenge's timeline. */
function prXLabels(N, band, x, W, y, label, tw, steps, count = false) {
  const minGap = Math.max(tw(label(0)), tw(label(N - 1))) + 16;
  const step = steps.find((st) => st * band >= minGap) || steps[steps.length - 1];
  const ks = [];
  if (count) {
    for (let k = step - 1; k < N; k += step) ks.push(k);
    if (!ks.length || ks[0] * band >= minGap) ks.unshift(0);
  } else {
    for (let k = 0; k < N; k += step) ks.push(k);
    if (N > 1 && ks[ks.length - 1] !== N - 1 && (N - 1 - ks[ks.length - 1]) * band >= minGap) ks.push(N - 1);
  }
  let s = '';
  for (const k of ks) {
    const cx = x(k);
    const w = tw(label(k));
    const anchor = cx + w / 2 > W ? 'end' : cx - w / 2 < 0 ? 'start' : 'middle';
    s += `<text x="${Math.round(cx * 10) / 10}" y="${y}" text-anchor="${anchor}">${esc(label(k))}</text>`;
  }
  return s;
}

// Progress by day: the share of answers graded best or good, and of answers like Pluribus's, with the day's grades below
function prDaysSpec(days) {
  let G = null;
  const val = { you: (D) => D.good / D.n, plu: (D) => D.same / D.n };
  return {
    draw(el, W) { G = prDaysDraw(el, W, days, val); return G; },
    hover(k) {
      const w = Math.max(G.cw, 2) + 4;
      return { x: G.x(k), ys: { 'tl-you': G.y(val.you(days[k])), 'tl-plu': G.y(val.plu(days[k])) }, cell: [G.x(k) - w / 2, w] };
    },
    tip(k) {
      const D = days[k];
      const row = (cls, v, label) => `<div class="tl-tip-r"><i class="tl-lk ${cls}"></i><b>${v}</b> <span>${esc(label)}</span></div>`;
      let html = `<div class="tl-tip-h"><b>${esc(prDateText(D.key, { weekday: true }))}</b> · ${tn('prTipN', D.n, { n: prN(D.n) })}</div>`
        + row('tl-you', pct(val.you(D)), t('prLnGood')) + row('tl-plu', pct(val.plu(D)), t('prLnSame'))
        + `<div class="tl-tip-s">${D.ev ? t('prTipEv', { n: D.ev, x: potShare(D.evX / D.ev) }) : t('prTipNoEv')}</div>`
        + `<div class="tl-tip-s pr-tip-g">${GRADES.filter((g) => D.counts[g]).map((g) => `<span>${prSw(g)}${esc(t('gNames')[g])} ${D.counts[g]}</span>`).join('')}</div>`;
      if (D.rep) html += `<div class="tl-tip-s">${tn('prTipRep', D.rep, { r: prN(D.rep) })}</div>`;
      if (D.n < PR_LOW) html += `<div class="tl-tip-s">${t('prTipLow', { low: PR_LOW })}</div>`;
      return html;
    },
    aria(k) {
      const D = days[k];
      return [prDateText(D.key, { weekday: true }), tn('prTipN', D.n, { n: D.n }), `${t('prLnGood')} ${pct(val.you(D))}`, `${t('prLnSame')} ${pct(val.plu(D))}`,
        D.rep ? tn('prTipRep', D.rep, { r: D.rep }) : '', D.n < PR_LOW ? t('prTipLow', { low: PR_LOW }) : ''].filter(Boolean).join(' · ');
    },
  };
}
function prDaysDraw(el, W, days, val) {
  const N = days.length;
  const { tw, f1, crisp } = prCanvas(el);
  const wide = W >= 560;
  const last = days[N - 1];
  const low = (k) => days[k].n < PR_LOW;
  /* The end labels: the last day's shares, at the lines' ends. A last day with few answers (the first few of today,
     say) has them in the muted ink with its count, as its marks are drawn: the chart's most visible numbers are then
     not its least sure ones (the earlier days are in the tooltip and the table) */
  const lowLast = low(N - 1);
  const ends = wide ? [['you', 'prEndGood'], ['plu', 'prEndSame']].map(([k, name]) => {
    const v = val[k](last);
    return lowLast ? { v, s: tn('prEndLow', last.n, { name: t(name), v: pct(v), n: prN(last.n) }), cls: 'pr-end-low' } : { v, s: `${t(name)} ${pct(v)}` };
  }) : [];
  const yt = [0, 0.25, 0.5, 0.75, 1];
  const ylab = yt.map((v) => `${Math.round(100 * v)}%`);
  const L = Math.ceil(Math.max(...ylab.map((s) => tw(s)), tw(t('tlStrip')))) + 8;
  const Rm = ends.length ? Math.ceil(Math.max(...ends.map((e) => tw(e.s, !e.cls)))) + 16 : 8;
  const top = 8;
  const plotH = Math.round(Math.max(130, Math.min(190, W * 0.24)));
  const pw = W - L - Rm;
  const band = pw / N;
  const stripH = wide ? 44 : 36;
  const sy = top + plotH + 10;
  const H = sy + stripH + 22;
  const x = (k) => L + (k + 0.5) * band;
  const y = (v) => top + (1 - v) * plotH;
  let s = `<svg class="tl-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">`;
  yt.forEach((v, j) => {
    const yy = crisp(y(v));
    s += `<line class="${v === 0 ? 'tl-zero' : 'tl-grid'}" x1="${L}" x2="${L + pw}" y1="${yy}" y2="${yy}"/>`
      + `<text x="${L - 6}" y="${yy + 4}" text-anchor="end">${ylab[j]}</text>`;
  });
  /* A day with few answers is marked by channels the grade ramp and the series colours do not use, in the same full
     colours (a fainter colour would read as another grade, and two faint lines blend into a colour of neither): the
     steps that touch it are dotted, its dots hollow, its column half as wide. */
  for (const [key, cls] of [['plu', 'tl-plu'], ['you', 'tl-you']]) { // Pluribus-like under, best-or-good on top
    let solid = '';
    let dotted = '';
    for (let k = 1; k < N; k++) {
      const seg = `M${f1(x(k - 1))},${f1(y(val[key](days[k - 1])))}L${f1(x(k))},${f1(y(val[key](days[k])))}`;
      if (low(k - 1) || low(k)) dotted += seg; else solid += seg;
    }
    if (dotted) s += `<path class="tl-l ${cls} pr-dotted" d="${dotted}"/>`;
    if (solid) s += `<path class="tl-l ${cls}" d="${solid}"/>`;
  }
  // a dot on each day where the days are far enough apart (always for a single day)
  if (band >= 14 || N === 1) {
    const r = band >= 20 ? 4 : 3;
    for (const [key, cls] of [['plu', 'tl-plu'], ['you', 'tl-you']]) {
      days.forEach((D, k) => { s += `<circle class="pr-dot ${cls}${low(k) ? ' pr-hollow' : ''}" cx="${f1(x(k))}" cy="${f1(y(val[key](D)))}" r="${r}"/>`; });
    }
  }
  if (ends.length) s += prEnds(ends, L + pw, y, top, top + plotH + 4, f1);
  // the day's grades: a 100% column, best at the bottom, with a hairline of surface between the parts
  const gap = band >= 6 ? 2 : band >= 3 ? 1 : 0;
  const cw = Math.min(band - gap, 24);
  s += `<g${gap ? '' : ' shape-rendering="crispEdges"'}>`;
  days.forEach((D, k) => {
    const w = low(k) ? Math.max(1, cw / 2) : cw; // (a day with few answers: half as wide)
    const a = f1(x(k) - w / 2);
    const parts = GRADES.filter((g) => D.counts[g]);
    let yb = sy + stripH;
    parts.forEach((g, j) => {
      const h = (stripH * D.counts[g]) / D.n;
      const cut = j < parts.length - 1 && h > 2 ? 1 : 0;
      s += `<rect class="tl-cell g-${g}" x="${a}" y="${f1(yb - h + cut)}" width="${f1(w)}" height="${f1(Math.max(0.5, h - cut))}"/>`;
      yb -= h;
    });
  });
  s += `</g><text x="${L - 6}" y="${sy + stripH / 2 + 4}" text-anchor="end">${esc(t('tlStrip'))}</text>`;
  s += prXLabels(N, band, x, W, sy + stripH + 15, (k) => prDateText(days[k].key, { short: true }), tw, [1, 2, 3, 5, 7, 10, 14, 20, 30, 50, 100, 200, 500]);
  s += `<g class="tl-hover" visibility="hidden"><line class="tl-cross" x1="0" x2="0" y1="${top}" y2="${sy + stripH + 3}"/>`
    + `<rect class="tl-hcell" x="0" y="${sy - 2}" width="4" height="${stripH + 4}" rx="2"/>`
    + '<circle class="tl-hp tl-plu" r="4"/><circle class="tl-hp tl-you" r="4"/></g></svg>';
  el.innerHTML = `${s}<div class="tl-tip" hidden></div>`;
  return { W, H, L, top, band, cw, N, x, y };
}

// Round steps for an axis from 0: about n of 1, 2, 2.5 or 5 times a power of ten, the last at or above hi
function prTicks(hi, n) {
  if (!(hi > 0)) return [0, 1];
  const raw = hi / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw - 1e-9);
  const out = [0];
  while (out[out.length - 1] < hi - 1e-9) out.push(Math.round((out.length * step) * 100) / 100);
  return out;
}
// The GTO spots: the EV given up so far, you and Pluribus at the same spots, answer by answer
function prGtoSpec(P) {
  let G = null;
  return {
    draw(el, W) { G = prGtoDraw(el, W, P); return G; },
    hover(k) { return { x: G.x(k), ys: { 'tl-you': G.y(P[k].you), 'tl-plu': G.y(P[k].plu) } }; },
    tip(k) {
      const { r } = P[k];
      const row = (cls, v, label) => `<div class="tl-tip-r"><i class="tl-lk ${cls}"></i><b>${v}</b> <span>${esc(label)}</span></div>`;
      return `<div class="tl-tip-h"><b>${t('prGtoTipHead', { k: prN(k + 1), date: esc(prDateText(prDayKey(r.e[0]))) })}</b></div>`
        + row('tl-you', bb(r2(P[k].you)), `${t('prGtoYou')} · ${t('prGtoTipCum')}`) + row('tl-plu', bb(r2(P[k].plu)), `Pluribus · ${t('prGtoTipCum')}`)
        + `<div class="tl-tip-s">${t('prRowHand', { id: esc(r.s.h.id), pos: r.s.pos })} · ${esc(catLabel(r.x.d.category))}</div>`
        + `<div class="tl-tip-g">${gradeBadge(r.x.g.grade, 'ev')} <span>${esc(t('prGtoTipThis', { a: bb(r.x.d.evLoss), b: bb(r.x.botLoss) }))}</span></div>`;
    },
    aria(k) {
      const { r } = P[k];
      return [t('prGtoTipHead', { k: k + 1, date: prDateText(prDayKey(r.e[0])) }), `${t('prGtoYou')} ${bb(r2(P[k].you))}`,
        `Pluribus ${bb(r2(P[k].plu))}`, t('gNames')[r.x.g.grade]].join(' · ');
    },
  };
}
function prGtoDraw(el, W, P) {
  const N = P.length;
  const { tw, f1, crisp } = prCanvas(el);
  const wide = W >= 560;
  const last = P[N - 1];
  const plotH = Math.round(Math.max(130, Math.min(200, W * 0.26)));
  const yt = prTicks(Math.max(last.you, last.plu), Math.max(3, Math.min(5, Math.floor(plotH / 45))));
  const ylab = yt.map((v, j) => `${v}${j === yt.length - 1 ? 'bb' : ''}`);
  const v1 = (v) => `${Math.round(v * 10) / 10}bb`;
  const ends = wide ? [['you', t('prGtoYou')], ['plu', 'Pluribus']].map(([k, name]) => ({ v: last[k], s: `${name} ${v1(last[k])}` })) : [];
  const L = Math.ceil(Math.max(...ylab.map((s) => tw(s)), tw(t('prGtoAxis')))) + 8;
  const Rm = ends.length ? Math.ceil(Math.max(...ends.map((e) => tw(e.s, true)))) + 16 : 8;
  const top = 8;
  const pw = W - L - Rm;
  const band = pw / N;
  const H = top + plotH + 26;
  const x = (k) => L + (k + 0.5) * band;
  const ymax = yt[yt.length - 1];
  const y = (v) => top + (1 - v / ymax) * plotH;
  let s = `<svg class="tl-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">`;
  yt.forEach((v, j) => {
    const yy = crisp(y(v));
    s += `<line class="${v === 0 ? 'tl-zero' : 'tl-grid'}" x1="${L}" x2="${L + pw}" y1="${yy}" y2="${yy}"/>`
      + `<text x="${L - 6}" y="${yy + 4}" text-anchor="end">${esc(ylab[j])}</text>`;
  });
  // from 0 before the first answer; past one answer per pixel the totals are sampled (they only rise)
  let ks = P.map((_, k) => k);
  if (N > pw) {
    const cols = Math.max(2, Math.floor(pw));
    ks = [];
    for (let j = 0; j < cols; j++) { const k = Math.round((j * (N - 1)) / (cols - 1)); if (k !== ks[ks.length - 1]) ks.push(k); }
  }
  const path = (key) => `M${L},${f1(y(0))}${ks.map((k) => `L${f1(x(k))},${f1(y(P[k][key]))}`).join('')}`;
  s += `<path class="tl-l tl-plu" d="${path('plu')}"/><path class="tl-l tl-you" d="${path('you')}"/>`;
  if (ends.length) s += prEnds(ends, L + pw, y, top, top + plotH + 4, f1);
  s += prXLabels(N, band, x, W, top + plotH + 17, (k) => prN(k + 1), tw, [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000], true);
  s += `<text x="${L - 6}" y="${top + plotH + 17}" text-anchor="end">${esc(t('prGtoAxis'))}</text>`;
  s += `<g class="tl-hover" visibility="hidden"><line class="tl-cross" x1="0" x2="0" y1="${top}" y2="${top + plotH + 3}"/>`
    + '<circle class="tl-hp tl-plu" r="4"/><circle class="tl-hp tl-you" r="4"/></g></svg>';
  el.innerHTML = `${s}<div class="tl-tip" hidden></div>`;
  return { W, H, L, top, band, N, x, y };
}

/* ---------- printing (打印 / 存成 PDF) ---------- */
/* As the challenge's report (web/tourney.js "printing"): style.css (@media print) shows the report alone on the light
   palette; beforeprint opens every <details> (the numbers by day, the grade rules) and draws the charts at a page's
   width, afterprint puts back the screen's. The saved PDF is named after the page's title meanwhile. */
const PRPRINT = { details: null, open: null, title: null, y: 0 };
function prBeforePrint() {
  const box = TOUR.view === 'report' && document.body.classList.contains('p-report-on') ? document.querySelector('#preport .p-report') : null;
  if (!box || PRPRINT.details) return;
  PRPRINT.y = window.scrollY;
  PRPRINT.details = [...box.querySelectorAll('details:not(.pr-hand)')]; // (each answer's whole hand stays shut: not printed)
  PRPRINT.open = PRPRINT.details.filter((d) => d.open);
  PRPRINT.details.forEach((d) => { d.open = true; });
  PRPRINT.title = document.title;
  document.title = `pokerlab-practice-report-${ymd(new Date())}`;
  for (const c of PR_CHARTS) { prHide(c); c.print = true; prDraw(c, PRINT_W); }
}
function prAfterPrint(e) {
  if (!PRPRINT.details) return;
  PRPRINT.details.forEach((d) => { d.open = PRPRINT.open.includes(d); });
  document.title = PRPRINT.title;
  PRPRINT.details = null; PRPRINT.open = null; PRPRINT.title = null;
  for (const c of PR_CHARTS) { c.print = false; if (c.el.isConnected) prDraw(c); }
  if (e && e.type === 'afterprint') window.scrollTo(0, PRPRINT.y);
}

/* ---------- files: the practice log as JSON (导出 / 导入) ----------
     { format: 'pokerlab-practice', version: 1, exported: ISO time, site, engine: PokerEngine.VERSION, lang (of the
       reason texts), bot: 'pluribus', device (a random id of the browser that exported it, made at its first export;
       optional),
       log: the practice log as this browser keeps it, oldest first: [time (ms since 1970), hand id, action index,
         kind (fold, check, call, bet, raise), to (bb bet or raised to; null for fold, check and call), 'h' (in a whole
         hand) or 's' (a single spot), and optionally 'i' (imported into that browser from another one's file)]: what
         an import reads. An import marks the entries it adds 'i', unless the file is this browser's own (its device),
         whose entries keep their marks: "earlier practice" takes only unmarked entries from the per-street totals;
       answers: one per log entry the data has, in the same order: { i (its index in log), time, day (local
         YYYY-MM-DD), id, action, mode ('hand' | 'spot'), repeat (the spot was answered before in the log), street (0
         preflop to 3 river), position, category (the kind of spot, PokerEngine.CATEGORIES), you and pluribus
         ([action, amount bet or raised to, else 0]; yours as read now: a bet at the big blind's option is a raise,
         or a check when it is no more than the big blind), same (the same kind of action: fold / check-call /
         bet-raise), followed (Pluribus's very play: a size within 20%), pot, toCall, pros ({ r, c, f }: the pros
         model's mix of bet-raise, check-call, fold), plu (Pluribus's preflop chart for the hand, n: how often it saw
         it; null), gto (null, or the solver's node: a (options, [f|x|c|b|r|A (all-in), amount]), f (how often GTO
         takes each with this hand), l (bb each gives up), you, bot (your option and Pluribus's, indexes into a), acc
         (the solve's error, % of the pot)), offPath (true: the solve's spot is off its equilibrium path), evLoss (bb
         yours gave up, null), pluribusLoss (bb Pluribus's gave up, null), grade, basis ('ev': by GTO, 'freq': by
         frequency), reason, gap ('size': GTO's answer did not fit your size), pluribusGrade (Pluribus's own choice
         by GTO, null) };
       summary: the report's numbers: answers, firstAnswers and repeats (answers at a spot answered before), unknown
         (log entries at a spot the data does not have, or with an action it does not offer there), unreadable (log
         entries that cannot be read), first and last (ms), days, gtoSpots (answers at solved spots),
         gradedByGto, solverError (% of the pot, on average), accuracy ({ all, byGto, byFrequency }: the share of
         first answers graded best or good), samePluribus ({ all, preflop, postflop }: first answers), grades
         ({ byGto, byFrequency, byStreet: [{ street, answers, same, byGto, byFrequency }] }: every answer, per grade),
         gto (first answers graded by GTO, you and Pluribus at the same spots: { answers, skipped (at solved spots,
         graded by frequency for their size), repeats (left out), you and pluribus: { evLoss (bb), perAnswer (% of
         the pot), accuracy, grades } }), byDay ([{ day, answers (first answers), repeats, bestOrGood, same,
         gradedByGto, gtoLoss (% of the pot, on average), grades }]), style ({ looseness ('loose' | 'tight' | null),
         aggression ('aggressive' | 'passive' | null), loose and aggressive: { answers, you, pluribus, z } }),
         categories ([{ category, answers, you, pluribus ({ r, c, f } shares), z (each action, you against Pluribus,
         its action at a spot counted once), gto ({ answers, you, mix, z }, at solved spots; null), ev ({ answers,
         evLoss, pluribusLoss, excess (bb), perAnswer, excessPerAnswer (% of the pot) }; null) }]), sizing ([{ street,
         you, pluribus: { n, median, p25, p75, min, max } (% of the pot) }]), leaks (as listed: kind 'ev' or 'freq',
         ref 'gto' or 'pluribus', cheap: { n, xExcess } for a gap GTO says costs under 1% of the pot per answer),
         earlier ([{ street, answers, same }]: practice not in the log: the per-street totals less this browser's own
         answers in it) }
   Shares are 0-1, amounts in bb. An import checks the format and each entry (a spot of this site's data, an action
   the trainer offers there), merges it into this browser's log (an entry with the same time, hand and action index is
   there already), keeps the latest 20,000 and says what it did; a file it cannot read changes nothing. */
function prAnswerJson(r) {
  const { i, e, s, x } = r;
  const { d, g } = x;
  return { i, time: e[0], day: ymd(new Date(e[0])), id: s.h.id, action: s.q[0], mode: e[5] === 'h' ? 'hand' : 'spot',
    repeat: r.rep, street: s.street, position: s.pos, category: d.category, you: d.you, pluribus: d.pluribus, same: x.same,
    followed: d.followed, pot: d.pot, toCall: d.toCall, pros: d.pros, plu: d.plu, gto: d.gto,
    ...(d.gto && s.node.o ? { offPath: true } : {}), evLoss: d.evLoss, pluribusLoss: x.botLoss,
    grade: g.grade, basis: g.basis, reason: gradeReason(d, g), ...(g.gap ? { gap: g.gap } : {}), pluribusGrade: x.pg };
}
function prSummaryJson(A) {
  const F = A.fresh;
  const evN = prSum(F.grades.ev);
  const frN = prSum(F.grades.freq);
  const goodOf = (c) => c.best + c.good;
  const share = (a, b) => (b ? prR3(a / b) : null);
  const V = A.vs;
  const vn = V.pts.length;
  const dist = (m) => (m ? { n: m.n, median: prR1(m.median), p25: prR1(m.p25), p75: prR1(m.p75), min: prR1(m.min), max: prR1(m.max) } : null);
  const meas = (m) => (m ? { answers: m.n, you: prR3(m.you), pluribus: prR3(m.plu), z: m.z } : null);
  return {
    answers: A.n, firstAnswers: F.n, repeats: A.repeats, unknown: A.unknown, unreadable: A.unreadable, first: A.first, last: A.last, days: A.days.length,
    gtoSpots: A.gtoSpots, gradedByGto: prSum(A.grades.ev), solverError: A.solver.n ? prR1(A.solver.x / A.solver.n) : null,
    accuracy: { all: share(F.good, F.n), byGto: share(goodOf(F.grades.ev), evN), byFrequency: share(goodOf(F.grades.freq), frN) },
    samePluribus: { all: share(F.same, F.n), preflop: share(F.preSame, F.pre), postflop: share(F.same - F.preSame, F.n - F.pre) },
    grades: { byGto: A.grades.ev, byFrequency: A.grades.freq,
      byStreet: A.streets.map((x, k) => ({ street: k, answers: x.n, same: x.same, byGto: x.ev, byFrequency: x.freq })) },
    gto: { answers: vn, skipped: V.skipped, repeats: V.repeats,
      you: { evLoss: r2(V.lossYou), perAnswer: vn ? prR3(V.xYou / vn) : null, accuracy: share(goodOf(V.you), vn), grades: V.you },
      pluribus: { evLoss: r2(V.lossPlu), perAnswer: vn ? prR3(V.xPlu / vn) : null, accuracy: share(goodOf(V.plu), vn), grades: V.plu } },
    byDay: A.days.map((D) => ({ day: ymd(prDayDate(D.key)), answers: D.n, repeats: D.rep, bestOrGood: D.good, same: D.same, gradedByGto: D.ev,
      gtoLoss: D.ev ? prR3(D.evX / D.ev) : null, grades: D.counts })),
    style: { looseness: A.style.looseness, aggression: A.style.aggression, loose: meas(A.style.loose), aggressive: meas(A.style.agg) },
    categories: A.cats.map((c) => ({ category: c.category, answers: c.n, you: prRcf(c.you), pluribus: prRcf(c.plu), z: c.z,
      gto: c.gto ? { answers: c.gto.n, you: prRcf(c.gto.you), mix: prRcf(c.gto.mix), z: c.gto.z } : null,
      ev: c.ev ? { answers: c.ev.n, evLoss: c.ev.loss, pluribusLoss: c.ev.plu, excess: c.ev.excess, perAnswer: prR3(c.ev.xYou),
        excessPerAnswer: prR3(c.ev.xExcess) } : null })),
    sizing: A.sizes.map((x, k) => ({ street: k, you: dist(x.you), pluribus: dist(x.plu) })),
    leaks: A.leaks.map((l) => ({ ...l, ...(l.you ? { you: prRcf(l.you), them: prRcf(l.them) } : {}),
      ...(l.xYou != null ? { xYou: prR3(l.xYou), xExcess: prR3(l.xExcess) } : {}),
      ...(l.cheap ? { cheap: { n: l.cheap.n, xExcess: prR3(l.cheap.xExcess) } } : {}) })),
    earlier: prEarlier(),
  };
}
// The file's text: one key per line at the top, one log entry and one answer per line, the summary's parts one per line
function prFileText() {
  const { log, rows, A } = PR.data;
  const head = { format: PR_FORMAT, version: PR_VERSION, exported: new Date().toISOString(), site: SITE_URL,
    engine: PokerEngine.VERSION, lang, bot: PR.bot, device: prDevice(true) };
  const list = (k, xs) => `${JSON.stringify(k)}: [${xs.length ? `\n${xs.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ` : ''}]`;
  const lines = [...Object.entries(head).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`), list('log', log),
    list('answers', rows.map(prAnswerJson)), `"summary": ${jsonText(prSummaryJson(A), 2, ' ')}`];
  return `{\n ${lines.join(',\n ')}\n}\n`;
}
/* This browser's id in the files it exports: random, made at its first export (null before that). An import of a file
   with this id is this browser's own log coming back (say after 清空), so its entries stay this browser's own. */
function prDevice(make = false) {
  const id = load('practiceDevice', null);
  if (typeof id === 'string' || !make) return typeof id === 'string' ? id : null;
  const b = new Uint8Array(8);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else b.forEach((_, i) => { b[i] = Math.floor(256 * Math.random()); });
  const made = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  save('practiceDevice', made);
  return made;
}
function prDownload(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); // (a phone may ask first and read the file after that)
}
function prExport() {
  if (!PR.data || !PR.data.log.length) return;
  const d = new Date();
  const name = `pokerlab-practice-${ymd(d)}-${hm(d)}.json`;
  prDownload(name, prFileText());
  prSay({ parts: [['prExported', { n: prN(PR.data.log.length), name }, PR.data.log.length]] });
}
// A message under both rows of buttons, drawn in place (the keyboard stays on the button), and said by #t-live
function prSay(m) {
  PR.msg = m;
  const text = prMsgText(m);
  document.querySelectorAll('#preport .t-msg').forEach((el) => { el.textContent = text; el.className = `${m.err ? 'err' : 'flash'} t-msg`; el.hidden = false; });
  txSay(text);
}

// Why a log entry cannot be imported, or graded from the stored log (prCompute) ('shape', 'unknown', 'illegal'), or
// null. The action must be one the trainer offers at that spot (app.js presets, customSubmit), or offered once: fold,
// call or raise facing a bet, check or bet otherwise, and at the big blind's option (nothing to call, but the street
// has a bet) check or raise, or a bet as the trainer used to offer there (read as prKind reads it). Extra fields are
// left out (an import adds its own mark). Needs the challenge library (TOUR.lib).
function prCheckEntry(e) {
  if (!Array.isArray(e) || e.length < 6) return 'shape';
  const [time, id, idx, kind, to, mode] = e;
  if (!isNum(time) || time < Date.UTC(2020, 0, 1) || time > Date.now() + DAY || typeof id !== 'string' || !Number.isInteger(idx) || idx < 0
    || !PR_KINDS.has(kind) || (mode !== 'h' && mode !== 's') || !(to === null || isNum(to))) return 'shape';
  const h = TOUR.lib.byId.get(id);
  const q = h && Array.isArray(h.q) ? h.q.find((x) => x[0] === idx) : null;
  if (!q) return 'unknown';
  const [, , call, stack, sb] = q;
  if (call > 0 ? !['fold', 'call', 'raise'].includes(kind) : !['check', 'bet', ...(sb > 0 ? ['raise'] : [])].includes(kind)) return 'illegal';
  if (kind === 'bet' && !(isNum(to) && to >= Math.min(1, stack) - 1e-9 && to <= stack + 1e-9)) return 'illegal';
  // (a raise to exactly the bet: a typed size the trainer rounded onto it before it checked sizes after rounding)
  if (kind === 'raise' && !(stack > call && isNum(to) && to >= sb - 1e-9 && to <= r2(stack + (sb - call)) + 1e-9)) return 'illegal';
  if (kind !== 'bet' && kind !== 'raise' && to !== null) return 'shape';
  return null;
}
// A file's entries: { add, why: {reason: count} }, or { fail: [key, values] } for a file that is not one
function prParse(text) {
  let d;
  try { d = JSON.parse(text); } catch { return { fail: ['prWhyBadJson'] }; }
  if (!isObj(d)) return { fail: ['prWhyNotOurs'] };
  if (d.format !== PR_FORMAT) {
    return { fail: [d.format === TX_FORMAT ? 'prWhyChallenges' : d.app === 'pokerlab' && d.kind === 'mistakes' ? 'prWhyMistakes' : 'prWhyNotOurs'] };
  }
  if (d.version !== PR_VERSION) return { fail: isNum(d.version) && d.version > PR_VERSION ? ['prWhyNewer', { v: d.version }] : ['prWhyNotOurs'] };
  if (d.bot != null && d.bot !== PR.bot) return { fail: ['prWhyBot', { bot: PR_BOTS[d.bot] || String(d.bot) }] };
  if (!Array.isArray(d.log)) return { fail: ['prWhyNotOurs'] };
  if (!d.log.length) return { fail: ['prWhyEmpty'] };
  const add = [];
  const why = {};
  // an entry from another browser is marked imported ('i'); this browser's own file keeps its entries' marks
  const own = typeof d.device === 'string' && d.device === prDevice();
  for (const e of d.log) {
    const bad = prCheckEntry(e);
    if (bad) why[bad] = (why[bad] || 0) + 1;
    else add.push([e[0], e[1], e[2], e[3], e[4] === null ? null : r2(e[4]), e[5], ...(!own || e[6] === 'i' ? ['i'] : [])]);
  }
  if (!add.length) return { fail: ['prWhyNoneOk', { why: prWhyText(why) }] };
  return { add, why };
}
const prWhyText = (why) => Object.entries(why).map(([k, n]) => `${t('prWhy')[k] || k} ${n}`).join(t('prWhySep'));
// This browser's log with `add` merged in, oldest first, the latest PRACTICE_LOG_MAX kept: { list, k (new ones kept),
// j (already there, or twice in the file), capNew / capOld (new ones / ones already there that fall out) }
function prMerge(add) {
  const mine = practiceLog()[PR.bot] || [];
  const key = (e) => `${e[0]}|${e[1]}|${e[2]}`;
  const seen = new Set(mine.map(key));
  const fresh = [];
  let j = 0;
  for (const e of add) {
    const k = key(e);
    if (seen.has(k)) { j += 1; continue; }
    seen.add(k);
    fresh.push(e);
  }
  const all = [...mine.map((e) => ({ e, old: true })), ...fresh.map((e) => ({ e, old: false }))].sort((a, b) => a.e[0] - b.e[0]);
  const cut = Math.max(0, all.length - PRACTICE_LOG_MAX);
  const out = all.slice(0, cut);
  const kept = all.slice(cut);
  return { list: kept.map((x) => x.e), k: kept.filter((x) => !x.old).length, j,
    capNew: out.filter((x) => !x.old).length, capOld: out.filter((x) => x.old).length };
}
async function prImport(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  let p;
  try {
    const text = await file.text();
    p = (await prLib()) ? prParse(text) : { fail: ['prWhyNoLib'] };
  } catch (err) {
    p = { fail: ['prWhyRead', { err: errText(err) }] };
  }
  input.value = ''; // so that the same file can be chosen again
  if (p.fail) { prSay({ err: true, parts: [['prImpFailed', { why: p.fail }]] }); return; }
  const m = prMerge(p.add);
  const parts = [m.k ? ['prImported', { k: prN(m.k), name: file.name }, m.k] : ['prImpNone']];
  if (m.j) parts.push(['prImpSkipped', { j: prN(m.j) }]);
  if (m.capNew) parts.push(['prImpCapNew', { d: prN(m.capNew), cap: prN(PRACTICE_LOG_MAX) }, m.capNew]);
  if (m.capOld) parts.push(['prImpCapOld', { d: prN(m.capOld), cap: prN(PRACTICE_LOG_MAX) }, m.capOld]);
  const bad = Object.values(p.why).reduce((x, y) => x + y, 0);
  if (bad) parts.push(['prImpRejected', { m: prN(bad), why: prWhyText(p.why) }]);
  if (m.k) { // written in one go: when the browser's storage is full, nothing changes
    const all = practiceLog();
    all[PR.bot] = m.list;
    try { localStorage.setItem(STORE + 'practiceLog', JSON.stringify(all)); } catch (err) {
      prSay({ err: true, parts: [['prImpFailed', { why: isQuota(err) ? ['txQuota'] : ['txWrite', { err: errText(err) }] }]] });
      return;
    }
    PR.msg = { err: false, parts };
    PR.page = PR_PAGE;
    await practiceEnter(true);
    prFocus('import');
    txSay(prMsgText(PR.msg));
    return;
  }
  prSay({ err: !m.j, parts }); // (nothing new: an error only when nothing in the file was here already either)
}
const prFocus = (act) => { const el = $('preport').querySelector(`[data-pact="${act}"]`); if (el) el.focus({ preventScroll: true }); };
// 清空练习记录, in two clicks; only the log of answers goes (the per-street totals and the mistakes stay)
function prClear() {
  if (!PR.armed) { PR.armed = true; prArmed(); return; }
  PR.armed = false;
  const all = practiceLog();
  const n = Array.isArray(all[PR.bot]) ? all[PR.bot].length : 0;
  delete all[PR.bot];
  save('practiceLog', all);
  PR.msg = { err: false, parts: [['prCleared', { n: prN(n) }, n]] };
  PR.page = PR_PAGE;
  practiceEnter(true).then(() => { prFocus('import'); txSay(prMsgText(PR.msg)); });
}
// The clear button's two states, drawn in place
function prArmed() {
  document.querySelectorAll('#preport [data-pact="clear"]').forEach((el) => { el.textContent = t(PR.armed ? 'prClearAsk' : 'prClear'); });
  document.querySelectorAll('#preport .pr-warn').forEach((el) => { el.textContent = PR.armed ? prWarnText() : ''; el.hidden = !PR.armed; });
  if (PR.armed) txSay(prWarnText());
}

/* ---------- 再练这题: the spot in single-spot practice ---------- */
function prRedo(id, idx) {
  const show = () => {
    const d = S.data.pluribus;
    if (S.bot !== 'pluribus') return; // (another bot was chosen while the hands loaded)
    const hi = d ? d.byId.get(id) : undefined;
    const qi = hi == null ? -1 : d.hands[hi].q.findIndex((q) => q[0] === idx);
    if (qi < 0) return;
    S.cur = [hi, qi]; S.ans = null; S.err = ''; S.flash = ''; S.customVal = ''; S.hand = null;
    render();
    window.scrollTo(0, 0);
    const h2 = $('panel').querySelector('h2');
    if (h2) h2.focus({ preventScroll: true });
  };
  S.leak = null; S.format = 'spot'; S.mode = 'random'; S.hand = null; S.ans = null;
  const load = S.bot !== 'pluribus' || !S.data.pluribus;
  S.bot = 'pluribus';
  setView('train');
  if (load) loadBot().then(show).catch(fail);
  else { buildPool(); show(); }
}

/* ---------- loading, events ---------- */
// The challenge library (tourneyLib): every hand by id, the pros model, Pluribus's charts
async function prLib() {
  if (TOUR.lib) return true;
  if (typeof PokerEngine === 'undefined' || typeof PokerEngine.spotRefs !== 'function') return false;
  for (let i = 0; i < 600; i++) {
    if (await tourneyLib()) return true;
    if (!TOUR.loading) return !!TOUR.lib; // it failed
    await new Promise((res) => setTimeout(res, 100)); // another caller is loading it
  }
  return !!TOUR.lib;
}
// Opening the tab (setView), and after an import or clearing (keep: the message stays)
async function practiceEnter(keep = false) {
  if (!keep) { PR.msg = null; PR.armed = false; PR.page = PR_PAGE; }
  PR.err = '';
  const t0 = performance.now();
  try {
    // A report worked out on an earlier visit is still on the page: it stays until the report for the log as it is now
    // is ready, which is drawn once (when the log has not changed, at once). Without one, the loading or computing line.
    const before = TOUR.lib && PR.data && !PR.busy ? PR.data : null;
    const read = before ? prReadLog() : null;
    if (before) prBody(); else prRender();
    const had = !!TOUR.lib;
    if (!(await prLib())) { PR.err = 'prLoadError'; prRender(); return; }
    if (TOUR.view !== 'report') return;
    if (!had) { await prYield(); if (TOUR.view !== 'report') return; } // (reading the library was a task of its own)
    const data = await prCompute(read);
    if (!data || TOUR.view !== 'report') return;
    if (data !== before) { await prYield(); if (TOUR.view !== 'report' || PR.data !== data || PR.busy) return; } // (drawn in a task of its own)
    prRender();
    if (PR.timing) PR.timing.total = performance.now() - t0;
    // said once it is drawn (an import or clearing says what it did instead)
    if (!keep) txSay(data.rows.length ? prLeadText(data.A) : t('prEmpty'));
  } catch (err) {
    // something went wrong in working the report out or drawing it: say so, with 再试一次 (which works it out anew),
    // rather than leave the page on 正在计算 for good
    console.error(err);
    PR.busy = null; PR.data = null; PR.err = 'prComputeError';
    prRender();
    txSay(t('prComputeError'));
  }
}
function prClick(e) {
  if (e.target.id === 'pr-import-file') return; // (导入's click on the file input: nothing to draw while its picker is open)
  const el = e.target.closest('[data-pact]');
  const a = el ? el.dataset.pact : null;
  if (PR.armed && a !== 'clear') { PR.armed = false; prArmed(); } // a confirmation lapses on any other click
  if (!el) return;
  if (a === 'print') window.print();
  else if (a === 'export') prExport();
  else if (a === 'import') { const f = $('pr-import-file'); if (f) f.click(); }
  else if (a === 'clear') prClear();
  else if (a === 'more') prMore();
  else if (a === 'redo') prRedo(el.dataset.id, Number(el.dataset.idx));
  else if (a === 'practise') tourneyPractise(el.dataset.cat);
  else if (a === 'retry') practiceEnter();
}
function practiceInit() {
  document.addEventListener('click', prClick);
  document.addEventListener('change', (e) => { if (e.target.id === 'pr-import-file') prImport(e.target); });
  window.addEventListener('beforeprint', prBeforePrint);
  window.addEventListener('afterprint', prAfterPrint);
  document.addEventListener('pointerdown', () => { if (PRPRINT.details) prAfterPrint(); }, true); // (no afterprint came)
  $('lang').addEventListener('click', () => { if (TOUR.view === 'report') prRender(); }); // app.js switches the language first
  if (location.hash === '#report') TOUR.view = 'report';
  tourneyBody();
  $('tourney').hidden = TOUR.view !== 'tourney';
  $('preport').hidden = TOUR.view !== 'report';
  tourneyTabs();
  if (TOUR.view === 'report') practiceEnter();
}
practiceInit();
