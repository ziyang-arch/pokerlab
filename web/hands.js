/* My hands (我的手牌): the hands you really played, read from hand histories or typed in (web/entry.js),
   graded by the rules practice and the challenge use, and summed up as a tracker would.

   web/handhistory.js reads the text and replays each hand on the engine's table; this file keeps the hands, works the
   report out and draws it. Everything stays in this browser: the hands are kept in IndexedDB (database
   "pokerlab-hands"), never sent anywhere, and go to and from JSON files ("pokerlab-hands" v1, below). One hand can be
   shared as a link with the whole hand in it (#hand=…, HandHistory.toLink), which this view opens (mhSharedHtml).

   Each of your decisions is graded by web/tourney.js's gradeDecision on frequency: preflop by Pluribus's chart for
   the hand (where it saw the hand at least 5 times), else by how often the pros (the challenge's pros model) chose
   your kind of action. There is no GTO answer here (your hands have no solve), so no decision is a blunder. The
   references come from 6-max cash at 100bb without antes: handhistory.js says how far they fit each hand (scope), a
   hand they fit only roughly is marked, and heads-up tables, stacks under 25bb and an early full-ring seat's first
   move before the flop are not graded. Pluribus's and the pros' own stats and bet sizes, the baselines, are counted
   by the same code from the trainer's 10,000 hands.

   It runs after web/practice.js and uses its helpers (prN, prZero, prSum, prPvar, prClampZ, prDirection, prFar,
   prLib, prYield) and the challenge's (gradeDecision, gradeBadge, gradeReason, actName, mixCell, catLabel,
   tourneyPractise, txSay). The view is 'hands' (#hands), switched by tourney.js setView like the others. */
'use strict';

Object.assign(T.zh, {
  tabHands: '我的手牌',
  mhHead: '我的手牌',
  mhIntro: '上传你自己打过的手牌历史，按练习和挑战赛同样的规则逐个决定评价，并且和 Pluribus、职业玩家比较你的数据。',
  mhPrivacy: '只在你的浏览器里分析：手牌存在这个浏览器里（IndexedDB），不会上传到任何地方。',
  mhLoading: '正在载入题库、职业玩家模型和你的手牌…',
  mhComputing: '正在分析 {n} 手牌…（{p}）',
  mhLoadError: '载入数据失败了，刷新页面再试一次。',
  mhComputeError: '分析这些手牌时出错了。再试一次；还是不行的话，请点页面最下面的“反馈问题”告诉我们。',
  mhRetry: '再试一次',
  mhNoDb: '这个浏览器不让网页保存数据（比如无痕模式）：读入的手牌只在这一页里，关掉就没了。',
  // importing
  mhImportHead: '导入手牌历史',
  mhImportNote: '可以读无限注德州的手牌历史：PokerStars、Winamax、ACR（2019 年以后的格式）的文本（.txt），PokerNow 的日志（.csv），Open Hand History（.ohh）。可以一次选多个文件；很多工具能把别的平台的手牌转成 PokerStars 格式。现金局和锦标赛都可以读，但参考来自 6 人桌、100bb 的现金局，其他情况只能大致参考。',
  mhGgNote: '暂不支持 GGPoker：GG 2026 年 10 月起禁止第三方工具，它的政策写明不许用第三方工具导入或转换手牌历史，上传可能让你的账号有风险。',
  mhPick: '选择文件…',
  mhPasteLabel: '或者把手牌历史粘贴在这里：',
  mhPasteGo: '读入粘贴的内容',
  mhPasteEmpty: '先粘贴手牌历史。',
  mhReading: '正在读入…',
  mhAdded: '读入了 {n} 手新的手牌',
  mhAdded_1: '读入了 1 手新的手牌',
  mhDup: '{n} 手已经有了，没有重复加入',
  mhNone: '没有读到可以分析的手牌',
  mhSkipped: '没有读入：{list}',
  mhSkip: { game: '不是无限注德州 {n} 手', straddle: '有 straddle {n} 手', blinds: '盲注不寻常（缺小盲、大盲不足额等）{n} 手',
    noHero: '没有你的底牌，或者看不出哪个玩家是你 {n} 手', broken: '记录不完整或读不通 {n} 手' },
  mhOther: '这里面有暂时读不了的格式（{list}）',
  mhOtherGg: '这里面有 GGPoker 的手牌（{n} 手）：暂不支持。GG 的政策禁止用第三方工具导入或转换手牌历史',
  mhSites: { '888': '888poker', party: 'partypoker', wpnOld: 'ACR 2019 年以前的格式', ipoker: 'iPoker', bovada: 'Bovada / Ignition', coinpoker: 'CoinPoker' },
  mhBad: '第一处对不上的地方：{where}{why}', mhBadAt: '{x}，', mhBadFix: '把这句话发回给 AI，让它改好再粘贴',
  mhBadWhy: { turn: '这时候没轮到这个人', street: '这个行动不在这条街（上一条街没写完，或者多写了）', call: '跟注的数目不对', illegal: '这时候不能这样打，或者尺度不合规则', over: '这时候牌局已经结束了', short: '牌局没有打完', blinds: '没写盲注，或者小盲比大盲大', stack: '有人的筹码还不到一个大盲加前注', deep: '和他的筹码对不上：在 stacks 里写上他的筹码（没写的按 100 个大盲算）', you: '没写你最后怎么打的', gone: '照这样写，赢了或者亮牌的人前面已经弃牌了，可能漏写了一个跟注', lost: '按亮出来的牌，写的赢家赢不了：检查一下花色和公共牌', sum: '赢走的钱和放进底池的对不上', hero: '没写你的位置和两张底牌', seat: '这个人数的桌子没有这个位置', twice: '{c} 出现了两次', words: '看不懂“{c}”：每个行动之间用逗号隔开，下注写成数目，不写底池的几分之几', size: '没写下注的数目', board: '公共牌没写全', who: '没写谁赢了，亮出来的牌也不够判断' },
  mhFileErr: '{f} 读不出来',
  // a hand described in words, for any chatbot to write out
  mhAiHead: '没有手牌历史？让 AI 帮你写', mhAiNote: '用自己的话把这手牌讲一遍，复制提示词，发给你常用的 AI（ChatGPT、Claude、DeepSeek、Kimi 都行），再把它写出来的内容粘贴到上面的框里。底池、跟注的数目和输赢由网页自己算；行动和下注的数目读入后核对一下。',
  mhAiHint: '例：1/2 的 6 人桌，大家都是 200。我在 BTN 拿 AhKd，CO 加到 6，我 3-bet 到 20，他跟。翻牌 As7d2c，他过牌，我下 15，他跟……',
  mhAiGo: '复制提示词', mhAiCopied: '提示词已复制，发给 AI 就行。', mhAiCopy: '复制下面这段提示词，发给 AI。', mhAiHere: '（在这里描述这手牌）',
  mhAiPrompt: `把我描述的这手无限注德州扑克牌，整理成下面这种格式。只输出一个代码块，不要解释。

格式（这个例子是另一手牌）：

{example}

规则：
1. 第一行照抄。players 是人数，没说就写 6。blinds 是小盲/大盲；有人抓盲（straddle）就在这行后面加上 straddle。
2. 人只用位置名，按人数用下面这些，不要用别的：
{seats}
3. hero 那行写我的位置和两张底牌。后面写我的行动时也用位置名。
4. stacks 只写我说了筹码的人，others 是其他人。没说的人不要写，也不要自己换算：网页按 100 个大盲算。都没说就整行不写。
5. 每条街一行：街名后面写新发的公共牌，冒号后面按顺序写行动。行动只有 fold、check、call、bet 数目、raise 数目、allin。raise 后面写加到多少（“加到 90”写 raise 90），不写加了多少。
6. 没提到的人不用写，网页会当作弃牌。
7. show 写亮出来的底牌；没看到的不要写，更不要编。winner 写我说的赢家的位置；我没说谁赢，就不写这一行，不要自己判断，网页会按牌面算。
8. 花色：s 黑桃，h 红桃，d 方块，c 梅花；10 写成 T。没说花色的牌，补上还没用过的花色，和描述的同花、听花情况一致，而且不能和我的底牌重复（我拿 AhKh，翻牌 K72 有两张红桃，就写 Kd 7h 2h）。
9. 直接写，不要反问，也不要确认。只有我的底牌、我的位置或者某个下注的数目没说，才先问我缺的那一样。

这手牌是：
{hand}`,
  mhJsonAdded: '从文件里读入了 {n} 手新的手牌',
  mhJsonBad: '这个 JSON 文件不是“我的手牌”导出的文件',
  // the report
  mhEmpty: '还没有手牌。导入手牌历史，或者手动录入一手，就能看到这份报告。',
  mhSay: '我的手牌：{n} 手，现金局 {c} 手，锦标赛 {m} 手。',
  mhLead: '{n} 手，从{from}到{to}：现金局 {c} 手，锦标赛 {m} 手。你的名字：{names}。',
  mhLeadName: '{name}（{n} 手）',
  mhScope: '参考来自 6 人桌、100bb、没有前注的现金局（Pluribus 的牌局）：{s} 手正好是这种牌局；{a} 手只能大致参考（不是 6 人桌、筹码深度不同、有前注或者是锦标赛），评价标为“约”；{x} 手（单挑桌或有效筹码不到 25bb）参考不适用，没有评。',
  mhTRes: '现金局结果', mhTResBig: '{x} bb/100', mhTResSub: '共 {t}，{n} 手',
  mhTAdj: '全下调整后', mhTAdjSub: '95% 区间 {lo} 到 {hi} bb/100',
  mhTAcc: '评为最佳或合理', mhTAccSub: '{n} 个决定（按频率评）',
  mhTNoCash: '没有现金局手牌',
  mhGraphHead: '结果曲线（现金局）',
  mhGraphCap: '横轴是手数（按时间），纵轴是累计盈亏（bb）。全下调整：全下以后发完公共牌的手，按你当时的胜率算期望，去掉运气；摊牌和未摊牌分开看，是你赢在哪里。',
  mhLNet: '实际', mhLAdj: '全下调整', mhLSd: '摊牌', mhLNsd: '未摊牌',
  mhGraphAria: '现金局累计盈亏曲线：实际 {a}，全下调整 {b}，摊牌 {c}，未摊牌 {d}。',
  mhPosHead: '各位置',
  mhPosCols: ['位置', '手数', 'VPIP', 'PFR', '结果 bb/100', '全下调整 bb/100'],
  mhPosNote: '位置按 6 人桌的说法：满员桌前面的位置合在“前位”。结果只算现金局。',
  mhPosEP: '前位',
  mhStatsHead: '数据：和 Pluribus、职业玩家比',
  mhStatsCols: ['数据', '你', 'Pluribus', '职业玩家'],
  mhStatNames: { vpip: 'VPIP（主动入池）', pfr: 'PFR（翻前加注）', open: '没人入池时加注开池', limp: '没人入池时跛入', steal: '偷盲（CO、BTN、SB 开池）',
    threeBet: '3-bet（面对一次加注再加注）', foldTo3: '开池后面对 3-bet 弃牌', cbet: '翻牌 c-bet', foldToCbet: '面对翻牌 c-bet 弃牌',
    wtsd: '看到翻牌后摊牌（WTSD）', wsd: '摊牌赢钱（W$SD）', wwsf: '看到翻牌后赢钱（WWSF）', afq: '翻后进攻频率（下注加注占比）' },
  mhStatsNote: 'Pluribus 和职业玩家的数据来自题库的 1 万手牌（6 人桌，100bb），用和你一样的代码算。括号里是机会数。你的手牌里桌子大小、筹码深度不同，数据会有差别：满员桌入池少是正常的。',
  mhGradesHead: '评价',
  mhGradesNote: '每个决定按频率评：翻前看 Pluribus 的翻前表里这手牌多常这样打，表里没有就看职业玩家；翻后看职业玩家在同类局面多常这样打。你的手牌没有 GTO 解，所以最差只评到失误。标“约”的决定所在的手牌只能大致参考。',
  mhGradesCols: ['街', '决定', '最佳或合理'],
  mhGradesApprox: '其中 {n} 个在只能大致参考的手牌里。',
  mhStyleHead: '风格：每类局面和参考比',
  mhStyleCols: ['局面', '你', '参考（同样的局面）'],
  mhStyleNote: '每格是下注加注 / 跟注或过牌 / 弃牌的比例，括号里是决定数。参考是每个决定当时的参考频率的平均：翻前用 Pluribus 的翻前表（有的话），其余用职业玩家模型。差得多而且有把握（差 10 个百分点以上，|z| ≥ 2）才标红。',
  mhLeaksHead: '漏洞',
  mhLeaksNote: '至少 8 个决定、而且和参考差得多又有把握的局面，按把握大小排。点“练这类题”去练习里专门练这类局面（用 Pluribus 的真实牌局）。',
  mhLeakLine: '你{act} {a}，参考 {b}（{n} 个决定，z = {z}）',
  mhSizeHead: '下注尺度',
  mhSizeCols: ['街', '谁', '中位数', '中间一半', '次数'],
  mhSizeNote: '下注是占底池的比例；加注是加的部分占（底池 + 要跟的）的比例。Pluribus 的来自题库的 1 万手牌。',
  mhYou: '你',
  mhListHead: '手牌',
  mhListShow: { recent: '最近', lost: '输得最多', won: '赢得最多', bad: '有失误' },
  mhListShown: '显示 {k} 手，共 {n} 手',
  mhListNone: '没有这样的手牌。',
  mhMore: '再显示 {k} 手',
  mhOpen: '看这手', mhClose: '收起',
  mhOpenAria: '看这手：{what}', mhCloseAria: '收起：{what}',
  mhSeats: '{n} 人桌',
  mhMtt: '锦标赛',
  mhPlay: '游戏币',
  mhNotGraded: '未评',
  mhApprox: '约',
  mhWhy: { table: '不是 6 人桌', depth: '有效筹码 {eff}bb', ante: '有前注', mtt: '锦标赛（没考虑 ICM）' },
  mhWhyNone: '单挑桌或有效筹码不到 25bb：参考不适用',
  mhWhyEp: '满员桌前位的第一个决定：Pluribus 没有这个位置的表',
  mhRefLine: '职业玩家：{mix}', mhChartLine: 'Pluribus 的表（这手牌见过 {n} 次）：{mix}',
  mhMix: '加注 {r} · 跟注 {c} · 弃牌 {f}',
  mhYourMoves: '你的决定',
  mhStreetNone: '（没人行动）',
  mhAllin: '全下', mhAnte: '每人前注 {x}',
  mhRes: '结果 {x}', mhResAdj: '（全下调整 {x}）',
  // files
  mhExport: '导出 (.json)', mhImportJson: '导入 (.json)', mhClear: '清空我的手牌', mhClearAsk: '确定清空？再点一次',
  mhClearWarn: '会删掉这个浏览器里的 {n} 手牌，不能恢复。先导出可以留一份。',
  mhCleared: '已经清空了。',
  // one hand: shared, deleted; and a hand somebody shared
  mhTyped: '手动录入',
  mhShare: '分享链接', mhShareAria: '这手牌的链接',
  mhPic: '分享图', mhPicSave: '存成文件', mhPicNote: '长按或者右键保存，发到群里。图上没有任何人的名字。', mhPicAlt: '分享图：{what}',
  mhShareCopied: '链接已复制，发给朋友就能打开这手牌。', mhShareCopy: '复制下面的链接，发给朋友就能打开这手牌。',
  mhShareNote: '整手牌就在链接里，不经过服务器：位置、盲注、筹码、行动、公共牌、你的底牌和摊牌时看得到的牌。没有任何人的名字，也没有手牌编号和时间。',
  mhDelete: '删除这手', mhDeleteAsk: '确定删除？再点一次', mhDeleteErr: '浏览器没能删除这手牌，它还在。再试一次',
  mhRit: '发了两次牌：这里只有第一次的公共牌，结果是两次合起来的。', mhRitTag: '（发了两次）',
  mhSharedBar: '别人分享的一手牌 · {stakes} · {n} 人桌', mhSharedMine: '去我的手牌',
  mhSharedNote: 'Hero 是分享这手牌的人。每个决定按练习和挑战赛同样的规则评价。',
  mhSharedBad: '这个链接不完整或者坏了，打不开里面的手牌。请对方重新发一次。',
  mhHero: 'Hero', mhHeroMoves: 'Hero 的决定',
});
Object.assign(T.en, {
  tabHands: 'My hands',
  mhHead: 'My hands',
  mhIntro: 'Upload the hands you played: every decision graded by the rules practice and the challenge use, and your stats against Pluribus\'s and the pros\'.',
  mhPrivacy: 'Analysed in your browser only: the hands are kept in this browser (IndexedDB) and never uploaded anywhere.',
  mhLoading: 'Loading the hands, the pros model and your hands…',
  mhComputing: 'Analysing {n} hands… ({p})',
  mhLoadError: 'Could not load the data. Reload the page and try again.',
  mhComputeError: 'Something went wrong analysing these hands. Try again; if it keeps happening, tell us with “Report a problem” at the bottom of the page.',
  mhRetry: 'Try again',
  mhNoDb: 'This browser does not let pages keep data (private browsing?): the hands read stay on this page only and are gone when it closes.',
  mhImportHead: 'Import hand histories',
  mhImportNote: 'Reads no-limit hold\'em hand histories: text from PokerStars, Winamax and ACR (as written since 2019) (.txt), PokerNow logs (.csv) and Open Hand History (.ohh), several files at once; many tools convert other sites\' hands to PokerStars format. Cash games and tournaments are read, but the references come from 6-max cash at 100bb, so anything else is graded only roughly.',
  mhGgNote: 'GGPoker is not supported for now: GG has banned third-party tools since October 2026, and its policy forbids using them to import or convert hand histories, so uploading them could put your account at risk.',
  mhPick: 'Choose files…',
  mhPasteLabel: 'Or paste hand histories here:',
  mhPasteGo: 'Read what is pasted',
  mhPasteEmpty: 'Paste some hand histories first.',
  mhReading: 'Reading…',
  mhAdded: '{n} new hands read',
  mhAdded_1: '1 new hand read',
  mhDup: '{n} were already here and were not added again',
  mhNone: 'No hands to analyse were found',
  mhSkipped: 'Left out: {list}',
  mhSkip: { game: '{n} not no-limit hold\'em', straddle: '{n} with a straddle', blinds: '{n} with unusual blinds (no small blind, a short big blind…)',
    noHero: '{n} without your hole cards, or where nothing tells which player you are', broken: '{n} cut short or unreadable' },
  mhOther: 'This holds a format that is not read yet ({list})',
  mhOtherGg: 'This holds GGPoker hands ({n}): not supported. GG\'s policy forbids importing or converting hand histories with third-party tools',
  mhSites: { '888': '888poker', party: 'partypoker', wpnOld: 'ACR before 2019', ipoker: 'iPoker', bovada: 'Bovada / Ignition', coinpoker: 'CoinPoker' },
  mhBad: 'The first thing that does not fit: {where}{why}', mhBadAt: '{x}, ', mhBadFix: 'send that back to the chatbot to put right, then paste again',
  mhBadWhy: { turn: 'it is not this player\'s turn', street: 'this is not the street it belongs to (the one before is unfinished, or has too much)', call: 'the amount called is wrong', illegal: 'this cannot be played here, or not at this size', over: 'the hand is over by then', short: 'the hand is not finished', blinds: 'the blinds are missing, or the small one is bigger', stack: 'a stack is no more than a big blind and the ante', deep: 'it does not fit the stack: give the stack in the stacks line (100 big blinds where it is not)', you: 'your last action is missing', gone: 'told this way somebody who wins or shows has folded before: a call may have been left out', lost: 'by the cards shown the winner named cannot win: check the suits and the board', sum: 'what was won does not match what was put into the pot', hero: 'your position and two cards are missing', seat: 'a table of this size has no such position', twice: '{c} is there twice', words: '“{c}” is not understood: put a comma between actions, and write a bet as an amount, not as a part of the pot', size: 'the size of the bet is missing', board: 'the board is not complete', who: 'nobody says who won, and not enough cards were shown to tell' },
  mhFileErr: 'could not read {f}',
  mhAiHead: 'No hand history? Let an AI write it', mhAiNote: 'Tell the hand in your own words, copy the prompt, give it to any chatbot (ChatGPT, Claude, DeepSeek, Kimi…), and paste what it writes into the box above. The page works out the pot, the calls and the result itself; check the actions and bet sizes once it is read.',
  mhAiHint: 'E.g. $1/$2, six-handed, everyone has $200. I have AhKd on the button; the CO makes it 6, I 3-bet to 20, he calls. Flop As7d2c, he checks, I bet 15, he calls…',
  mhAiGo: 'Copy the prompt', mhAiCopied: 'Prompt copied: give it to the chatbot.', mhAiCopy: 'Copy the prompt below and give it to the chatbot.', mhAiHere: '(describe the hand here)',
  mhAiPrompt: `Put the no-limit hold'em hand I describe into the format below. Output only one code block, with no explanation.

The format (the example is another hand):

{example}

Rules:
1. Copy the first line. players is how many were dealt in; if I do not say, write 6. blinds is small/big; if there was a straddle, add the word straddle to that line.
2. Name players by position only, with these names for that many players and no others:
{seats}
3. The hero line has my position and my two cards. My actions use my position too.
4. stacks has only the players whose stack I give, others for everyone else. Leave out anyone I do not give one for, and work nothing out yourself: the page takes 100 big blinds. If I give none, leave the line out.
5. One line a street: the new board cards after the street's name, then the actions in order after the colon. The actions are fold, check, call, bet AMOUNT, raise AMOUNT and allin. A raise says what it goes to ("makes it 90" is raise 90), not by how much.
6. Leave out anyone I do not mention: the page takes it that they folded.
7. show has the cards that were shown; leave out cards nobody saw, and never make any up. winner is the position of whoever I say won; if I do not say, leave the line out and do not judge it yourself: the page goes by the cards.
8. Suits are s, h, d and c; a ten is T. For a card whose suit I do not give, choose one that is not used yet, my own cards included, and fits what I say about flushes and draws (I have AhKh and the flop is K72 with two hearts: Kd 7h 2h).
9. Just write it: no questions, no confirming. Only if my cards, my position or the size of a bet is missing, ask me for that one thing.

The hand:
{hand}`,
  mhJsonAdded: '{n} new hands read from the file',
  mhJsonBad: 'This JSON file was not exported from My hands',
  mhEmpty: 'No hands yet. Import hand histories, or type a hand in, to see this report.',
  mhSay: 'My hands: {n} hands, {c} cash, {m} tournament.',
  mhLead: '{n} hands, from {from} to {to}: {c} cash, {m} tournament. Your name: {names}.',
  mhLeadName: '{name} ({n} hands)',
  mhScope: 'The references come from 6-max cash at 100bb without antes (Pluribus\'s games): {s} hands are exactly that; {a} fit only roughly (not 6-handed, other stack depths, antes or a tournament), and their grades are marked “approx.”; {x} (heads-up tables or under 25bb effective) are not graded, as the references do not apply.',
  mhTRes: 'Cash results', mhTResBig: '{x} bb/100', mhTResSub: '{t} in all, {n} hands',
  mhTAdj: 'All-in adjusted', mhTAdjSub: '95% range {lo} to {hi} bb/100',
  mhTAcc: 'Graded best or good', mhTAccSub: '{n} decisions (by frequency)',
  mhTNoCash: 'No cash hands',
  mhGraphHead: 'Results (cash)',
  mhGraphCap: 'Across: hands, in time order; up: the running total in bb. All-in adjusted: a hand whose board was run out after an all-in counts what your equity then was worth, without the luck of the cards. Showdown and non-showdown apart show where you win.',
  mhLNet: 'actual', mhLAdj: 'all-in adjusted', mhLSd: 'showdown', mhLNsd: 'non-showdown',
  mhGraphAria: 'Cash results: actual {a}, all-in adjusted {b}, showdown {c}, non-showdown {d}.',
  mhPosHead: 'By position',
  mhPosCols: ['Position', 'Hands', 'VPIP', 'PFR', 'Result bb/100', 'All-in adj. bb/100'],
  mhPosNote: 'Positions as at a 6-max table: a full ring\'s early seats are together as “early”. Results count cash hands only.',
  mhPosEP: 'Early',
  mhStatsHead: 'Stats: against Pluribus and the pros',
  mhStatsCols: ['Stat', 'You', 'Pluribus', 'Pros'],
  mhStatNames: { vpip: 'VPIP (voluntarily in)', pfr: 'PFR (preflop raise)', open: 'Open-raise when first in', limp: 'Limp when first in', steal: 'Steal (open from CO, BTN, SB)',
    threeBet: '3-bet (re-raise one raise)', foldTo3: 'Fold to a 3-bet after opening', cbet: 'Flop c-bet', foldToCbet: 'Fold to a flop c-bet',
    wtsd: 'Went to showdown (WTSD)', wsd: 'Won at showdown (W$SD)', wwsf: 'Won when saw flop (WWSF)', afq: 'Postflop aggression (share of bets and raises)' },
  mhStatsNote: 'Pluribus\'s and the pros\' stats come from the trainer\'s 10,000 hands (6-max, 100bb), counted by the same code as yours. Opportunities in brackets. Your hands may come from other table sizes and depths, which move the numbers: playing fewer hands at a full table is normal.',
  mhGradesHead: 'Grades',
  mhGradesNote: 'Each decision is graded by frequency: preflop by how often Pluribus\'s chart plays the hand your way, or the pros where the chart has none; postflop by how often the pros chose your kind of action in that kind of spot. Your hands have no GTO solve, so nothing is graded worse than a mistake. Decisions marked “approx.” are in hands the references fit only roughly.',
  mhGradesCols: ['Street', 'Decisions', 'Best or good'],
  mhGradesApprox: '{n} of them are in hands the references fit only roughly.',
  mhStyleHead: 'Style: each kind of spot against the reference',
  mhStyleCols: ['Spot', 'You', 'Reference (same spots)'],
  mhStyleNote: 'Each cell is bet-raise / call-check / fold, with the decisions in brackets. The reference is the average of each decision\'s reference frequencies: Pluribus\'s preflop chart where it has one, else the pros model. Red only where a gap is both large and sure (10 points or more, |z| ≥ 2).',
  mhLeaksHead: 'Leaks',
  mhLeaksNote: 'Kinds of spot with at least 8 decisions and a gap from the reference both large and sure, the surest first. “Practise these” drills that kind of spot in practice, on Pluribus\'s real hands.',
  mhLeakLine: 'you {act} {a}, reference {b} ({n} decisions, z = {z})',
  mhSizeHead: 'Bet sizes',
  mhSizeCols: ['Street', 'Who', 'Median', 'Middle half', 'Count'],
  mhSizeNote: 'A bet as a share of the pot; a raise, what it adds as a share of the pot plus the call. Pluribus\'s come from the trainer\'s 10,000 hands.',
  mhYou: 'You',
  mhListHead: 'Hands',
  mhListShow: { recent: 'Recent', lost: 'Biggest losses', won: 'Biggest wins', bad: 'With a mistake' },
  mhListShown: '{k} of {n} hands shown',
  mhListNone: 'No such hands.',
  mhMore: 'Show {k} more',
  mhOpen: 'Open', mhClose: 'Close',
  mhOpenAria: 'Open: {what}', mhCloseAria: 'Close: {what}',
  mhSeats: '{n}-handed',
  mhMtt: 'tournament',
  mhPlay: 'play money',
  mhNotGraded: 'not graded',
  mhApprox: 'approx.',
  mhWhy: { table: 'not 6-handed', depth: '{eff}bb effective', ante: 'antes', mtt: 'tournament (no ICM)' },
  mhWhyNone: 'heads-up table or under 25bb effective: the references do not apply',
  mhWhyEp: 'an early full-ring seat\'s first move: Pluribus has no chart for it',
  mhRefLine: 'Pros: {mix}', mhChartLine: 'Pluribus\'s chart (saw the hand {n} times): {mix}',
  mhMix: 'raise {r} · call {c} · fold {f}',
  mhYourMoves: 'Your decisions',
  mhStreetNone: '(no action)',
  mhAllin: 'all in', mhAnte: 'ante {x} each',
  mhRes: 'Result {x}', mhResAdj: ' (all-in adjusted {x})',
  mhExport: 'Export (.json)', mhImportJson: 'Import (.json)', mhClear: 'Clear my hands', mhClearAsk: 'Sure? Click again to clear',
  mhClearWarn: 'This deletes the {n} hands in this browser for good. Export first to keep a copy.',
  mhCleared: 'Cleared.',
  mhTyped: 'typed in',
  mhShare: 'Share as a link', mhShareAria: 'the link to this hand',
  mhPic: 'Share as a picture', mhPicSave: 'Save it', mhPicNote: 'Long-press or right-click to save it, then send it to the group. Nobody\'s name is on it.', mhPicAlt: 'Picture to share: {what}',
  mhShareCopied: 'Link copied: whoever opens it sees this hand.', mhShareCopy: 'Copy the link below: whoever opens it sees this hand.',
  mhShareNote: 'The whole hand is in the link and goes through no server: positions, blinds, stacks, the action, the board, your cards and those seen at the showdown. Nobody\'s name is in it, nor the hand\'s number or time.',
  mhDelete: 'Delete this hand', mhDeleteAsk: 'Sure? Click again to delete', mhDeleteErr: 'The browser could not delete the hand: it is still there. Try again',
  mhRit: 'Run twice: only the first board is here, and the result is both together.', mhRitTag: '(run twice)',
  mhSharedBar: 'A hand somebody shared · {stakes} · {n}-handed', mhSharedMine: 'To my hands',
  mhSharedNote: 'Hero is whoever shared the hand. Each decision is graded by the rules practice and the challenge use.',
  mhSharedBad: 'This link is cut short or damaged, and its hand cannot be opened. Ask for it to be sent again.',
  mhHero: 'Hero', mhHeroMoves: 'Hero\'s decisions',
});

const MH_SLICE = 40; // ms of work at a time, between which the page responds
const MH_PAGE = 30; // hands listed at a time
const MH_KN = { f: 'fold', x: 'check', c: 'call', b: 'bet', r: 'raise' };
const MH_AS = ['EP', 'UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const MH_STATS = ['vpip', 'pfr', 'open', 'limp', 'steal', 'threeBet', 'foldTo3', 'cbet', 'foldToCbet', 'wtsd', 'wsd', 'wwsf', 'afq'];
const MH = {
  recs: [], // the hands kept (records, handhistory.js)
  loaded: false, db: true, // read from IndexedDB; false: it cannot be used, the hands live on this page only
  data: null, // { rows, A } the report's numbers
  base: null, // Pluribus's and the pros' stats and sizes (mhBaseline)
  busy: null, err: '', msg: null, armed: false, job: 0,
  list: 'recent', page: MH_PAGE, open: new Set(),
  share: null, // the hand whose link or picture is on show: { id, url, copied } or { id, pic, what }
  del: null, // the hand whose 删除 waits for its second click, by id
  shared: null, // a hand somebody shared, opened from its link in place of the report
};

/* ---------- keeping the hands (IndexedDB) ---------- */
const MH_DB = 'pokerlab-hands';
let mhDbP = null;
function mhDb() {
  if (!mhDbP) {
    mhDbP = new Promise((res, rej) => {
      if (typeof indexedDB === 'undefined') { rej(new Error('no IndexedDB')); return; }
      const rq = indexedDB.open(MH_DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('hands', { keyPath: 'id' });
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
    mhDbP.catch(() => { MH.db = false; });
  }
  return mhDbP;
}
function mhTx(mode, fn) {
  return mhDb().then((db) => new Promise((res, rej) => {
    const tx = db.transaction('hands', mode);
    const out = fn(tx.objectStore('hands'));
    tx.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  }));
}
const mhAll = () => mhTx('readonly', (st) => st.getAll());
const mhPut = (recs) => mhTx('readwrite', (st) => { for (const r of recs) st.put(r); });
const mhWipe = () => mhTx('readwrite', (st) => { st.clear(); });
const mhDrop = (id) => mhTx('readwrite', (st) => { st.delete(id); });
async function mhLoad() {
  if (MH.loaded) return;
  try {
    const all = await mhAll();
    MH.recs = (all || []).filter((r) => r && r.v === HandHistory.VERSION && Array.isArray(r.a) && Array.isArray(r.p));
  } catch (err) {
    MH.db = false;
  }
  MH.loaded = true;
}
// Add hands not kept yet (by id); returns how many were new
async function mhAdd(recs) {
  const have = new Set(MH.recs.map((r) => r.id));
  const fresh = [];
  for (const r of recs) if (!have.has(r.id)) { have.add(r.id); fresh.push(r); }
  if (fresh.length && MH.db) { try { await mhPut(fresh); } catch (err) { console.error(err); MH.db = false; } }
  MH.recs.push(...fresh);
  if (fresh.length) MH.data = null;
  return fresh.length;
}

/* ---------- reading files ---------- */
// A file's text: UTF-8, else UTF-16 (a byte-order mark), else Windows-1252 (older PokerStars files)
async function mhText(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0xFF && buf[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xFE && buf[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}
// Hand-history text: read, keep the new hands, and say what happened (MH.msg parts: [key, values, count])
async function mhAddText(texts) {
  const tot = { hands: [], skipped: {}, other: {}, bad: null };
  for (const text of texts) {
    const r = HandHistory.read(text);
    tot.hands.push(...r.hands);
    for (const [k, v] of Object.entries(r.skipped)) tot.skipped[k] = (tot.skipped[k] || 0) + v;
    for (const [k, v] of Object.entries(r.other)) tot.other[k] = (tot.other[k] || 0) + v;
    tot.bad = tot.bad || r.bad;
  }
  const n = await mhAdd(tot.hands);
  const parts = [];
  if (n) parts.push(['mhAdded', { n: prN(n) }, n]);
  else if (!tot.hands.length) parts.push(['mhNone', {}]);
  if (tot.hands.length > n) parts.push(['mhDup', { n: prN(tot.hands.length - n) }]);
  const skips = Object.entries(tot.skipped).map(([k, v]) => [k, v]);
  if (skips.length) parts.push(['mhSkipped', { list: skips }]);
  if (tot.bad) parts.push(['mhBad', tot.bad], ...(tot.bad.told ? [['mhBadFix', {}]] : []));
  if (tot.other.gg) parts.push(['mhOtherGg', { n: prN(tot.other.gg) }]);
  const others = Object.keys(tot.other).filter((k) => k !== 'gg');
  if (others.length) parts.push(['mhOther', { list: others }]);
  return { parts, err: !n && !tot.hands.length };
}
function mhMsgText(m) {
  const s = m.parts.map(([k, v, c]) => {
    if (k === 'mhSkipped') return t('mhSkipped', { list: v.list.map(([why, x]) => t('mhSkip')[why].replace('{n}', prN(x))).join(lang === 'zh' ? '，' : ', ') });
    if (k === 'mhBad') { // (what to look at, or to tell the chatbot that wrote it)
      const x = v.act && r2(v.act.x);
      const did = v.act && { f: t('aF'), x: t('aX'), c: `${t('aC')}${x ? ` ${x}` : ''}`, b: t('aB', { x }), r: x ? t('aR', { x }) : t('mhAllin') }[v.act.k];
      return t('mhBad', { why: t('mhBadWhy')[v.err].replace('{c}', () => (v.err === 'twice' ? cardText(v.what) : v.what)), where: v.act ? t('mhBadAt', { x: [t(`street${v.act.st}`), v.act.who, did].filter(Boolean).join(' ') }) : '' });
    }
    if (k === 'mhOther') return t('mhOther', { list: v.list.map((x) => t('mhSites')[x] || x).join(', ') });
    if (k === 'mhFileErr') return t('mhFileErr', v);
    return t(c === 1 && T[lang][`${k}_1`] != null ? `${k}_1` : k, v);
  }).join(lang === 'zh' ? '；' : '; ');
  return /[。.…!?！？]$/.test(s) ? s : `${s}${lang === 'zh' ? '。' : '.'}`; // (one full stop)
}
async function mhImportFiles(input) {
  const files = [...(input.files || [])];
  input.value = '';
  if (!files.length) return;
  MH.msg = { parts: [['mhReading', {}]] }; mhRender();
  const texts = [];
  const parts = [];
  let jsonAdded = 0;
  for (const f of files) {
    let text;
    try { text = await mhText(f); } catch (err) { parts.push(['mhFileErr', { f: f.name }]); continue; }
    if (/^\s*\{/.test(text) && !/^\s*\{\s*"ohh"/.test(text)) { // a file this page exported (not Open Hand History)
      const r = mhFromJson(text);
      if (r == null) parts.push(['mhJsonBad', {}]);
      else jsonAdded += await mhAdd(r);
    } else texts.push(text);
  }
  const res = texts.length ? await mhAddText(texts) : { parts: [], err: false };
  if (jsonAdded) parts.unshift(['mhJsonAdded', { n: prN(jsonAdded) }]);
  MH.msg = { parts: [...parts, ...res.parts], err: res.err && !jsonAdded };
  await mhRefresh();
}
async function mhImportPaste() {
  const box = $('mh-paste');
  const text = box ? box.value : '';
  if (!text.trim()) { MH.msg = { parts: [['mhPasteEmpty', {}]], err: true }; mhRender(); return; }
  const res = await mhAddText([text]);
  MH.msg = res;
  if (!res.err) box.value = '';
  await mhRefresh();
}

/* ---------- files: export and import ---------- */
/* "pokerlab-hands" v1: { format, version, exported (ISO time), hands: records (web/handhistory.js) }. An import keeps
   only records of the shape read() gives that replay on this page's table (HandHistory.valid), so a file edited by
   hand or from a newer version reaches the report only as hands it can follow. */
function mhFromJson(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { return null; }
  if (!o || o.format !== 'pokerlab-hands' || !Array.isArray(o.hands)) return null;
  return o.hands.filter(HandHistory.valid);
}
function mhExport() {
  const text = JSON.stringify({ format: 'pokerlab-hands', version: 1, exported: new Date().toISOString(), hands: MH.recs });
  const d = new Date();
  prDownload(`pokerlab-hands-${ymd(d)}-${p2(d.getHours())}${p2(d.getMinutes())}.json`, text);
}
async function mhClear() {
  if (!MH.armed) { MH.armed = true; mhRender(); return; }
  MH.armed = false;
  if (MH.db) { try { await mhWipe(); } catch (err) { console.error(err); } }
  MH.recs = []; MH.data = null; MH.open.clear();
  MH.msg = { parts: [['mhCleared', {}]] };
  await mhRefresh();
}

/* ---------- the numbers ---------- */
/* Pluribus's and the pros' baselines from the trainer's own hands, by handhistory.js's own counting: Pluribus's seat,
   then every other seat (the pros); and Pluribus's bet sizes by street. About 60,000 replays, a fraction of a second. */
function mhBaseline(lib) {
  const plu = {};
  const pros = {};
  const sizes = [0, 1, 2, 3].map(() => []);
  for (const h of lib.hands) {
    const rec = HandHistory.fromLibrary(h);
    for (let s = 0; s < h.p.length; s++) {
      const a = HandHistory.replay(rec, { seat: s, ev: false });
      if (!a.ok) continue;
      mhAddStats(s === h.hero ? plu : pros, a.stats);
      if (s === h.hero) for (const d of a.decisions) { const x = mhSize(d); if (x != null) sizes[d.st].push(x); }
    }
  }
  return { plu, pros, sizes: sizes.map(prDist) };
}
function mhAddStats(A, st) {
  for (const [k, v] of Object.entries(st)) {
    if (!A[k]) A[k] = v.map(() => 0);
    v.forEach((x, i) => { A[k][i] += x; });
  }
}
// A bet as % of the pot; a raise, what it adds as % of the pot plus the call (the practice report's prSize)
function mhSize(d) {
  if (d.to == null) return null;
  return 100 * (d.level > 0 ? (d.to - d.level) / (d.pot + d.toCall) : d.to / d.pot);
}
// [opportunities, times] for a stat, the postflop aggression share included
function mhStat(A, k) {
  if (k === 'afq') { const g = A.agg || [0, 0, 0, 0]; return [g[0] + g[1] + g[2], g[0]]; }
  return A[k] || [0, 0];
}

// One hand: replayed with the references, each decision graded
function mhRow(rec, lib) {
  const a = HandHistory.replay(rec, { lib });
  if (!a.ok) return null;
  const u = rec.bb;
  let worst = null;
  const ds = a.decisions.map((d) => {
    const dd = { street: d.st, category: d.cat, you: [MH_KN[d.k], d.to == null ? null : r2(d.to / u)], evLoss: null,
      pot: r2(d.pot / u), toCall: r2(d.toCall / u), gto: null, pros: d.pros, plu: d.plu, pluribus: null };
    const skip = a.scope === 'none' ? 'none' : d.st === 0 && d.ep ? 'ep' : null;
    const g = skip ? null : gradeDecision(dd);
    if (g && (worst == null || GRADES.indexOf(g.grade) > GRADES.indexOf(worst))) worst = g.grade;
    return { d, dd, g, skip };
  });
  return { rec, a, ds, worst, net: a.net / u, adj: a.adj / u, sdNet: a.sd ? a.net / u : 0, cash: rec.fmt === 'cash' };
}

function mhAggregate(rows) {
  const A = { n: rows.length, cash: 0, mtt: 0, first: null, last: null, names: new Map(), scope: { std: 0, approx: 0, none: 0 },
    res: { n: 0, net: 0, adj: 0, sq: 0, sum: 0, pts: [] }, pos: new Map(), stats: {},
    grades: { all: prZero(), streets: [0, 1, 2, 3].map(prZero), approx: 0 }, cats: new Map(), sizes: [0, 1, 2, 3].map(() => []) };
  let net = 0; let adj = 0; let sd = 0; let nsd = 0;
  for (const r of rows) {
    const { rec, a } = r;
    if (r.cash) A.cash += 1; else A.mtt += 1;
    if (rec.t && (A.first == null || rec.t < A.first)) A.first = rec.t;
    if (rec.t && (A.last == null || rec.t > A.last)) A.last = rec.t;
    const nm = rec.site === 'me' ? '' : rec.p[rec.hero]; // ('': typed in)
    A.names.set(nm, (A.names.get(nm) || 0) + 1);
    A.scope[a.scope] += 1;
    mhAddStats(A.stats, a.stats);
    let P = A.pos.get(a.as);
    if (!P) A.pos.set(a.as, P = { n: 0, stats: {}, cash: 0, net: 0, adj: 0 });
    P.n += 1; mhAddStats(P.stats, a.stats);
    if (r.cash) {
      P.cash += 1; P.net += r.net; P.adj += r.adj;
      net += r.net; adj += r.adj;
      if (a.sd) sd += r.net; else nsd += r.net;
      A.res.n += 1; A.res.sum += r.adj; A.res.sq += r.adj * r.adj;
      A.res.pts.push([net, adj, sd, nsd]);
    }
    for (const x of r.ds) {
      const size = mhSize(x.d);
      if (size != null && a.scope !== 'none') A.sizes[x.d.st].push(size);
      if (!x.g) continue;
      A.grades.all[x.g.grade] += 1;
      A.grades.streets[x.d.st][x.g.grade] += 1;
      if (a.scope === 'approx') A.grades.approx += 1;
      // style: your action group against the reference's mix at the same decision (each decision its own sample)
      const ref = x.d.st === 0 && x.d.plu && x.d.plu.n >= 5 ? x.d.plu : x.d.pros;
      if (!ref) continue;
      let C = A.cats.get(x.d.cat);
      if (!C) A.cats.set(x.d.cat, C = { category: x.d.cat, n: 0, you: { r: 0, c: 0, f: 0 }, ref: { r: 0, c: 0, f: 0 }, v: { r: 0, c: 0, f: 0 } });
      C.n += 1; C.you[actGroup(x.dd.you[0])] += 1;
      for (const k of 'rcf') { C.ref[k] += ref[k] || 0; C.v[k] += prPvar(ref[k] || 0); }
    }
  }
  A.res.net = net; A.res.adj = adj; A.res.sd = sd; A.res.nsd = nsd;
  A.cats = PokerEngine.CATEGORIES.filter((c) => A.cats.has(c)).map((c) => {
    const C = A.cats.get(c);
    const sh = (o) => ({ r: o.r / C.n, c: o.c / C.n, f: o.f / C.n });
    const z = {};
    for (const k of 'rcf') z[k] = prClampZ(C.you[k] - C.ref[k], C.v[k]);
    return { category: c, n: C.n, you: sh(C.you), ref: sh(C.ref), z };
  });
  A.leaks = A.cats.filter((c) => c.n >= 8).map((c) => ({ ...c, ...prDirection(c.z) }))
    .filter((l) => prFar(l.you, l.ref, l.z, l.action)).sort((p, q) => Math.abs(q.z) - Math.abs(p.z));
  A.sizes = A.sizes.map(prDist);
  return A;
}

async function mhCompute() {
  const job = ++MH.job;
  const lib = TOUR.lib;
  if (!MH.base) { MH.base = mhBaseline(lib); await prYield(); if (job !== MH.job) return null; }
  const recs = MH.recs.slice().sort((p, q) => p.t - q.t || (p.hid < q.hid ? -1 : p.hid > q.hid ? 1 : 0));
  const rows = [];
  let mark = performance.now();
  for (let i = 0; i < recs.length; i++) {
    const r = mhRow(recs[i], lib);
    if (r) rows.push(r);
    if (performance.now() - mark > MH_SLICE) {
      MH.busy = { done: i + 1, total: recs.length };
      mhRender();
      await prYield();
      if (job !== MH.job) return null;
      mark = performance.now();
    }
  }
  MH.busy = null;
  MH.data = { rows, A: mhAggregate(rows) };
  return MH.data;
}

/* ---------- drawing ---------- */
const mhBb = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${prN(r2(Math.abs(x)))}bb`;
const mhRate = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${prN(Math.round(Math.abs(x) * 10) / 10)}`;
const mhTone = (x) => (x > 0 ? 'win' : x < 0 ? 'lose' : '');
const mhPct = ([n, k]) => (n ? `${pct(k / n)} <span class="muted">(${prN(n)})</span>` : '–');
const mhDateText = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
const mhPosName = (as) => (as === 'EP' ? t('mhPosEP') : as);
function mhStakes(rec) {
  if (rec.fmt === 'mtt') return `${t('mhMtt')} ${prN(rec.sb / 100)}/${prN(rec.bb / 100)}`;
  const m = (x) => `${rec.cur}${(x / 100).toFixed(x % 100 ? 2 : 0)}`;
  return `${m(rec.sb)}/${m(rec.bb)}${rec.play ? ` ${t('mhPlay')}` : ''}`;
}

function mhBody() {
  document.body.classList.toggle('in-hands', TOUR.view === 'hands');
}
function mhRender() {
  mhBody();
  if (TOUR.view !== 'hands') return;
  const box = $('myhands');
  if (EN.on) { box.innerHTML = enHtml(); return; } // a hand being typed in (web/entry.js)
  if (MH.err) {
    box.innerHTML = `<section class="card-box"><p class="empty-state">${t(MH.err)}</p>`
      + `<p><button class="btn" type="button" data-hact="retry">${t('mhRetry')}</button></p></section>`;
    return;
  }
  if (MH.shared && TOUR.lib) { box.innerHTML = mhSharedHtml(); return; }
  if (!MH.loaded || !TOUR.lib || MH.busy || (MH.recs.length && !MH.data)) {
    const b = MH.busy;
    const text = b ? t('mhComputing', { n: prN(b.total), p: pct(b.done / b.total) }) : t('mhLoading');
    const line = box.querySelector('p.mh-status');
    if (line) line.textContent = text;
    else box.innerHTML = `<section class="card-box"><p class="muted mh-status" role="status">${esc(text)}</p></section>`;
    return;
  }
  const keep = ['mh-paste', 'mh-ai'].map((id) => [id, $(id) ? $(id).value : '']); // (what was typed stays)
  box.innerHTML = mhHtml();
  for (const [id, v] of keep) if (v && $(id)) $(id).value = v;
}

function mhTools(cls) {
  return `<button class="${cls}" type="button" data-hact="print">${t('rPrint')}</button>`
    + `<button class="${cls}" type="button" data-hact="export"${MH.recs.length ? '' : ' disabled'}>${t('mhExport')}</button>`;
}
const mhMsgHtml = () => (MH.msg ? `<p class="${MH.msg.err ? 'err' : 'flash'} t-msg" role="status">${esc(mhMsgText(MH.msg))}</p>` : '');
function mhImportHtml(open) {
  return `<details class="mh-import"${open ? ' open' : ''}><summary>${t('mhImportHead')}</summary>`
    + `<p class="note">${t('mhImportNote')}</p><p class="note">${t('mhGgNote')}</p>`
    + `<div class="followup"><button class="btn primary" type="button" data-hact="pick">${t('mhPick')}</button>`
    + '<input type="file" id="mh-file" multiple hidden></div>' // (no accept: phones would grey out .ohh, a type they do not know)
    + `<label class="mh-paste-l" for="mh-paste">${t('mhPasteLabel')}</label>`
    + '<textarea id="mh-paste" class="mh-paste" rows="5" spellcheck="false" autocomplete="off" placeholder="PokerStars Hand #…"></textarea>'
    + `<div class="followup"><button class="btn" type="button" data-hact="paste">${t('mhPasteGo')}</button></div>`
    + `<details class="mh-aibox"><summary>${t('mhAiHead')}</summary><p class="note">${t('mhAiNote')}</p>`
    + `<textarea id="mh-ai" class="mh-paste" rows="4" aria-label="${esc(t('mhAiHead'))}" placeholder="${esc(t('mhAiHint'))}"></textarea>`
    + `<div class="followup"><button class="btn" type="button" data-hact="prompt">${t('mhAiGo')}</button></div><div id="mh-ai-out"></div></details></details>`;
}

function mhHtml() {
  const D = MH.data;
  let html = '<section class="card-box t-report p-report mh-report">'
    + `<p class="t-print-head">${esc(t('title'))} · ${t('mhHead')} · ${ymd(new Date())} · <a href="${SITE_URL}">${SITE_URL}</a></p>`
    + `<div class="t-rhead"><h2 tabindex="-1">${t('mhHead')}</h2><div class="t-tools">${mhTools('ghost')}</div></div>`
    + `<p class="pr-lead">${t('mhIntro')}</p><p class="note">${t('mhPrivacy')}</p>`
    + (MH.db ? '' : `<p class="err">${t('mhNoDb')}</p>`)
    + mhMsgHtml() + `<div class="followup"><button class="btn" type="button" data-eact="open">${t(enDraft() ? 'enResume' : 'enOpen')}</button></div>`
    + mhImportHtml(!MH.recs.length);
  if (!D || !D.rows.length) return `${html}<p class="empty-state">${t('mhEmpty')}</p></section>`;
  const { A } = D;
  const names = [...A.names.entries()].sort((p, q) => q[1] - p[1]).map(([name, n]) => t('mhLeadName', { name: name ? esc(name) : t('mhTyped'), n: prN(n) }));
  html += `<p class="pr-lead">${t('mhLead', { n: prN(A.n), from: A.first ? mhDateText(A.first) : '–', to: A.last ? mhDateText(A.last) : '–',
    c: prN(A.cash), m: prN(A.mtt), names: names.join(lang === 'zh' ? '，' : ', ') })}</p>`;
  html += `<p class="note">${t('mhScope', { s: prN(A.scope.std), a: prN(A.scope.approx), x: prN(A.scope.none) })}</p>`;
  html += mhTilesHtml(A) + mhGraphHtml(A) + mhPosHtml(A) + mhStatsHtml(A) + mhGradesHtml(A) + mhStyleHtml(A) + mhLeaksHtml(A)
    + mhSizesHtml(A) + mhListHtml();
  html += `<div class="followup">${mhTools('btn')}<button class="btn pr-clear" type="button" data-hact="clear">${t(MH.armed ? 'mhClearAsk' : 'mhClear')}</button></div>`
    + (MH.armed ? `<p class="err">${esc(t('mhClearWarn', { n: prN(MH.recs.length) }))}</p>` : '');
  return `${html}</section>`;
}

function mhTilesHtml(A) {
  const R = A.res;
  let tiles = '';
  if (R.n) {
    const rate = (x) => (100 * x) / R.n;
    const mean = R.sum / R.n;
    const sd = R.n > 1 ? Math.sqrt(Math.max(0, R.sq / R.n - mean * mean) * (R.n / (R.n - 1))) : 0;
    const half = R.n > 1 ? (196 * sd) / Math.sqrt(R.n) : 0; // 95%, per 100 hands
    tiles += prTile(t('mhTRes'), `<span class="${R.net >= 0 ? 'win' : 'lose'}">${t('mhTResBig', { x: mhRate(rate(R.net)) })}</span>`,
      t('mhTResSub', { t: mhBb(R.net), n: prN(R.n) }));
    tiles += prTile(t('mhTAdj'), `<span class="${R.adj >= 0 ? 'win' : 'lose'}">${t('mhTResBig', { x: mhRate(rate(R.adj)) })}</span>`,
      R.n > 1 ? t('mhTAdjSub', { lo: mhRate(rate(R.adj) - half), hi: mhRate(rate(R.adj) + half) }) : '');
  } else tiles += prTile(t('mhTRes'), '–', t('mhTNoCash'));
  const n = prSum(A.grades.all);
  tiles += prTile(t('mhTAcc'), n ? pct((A.grades.all.best + A.grades.all.good) / n) : '–', t('mhTAccSub', { n: prN(n) }));
  return `<div class="tiles">${tiles}</div>`;
}

// The running totals of the cash hands, in bb: actual, all-in adjusted, showdown, non-showdown (an SVG of 600 x 200)
function mhGraphHtml(A) {
  const P = A.res.pts;
  if (P.length < 2) return '';
  const W = 600; const H = 200; const pad = 4;
  const step = Math.max(1, Math.ceil(P.length / 800)); // at most about 800 points a line
  const idx = [];
  for (let i = 0; i < P.length; i += step) idx.push(i);
  if (idx[idx.length - 1] !== P.length - 1) idx.push(P.length - 1);
  let lo = 0; let hi = 0;
  for (const p of P) for (const v of p) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  if (hi - lo < 1) hi = lo + 1;
  const x = (i) => pad + ((W - 2 * pad) * i) / (P.length - 1);
  const y = (v) => pad + ((H - 2 * pad) * (hi - v)) / (hi - lo);
  const line = (j, cls) => `<polyline class="mh-l ${cls}" vector-effect="non-scaling-stroke" points="${idx.map((i) => `${x(i).toFixed(1)},${y(P[i][j]).toFixed(1)}`).join(' ')}"/>`;
  const last = P[P.length - 1];
  const keys = [['mh-net', 'mhLNet', 0], ['mh-adj', 'mhLAdj', 1], ['mh-sd', 'mhLSd', 2], ['mh-nsd', 'mhLNsd', 3]];
  const aria = t('mhGraphAria', { a: mhBb(last[0]), b: mhBb(last[1]), c: mhBb(last[2]), d: mhBb(last[3]) });
  return `<section class="pr-sec"><div class="pr-fig"><h3>${t('mhGraphHead')}</h3>`
    + `<div class="tl-legend">${keys.map(([cls, k, j]) => `<span class="tl-key"><i class="mh-lk ${cls}"></i>${esc(t(k))} ${mhBb(last[j])}</span>`).join('')}</div>`
    + `<div class="mh-graph"><span class="mh-ax mh-hi">${mhBb(hi)}</span><span class="mh-ax mh-lo">${mhBb(lo)}</span>`
    + `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(aria)}">`
    + `<line class="mh-zero" x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" vector-effect="non-scaling-stroke"/>`
    + `${line(3, 'mh-nsd')}${line(2, 'mh-sd')}${line(1, 'mh-adj')}${line(0, 'mh-net')}</svg></div>`
    + `<p class="note">${t('mhGraphCap')}</p></div></section>`;
}

function mhPosHtml(A) {
  const rows = MH_AS.filter((as) => A.pos.has(as)).map((as) => {
    const P = A.pos.get(as);
    const rate = (x) => (P.cash ? `<span class="${x >= 0 ? 'win' : 'lose'}">${mhRate((100 * x) / P.cash)}</span>` : '–');
    return `<tr><td>${esc(mhPosName(as))}</td><td class="num">${prN(P.n)}</td><td class="num">${mhPct(mhStat(P.stats, 'vpip'))}</td>`
      + `<td class="num">${mhPct(mhStat(P.stats, 'pfr'))}</td><td class="num">${rate(P.net)}</td><td class="num">${rate(P.adj)}</td></tr>`;
  });
  return `<section class="pr-sec"><h3>${t('mhPosHead')}</h3><div class="t-scroll"><table class="stats mh-table"><thead><tr>`
    + `${t('mhPosCols').map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    + `<p class="note">${t('mhPosNote')}</p></section>`;
}

function mhStatsHtml(A) {
  const B = MH.base;
  const rows = MH_STATS.map((k) => `<tr><td>${esc(t('mhStatNames')[k])}</td><td class="num"><b>${mhPct(mhStat(A.stats, k))}</b></td>`
    + `<td class="num">${mhPct(mhStat(B.plu, k))}</td><td class="num">${mhPct(mhStat(B.pros, k))}</td></tr>`);
  return `<section class="pr-sec"><h3>${t('mhStatsHead')}</h3><div class="t-scroll"><table class="stats mh-table"><thead><tr>`
    + `${t('mhStatsCols').map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    + `<p class="note">${t('mhStatsNote')}</p></section>`;
}

function mhGradesHtml(A) {
  const G = A.grades;
  const n = prSum(G.all);
  if (!n) return '';
  const sw = (g) => `<i class="tl-sw pr-sw g-${g}"></i>`;
  const row = (label, c, cls = '') => {
    const k = prSum(c);
    return k ? `<tr${cls ? ` class="${cls}"` : ''}><td>${label}</td><td class="num">${prN(k)}</td><td class="num"><b>${pct((c.best + c.good) / k)}</b></td>`
      + `${GRADES.slice(0, 4).map((g) => `<td class="num">${prN(c[g])}</td>`).join('')}</tr>` : '';
  };
  const rows = [0, 1, 2, 3].map((st) => row(t(`street${st}`), G.streets[st])).join('') + row(t('prAll'), G.all, 'pr-total');
  return `<section class="pr-sec"><h3>${t('mhGradesHead')}</h3><div class="t-scroll"><table class="stats pr-gt mh-table"><thead><tr>`
    + `${t('mhGradesCols').map((c) => `<th>${c}</th>`).join('')}${GRADES.slice(0, 4).map((g) => `<th><span class="pr-th">${sw(g)}${esc(t('gNames')[g])}</span></th>`).join('')}`
    + `</tr></thead><tbody>${rows}</tbody></table></div>`
    + `<p class="note">${t('mhGradesNote')}${G.approx ? ` ${t('mhGradesApprox', { n: prN(G.approx) })}` : ''}</p></section>`;
}

function mhStyleHtml(A) {
  if (!A.cats.length) return '';
  const flag = (c) => Object.fromEntries([...'rcf'].map((k) => [k, prFar(c.you, c.ref, c.z, k) ? c.z[k] : 0]));
  const cols = t('mhStyleCols');
  const rows = A.cats.map((c) => `<tr><td>${esc(catLabel(c.category))}</td><td>${mixCell(c.you, c.n)}</td><td>${mixCell(c.ref, c.n, flag(c))}</td></tr>`).join('');
  return `<section class="pr-sec"><h3>${t('mhStyleHead')}</h3><div class="t-scroll"><table class="stats t-freq mh-st"><thead><tr>`
    + `${cols.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div><p class="note">${t('mhStyleNote')}</p></section>`;
}

function mhLeaksHtml(A) {
  const line = (l) => {
    const dir = t('dirNames')[l.dir] || '';
    return `<li><b>${esc(catLabel(l.category))}</b>${dir ? ` · ${esc(dir)}` : ''} <span class="muted">— `
      + `${esc(t('mhLeakLine', { act: t('actNames')[l.action], a: pct(l.you[l.action]), b: pct(l.ref[l.action]), n: prN(l.n), z: fmtZ(l.z) }))}</span>`
      + ` <button class="ghost" type="button" data-hact="practise" data-cat="${esc(l.category)}" aria-label="${esc(t('prPractiseAria', { cat: catLabel(l.category) }))}">${t('rPractise')}</button></li>`;
  };
  return `<section class="pr-sec"><h3>${t('mhLeaksHead')}</h3>`
    + (A.leaks.length ? `<ol class="t-leaks">${A.leaks.map(line).join('')}</ol>` : `<p class="muted">${t('rLeaksNone')}</p>`)
    + `<p class="note">${t('mhLeaksNote')}</p></section>`;
}

function mhSizesHtml(A) {
  const B = MH.base;
  const rows = [];
  const p = (v) => `${Math.round(v)}%`;
  for (let st = 0; st < 4; st++) {
    const pair = [[A.sizes[st], t('mhYou')], [B.sizes[st], 'Pluribus']];
    if (!pair[0][0]) continue;
    pair.forEach(([m, who], j) => {
      rows.push(`<tr${j ? '' : ' class="pr-st0"'}><td>${j ? '' : t(`street${st}`)}</td><td>${esc(who)}</td>`
        + (m ? `<td class="num"><b>${p(m.median)}</b></td><td class="num">${m.n > 1 ? `${p(m.p25)}–${p(m.p75)}` : '–'}</td><td class="num">${prN(m.n)}</td>`
          : '<td class="num">–</td><td class="num">–</td><td class="num">0</td>') + '</tr>');
    });
  }
  if (!rows.length) return '';
  return `<section class="pr-sec"><h3>${t('mhSizeHead')}</h3><div class="t-scroll"><table class="stats mh-table"><thead><tr>`
    + `${t('mhSizeCols').map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    + `<p class="note">${t('mhSizeNote')}</p></section>`;
}

/* ---------- the hands ---------- */
function mhListRows() {
  const rows = MH.data.rows.slice();
  if (MH.list === 'lost') return rows.filter((r) => r.net < 0).sort((p, q) => p.net - q.net);
  if (MH.list === 'won') return rows.filter((r) => r.net > 0).sort((p, q) => q.net - p.net);
  if (MH.list === 'bad') return rows.filter((r) => r.worst === 'mistake' || r.worst === 'inaccuracy').reverse();
  return rows.reverse();
}
function mhListHtml() {
  const rows = mhListRows();
  const k = Math.min(MH.page, rows.length);
  const seg = Object.entries(t('mhListShow')).map(([key, label]) => `<button type="button" class="${MH.list === key ? 'on' : ''}" data-hact="list" data-list="${key}"`
    + ` aria-pressed="${MH.list === key}">${esc(label)}</button>`).join('');
  return `<section class="pr-sec mh-list" id="mh-list"><h3>${t('mhListHead')}</h3><div class="seg mh-seg">${seg}</div>`
    + (rows.length ? `<p class="note">${t('mhListShown', { k: prN(k), n: prN(rows.length) })}</p>`
      + `<ul class="pr-answers mh-hands">${rows.slice(0, k).map(mhHandHtml).join('')}</ul>`
      + (k < rows.length ? `<div class="followup"><button class="btn" type="button" data-hact="more">${t('mhMore', { k: prN(Math.min(MH_PAGE, rows.length - k)) })}</button></div>` : '')
      : `<p class="muted">${t('mhListNone')}</p>`)
    + '</section>';
}
function mhHandHtml(r) {
  const { rec, a } = r;
  const open = MH.open.has(rec.id);
  const what = `${rec.date || rec.hid} · ${mhPosName(a.as)} · ${mhBb(r.net)}`;
  const badge = r.worst ? gradeBadge(r.worst, 'freq') : `<span class="tl-g g-na">${esc(t('mhNotGraded'))}</span>`;
  let html = `<li class="pr-ans mh-hand"><div class="pr-ans-main"><div class="pr-a1">${badge}<span class="pr-when">${esc(rec.date)} · ${esc(mhStakes(rec))}`
    + ` · ${esc(t('mhSeats', { n: rec.p.length }))}</span></div>`
    + `<div class="pr-a2">${esc(a.pos)} ${cardsHtml(rec.h[rec.hero])}${rec.b ? ` · ${cardsHtml(rec.b)}` : ''}${rec.rit ? ` <span class="muted small">${esc(t('mhRitTag'))}</span>` : ''}`
    + ` · <b class="${mhTone(r.net)}">${mhBb(r.net)}</b>${r.adj !== r.net ? ` <span class="muted">${esc(t('mhResAdj', { x: mhBb(r.adj) }))}</span>` : ''}</div>`;
  if (open) html += mhDetailHtml(r);
  html += `</div><button class="ghost pr-redo" type="button" data-hact="open" data-id="${esc(rec.id)}" aria-expanded="${open}"`
    + ` aria-label="${esc(t(open ? 'mhCloseAria' : 'mhOpenAria', { what }))}">${t(open ? 'mhClose' : 'mhOpen')}</button></li>`;
  return html;
}
// A hand opened: the action street by street (seats named by position, you as 你), then your decisions graded
function mhDetailHtml(r) {
  const { rec, a } = r;
  const names = HandHistory.seats(rec.p.length);
  const u = rec.bb;
  const who = (s) => (s === rec.hero ? t('mhYou') : names[s][0]);
  const board = rec.b.match(/../g) || [];
  const streets = [0, 1, 2, 3].map(() => []);
  // the street's bet as each action finds it, to tell a bet from a raise as the table does (a call's amount is what it adds)
  for (const [s, st, k, x] of rec.a) {
    const v = k === 'c' || k === 'b' ? x : k === 'r' ? x : 0;
    const name = k === 'f' ? t('aF') : k === 'x' ? t('aX') : k === 'c' ? `${t('aC')} ${bb(r2(v / u))}`
      : k === 'b' ? t('aB', { x: bb(r2(v / u)) }) : t('aR', { x: bb(r2(v / u)) });
    streets[st].push(`<span class="${s === rec.hero ? 'mh-me' : ''}">${esc(who(s))} ${esc(name)}</span>`);
  }
  const ante = Math.min(...rec.dead); // (0 unless every seat posts one: a returning player's dead blind is not an ante)
  const sbBlind = `${esc(names[0][0])} ${bb(rec.bl[0] / u)} · ${esc(names[1][0])} ${bb(rec.bl[1] / u)}${ante ? ` · ${t('mhAnte', { x: bb(ante / u) })}` : ''}`;
  let html = '<div class="mh-detail"><ol class="mh-streets">';
  for (let st = 0; st < 4; st++) {
    const cards = st === 0 ? '' : st === 1 ? board.slice(0, 3).join('') : board.slice(0, st + 2).join('');
    if (st > 0 && !streets[st].length && board.length < (st === 1 ? 3 : st + 2)) break;
    html += `<li><b>${t(`street${st}`)}</b>${cards ? ` ${cardsHtml(cards)}` : ` <span class="muted small">${sbBlind}</span>`}: `
      + `${streets[st].length ? streets[st].join(lang === 'zh' ? '，' : ', ') : `<span class="muted">${t('mhStreetNone')}</span>`}</li>`;
  }
  html += `</ol><p class="small">${mhResText(r)}</p>`;
  return `${html}<h4>${t('mhYourMoves')}</h4>${mhMovesHtml(r)}${mhToolsHtml(rec.id)}</div>`;
}
const mhResText = (r) => (r.rec.rit ? `${esc(t('mhRit'))} ` : '') + esc(t('mhRes', { x: mhBb(r.net) }) + (r.adj !== r.net ? t('mhResAdj', { x: mhBb(r.adj) }) : ''));
// The decisions of a hand (yours, or in a shared one Hero's), each with its grade and what the references do there
function mhMovesHtml(r) {
  const { a } = r;
  const why = a.why.map((w) => (w === 'depth' ? t('mhWhy').depth.replace('{eff}', prN(Math.round(a.eff))) : t('mhWhy')[w])).join(' · ');
  let html = '<ul class="mh-moves">';
  for (const x of r.ds) {
    const { d, dd, g } = x;
    const mix = (m) => t('mhMix', { r: pct(m.r), c: pct(m.c), f: pct(m.f) });
    let line = `<b>${esc(catLabel(d.cat))}</b> · ${esc(actName(dd.you))} · `; // (the kind of spot names its street)
    if (g) {
      line += `${gradeBadge(g.grade, g.basis)}${a.scope === 'approx' ? ` <span class="tl-freq" title="${esc(why)}">${t('mhApprox')}</span>` : ''}`
        + ` <span class="tl-why">${esc(gradeReason(dd, g))}</span>`;
    } else line += `<span class="tl-g g-na">${esc(t('mhNotGraded'))}</span> <span class="tl-why">${esc(x.skip === 'ep' ? t('mhWhyEp') : t('mhWhyNone'))}</span>`;
    const refs = [];
    if (d.plu) refs.push(t('mhChartLine', { n: prN(d.plu.n), mix: mix(d.plu) }));
    if (d.pros) refs.push(t('mhRefLine', { mix: mix(d.pros) }));
    html += `<li>${line}${refs.length ? `<div class="small muted">${esc(refs.join(' · '))}</div>` : ''}</li>`;
  }
  html += '</ul>';
  if (a.scope === 'approx' && why) html += `<p class="note">${t('mhApprox')}: ${esc(why)}</p>`;
  return html;
}
// Under an open hand: its link, and deleting it
function mhToolsHtml(id) {
  const S = MH.share && MH.share.id === id ? MH.share : null;
  return `<div class="followup"><button class="btn" type="button" data-hact="share" data-id="${esc(id)}">${t('mhShare')}</button>`
    + `<button class="btn" type="button" data-hact="pic" data-id="${esc(id)}">${t('mhPic')}</button>`
    + `<button class="btn" type="button" data-hact="delete" data-id="${esc(id)}">${t(MH.del === id ? 'mhDeleteAsk' : 'mhDelete')}</button></div>`
    + (S && S.pic ? `<img class="mh-pic" src="${S.pic}" alt="${esc(t('mhPicAlt', { what: S.what }))}"><p class="note">${t('mhPicNote')}</p>`
      + `<div class="followup"><a class="btn" href="${S.pic}" download="pokerlab-hand.png">${t('mhPicSave')}</a></div>` : '')
    + (S && S.url ? `<p class="flash" role="status">${t(S.copied ? 'mhShareCopied' : 'mhShareCopy')}</p>`
      + `<input class="mh-link" readonly value="${esc(S.url)}" aria-label="${esc(t('mhShareAria'))}"><p class="note">${t('mhShareNote')}</p>` : '');
}

/* ---------- one hand: shared, deleted ---------- */
// The hand as a link to this page, copied where the browser allows it; it stays on the page to copy by hand
async function mhShare(id) {
  const url = `${location.href.split(/[?#]/)[0]}#hand=${HandHistory.toLink(MH.recs.find((r) => r.id === id))}`;
  MH.share = { id, url, copied: await mhCopy(url) };
  mhRedrawList(`[data-hact="share"][data-id="${CSS.escape(id)}"]`);
}
// True once the text is on the clipboard; false where the browser does not allow it (then it is on the page to copy)
async function mhCopy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
}
// The hand as a picture (web/handimage.js)
function mhPicture(id) {
  const r = MH.data.rows.find((x) => x.rec.id === id);
  MH.share = { id, pic: handImage(r), what: `${mhPosName(r.a.as)} ${split(r.rec.h[r.rec.hero]).map(cardText).join(' ')} ${mhBb(r.net)}` };
  mhRedrawList(`[data-hact="pic"][data-id="${CSS.escape(id)}"]`);
}
// The prompt that has a chatbot put a hand told in words into the short form read() reads (HandHistory.TEXT)
async function mhPrompt() {
  const seats = [2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `- ${t('mhSeats', { n })}: ${n === 2 ? 'BTN BB' : HandHistory.seats(n).map(([nm]) => nm).join(' ')}`).join('\n');
  const text = t('mhAiPrompt', { example: HandHistory.TEXT, seats, hand: $('mh-ai').value.trim() || t('mhAiHere') });
  const ok = await mhCopy(text);
  $('mh-ai-out').innerHTML = `<p class="flash" role="status">${t(ok ? 'mhAiCopied' : 'mhAiCopy')}</p>${ok ? '' : `<textarea class="mh-paste" rows="10" readonly>${esc(text)}</textarea>`}`;
}
async function mhDelete(id) {
  if (MH.del !== id) { MH.del = id; mhRedrawList(`[data-hact="delete"][data-id="${CSS.escape(id)}"]`); return; }
  MH.del = null;
  try { await mhDrop(id); } catch (err) {
    console.error(err);
    // (a browser without a database at all has the hand on this page only: nothing else to delete)
    if (await mhDb().then(() => true, () => false)) { MH.msg = { parts: [['mhDeleteErr', {}]], err: true }; mhRender(); return; }
  }
  MH.msg = null;
  MH.recs = MH.recs.filter((r) => r.id !== id);
  const rows = MH.data.rows.filter((r) => r.rec.id !== id);
  MH.data = { rows, A: mhAggregate(rows) };
  mhRender();
}
// A hand somebody shared: the table at its end, their decisions graded, and the action line
function mhSharedHtml() {
  const r = mhRow(MH.shared, TOUR.lib);
  const { rec } = r;
  const h = { ...HandHistory.toLibrary(rec), p: rec.p.map((_, s) => (s === rec.hero ? t('mhHero') : '')) };
  const bar = t('mhSharedBar', { stakes: esc(mhStakes(rec)), n: rec.p.length });
  return `<section class="card-box t-bar"><span>${bar}</span><button class="ghost" type="button" data-hact="mine">${t('mhSharedMine')}</button></section>`
    + `<div class="play"><section class="card-box table-box">${renderTable(h, null, { meta: '' })}</section><div class="side">`
    + `<section class="card-box panel"><h2 tabindex="-1">${t('mhHeroMoves')} ${cardsHtml(rec.h[rec.hero])}</h2><p class="cmp">${mhResText(r)}</p>`
    + `${mhMovesHtml(r)}<p class="note">${t('mhSharedNote')}</p></section><section class="card-box log">${renderHand(h, null)}</section></div></div>`;
}

/* ---------- entering, events ---------- */
async function mhRefresh() {
  MH.err = '';
  try {
    mhRender();
    await mhLoad();
    if (!(await prLib())) { MH.err = 'mhLoadError'; mhRender(); return; }
    if (TOUR.view !== 'hands') return;
    if (MH.recs.length && !MH.data) { const d = await mhCompute(); if (!d || TOUR.view !== 'hands') return; }
    mhRender();
  } catch (err) {
    console.error(err);
    MH.busy = null; MH.data = null; MH.err = 'mhComputeError';
    mhRender();
  }
}
// Opening the view (tourney.js setView); shared: with the hand of a link (handsInit)
async function handsEnter(shared = false) {
  if (!shared) { MH.msg = null; MH.shared = null; }
  MH.armed = false; MH.del = null; MH.share = null; EN.on = false;
  if (MH.shared) { // (only the references: your own hands are not needed for it)
    mhRender();
    if (!(await prLib())) MH.err = 'mhLoadError';
    mhRender();
    return;
  }
  await mhRefresh();
  if (TOUR.view !== 'hands' || !MH.loaded || MH.err) return;
  const A = MH.data && MH.data.A;
  txSay(A ? t('mhSay', { n: prN(A.n), c: prN(A.cash), m: prN(A.mtt) }) : t('mhEmpty')); // (said once it is drawn)
}
function mhClick(e) {
  if (e.target.id === 'mh-file') return;
  const el = e.target.closest('[data-hact]');
  const a = el ? el.dataset.hact : null;
  if (MH.armed && a !== 'clear') { MH.armed = false; if (TOUR.view === 'hands') mhRender(); }
  if (MH.del && a !== 'delete') { MH.del = null; if (TOUR.view === 'hands' && $('mh-list')) mhRedrawList(); }
  if (!el) return;
  if (a === 'pick') { const f = $('mh-file'); if (f) f.click(); } else if (a === 'paste') mhImportPaste();
  else if (a === 'print') window.print();
  else if (a === 'export') mhExport();
  else if (a === 'clear') mhClear();
  else if (a === 'retry') mhRefresh();
  else if (a === 'practise') tourneyPractise(el.dataset.cat);
  else if (a === 'share') mhShare(el.dataset.id);
  else if (a === 'pic') mhPicture(el.dataset.id);
  else if (a === 'prompt') mhPrompt();
  else if (a === 'delete') mhDelete(el.dataset.id);
  else if (a === 'mine') setView('hands');
  else if (a === 'list') { MH.list = el.dataset.list; MH.page = MH_PAGE; mhRedrawList('[data-hact="list"][aria-pressed="true"]'); } else if (a === 'more') {
    const before = MH.page;
    MH.page += MH_PAGE;
    mhRedrawList(null, before);
  } else if (a === 'open') {
    const id = el.dataset.id;
    if (MH.open.has(id)) MH.open.delete(id); else MH.open.add(id);
    mhRedrawList(`[data-hact="open"][data-id="${CSS.escape(id)}"]`);
  }
}
// Only the list is drawn again; the keyboard stays on the button pressed (or goes to the first new hand)
function mhRedrawList(focusSel, before = null) {
  const sec = $('mh-list');
  if (!sec) { mhRender(); return; }
  sec.outerHTML = mhListHtml();
  let el = focusSel ? $('mh-list').querySelector(focusSel) : null;
  if (before != null) { const li = $('mh-list').querySelectorAll('.mh-hand')[before]; el = li && li.querySelector('[data-hact="open"]'); }
  if (el) el.focus({ preventScroll: true });
}
function handsInit() {
  document.addEventListener('click', mhClick);
  document.addEventListener('change', (e) => { if (e.target.id === 'mh-file') mhImportFiles(e.target); });
  document.addEventListener('focusin', (e) => { if (e.target.matches('.mh-link')) e.target.select(); });
  $('lang').addEventListener('click', () => { if (TOUR.view === 'hands') mhRender(); }); // app.js switches the language first
  // a hand's link opens here; one pasted into a page already open only changes its #, so the page starts again with it
  window.addEventListener('hashchange', () => { if (location.hash.startsWith('#hand=')) location.reload(); });
  const link = location.hash.startsWith('#hand=');
  if (link) {
    MH.shared = HandHistory.fromLink(location.hash.slice(6));
    if (!MH.shared) MH.msg = { parts: [['mhSharedBad', {}]], err: true };
  }
  if (link || location.hash === '#hands') TOUR.view = 'hands';
  tourneyTabs(); // (its name is defined here, after tourney.js drew the tabs)
  tourneyBody();
  mhBody();
  $('myhands').hidden = TOUR.view !== 'hands';
  if (TOUR.view === 'hands') {
    $('tourney').hidden = true; $('preport').hidden = true;
    handsEnter(link);
  }
}
handsInit();
