# Lessons from the poker AIs

This note covers what the papers, the developers and the pros who played the bots said about how the AIs that beat professionals played, and which of those habits a human should copy. The measured Pluribus frequencies (limp %, donk %, bet sizes) are in [../analysis/pluribus/REPORT.md](../analysis/pluribus/REPORT.md).

**Units.** AI papers report *mbb/g*, thousandths of a big blind per hand: 10 mbb/g = 1 bb/100. The DeepStack authors note that pros consider 50 mbb/g (5 bb/100) "a sizable margin" ([Moravčík et al. 2017](https://arxiv.org/pdf/1701.01724v3)). GTO Wizard's researchers describe strong professionals as winning "around 5 bb/100" ([GTO Wizard Benchmark, 2026](https://arxiv.org/html/2603.23660)).

**Heads-up vs 6-max.** In two-player zero-sum games, a Nash equilibrium cannot lose in expectation. With more players that guarantee disappears, and Pluribus's algorithms "are not guaranteed to converge to a Nash equilibrium" ([Brown & Sandholm 2019](https://noambrown.com/papers/19-Science-Superhuman.pdf)). The heads-up bots (Libratus, DeepStack) approximate an unexploitable strategy. Pluribus is one very strong 6-max strategy, not "the" solution.

## Timeline

| Year | System (team) | Game | Opponents | Result | Key idea |
|---|---|---|---|---|---|
| 2007 | Polaris (U. Alberta) | HU limit | Phil Laak, Ali Eslami | 1 tie, 1 win, 2 losses: humans won ([Wikipedia](https://en.wikipedia.org/wiki/Polaris_%28poker_bot%29), secondary) | Abstraction + precomputed strategy |
| 2008 | Polaris 2 | HU limit, duplicate | Top HU-limit specialists (Hawrilenko, Palansky, others) | Polaris won 3-2-1 ([U. Alberta CPRG](https://poker.cs.ualberta.ca/news_2008.html)) | Same family |
| 2015 | Cepheus (U. Alberta) | HU limit | None: the game was solved | Exploitability 0.986 mbb/g after 68 days on 4,800 CPUs ([Tammelin et al.](https://www.ijcai.org/Proceedings/15/Papers/097.pdf)); a lifetime of play can't tell it apart from perfect play ([U. Alberta](https://www.ualberta.ca/en/folio/2015/01/poker-playing-program-knows-when-to-fold-em.html)) | **CFR+** |
| 2015 | Claudico (CMU) | HUNL | Li, Polk, Kim, Les; 80,000 hands | Humans +$732,713, called a "statistical tie" ([CMU](https://www.cmu.edu/news/stories/archives/2015/may/poker-pros-rake-in-more-chips.html)). That is 91 mbb/g, a "huge margin" per [Moravčík et al.](https://arxiv.org/pdf/1701.01724v3) | Abstraction-based (same source) |
| 2016 | DeepStack (Alberta/Prague) | HUNL | 33 pros recruited via the International Federation of Poker; 44,852 hands | +486 mbb/g (AIVAT); beat 10 of the 11 players who finished 3,000 hands ([Moravčík et al.](https://arxiv.org/pdf/1701.01724v3)). The opponents were "not specialists in HUNL" ([Brown & Sandholm 2018](https://noambrown.com/papers/17-Science-Superhuman.pdf)) | **Continual re-solving** + a learned value network |
| Jan 2017 | Libratus (CMU) | HUNL | Les, Kim, McAulay, Chou; 120,000 hands | +147 mbb/g, p = 0.0002 ([Brown & Sandholm 2018](https://noambrown.com/papers/17-Science-Superhuman.pdf)) | **Blueprint + nested safe subgame solving + overnight self-improver** |
| 2019 | Pluribus (CMU + Facebook AI) | 6-max NLHE | 13 pros (5 humans + 1 AI, 10,000 hands); Elias and Ferguson (1 human + 5 AIs, 5,000 hands each) | +48 ± 25 mbb/g (p = 0.028); +32 ± 15 mbb/g (p = 0.014) ([Brown & Sandholm 2019](https://noambrown.com/papers/19-Science-Superhuman.pdf)) | **Self-play blueprint + depth-limited search**; about $144 of compute |
| 2020 | ReBeL (Facebook AI) | HUNL | Dong Kim, 7,500 hands | +165 ± 69 mbb/g (±1 SD) ([Brown et al.](https://arxiv.org/abs/2007.13544)) | RL + search over public belief states |
| 2022 | AlphaHoldem (CAS) | HUNL | Slumbot, DeepStack (bots) | Beat both over 100,000 hands; 3 days of training on one PC ([Zhao et al.](https://aaai.org/papers/04689-alphaholdem-high-performance-artificial-intelligence-for-heads-up-no-limit-poker-via-end-to-end-reinforcement-learning/)) | End-to-end RL, no CFR |
| 2022 | GTO Wizard AI | HUNL | Slumbot, 150,000 hands | +19.4 ± 4.1 bb/100 ([Provost et al.](https://arxiv.org/html/2603.23660)) | Self-play RL + real-time equilibrium finding |
| 2023 | Student of Games (DeepMind) | HUNL, chess, Go, Scotland Yard | Slumbot | +7 ± 3 mbb/g, 95% CI ([Schmid et al.](https://arxiv.org/abs/2112.03178)) | One algorithm for perfect- and imperfect-information games |
| 2025–26 | LLMs | NLHE | GTO Wizard AI; each other | Best LLM −16 ± 3 bb/100 vs GTO Wizard AI ([Provost et al.](https://arxiv.org/html/2603.23660)); o3 won a 3,799-hand play-money event ([PokerNews](https://www.pokernews.com/news/2025/11/poker-bot-battle-results-49971.htm)) | General reasoning models; not competitive |

### The key ideas in plain language

- **CFR (counterfactual regret minimization).** The bot plays itself repeatedly. After each hand it asks how much better every *other* action would have done, then shifts probability toward the actions it "regrets" not taking. "Every competitive Texas hold'em AI for at least the past 6 years" used a CFR variant ([Brown & Sandholm 2019](https://noambrown.com/papers/19-Science-Superhuman.pdf)).
- **Abstraction.** The bot buckets similar hands together and considers only a few bet sizes, "between 1 and 14" per decision in Pluribus ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)).
- **Blueprint + real-time search.** A coarse whole-game strategy is computed offline, then refined at the table for the spot actually reached. Pluribus uses its blueprint only preflop and searches on later streets ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)).
- **Nested safe subgame solving.** When an opponent uses a bet size that isn't in the abstraction, Libratus solves a new subgame with that exact size instead of rounding it ([2018 paper](https://noambrown.com/papers/17-Science-Superhuman.pdf)).
- **Depth-limited search.** DeepStack looks a few actions ahead and estimates the rest with a neural net ([Moravčík et al.](https://arxiv.org/pdf/1701.01724v3)). Pluribus assumes that at the depth limit each opponent may switch to a blueprint, fold-biased, call-biased or raise-biased strategy, which makes its own strategy "more balanced" ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)).
- **Whole-range reasoning.** "Regardless of which hand Pluribus is actually holding, it will first calculate how it would act with every possible hand", and only then acts with its real hand ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)). This is the most transferable habit.

## What the AIs did differently

### Heads-up: Claudico, Libratus, DeepStack

- **Overbets.** "The over-bets were one of the things that really surprised us… The big over-bets were a big part of this strategy, as well as the donk bets" (Noam Brown, [Card Player 2017](https://cardplayer.com/poker-news/21333-poker-bot-that-dominated-humans-in-heads-up-could-soon-win-at-six-max-computer-scientist-says)). Brown later recalled that humans bet roughly 25–150% of the pot, while the bot "would sometimes bet around 10000 dollars" into a $100–200 pot. He said overbets became "much more popular in high-stakes poker" ([Imbue interview, transcribed in Dharna et al. 2026](https://arxiv.org/abs/2608.23875)). Jason Les: "The pot is not a limit. It's a reference point" ([PokerListings](https://www.pokerlistings.com/poker-strategies/psychology/how-to-play-poker-like-a-supercomputer)). Engadget describes sizes ranging from "10 percent of the pot" to "20 times the pot" ([Engadget](https://www.engadget.com/2017-02-10-libratus-ai-poker-winner.html)).
- **Big bets alone are not the secret.** Claudico made them too ("Betting $19,000 to win a $700 pot just isn't something that a person would do," said Doug Polk), and Claudico lost ([CMU 2015](https://www.cmu.edu/news/stories/archives/2015/may/poker-pros-rake-in-more-chips.html)).
- **Mixed, balanced strategies.** Les said Libratus played "a very balanced strategy with the appropriate amount of bluffs in all spots" and that "the biggest takeaway for humans is that strategies should be mixed" ([PokerNews](https://www.pokernews.com/news/2017/12/top-10-poker-stories-computer-beats-pros-29592.htm)). Dong Kim: "I felt like I was playing against someone who was cheating, like it could see my cards" (Wired, [republished by ENN](https://enn.com/articles/50360-artificial-intelligence-is-about-to-conquer-poker,-but-not-without-human-help)).
- **Card removal.** "It was very aware of how the cards it held would affect its opponent's range" (Les, [PokerListings](https://www.pokerlistings.com/poker-strategies/psychology/how-to-play-poker-like-a-supercomputer)).
- **Who tried to exploit whom.** The *humans* probed Libratus with unusual bet sizes. This worked best in the first week, until the bot patched the most-used sizes overnight ([IEEE Spectrum](https://spectrum.ieee.org/ai-learns-from-mistakes-to-defeat-human-poker-players); [2018 paper](https://noambrown.com/papers/17-Science-Superhuman.pdf)). "To a first approximation, Libratus did not perform opponent exploitation." In its real-time subgames it also randomly scaled its own bet sizes by 0–8% for the rest of the hand, "forcing the opponent to continually adapt" ([2018 paper](https://noambrown.com/papers/17-Science-Superhuman.pdf)).

### Six-max: Pluribus

- **Limping.** Pluribus "confirms the conventional human wisdom that limping… is suboptimal for any player except the 'small blind'". It "gradually discarded this action" during self-play ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)).
- **Donk betting.** "Pluribus disagrees with the folk wisdom that 'donk betting'… is a mistake; Pluribus does this far more often than professional humans do" ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)). The paper gives no breakdown by street. The released hands do: Pluribus led 2.1% on the flop (pros 1.0%), **11.1% on the turn (pros 3.1%)**, usually for ¼ pot, and 2.3% on the river (pros 3.9%). See the [repo report](../analysis/pluribus/REPORT.md), §3.2.
- **Several preflop raise sizes.** Seth Davies found "responding to its complex preflop strategies" the most stimulating part, because humans rarely use multiple open sizes ([Meta AI](https://ai.meta.com/blog/pluribus-first-ai-to-beat-pros-in-6-player-poker/)).
- **Bet sizing and bluffing.** Michael Gagliano: "There were several plays that humans simply are not making at all, especially relating to its bet sizing" ([CMU 2019](https://www.cmu.edu/news/stories/archives/2019/july/cmu-facebook-ai-beats-poker-pros.html)). Les called it "an absolute monster bluffer". Jimmy Chou said it "doesn't take any of these shortcuts" ([Meta AI](https://ai.meta.com/blog/pluribus-first-ai-to-beat-pros-in-6-player-poker/)). NPR reported "huge bets and bluffs", and that Darren Elias was starting to use bigger bets himself ([NPR via WAMC](https://www.wamc.org/2019-07-11/bet-on-the-bot-ai-beats-the-professionals-at-6-player-texas-hold-em)).
- **Mixing.** Elias: "Its major strength is its ability to use mixed strategies… It's a matter of execution for humans — to do this in a perfectly random way and to do so consistently. Most people just can't" ([CMU 2019](https://www.cmu.edu/news/stories/archives/2019/july/cmu-facebook-ai-beats-poker-pros.html)).
- **Example hands (anecdotes, not statistics).** PokerNews reviewed three published hands:
  - an all-in raise of more than 8× the pot with a draw ([Part 1](https://www.pokernews.com/strategy/thinking-about-lines-used-by-pluribus-poker-bot-1-34939.htm));
  - a river check-raise to more than 2× the pot with one pair, unusual because overbets are "very often indicative of polarized ranges" ([Part 2](https://www.pokernews.com/strategy/thinking-about-lines-used-by-pluribus-the-poker-bot-part-2-35005.htm));
  - a small four-bet with A♠7♠ that ended in a river call ([Part 3](https://www.pokernews.com/strategy/thinking-about-lines-used-by-pluribus-the-poker-bot-part-3-35180.htm)).
- **Caution can limit losses.** Ferguson lost less than Elias (25 vs 40 mbb/g), possibly from "variance, skill, and/or his use of a more conservative strategy that was biased toward folding in unfamiliar difficult situations" ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)).
- **No adaptation.** "Pluribus plays a fixed strategy that does not adapt to the observed tendencies of the opponents" ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)).

### Commonly repeated claims, checked

| Claim | Verdict |
|---|---|
| "Pluribus never limps" | Partly true: it discarded limping *except in the small blind*. Measured frequencies are in the [repo report](../analysis/pluribus/REPORT.md). |
| "The AIs donk bet a lot" | Verified for Pluribus ([paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)) and Libratus ([Brown](https://cardplayer.com/poker-news/21333-poker-bot-that-dominated-humans-in-heads-up-could-soon-win-at-six-max-computer-scientist-says)). In the Pluribus hands it is mostly a **turn** play: 11% vs the pros' 3%. Flop leads are rare (2%). |
| "The AIs exploited humans' bet-size patterns" | **Not supported.** Neither bot modeled opponents; the humans were the ones exploiting bet-size gaps. |
| "The AIs call down wider" | **No primary source makes this claim**, but for Pluribus the released hands support it on the river. It folded 50% to river bets (pros 60%) and 65% to river overbets (pros 75%). Its river calls held the best hand 36% of the time (pros 42%) ([repo report](../analysis/pluribus/REPORT.md), §3.3 and §3.5). |
| "Pluribus won $1,000/hour" | Meta's illustration, assuming each chip was worth $1 ([Meta AI](https://ai.meta.com/blog/pluribus-first-ai-to-beat-pros-in-6-player-poker/)). The measured result is 48 ± 25 mbb/g. |

## Where solver-era consensus agrees or disagrees

| Topic | Solver consensus | AI evidence | Verdict |
|---|---|---|---|
| **Small c-bets on dry boards** | "On dry boards, we have no incentive to bet big because of the low value of fold equity" ([GTO Wizard](https://blog.gtowizard.com/the-mechanics-of-c-bet-sizing/)) | Not discussed in the papers. In its hands, 67% of Pluribus's flop bets were ½ pot and 9% ¼ pot (board texture not yet analyzed) | Open |
| **Overbets with nut advantage** | "It's rare to see an overbet placed by a player without a nut advantage" ([GTO Wizard](https://blog.gtowizard.com/overbetting-the-flop-in-cash-games/)) | Libratus and Pluribus overbet far more than humans | **Agrees.** Claudico shows that big sizes without the right range fail. |
| **Donk bets** | Flop donks are "rarely correct and easy to misapply." Turn donks fit cards that "introduce a lot of new nutty hands into your range", often at about 20% pot ([GTO Wizard](https://blog.gtowizard.com/how-and-why-you-should-use-turn-donk-bets/)) | Pluribus donks "far more often" than pros: in its hands, 11% on the turn and 2% on the flop, usually ¼ pot on the turn | **Agrees.** Both reject "never donk" but keep flop leads rare and use small turn leads. |
| **Limping** | Standard "in the Small Blind" and in a few short-stack or heads-up cases; non-GTO elsewhere ([GTO Wizard](https://blog.gtowizard.com/is-limping-pimping/)) | Pluribus limps only from the SB | **Agrees** |
| **MDF** | Assumes bluffs have no equity. "Under-defending relative to MDF is quite common in theory," and don't use MDF against players who under-bluff ([GTO Wizard](https://blog.gtowizard.com/mdf-alpha/)) | Libratus had "the appropriate amount of bluffs in all spots" (Les) | **Consistent.** MDF is a benchmark: you can't over-fold to a balanced bot, but you should over-fold to humans who under-bluff. |
| **Blockers** | Pot odds first, reads second; blockers "matter most when ranges are tight" and can be "microscopic" ([GTO Wizard](https://blog.gtowizard.com/understanding-blockers-in-poker/)) | Libratus was aware of card removal (Les) | **Agrees**, as long as blockers are a tiebreaker |
| **Mixed strategies** | "Mixing mistakes only lose money if the opposition adjusts" ([GTO Wizard](https://blog.gtowizard.com/the-three-laws-of-indifference/)). In GTO Wizard's flop tests, one bet size cost at most 0.02 bb ([GTO Wizard](https://blog.gtowizard.com/do-multiple-sizes-matter/)) | Mixing was the AIs' "major strength" (Elias) | **Agrees.** In practice, simplify and accept a small EV cost. |

## Lessons for a human learner

**What to copy**

1. **Think range-first.** Decide what you would do with your whole range in this spot, then play your hand. This is how Pluribus acts.
2. **Size to your range, not your hand.** Bet small with a range advantage on static boards. Bet big or overbet when you hold more of the nuts and your range is polarized ([GTO Wizard](https://blog.gtowizard.com/the-mechanics-of-c-bet-sizing/)). Les: "People should be a lot more open to using more varied bet sizes above and beyond the pot" ([PokerListings](https://www.pokerlistings.com/poker-strategies/psychology/how-to-play-poker-like-a-supercomputer)).
3. **Have bluffs in every line.** Brown called Libratus's "balanced aggression" "key to its victory" ([Card Player](https://cardplayer.com/poker-news/21333-poker-bot-that-dominated-humans-in-heads-up-could-soon-win-at-six-max-computer-scientist-says)).
4. **Don't open-limp**, except perhaps from the small blind.
5. **Lead selectively** on turns that favor the caller.

**What not to copy**

1. **Perfect mixing everywhere.** Elias says most humans "just can't". Use one size and one frequency per spot and get the ranges right first ([Brokos](https://blog.gtowizard.com/do-multiple-sizes-matter/)). Save mixing for observant regulars.
2. **Single exotic lines**, such as an 8× pot shove or a one-pair overbet. They come from a three-hand sample and a strategy that is balanced across every hand at once.
3. **Calling 6-max outputs "GTO".** There is no equilibrium guarantee with more than two players.
4. **Judging strategies by short-term results.** Even 10,000 hands needed variance reduction to reach p = 0.028, and individual human win rates "could not be determined with statistical significance" ([2019 paper](https://noambrown.com/papers/19-Science-Superhuman.pdf)).
5. **Using a general chatbot as a solver.** The best LLM loses 16 bb/100 to a superhuman bot, and the benchmark authors list unbalanced, predictable ranges among LLM errors ([GTO Wizard Benchmark](https://arxiv.org/html/2603.23660)).

**GTO baseline, then exploit**

The superhuman bots deliberately did *not* exploit opponents. Sandholm: "When you exploit opponents, you open yourself up to exploitation more and more" ([IEEE Spectrum](https://spectrum.ieee.org/ai-learns-from-mistakes-to-defeat-human-poker-players)). Brown said humans "still have an edge in exploiting weak players and taking advantage of them" ([Card Player](https://cardplayer.com/poker-news/21333-poker-bot-that-dominated-humans-in-heads-up-could-soon-win-at-six-max-computer-scientist-says)). For tournaments, he could see "an exploitation-based approach actually being the better one" ([Sequoia, 2026](https://sequoiacap.com/podcast/openai%E2%80%99s-noam-brown-why-game-theory-didn%E2%80%99t-lead-to-general-intelligence-%28live-at-no-limit-finals%29)).

Brokos gives a usable process: envision the equilibrium, make a read, identify the exploit, then size the deviation to how strong the read is ([GTO Wizard](https://blog.gtowizard.com/exploitative-dynamics/)). When you do randomize, use a simple trigger. Mike Caro suggests the suit of your first hole card (for example, spade = take the exception, about 25% of the time). He adds that against very weak opponents "it's usually not necessary to randomize" ([Poker1](https://www.poker1.com/archives/2259?p1cat=28)).

## Claims I could not verify

- "The AIs call down wider": no source claims it. It is supported for Pluribus's river play by the repo's own measurements (see the table above).
- Elias saying Pluribus bet "two or three times the pot": this appeared in search snippets but in no source I could open.
- The algorithm inside Polaris, which no primary source I found describes. The 2007 Polaris result comes from Wikipedia.
- Cepheus's "dealer wins" result. The *Science* paper was not accessible.
- Kim's remark that Libratus overbet as a bluff more than any human he had seen. PokerNews paraphrases it; I did not watch the original video.
- Brown's Imbue quote, which comes from a third-party transcript ([Dharna et al.](https://arxiv.org/abs/2608.23875)), not the audio.

## Lessons for your game: checklist

- [ ] Before acting, name your range and what you'd do with each part of it.
- [ ] Preflop: raise or fold when first in. Limp only from the SB, if at all.
- [ ] Use small c-bets on dry boards your range dominates. Use big bets or overbets only when you hold more of the nuts.
- [ ] Every value line has bluffs. Pick them by equity first and blockers second.
- [ ] Watch for turn cards that improve your calling range, and lead small on them (Pluribus: 11% of turn spots, mostly ¼ pot).
- [ ] Facing a big bet, compute pot odds and MDF (a 2× pot bet means defending about 33%), then adjust for whether this opponent over- or under-bluffs.
- [ ] Use one sizing per spot until your ranges are right. Add a second size on the river first.
- [ ] Randomize only against observant opponents, using a card-suit or clock trigger.
- [ ] Start from the baseline, and deviate only on a read, in proportion to how strong the read is.
- [ ] Review decisions, not results. Short samples prove nothing.
- [ ] Compare your stats against [../analysis/pluribus/REPORT.md](../analysis/pluribus/REPORT.md), keeping in mind that it describes one 6-max strategy, not the equilibrium.
