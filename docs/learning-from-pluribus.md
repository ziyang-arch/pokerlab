# Learning from Pluribus: what its 10,000 hands show

Pluribus (Brown & Sandholm, CMU and Facebook AI, *Science* 2019) is the only superhuman six-player
no-limit hold'em bot whose hands are public. The authors released all 10,000 hands it played against
professionals, **with every player's hole cards**, including folded hands. This repo replays those hands
and measures what Pluribus did differently from the pros at the same table.

The numbers here come from [analysis/pluribus/REPORT.md](../analysis/pluribus/REPORT.md). Regenerate it
with `python3 scripts/pluribus_report.py`. For the history and the research behind the bots, see
[lessons-from-poker-ai.md](lessons-from-poker-ai.md).

**Setting:** 6-max, blinds 50/100, every stack reset to 100bb each hand, no ante, one Pluribus against
five pros. "Humans" below means the pooled pros (50,000 seat-hands).

![Where Pluribus and the pros differ](../analysis/pluribus/key_stats.png)

---

## 1. On the big-picture numbers, the pros already played like the bot

| Stat | Pluribus | Pros |
|---|---|---|
| VPIP / PFR | 26.9% / 18.0% | 26.8% / 17.8% |
| Open-raise UTG / HJ / CO / BTN | 18 / 24 / 31 / 42% | 18 / 21 / 30 / 43% |
| Flop c-bet | 53.7% | 51.9% |
| Went to showdown (of flops seen) | 30.6% | 30.1% |

Elite pros had already converged on equilibrium-like frequencies. Pluribus's edge was in the details:
sizing, the river, and how it protects its ranges.

**For you:** these numbers are a good target for 100bb 6-max. A preflop profile near **27/18**, with
opening widths of about **18% UTG, 24% HJ, 31% CO and 42% BTN**, is where a strong player sits. If your
tracker shows 35/12, fix that before anything else.

## 2. Preflop: raise or fold, except in the small blind

- **No open-limping** from UTG through the button (0–0.1% of first-in spots).
- **The small blind is different.** Folded to the SB, Pluribus raised 33%, **limped 29%** and folded 38%.
  The limp range isn't only weak hands. It sometimes limps QQ, KK and AK (`replay.py 112b/143`,
  `113/29`, `60/59`), so the limp can't be attacked freely.
- **Small, mixed open sizes.** It opened to 2bb most often from UTG/HJ/CO, and to 2.25bb on the button,
  mixing 2, 2.25, 2.5 and ~2.9bb from the same seat. From the SB it opened bigger (2–3bb).
- **Big blind vs. a single open:** fold 48%, call 43%, 3-bet 9%.
- **Small blind vs. an open:** Pluribus *called* 13% (the pros called 7%) and 3-bet 8% (pros 10%).
  The "SB should be 3-bet-or-fold" rule of thumb isn't what the bot did.
- **3-bets were ~3.9x the open, 4-bets ~2.55x the 3-bet**, the same as the pros.

The range charts show its first-in ranges by position:

![Pluribus first-in ranges](../analysis/pluribus/rfi_ranges.png)

**For you:** use a raise-first-in chart with roughly these widths and open small (2–2.5bb). Don't limp
except, eventually, from the SB, and if you do limp there, put some strong hands in the limp range.
Each chart cell is based on only a few observations, so take the shape from the chart, not exact
hand-by-hand answers. A solver or a published chart is better for that (see [resources.md](resources.md)).

## 3. Bet sizes come from a short menu

Pluribus picks from a handful of fixed sizes. The pros spread their bets across everything from 30% to 80%
of the pot.

| Street | What Pluribus used | Pros |
|---|---|---|
| Flop | **½ pot 67%**, pot 19%, ¼ pot 9%, 2× pot 5% | mostly 30–60% pot |
| Turn | **¼ pot 32%**, ½ pot 36%, pot 17%, 1.5–2× pot 13% | mostly 45–80% pot |
| River | ½ pot 46%, ¾ pot 18%, pot 17%, **1.5–3× pot 18%** | spread out; 60–80% pot most common (34%) |

![Bet sizing](../analysis/pluribus/bet_sizing.png)

Two things stand out:

1. **The turn is polarized.** Pluribus uses both a quarter-pot bet and an overbet. The pros mostly bet
   two-thirds of the pot.
2. **Overbets are routine,** not exotic: 13% of its turn bets and 18% of its river bets were bigger than
   the pot.

Caveat: Pluribus chooses from a fixed menu of sizes (its "action abstraction"), so these exact fractions
aren't proof that ½ pot is better than 45%. What carries over is the *structure*: a few sizes per street,
small sizes when ranges are close, huge sizes when you have the nuts and bluffs and the opponent doesn't.

**For you:** start with two flop sizes (⅓–½ pot and pot), and on the turn and river add a small "block"
size and an overbet. Practising with a solver (see the solver section of [resources.md](resources.md))
will teach you *which hands* go in which size.

## 4. Lead the turn sometimes

A *donk bet* means leading into the player who was the aggressor on the previous street. Folk wisdom says
it's a mistake. Pluribus:

| Donk-bet frequency | Pluribus | Pros |
|---|---|---|
| Flop | 2.1% | 1.0% |
| **Turn** | **11.1%** | 3.1% |
| River | 2.3% | 3.9% |

On the flop it almost never leads. On the turn, after calling the flop, it leads about 1 time in 9,
usually **small (¼ pot)**: `replay.py 100/22`, `101/29`, `106/209`.

**For you:** when the turn card helps the caller's range more than the bettor's (for example, it completes
draws you would have called with), a small lead is a legitimate weapon. It isn't a beginner priority.

## 5. On the river, Pluribus folds less than the pros

| Facing a river bet | Fold | Call | Raise |
|---|---|---|---|
| Pluribus | **50%** | 37% | 13% |
| Pros | **60%** | 31% | 8% |
| Pluribus vs. an overbet | 65% | 29% | 6% |
| Pros vs. an overbet | 75% | 22% | 3% |

Pluribus also check-raised the river 14% of the time it checked and faced a bet (pros: 8%). Its river calls
held the best hand only 36% of the time, against the pros' 42%. It calls with more bluff-catchers,
because folding too often lets any bet with any two cards profit.

The theory: to stop an opponent profiting with any bluff, you have to continue with
**pot ÷ (pot + bet)** of your range (*minimum defence frequency*). Against a pot-sized bet that's 50%.
Pluribus folded almost exactly that often. The pros folded 60%, and 75% against overbets.

Example, `replay.py 52b/162`: Pluribus has T♠8♥ on T♥5♠2♥3♥Q♠ and calls a 2.7×-pot overbet with
second pair. The bettor had A-high.

**For you, both sides:**
- **Defending:** don't auto-fold your bluff-catchers to big river bets from aggressive players. Prefer
  ones that block the opponent's value hands (for example, holding a card of the flush suit).
- **Attacking:** even top pros overfolded rivers, overbets most of all. Against most human opponents,
  well-chosen river bluffs (and big sizes) make money.

## 6. River bluffing matches the textbook ratio

Every hole card is known, so each river bet can be checked against the hands still in. The bluff share
that makes a caller indifferent is **bet ÷ (pot + 2 × bet)**: 25% for a half-pot bet, 33% for a pot-sized
bet, 40% for 2× pot.

| River bet size | Pluribus bluff share* | Theory |
|---|---|---|
| ~pot | 22–31% | 33% |
| overbet (1.5–3× pot) | 12–39% | 38% |

\*The lower number counts only high-card hands (pure bluffs). The upper number counts every bet made
without the best hand, so it includes thin value bets that ran into something better.

Overbet bluffs that got through: `replay.py 112b/118` (K-high, 2× pot after checking flop and turn),
`100b/163`, `106/256`.

**For you:** before a big river bet, ask: "With this size, about how many of my hands here are
bluffs?" At pot size, about 1 in 3 should be. If you can't name any bluffs, your bets are easy to fold
against. If you can't name value hands, your bluffs are easy to call.

## 7. Ten thousand hands is not enough to judge anyone, including you

Pluribus's **raw** result over these hands was **−7.1 ± 17.3 bb/100** (95% interval). The paper reports
**+4.8 ± 2.5 bb/100** for the same hands, after AIVAT, a statistical method that removes card luck
using the bot's own strategy. Each human's raw result has an interval of ±18 to ±98 bb/100.

From the spread of these results, the standard deviation is about 8.8bb per hand. To know your own win
rate to within ±5 bb/100 (95%) you need about **120,000 hands**, and to within ±2 bb/100 about 750,000.

**For you:** judge decisions, not results. Review hands by asking "what does a strong strategy do
here?", which is what the quiz trains.

## 8. Randomizing: less than you'd think preflop

Equilibrium strategies mix: the same hand in the same spot sometimes raises and sometimes folds. Preflop,
Pluribus took a *different* action with the same hand class in the same spot 14% of the time, inside the
pros' range of 9–19%. Its mixing shows up more in **sizes** (four open sizes) and in **protected ranges**
(traps in the SB limp range, bluffs in the overbet range).

**For you:** you don't need to randomize every hand. Mix borderline hands (a watch's second hand or the
colour of your hole cards makes an easy randomizer), and make sure each line you take has both strong and
weak hands in it.

---

## What not to copy

- **Its opponents were world-class.** Against weaker players, maximum profit comes from exploiting their
  leaks (over-calling, under-bluffing), not from playing like an equilibrium bot. Learn the baseline,
  then deviate on purpose.
- **Only 100bb, 6-max, no ante.** Tournaments (antes, ICM, short stacks) and deep-stacked or live games
  differ.
- **The sizes are from a fixed menu,** and the per-hand chart cells are small samples. Use solvers for
  exact strategies. Use Pluribus for the shape and the principles.
- **Six-player poker has no guaranteed "unbeatable" strategy.** Pluribus is very strong in practice, not
  a mathematically proven solution.

## Study with the tools

```bash
python3 scripts/quiz.py --street river     # play Pluribus's river decisions, then see its choice
python3 scripts/quiz.py --street preflop   # preflop, with its frequencies for your hand
python3 scripts/replay.py --turn-donks 3   # see its turn leads
python3 scripts/replay.py --river-overbets 3
```

A good routine is 20 quiz spots a day. For each mismatch, write one sentence explaining what Pluribus
might have been thinking. Check that against the theory in [study-plan.md](study-plan.md).
