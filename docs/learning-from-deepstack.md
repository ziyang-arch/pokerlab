# Learning from DeepStack: heads-up lessons from its 45,037 hands

DeepStack (University of Alberta and Charles University, *Science* 2017) played 44,852 counted hands of
heads-up no-limit hold'em against 33 professionals. The official logs, with both players' cards, are
public. They hold 45,037 hands, because some players went past their 3,000-hand quota. This repo replays
all of them. The numbers below come from [analysis/deepstack/REPORT.md](../analysis/deepstack/REPORT.md),
which you can regenerate with `python3 scripts/deepstack_report.py` after
`bash scripts/fetch_data.sh --deepstack`.

**Setting:** heads-up, blinds 50/100, **200bb** stacks reset every hand. The button posts the small blind,
acts first preflop and last afterwards. The pros were strong but, as Brown & Sandholm (2018) noted, "not
specialists in HUNL". Treat their numbers as "good players outside their specialty".

![Where DeepStack and the pros differ](../analysis/deepstack/key_stats.png)

## 1. The result, and why AIVAT matters

DeepStack won **+50 ± 22 bb/100** in raw chips and **+49 ± 4 bb/100** after AIVAT luck correction (95%
intervals), matching the paper exactly. The correction shrinks the interval five-fold. Even against 3,000
hands of one opponent, raw results swing by ±60 to ±100 bb/100, which is why per-player raw numbers in
the report sometimes show DeepStack "losing" to someone it beat on AIVAT.

## 2. Preflop: play almost every button

| Spot | DeepStack | Pros |
|---|---|---|
| Button: raise / limp / fold | **61% / 30% / 8%** | 60% / 14% / 26% |
| Big blind vs. a raise: 3-bet / call / fold | 21% / 45% / 34% | 23% / 42% / 36% |
| Button raised, faces a 3-bet: 4-bet / call / fold | 10% / 48% / **42%** | 17% / 60% / 23% |

![DeepStack preflop ranges](../analysis/deepstack/preflop_ranges.png)

- **It folds only the worst offsuit hands on the button** (92o–32o, 83o, most 73o and 93o). The pros
  folded more than three times as often.
- **Limping is a real strategy here, and it is protected.** About 30% of buttons are limped, and the limp
  range sometimes contains AA (17%) and KK (15%), so attacking limps isn't free.
- **Two open sizes, 2bb and 3bb** (3bb about twice as often), and 3-bets to 3x the open.
- **From the big blind** it defends 66% against a raise. The 3-bet range is strong hands *plus* small
  pairs and suited connectors (55, 66, 65s and 76s almost always). The weaker offsuit broadways (KJo,
  QJo, KTo, QTo, JTo) mostly call.
- **After opening, it gives up to 3-bets far more readily than the pros** (42% vs 23%). Opening wide
  doesn't mean defending wide.

**For you:** in heads-up or blind-vs-blind spots, play far more hands than feels natural, and mix
limps and raises from the button.

Pluribus did the same thing in its blind-vs-blind spot. When folded to its small blind, it limped 29% of the
time, almost exactly DeepStack's 30%. Two bots built independently agree that the first-to-act blind
battle is a limping spot.

## 3. Postflop: bet less often, with two sizes

| | DeepStack | Pros |
|---|---|---|
| Flop c-bet as preflop raiser | **54%** | 68% |
| Turn bet after a flop c-bet | 43% | 54% |
| Bet when checked to: flop / turn | 49% / 34% | 58% / 47% |
| Donk bet, flop | 4% | **16%** |

- **The pros bet too often.** DeepStack checks back far more as the preflop raiser and when checked to.
- **Two sizes:** on the flop and turn DeepStack bets only ½ pot or pot (flop 69% / 31%, turn 62% / 38%).
  On the river it adds 2× pot and all-in (about 14% of river bets are overbets). Like Pluribus, a superhuman
  strategy does fine with a short menu of sizes.
- **Flop leads are rare** for DeepStack (4%). The pros led 16% of the time.

**For you:** "c-bet everything" is a leak even heads-up. Use two sizes and spend your effort deciding
*which hands* bet.

## 4. River: check-raise more, and choose calls better

| | DeepStack | Pros |
|---|---|---|
| Check-raise the river (after checking, facing a bet) | **9.4%** | 3.0% |
| Call when facing a river bet | 38% | 39% |
| River calls that held the best hand | **54%** | 38% |
| Won at showdown | 61% | 44% |

The two players *called* river bets equally often, but DeepStack's calls won 54% of the time and the pros'
only 38%. The skill was in **which** hands called (blockers, and where the hand sat in its range), not in
how often. DeepStack's river bets contained bluffs in about the textbook proportion: for pot-sized bets,
between 12% (pure air) and 29% (all non-best hands), against the theoretical 33%.

**For you:** river check-raises belong in your game, both as value and as bluffs. When choosing
bluff-catchers, prefer hands that block the opponent's value hands and unblock their bluffs.

## Heads-up vs. 6-max: what both bots agree on

| | Pluribus (6-max, 100bb) | DeepStack (HU, 200bb) |
|---|---|---|
| Limping | Only in the blind-vs-blind spot (29%) | Button limps 30% |
| Bet sizes | Short menu (¼, ½, ¾, 1, 1.5, 2, 3× pot) | Shorter menu (½, 1, 2× pot, all-in) |
| Flop donk bets | Rare (2%) | Rare (4%) |
| River check-raises | More than the pros (14% vs 8%) | More than the pros (9% vs 3%) |
| River bluff share | Near bet ÷ (pot + 2 × bet) | Near bet ÷ (pot + 2 × bet) |

Study with it:

```bash
python3 scripts/quiz.py --bot deepstack                 # heads-up decisions
python3 scripts/quiz.py --bot deepstack --street river
python3 scripts/replay.py --bot deepstack --random 3
```
