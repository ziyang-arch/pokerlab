# Study plan: NLHE fundamentals and a 12-week program

For a beginner-to-intermediate player who plays mostly 6-max cash and some tournaments and who can write Python. Every link here is also in [resources.md](resources.md), which has costs, platforms and status notes (checked 2026-12-21).

**Assumptions**

- About **10 hours a week**. If you have less, keep the theory and review blocks and cut play volume first.
- **Free tools first.** The plan works with free resources only: the GTO Wizard blog, PeakGTO's free preflop trainer, the GTO Wizard free tier, WASM Postflop, Equilab Online, PokerKit. A paid trainer (GTO Wizard Starter, PeakGTO) makes weeks 4–9 faster, but don't buy one before week 4.
- **Books:** read *Play Optimal Poker* (Brokos) in weeks 1–5 and *Modern Poker Theory* (Acevedo) chapters in weeks 4–9. Add *Endgame Poker Strategy* (O'Kearney & Carter) in week 11 if you play tournaments.
- **Where to play:** the lowest stakes you can beat, on a legal, regulated site in your jurisdiction, or live $1/$2. Free practice: GTO Wizard's [PokerArena](https://gtowizard.com/pokerarena) (heads-up, play money) and [Slumbot](https://slumbot.com/) (heads-up against a strong bot).
- **Bankroll rule of thumb:** at least 30–50 buy-ins for cash and 100+ buy-ins for tournaments at your stake. Move down without debate when you drop below it.
- **No real-time assistance.** Never have a solver, chart or trainer open while you play for money. Nearly every site bans it, and it stops you from learning anyway.

---

## Part A: Fundamentals in order

Learn these in order; each one builds on the one before. "Done when" is a concrete test you can pass before moving on.

### 1. Hand rankings and the rules

- **Learn:** hand ranks, kickers, split pots, betting rounds, blinds, minimum raises, side pots. There are 1,326 starting-hand combos in 169 classes (13 pairs, 78 suited, 78 offsuit).
- **Read:** [Wikipedia: List of poker hands](https://en.wikipedia.org/wiki/List_of_poker_hands) · [PokerNews: Poker hand rankings](https://www.pokernews.com/poker-hands/)
- **Done when:** you can name the best five-card hand from any seven cards in about 3 seconds, and you know who wins every split-pot and kicker case.
- **Exercise:** generate random 7-card hands with `phevaluator` or PokerKit, guess the winner of two hands, and have the script grade you.

### 2. Position

- **Learn:** 6-max seat names (UTG, HJ, CO, BTN, SB, BB). Acting last gives information, pot control and better *equity realization*, so you can play more hands in late position. Opening ranges widen from roughly 15–20% of hands UTG to 40%+ on the button.
- **Read:** [Upswing: Poker positions explained](https://upswingpoker.com/poker-positions-101-explaining-what-you-must-know/) · [GTO Wizard: Equity realization](https://blog.gtowizard.com/equity-realization/)
- **Done when:** you can explain why the same hand (say, K9o) is an open on the button and a fold UTG, in terms of who acts after you and how often you'll be out of position.

### 3. Pot odds, equity and expected value

- **Learn:**
  - Required equity to call = call ÷ (pot after your call). A half-pot bet needs 25% equity; a pot-size bet needs 33%; a 2×-pot bet needs 40%.
  - The rule of 2 and 4: outs × 4 on the flop (two cards to come), outs × 2 on the turn.
  - EV = Σ probability × result.
  - Implied odds (future money you win) and reverse implied odds (future money you lose).
- **Read:** [GTO Wizard: What are pot odds?](https://blog.gtowizard.com/what-are-pot-odds-in-poker/) · [GTO Wizard: What is equity?](https://blog.gtowizard.com/what-is-equity-in-poker/) · [Upswing: Pot odds step by step](https://upswingpoker.com/pot-odds-step-by-step/) · [GTO Wizard: Expected value](https://blog.gtowizard.com/what-is-expected-value-in-poker/) · [Upswing: Implied odds](https://upswingpoker.com/implied-odds-poker-strategy/)
- **Done when:** facing any common bet size, you can state the required equity within 2–3 points in your head, and you can estimate a draw's equity with the rule of 2 and 4.
- **Exercise:** write `required_equity(bet, pot)` and `call_ev(equity, bet, pot)`, then check your draws' real equity with PokerKit's `calculate_equities`.

### 4. Ranges and combinatorics

- **Learn:**
  - Think in ranges, not single hands.
  - Range notation (`TT+`, `AJs+`, `KQo`).
  - Combos: 6 per pair, 4 per suited hand, 12 per offsuit hand.
  - Board cards remove combos. For example, AK has 16 combos preflop and 12 on an ace-high board.
- **Read:** [Upswing: Poker ranges and how to think about them](https://upswingpoker.com/poker-ranges-strategy/) · [GTO Wizard: Beginner's guide to combinatorics](https://blog.gtowizard.com/a-beginners-guide-to-poker-combinatorics/)
- **Done when:** given a villain range and a flop, you can count their value combos and bluff combos by hand and match a combo counter.
- **Exercise:** build a combo counter that takes a range string and a board and prints combos by hand class (sets, two pair, top pair, draws, air).

### 5. Preflop charts

- **Learn:**
  - Raise-first-in (RFI) ranges by seat.
  - Responses to an open: 3-bet, call or fold.
  - Big-blind defense.
  - Responses to a 3-bet: 4-bet, call or fold.
  - Small-blind strategy.
  - Open sizes (2–2.5bb online, larger live).
  - Why rake pushes you to play tighter from the blinds.
- **Read:** [Upswing: Starting hands guide](https://upswingpoker.com/texas-holdem-starting-hands-guide/) · [GTO Wizard: Preflop raise sizing](https://blog.gtowizard.com/preflop-raise-sizing-examining-2-key-factors/) · charts: [PeakGTO free tier](https://peakgto.com/), [Upswing Preflop Prodigy](https://upswingpoker.com/preflop/)
- **Done when:** you score at least 90% in a preflop trainer for RFI and BB-defense spots, and you can explain the shape of each range: why suited aces and suited connectors, why some offsuit broadways fold UTG.

### 6. C-betting (flop play as the preflop raiser)

- **Learn:**
  - **Range advantage** (your whole range has more equity) drives *how often* you bet.
  - **Nut advantage** (you have more of the very best hands) drives *how big* you bet.
  - Board texture. High, dry, paired boards favor the raiser; low, connected and monotone boards favor the caller.
  - Small, frequent bets versus big, polarized bets.
  - Betting in position versus out of position.
  - Stack-to-pot ratio (SPR) and polarized versus linear ranges.
- **Read:** [Upswing: C-betting IP vs OOP](https://upswingpoker.com/continuation-bet-c-bet-strategy-position/) · [GTO Wizard: The mechanics of c-bet sizing](https://blog.gtowizard.com/the-mechanics-of-c-bet-sizing/) · [GTO Wizard: IP c-betting heuristics (cash)](https://blog.gtowizard.com/flop-heuristics-ip-c-betting-in-cash-games/) · [GTO Wizard: SPR](https://blog.gtowizard.com/stack-to-pot-ratio/) · [Upswing: Polarized vs linear ranges](https://upswingpoker.com/polarized-vs-linear-ranges/)
- **Done when:** for 10 flops (BTN open vs BB call, 100bb) you predict "bet often and small" vs "bet less often and bigger" and match the solver on at least 8.

### 7. MDF and bluff-to-value ratios

- **Learn:** for a bet of *b* into a pot of *p*:
  - **Alpha** = b ÷ (p + b) is how often a zero-equity bluff must work to break even.
  - **MDF** = p ÷ (p + b) = 1 − alpha is how much of your range you must continue with so that those bluffs don't profit automatically.
  - On the **river**, a balanced betting range has a bluff fraction of b ÷ (p + 2b): 25% bluffs for a half-pot bet (1:3), 33% for a pot-size bet (1:2).
  - Caveats: MDF is a reference point, not a rule. Solvers often defend less than MDF on the flop, especially out of position, because your bluffs have equity and you can't realize all of yours.
- **Read:** [GTO Wizard: MDF & Alpha](https://blog.gtowizard.com/mdf-alpha/) · [Upswing: Bluff-to-value ratios](https://upswingpoker.com/what-is-bluff-to-value-ratio/) · [Upswing: MDF vs pot odds](https://upswingpoker.com/minimum-defense-frequency-vs-pot-odds/)
- **Done when:** you can give alpha, MDF and the river bluff fraction for ⅓-pot, ½-pot, ¾-pot, pot and 2×-pot bets from memory, and explain one reason the solver deviates from MDF.

### 8. Blockers

- **Learn:** your hole cards change which hands your opponent can hold.
  - **Bluff** with hands that block their *calling* hands and don't block their *folding* hands. For example, the A♠ on a three-spade board.
  - **Bluff-catch** with hands that block their value bets.
  - Blockers matter most when ranges are narrow (rivers, 3-bet and 4-bet pots) and least in wide single-raised pots.
- **Read:** [GTO Wizard: Understanding blockers](https://blog.gtowizard.com/understanding-blockers-in-poker/) · [Upswing: Blockers in 3 common spots](https://upswingpoker.com/blockers-poker-card-removal-situations/)
- **Done when:** given five river bluff candidates and a villain calling range, you can rank them by how many calling combos each removes, and match your combo counter.

### 9. ICM (tournaments)

- **Learn:**
  - Tournament chips aren't worth their face value in money. Chips you lose cost more than chips you win are worth.
  - The **Independent Chip Model** (Malmuth–Harville) converts stacks to prize equity.
  - **Risk premium**: the extra equity you need to call an all-in compared with a chip-EV calculation.
  - Why bubbles and final tables tighten calling ranges, especially for medium stacks.
  - Push/fold play at 15bb or less.
- **Read:** [GTO Wizard: ICM basics](https://blog.gtowizard.com/icm-basics/) · [Upswing: Introduction to ICM](https://upswingpoker.com/introduction-icm-poker/) · [Wikipedia: Independent Chip Model](https://en.wikipedia.org/wiki/Independent_Chip_Model) · [GTO Wizard: When does ICM become significant?](https://blog.gtowizard.com/when-does-icm-become-significant-in-mtts/)
- **Done when:** you can compute ICM equities for a 3-handed final table in Python and match the [HRC free ICM calculator](https://www.holdemresources.net/free-tools), and you can explain why the same hand is a call in a cash game and a fold on a bubble.

---

## Part B: The 12-week plan

### Weekly template (about 10 hours)

| Block | Hours | What you do |
|---|---|---|
| Theory | 2.5 | Read the week's articles and book chapters; write a one-page summary in your own words. |
| Drills | 2 | Trainer reps (PeakGTO free preflop, GTO Wizard free daily spot) and 1–2 solver studies in WASM Postflop. |
| Play | 4 | Online: about 1,000–2,000 hands of 6-max micro stakes on 1–2 tables. Live: one session of 4 hours or more. Tag every hand you were unsure about. |
| Review | 1.5 | Review 5–10 tagged hands with the protocol below; add findings to a leak log. |
| Build (optional) | 1+ | The week's Python mini-project. These tools then feed back into your drills. |

### Hand review protocol (use every week)

1. **Write the hand down plainly:** stakes, stacks, positions, action and sizes by street. For long-term storage, use the PHH format so PokerKit can replay it.
2. **Before checking anything, write your opponent's range** at each street and what you thought you were representing.
3. **Check the math:** your equity against that range (Equilab Online or PokerKit), required pot odds, and SPR.
4. **Check the theory:** look at the closest pre-solved spot in GTO Wizard, or solve it in WASM Postflop with approximate ranges. Ask *why* the solver prefers its line; don't just copy the frequency.
5. **Decide whether it was a GTO leak or a reasonable exploit** given that opponent's tendencies.
6. **Log it** in a leak log with one line per leak (spot, what I did, better play, why), and turn recurring leaks into next week's drills.

### Overview

| Week | Phase | Focus | Concepts (Part A) | Python build |
|---|---|---|---|---|
| 1 | Foundations | Rules, hand ranks, position, bankroll | 1, 2 | Hand-ranking flashcard CLI |
| 2 | Foundations | Pot odds, equity, EV, implied odds | 3 | Pot-odds and equity calculator |
| 3 | Foundations | Ranges and combinatorics | 4 | Range parser and combo counter |
| 4 | Preflop | RFI, BB defense, open sizing | 5 | Preflop chart quiz |
| 5 | Preflop | 3-bets, 4-bets, squeezes, blind vs blind | 5 | 3-bet fold-equity calculator |
| 6 | Postflop | C-betting as the raiser (IP) | 6 | Board-texture study logger |
| 7 | Postflop | Defending vs c-bets, check-raising, OOP play | 6, 7 | Alpha/MDF/bluff-ratio calculator |
| 8 | Postflop | Turn play: barreling, SPR, sizing | 6, 7 | SPR and commitment calculator |
| 9 | Postflop | River play: value, bluffs, bluff-catching | 7, 8 | Blocker analyzer |
| 10 | Exploits | Population tendencies, HUD stats, your database | review all | Hand-history stats report |
| 11 | Tournaments | ICM, push/fold, bubble, bounties | 9 | ICM calculator |
| 12 | Consolidation | Leak review, mental game, next-quarter plan | all | Personal study dashboard |

### Using this repo's bot material each week

Add 20–30 minutes of bot study to the Drills block from week 4 onward. Each quiz mismatch is a prompt to
ask "why?", not a verdict. The bots mix their actions, and the quiz tells you when your choice is part of
the mix. In heads-up postflop spots it also shows the solver's answer for your hand, with the EV each
action loses against the best one: spend your review time on the choices that cost more than about 2% of
the pot, not on every difference from the bot (see the README's "GTO answers"). Every quiz below also runs in the web trainer (`index.html`): pick the AI and street from the
menus, and it keeps your score and a list of your mistakes in the browser.

| Weeks | Run | Read |
|---|---|---|
| 4–5 | `python3 scripts/quiz.py --street preflop` (6-max) and `--bot deepstack --street preflop` (blind vs. blind, heads-up) | Pluribus report §2 and its range charts; DeepStack report §2 |
| 6–7 | `python3 scripts/quiz.py --street flop` | Pluribus report §3.1–3.2 (c-bets, donks, check-raises) |
| 8 | `python3 scripts/quiz.py --street turn`; `python3 scripts/replay.py --turn-donks 5` | [learning-from-pluribus.md](learning-from-pluribus.md) §3–4 (sizing menu, turn leads) |
| 9 | `python3 scripts/quiz.py --street river`; `python3 scripts/replay.py --river-overbets 5` | Pluribus report §3.3–3.5 (river defence, bluff ratios); [learning-from-deepstack.md](learning-from-deepstack.md) §4 |
| 10 | Point `pokerlab.stats.profile()` at your own hands (convert them to PHH with PokerKit) and compare | Both reports, as reference profiles |

### Week-by-week

#### Week 1: Rules, hand rankings, position

- **Theory:** concepts 1–2. [GTO Wizard: 10 most important concepts for new players](https://blog.gtowizard.com/the-10-most-important-concepts-for-new-poker-players/). *Play Optimal Poker*, first chapters.
- **Drills:** hand-ranking flashcards (your script); seat names and order of action until automatic.
- **Play:** low-stakes sessions or Slumbot. Only goal: follow the action and play tight from early position.
- **Review:** 5 hands. For each, write down who had position, and how it affected the hand.
- **Build:** set up a Python venv with `pokerkit` and `phevaluator`; write the flashcard CLI.
- **Checkpoint:** pass the concept 1–2 tests.

#### Week 2: Pot odds, equity, EV

- **Theory:** concept 3, all five links. *Play Optimal Poker*, continued.
- **Drills:** 50 pot-odds questions a day (from your script); estimate draw equity with the rule of 2 and 4, then check in Equilab Online.
- **Play:** every time you call a bet, say the required equity to yourself.
- **Review:** for each reviewed call or fold, compute required equity against your actual equity versus the opponent's likely range.
- **Build:** `required_equity`, `call_ev`, and an equity function using `pokerkit.calculate_equities`. Compare Monte Carlo against exact enumeration for one spot.
- **Checkpoint:** concept 3 test; 90%+ on your pot-odds drill.

#### Week 3: Ranges and combinatorics

- **Theory:** concept 4. [GTO Wizard: How to solve toy games](https://blog.gtowizard.com/how-to-solve-toy-games/) (first taste of equilibrium thinking).
- **Drills:** 20 combo-counting problems (your script generates them).
- **Play:** in each tagged hand, write the opponent's range, not a single hand.
- **Review:** count value vs bluff combos in 3 river spots you faced.
- **Build:** range parser plus combo counter with board card removal (PokerKit's `parse_range` can do the parsing).
- **Checkpoint:** concept 4 test.

#### Week 4: Preflop I (open, defend, sizing)

- **Theory:** concept 5. *Modern Poker Theory*, preflop chapters (RFI and blind defense).
- **Drills:** PeakGTO free preflop trainer or GTO Wizard free preflop solutions, 20–30 minutes a day, RFI by seat and BB defense. Track accuracy.
- **Play:** follow the chart strictly for opens and BB defense, with no improvising.
- **Review:** every preflop deviation you made; was it a mistake or a deliberate exploit?
- **Build:** a chart-quiz script that loads ranges from a JSON/CSV you type in from the free charts and quizzes random hands by seat.
- **Checkpoint:** 90%+ trainer accuracy for RFI and BB defense.

#### Week 5: Preflop II (3-bets, 4-bets, blind vs blind)

- **Theory:** 3-bet and 4-bet ranges, linear vs polarized 3-betting, squeezes, small blind vs big blind. *Modern Poker Theory*, 3-bet pot chapters.
- **Drills:** trainer spots facing opens and facing 3-bets.
- **Play:** track how often you 3-bet; a typical 6-max regular is somewhere in the high single digits of hands.
- **Review:** every 3-bet pot you played.
- **Build:** fold-equity calculator. Given pot, 3-bet size and villain fold frequency, what equity does your bluff need when called?
- **Checkpoint:** 85%+ trainer accuracy on vs-open and vs-3-bet spots; finish *Play Optimal Poker*.

#### Week 6: Flop I (c-betting in position)

- **Theory:** concept 6. *Modern Poker Theory*, flop c-betting chapters.
- **Drills:** in WASM Postflop, solve BTN-open vs BB-call (100bb) on 6–8 flops covering high dry, paired, low connected, monotone and two-tone boards. Before each solve, predict frequency and size.
- **Play:** before each c-bet, ask: who has range advantage, who has nut advantage, small or big?
- **Review:** compare your c-bet decisions with your solver notes.
- **Build:** a script that classifies flop texture and logs each solve (texture, c-bet %, main size) to a CSV.
- **Checkpoint:** concept 6 test (8 of 10 flop predictions right).

#### Week 7: Flop II (defending, check-raising, out of position)

- **Theory:** concept 7 (MDF/alpha). [GTO Wizard: C-betting as the OOP preflop raiser](https://blog.gtowizard.com/c-betting-as-the-oop-preflop-raiser/).
- **Drills:** BB vs BTN c-bet spots; which hands check-raise, call or fold, and why.
- **Play:** note when you fold too much to small c-bets (a very common leak).
- **Review:** compare your defend frequency with MDF and with solver output for 3 spots.
- **Build:** alpha/MDF/river-bluff-fraction calculator. Check it against one solved spot.
- **Checkpoint:** concept 7 test.

#### Week 8: Turn play

- **Theory:** barreling (good and bad turn cards), equity realization, SPR planning, overbets as a concept. [GTO Wizard: SPR](https://blog.gtowizard.com/stack-to-pot-ratio/). *Modern Poker Theory*, turn chapters.
- **Drills:** take 3 of your week-6 flop solves to the turn: which turn cards make the raiser keep betting, and which make them shut down?
- **Play:** plan the turn and river when you c-bet the flop. "If X comes, I barrel; if Y comes, I check."
- **Review:** 5 turn decisions.
- **Build:** SPR and stack-commitment calculator. At this SPR, what hand strength is a comfortable stack-off?
- **Checkpoint:** explain the solver's turn strategy on 3 runouts in your own words.

#### Week 9: River play and blockers

- **Theory:** concept 8, and river bluff-to-value ratios from concept 7. *Modern Poker Theory*, river chapters.
- **Drills:** river bluff-catching and bluff-selection spots in GTO Wizard's free daily spot or WASM Postflop.
- **Play:** on every river decision, name your blockers.
- **Review:** all river calls and bluffs this week.
- **Build:** blocker analyzer. Given villain's river range and your hand, report value combos blocked and folding combos blocked.
- **Checkpoint:** concept 8 test.

#### Week 10: Exploits and your own database

- **Theory:** how real low-stakes players differ from equilibrium: they over-fold to aggression in some spots, under-bluff rivers, and call too much preflop. Use the "Exploit" articles on the [GTO Wizard Blog](https://blog.gtowizard.com/) and *Exploitative Play in Live Poker* or *Beyond GTO* if you have them.
- **Drills:** pick your two biggest leaks from the leak log and drill those spots specifically.
- **Play:** apply one exploit at a time and note the result in the leak log. Don't judge it by short-term money results.
- **Review:** use a tracker (PokerTracker 4, Hand2Note or Poker Copilot on a Mac) to filter your biggest losing spots.
- **Build:** parse your hand histories with `pokerkit.HandHistory.from_pokerstars(...)` (or the matching converter for your site) and compute VPIP, PFR and 3-bet % by position.
- **Checkpoint:** a one-page "my leaks" report generated from your own data.

#### Week 11: Tournaments and ICM

- **Theory:** concept 9. *Endgame Poker Strategy* (bubbles, final tables). [The Chip Race podcast](https://podcasts.apple.com/us/podcast/the-chip-race/id977832304) for listening.
- **Drills:** push/fold charts at 10–15bb ([PokerNews shove charts](https://www.pokernews.com/poker-range-charts), [HRC free tools](https://www.holdemresources.net/free-tools), [SnapShove](https://www.snapshove.com/) free tier); bubble calling ranges.
- **Play:** 2–3 low buy-in tournaments; tag every all-in decision.
- **Review:** every all-in you made or faced, checked under chip EV and under ICM.
- **Build:** ICM calculator (below) plus a push/fold EV function. Compare your numbers with HRC's free ICM calculator.
- **Checkpoint:** concept 9 test.

#### Week 12: Consolidation

- **Theory:** reread your 11 one-page summaries. *The Mental Game of Poker*, tilt chapters.
- **Drills:** a mixed trainer session across all spot types; compare EV loss or accuracy with week 4–6 numbers.
- **Play:** normal volume, playing to the standard you've set.
- **Review:** the whole leak log. Which leaks are fixed, and which are still open?
- **Build:** a small dashboard of trainer accuracy over time, hands reviewed, leaks open or closed, and stats by position.
- **Checkpoint:** write the plan for the next 12 weeks (likely: deeper 3-bet pot study, multiway pots, a paid solver or trainer, moving up a stake if your bankroll allows).

---

## Measuring progress honestly

- **Track process, not results.** Track trainer accuracy and EV loss, preflop chart accuracy, hands reviewed per week, and leaks closed. These move in weeks; win rate doesn't.
- **Why not win rate:** 6-max NLHE has a standard deviation of roughly 80–120 bb/100 hands. After 12 weeks at about 1,250 hands/week (15,000 hands), the 95% confidence interval on your win rate is still about ±14 bb/100 (2 × 90 / √150). That band is wider than the gap between a solid winner and a losing player. You can compute this yourself in week 2.
- **Live players** see about 25–30 hands an hour, so the variance problem is even bigger; lean harder on review quality.

---

## Code snippets used in the plan

Both snippets were run on 2026-12-21 (Python 3.13, macOS, `pip install pokerkit phevaluator`).

**Equity (weeks 2–3)**: range vs range on a flop with PokerKit:

```python
from concurrent.futures import ProcessPoolExecutor
from pokerkit import Card, Deck, StandardHighHand, calculate_equities, parse_range

if __name__ == "__main__":
    with ProcessPoolExecutor() as ex:
        eq = calculate_equities(
            (parse_range("AKs"), parse_range("QQ,JJ")),
            tuple(Card.parse("Td7s2c")),
            2, 5, Deck.STANDARD, (StandardHighHand,),
            sample_count=20000, executor=ex,
        )
    print(eq)  # about [0.27, 0.73]
```

**ICM (week 11)**: Malmuth–Harville:

```python
from functools import lru_cache

def icm(stacks, payouts):
    """Each player's prize equity given chip stacks and payouts (Malmuth-Harville)."""
    n = len(stacks)

    @lru_cache(maxsize=None)
    def rec(remaining, place):
        eq = [0.0] * n
        if place >= len(payouts) or not remaining:
            return tuple(eq)
        total = sum(stacks[i] for i in remaining)
        for i in remaining:
            p = stacks[i] / total                 # P(player i finishes in this place)
            eq[i] += p * payouts[place]
            sub = rec(remaining - {i}, place + 1)
            for j in remaining - {i}:
                eq[j] += p * sub[j]
        return tuple(eq)

    return list(rec(frozenset(range(n)), 0))

print([round(x, 2) for x in icm([5000, 3000, 2000], [50, 30, 20])])
# [38.39, 32.75, 28.86]: the chip leader has 50% of the chips but 38% of the prize money
```
