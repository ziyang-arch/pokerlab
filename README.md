# Poker study lab

A repo for getting better at no-limit hold'em by studying the AIs that beat top professionals, plus a
curated map of the best human-made learning resources.

The core material is the hand records of the two superhuman bots whose matches against professionals are
public, both with every player's hole cards:

- **Pluribus**: 10,000 hands of 6-max, 100bb, against elite pros (Brown & Sandholm, *Science* 2019).
- **DeepStack**: 45,037 hands of heads-up, 200bb, against 33 pros (Moravčík et al., *Science* 2017).

This repo replays every hand, checks the replay against the recorded results, and measures exactly how
each bot played differently from the pros at its table. It then turns that into a quiz: you sit in the
bot's seat, choose, then see what it did, either one spot at a time or a whole hand from the first
decision to the showdown. The quiz runs in the terminal and as a web page
(`index.html`, Chinese and English): **practise online at <https://ziyang-arch.github.io/pokerlab/>**,
on a computer or a phone. The online version has the Pluribus spots; DeepStack's hands have no stated
licence, so its spots are built locally with `python3 scripts/build_web.py --deepstack`. Your score and
mistakes stay in the browser; the page can export and import the mistakes, and in Chrome or Edge on a
computer it can keep them in sync with a local file (for example in iCloud Drive).
On the page you can also pick spots by the kind of hand the bot holds (big pairs, suited connectors,
top pair, draws, air and so on), and every answer comes with an analysis: what the hand is, the pot
odds, its equity against the opponent's range where there is a GTO answer, its outs and the chance of
hitting them, the minimum defence frequency, and plain-language reasons for GTO's and the bot's choice.
Libratus's and Claudico's logs were never released (see [docs/ai-hand-datasets.md](docs/ai-hand-datasets.md)).
The page can also put you in the seat of one of the 11 human pros at Pluribus's tables with at least 1,300
hands, under the pseudonyms the release gives them (MrBlue, MrOrange, Bill and so on; the names behind them
were not published), to feel how their styles differ (VPIP 21-32%): each has a quiz of their own decisions,
with their own preflop charts, but no GTO answers (the solver ran on Pluribus's decisions only). They are
built with the Pluribus data (`python3 scripts/build_web.py`, or `--pros` for them alone).

![Where Pluribus and the pros differ](analysis/pluribus/key_stats.png)

## Start here

| If you want to… | Read / run |
|---|---|
| Practise: sit in the bot's seat and compare your choice with its own | the web trainer (`index.html`): whole hands or single spots; or `python3 scripts/quiz.py` |
| Test your style: play 50–200 hands in Pluribus's seat, then see your style, your leaks and your score against Pluribus, GTO and the pros | the web trainer's challenge mode ([below](#challenge-mode-a-style-test)) |
| Review your practice: progress by day, every answer graded against GTO and Pluribus, your style and leaks | the web trainer's practice report ([below](#practice-report)) |
| Review the hands you really played: import hand histories, type a hand in or have a chatbot write it out, see every decision graded, your stats against Pluribus's and the pros', your leaks; share a hand as a link or a picture | the web trainer's *My hands* tab ([below](#my-hands-your-own-hand-histories)) |
| Learn and drill the core numbers: MDF, pot odds, call or fold against your equity | the web trainer's *Knowledge* tab ([below](#knowledge-concepts-and-drills)) |
| See the GTO answer (solver mix and EV of each action) at every decision of a hand | `python3 scripts/replay.py 41b/187 --gto`; the quiz shows it after each answer ([below](#gto-answers)) |
| See what Pluribus does differently (6-max), and what to copy | [docs/learning-from-pluribus.md](docs/learning-from-pluribus.md) |
| See what DeepStack does differently (heads-up) | [docs/learning-from-deepstack.md](docs/learning-from-deepstack.md) |
| Look up any stat (preflop ranges, c-bets, sizes, river bluffs) | [analysis/pluribus/REPORT.md](analysis/pluribus/REPORT.md), [analysis/deepstack/REPORT.md](analysis/deepstack/REPORT.md) |
| Learn the history: Polaris → Libratus → Pluribus, and how they work | [docs/lessons-from-poker-ai.md](docs/lessons-from-poker-ai.md) |
| See what academic research says about poker (algorithms, game theory, skill vs luck, tilt, LLMs), and what each finding means for your game | [docs/academic-research.md](docs/academic-research.md) |
| Find other AI hand records, bots to play, open-source solvers | [docs/ai-hand-datasets.md](docs/ai-hand-datasets.md) |
| Find books, solvers, courses, charts and communities | [docs/resources.md](docs/resources.md) |
| Follow a structured plan | [docs/study-plan.md](docs/study-plan.md) |

## Quick start

Needs Python 3.11+ and git. Parsing, stats, replay and the quiz use only the standard library;
matplotlib is needed only to redraw the charts.

```bash
python3 -m http.server 8000                # then open http://localhost:8000 for the web trainer
                                           # (its data is committed in web/data/; no download needed)

bash scripts/fetch_data.sh --deepstack     # Pluribus (~40 MB) + DeepStack (~16 MB zip)
python3 scripts/build_web.py --deepstack   # rebuild web/data/ from the raw hands
python3 scripts/build_web.py --stamp       # after editing web/app.js or web/style.css (cache-busting stamps)
python3 scripts/quiz.py --street river     # you play Pluribus's spots
python3 scripts/quiz.py --bot deepstack    # heads-up spots from DeepStack
python3 scripts/replay.py 52b/162          # print one hand
python3 scripts/replay.py --river-overbets 3

pip install -r requirements.txt            # only for charts and tests
python3 scripts/pluribus_report.py         # rebuild analysis/pluribus/
python3 scripts/deepstack_report.py        # rebuild analysis/deepstack/
python3 -m pytest -q                       # replay checked against every recorded result
```

## GTO answers

For every heads-up postflop decision, the quiz, the replay (`--gto`) and the web trainer can show what
a solver plays with that exact hand: how often it takes each action, and how much each action is worth
compared with the best one. That tells you whether a choice that differs from the bot's is still fine
(part of the mix, or costs almost nothing) or a real mistake.

```
   GTO with A♦ T♦   (frequency · EV against the best option · whole range)   solver accuracy ≈0.5% of the pot
   check                0%  −0.09bb   range  41%  ← you
   bet 1.49bb (33%)    73%  best      range  27%
   bet 2.25bb (50%)     9%  best      range   4%  ← Pluribus
   bet 3.38bb (75%)    17%  −0.02bb   range  24%
   bet 6.75bb (150%)    0%  −0.16bb   range   5%
```

How it works ([pokerlab/gto.py](pokerlab/gto.py)):

- **Solver**: [postflop-solver](https://github.com/b-inary/postflop-solver), the open-source engine behind
  WASM Postflop, wrapped by a small Rust program in `solver/`. Build it once with
  `bash scripts/build_solver.sh` (needs Rust: `brew install rust`).
- **Street by street**, like DeepStack: the hand is solved from the flop, then re-solved from the turn and
  from the river with the ranges the previous street left, always following the line actually played.
- **Ranges** entering the flop are estimated from the bot's own preflop frequencies in each seat, so the
  answer is "what equilibrium play does here", whoever sat in the seat.
- **Preflop** has no solver: the quiz shows the bot's own (smoothed) frequency with that hand in that spot.
- **Multiway pots** (3+ players at the flop, 12% of Pluribus's postflop decisions) get no answer: two-player
  solvers can't handle them.
- **Limits**: bet sizes come from a menu (plus the size actually played), the ranges are estimates, and each
  pass stops at an accuracy target or a time limit. Pluribus's flops usually reach about 1% of the pot,
  DeepStack's deeper 200bb flops about 1–3%; the accuracy is printed with every answer.

A hand is solved the first time you need it: about 20 s for Pluribus, a minute for DeepStack, using every
CPU core (the quiz solves the next spots while you think). Answers are cached in `data/gto/`. To build a
pool in advance, and to put the answers into the web trainer:

```bash
bash scripts/build_solver.sh
caffeinate -i python3 scripts/gto_batch.py --bot pluribus --all      # about 9 hours; Ctrl-C keeps what's done
python3 scripts/gto_batch.py --status
python3 scripts/quiz.py --solved                                      # only spots with an answer ready
python3 scripts/build_web.py                                          # web trainer: "spots with a GTO answer" mode
```

**Solving on another machine.** Solving every hand takes hours on a laptop. `scripts/gto_remote.py` packs
the hands still to solve as self-contained jobs (solver requests only, no hand histories), runs them on any
machine with Python 3.9+ and Rust, and resumes where it stopped if interrupted. `scripts/gto_fetch.sh`
brings the answers back at any time, even while the run continues:

```bash
python3 scripts/gto_remote.py pack --bot pluribus --all       # also: --bot deepstack --hands 2000
rsync -a data/gto/remote/ myserver:poker-gto/
ssh myserver 'cd poker-gto && cargo build --release --manifest-path solver/Cargo.toml'
ssh myserver 'cd poker-gto && nohup setsid nice python3 gto_remote.py run jobs-*.jsonl --out results.jsonl \
    --workers 6 --threads 8 --time-scale 5 > run.log 2>&1 < /dev/null &'
bash scripts/gto_fetch.sh myserver:poker-gto                   # merge what's done, rebuild the web data
```

A solution with any pass less accurate than 5% of the pot (stopped by its time limit on a busy machine)
is not shown; the hand is solved again instead.

## Challenge mode: a style test

The web trainer's challenge mode deals you a run of Pluribus's hands in a row (50, 100 or 200; each run
has a number, so you can play the same one again later) and you play each hand to the end from its
seat, until the run is over or you run out of chips and do not buy in again. It is blind: nothing tells you what Pluribus did until the run is over. Then a report compares
you with Pluribus, with the GTO answers and with the human pros at its table.

**Playing a hand that leaves the record** ([web/engine.js](web/engine.js)). While you play the way
Pluribus did, the other five seats replay the record. A bet or raise within 20% of Pluribus's size
counts as the same play and is made at Pluribus's size. Once you do something else, nobody knows what
the others would have done. From then on each of them acts the way the pros as a group acted, holding
the cards they really held ([pokerlab/oppmodel.py](pokerlab/oppmodel.py), built from the pros' 76,000
decisions). If you fold after that, they play the hand out the same way, so you see how it ended (the action line
marks where the simulated play begins once the hand is over; your result is the same either way, and a report's
replay of the hand stops at your fold):

- Preflop, it uses their frequency for each hand class in each spot. A hand class the pros seldom held
  in a spot borrows from neighbouring cells of the chart and from the same hand in coarser spots, so
  aces and kings play the way the pros played them, and the pros never folded them before the flop.
- Postflop, it uses their frequency by street, by what they face (nothing, a bet or a raise), by the
  price of a call, by heads-up or multiway, by initiative and position, and by the hand they hold
  (straight or better, two pair to a set, top pair or overpair, a smaller pair, a draw, ace-high air,
  king-high air, other air). A full house made of three of a kind on the board and a pair in the hand
  counts as that pair. Facing a bet,
  a stronger hand never folds more often than a weaker one in the same spot.
- Their bet sizes are drawn from the sizes the pros actually used.
- Facing a bet, equity and pot odds overrule those frequencies where they are plainly wrong. A call
  that would not pay even against random hands folds instead, and a hand with at least 80% equity
  against random hands preflop (90% on the flop and turn, 98% on the river) never folds. In the
  pros' 57,700 decisions facing a bet, they called below that price 0.1-1.4% of the time and never
  folded above those lines on the first three streets, so the guard only removes plays the pros
  hardly ever made. Without it, the model called 99bb shoves with hands like T5o.

The model has a version (3 since 2026-12-31). Version 1 smoothed rare preflop hands toward the spot's
average, counted sevens on an ace-ace-ace flop as a full house, and had no equity guard, so its
players sometimes folded kings before the flop, folded full houses to a raise on the flop, and
called shoves with hopeless hands. Version 2 put all air in one group: its players called a river
bet with ace-high about half as often as the pros did (9% against 19%, heads-up) and bet it about twice
as often, while they bluffed too rarely with queen-high or less (33% against 50%). Version 3 splits
the air into ace-high, king-high and the rest. A saved hand keeps only its seed and your actions, so
the page keeps every older model (`data/pros-model-v1.json`, `data/pros-model-v2.json`) and replays
each hand with the one it was played against. The guard's preflop equities depend only on the hand class, so they are
computed in advance by the page's own code (`node scripts/preflop_equity.js` writes
`data/guard-preflop.json`, which `scripts/build_web.py` puts into the model); rerun it after changing
the equity code.

Board cards come from the record while it has them, then from the rest of the deck.

**Opponent styles: real players of 2009.** The lobby can also seat you against other kinds of players than
the pros of Pluribus's games, to feel how styles differ. They come from the HandHQ hand histories of PokerStars
no-limit hold'em in July 2009, 100 files of about 1,000 hands at each of 25NL, 200NL and 1000NL (see Data and
credits). Only six-handed hands at six-max tables count, and only the decisions of players who began the hand
with at least 40bb. Each player with at least 150 such hands at a stake is sorted into one of five kinds by VPIP
and PFR ([pokerlab/styles.py](pokerlab/styles.py) `kind`). Their tracker stats, with the definitions the report
uses:

| | players | VPIP | PFR | 3-bet | fold to 3-bet | flop c-bet | fold to c-bet | WTSD |
|---|---|---|---|---|---|---|---|---|
| the 13 pros of Pluribus's games | | 27% | 18% | 8% | 46% | 52% | 46% | 30% |
| tight-aggressive | 396 | 21% | 16% | 7% | 59% | 67% | 53% | 31% |
| loose-aggressive (maniacs included) | 112 | 34% | 20% | 7% | 45% | 62% | 49% | 32% |
| nit | 106 | 14% | 11% | 5% | 55% | 62% | 56% | 33% |
| tight-passive | 84 | 22% | 10% | 3% | 50% | 58% | 53% | 28% |
| loose-passive | 46 | 41% | 12% | 3% | 33% | 59% | 48% | 31% |

You can play against a table of one kind, or against a stake: each seat is then dealt a kind from that stake's
mix (all players with at least 20 hands, weighted by hands played; the ones with fewer hands are the looser ones,
a quarter of the hands at 25NL and 200NL):

| | six-handed hands | VPIP | PFR | 3-bet | fold to 3-bet | flop c-bet | WTSD | mix |
|---|---|---|---|---|---|---|---|---|
| 25NL | 27,242 | 26% | 13% | 5% | 44% | 67% | 31% | TAG 31%, nit 23%, tight-passive 17%, loose-passive 15%, LAG 14% |
| 200NL | 29,321 | 27% | 15% | 6% | 51% | 66% | 30% | TAG 53%, LAG 17%, loose-passive 13%, nit 10%, tight-passive 7% |
| 1000NL | 35,524 | 25% | 17% | 7% | 53% | 64% | 35% | TAG 63%, LAG 16%, nit 8%, tight-passive 7%, loose-passive 6% |

The higher the stake, the more raising before the flop, with about as many hands played; the online players of
2009 c-bet far more often than the pros of 2019.

HandHQ shows nobody's hole cards (only those that reached a showdown), so these hands cannot be quizzed and a
style cannot be learned hand by hand. Each kind is the pros model moved, spot by spot, to how often its players
folded, called and raised ([scripts/calibrate_styles.js](scripts/calibrate_styles.js)). In each preflop spot and
each postflop spot (the model's keys without the hand's group), two numbers shift the hands on the log-odds
scale: how often they go on rather than fold, and how often, going on, they raise (unchecked: bet). A hand moves
by the shift weighted by its strength (equity against a random hand preflop, its group postflop): tightening,
aces, kings and queens do not move and the weakest hands move most; loosening, the other way round. So a nit
defends its big blind against an open (about one hand in seven, where the pros defended more than half) with big
pairs and big cards, not with the suited connectors the pros defended with just as surely. The shifts come from
playing: every seat of a table plays the kind with the page's own engine, over Pluribus's 10,000 deals, the
frequencies in each spot are counted the way `scripts/build_styles.py` counts the HandHQ ones, and each shift
moves by the gap, twelve rounds. The equity guard acts as it does for the pros, and bet sizes are the kind's own
where it has at least 30 of them. The busy spots then play mostly within a point or two of their targets, and a
table of one kind lands within about three points of its players' VPIP, PFR, 3-bet, fold to 3-bet and c-bet. It
goes to showdown up to 7 points less often and folds to c-bets 3 to 10 points more often than its players did:
they played in mixed games, and the model's postflop spots do not tell a c-bet from another bet.

At a style table every seat plays its kind from the first action, holding the cards it really held; the record's
actions are not used, so there is no Pluribus result to compare with. The report's main score is the pros model
in your seat against the same table (24 simulations a hand), the chart's third line follows it, and the stats
table adds the table's own players. A saved challenge keeps its table and the styles' version (`style`, `sv`),
and the page keeps each published version of the styles (`older` in `web/data/styles.json`), as it does the pros
model. To rebuild: `bash scripts/fetch_data.sh --handhq` (about 220 MB), `python3 scripts/build_styles.py`
(writes `data/styles-targets.json`), `node scripts/calibrate_styles.js` (writes `web/data/styles.json`, about a
minute and a half), then `python3 scripts/build_web.py --stamp`. The styles are moved from one version of the pros
model (`modelV`, 2) and keep playing it when the pros model changes. Moving them again, from a newer pros model or
with other settings, makes a new version of the styles: raise `VERSION` in the script first, and the published one
is kept in `older`.

**Chips, rebuys and disqualification.** Your chips carry over from hand to hand: you start with 100,
200 or 300bb. If they run out with hands still to play, you choose: buy in again for the starting
chips and play on (the report counts the buy-ins), or stop there, which counts as a disqualification
(DQ). The other
seats start every hand at 100bb with blinds 0.5/1, as in the Pluribus experiment (the records and the
GTO answers are all 100bb deep), so there are no rising blinds. With fewer chips than a recorded bet,
you cannot make Pluribus's play, and the hand leaves the record. With more chips than everyone left, only what they
can match is at stake: the decision says so ("the others can match at most 100bb"), the all-in button shows the
effective amount, and after the hand the part nobody could call is shown as given back. Busting out is largely luck. If
Pluribus's own results on the same hands are carried over the same way, starting from 100bb it runs
out in 8% of the 50-hand runs, 20% of the 100-hand runs and 44% of the 200-hand runs. From 200bb that
falls to 0%, 0% and 12%. The lobby shows that rate for the chosen setting, and a DQ report says whether
Pluribus would have run out on the same hands.

**Scores.** Pluribus's own results vary by about 8.8bb per hand, so after 100 hands the raw chip count
is about ±88bb (one standard error) of luck. The report gives four numbers, each with its standard error:

| Score | What it is |
|---|---|
| chips | what you won; mostly luck over a few hundred hands (after a DQ, the scores cover the hands played) |
| against Pluribus | your result minus Pluribus's on the same cards against the same players, both all-in-EV adjusted. Hands you play its way add exactly 0, so only your deviations count |
| against the pros | your result minus the pros model's average in your seat (24 simulations a hand) |
| GTO EV lost | the solver's cost of your choices at heads-up postflop decisions still on the record, next to what Pluribus's own choices cost there: the steadiest number, but it covers only those decisions |

**Style and leaks.** Your decisions are grouped into 19 categories:

- Preflop: opening early, late or from the SB; the BB facing an open; facing an open elsewhere; facing
  a 3-bet; other.
- Postflop, on each street: betting with the initiative, betting without it, facing a bet, facing a raise.

In each category, your fold / call / raise mix is set against what each reference would do with the
same hands at the same decisions:

- GTO's frequencies;
- Pluribus's chart preflop, or its recorded action postflop;
- the pros model.

A z-score says whether a gap is bigger than the luck of which hands you got. Leaks are ranked first by
GTO EV lost, then by the size of the frequency gap. Tracker stats (VPIP, PFR, 3-bet, c-bet, fold to a
bet on each street, WTSD and more) are set against Pluribus's and the pros' over all 10,000 hands. The
style label (tight / loose × passive / aggressive) needs a gap that is both large and significant;
"balanced" often means there is not enough evidence yet.

**Saving a report.** *Print / save as PDF* prints the report alone, for reading: light colours on white
whatever the screen's colour scheme, every hand's review open, the chart drawn at the page's width.
*Export (.json)* saves one challenge from its report (`pokerlab-challenge-<number>-<hands>-<date>-<time>.json`),
or every finished one from the lobby (`pokerlab-challenges-<date>-<time>.json`), in one versioned format
(`"format": "pokerlab-challenges", "version": 1`). Each challenge has its `record` (the engine's state, which
an import replays), the `report` from `PokerEngine.report` with a grade, basis and reason on every hand and
decision, and a `summary` with the numbers the report shows: chips, same cards as Pluribus, against the
pros model, GTO EV lost, hands per grade, and your accuracy and Pluribus's on the decisions GTO grades.
A challenge against a style table also has `style` and `sv` in its record, and no Pluribus numbers.
Amounts are in bb and shares 0–1. Hands count from 0 (`i` on a hand and a decision, a leak's `hands`); the
page shows hand `i + 1`, which a review hand also has as `hand`; `bustedAt`, `pluribusBustAt` and `rebuys`
count from 1. A decision has `street` (0 preflop to 3 river), `you` and `pluribus` (`[action, amount bet or
raised to]`), `pot`, `toCall`, `gto` (the solver's options `a`, their frequencies `f` and the bb each gives
up `l`, or null), `evLoss`, the pros model's mix `pros`, and its `grade`. A challenge whose report could not
be made has `report` and `summary` null and an `error`. Every field is listed in `web/tourney.js` ("files").
*Import (.json)* in the lobby reads either file. It refuses a record that is not a finished challenge on this
site's hands or whose saved actions do not all replay, skips challenges already there, and keeps the newest
50; if that would push challenges already there out, it says how many and asks first.

**Limits.** The pros model knows the strength of each hand but not the board texture, and it does not
adapt to you, so it can be exploited. Results after you leave the record mean "against a typical
pro", roughly. Decisions after you leave the record have no GTO answer: the solver only solved the
line that was played. They count in the stats and the frequency comparisons, not in the GTO EV. The
challenge data is `web/data/pluribus-sim.json`, written by `scripts/build_web.py`. `node
tests/engine_check.js` (run by `pytest`) replays all 10,000 hands on the engine, checks every seat's
result against the record, and checks that the pros model in all six seats plays close to the pros'
real stats.

## Practice report

The trainer logs every practice answer in the browser (the latest 20,000; a skipped decision is not an answer). The
page counts the days in a row with an answer from it. The
*练习报告 / Practice report* ([web/practice.js](web/practice.js)), opened from *我的成绩 / My results* under the
practice table (or at `#report`), turns the log into a report like the
challenge's, only more exact: every practice spot is a decision Pluribus really faced, so its own action there is on
record, and most heads-up postflop spots have a GTO answer, so what your choice gives up is computed, not estimated.
Each answer is graded by the challenge's rules (`gradeDecision` in [web/tourney.js](web/tourney.js)): by GTO's EV loss
as a share of the pot where the spot is solved, otherwise by how often Pluribus (its preflop chart, or its action) and
the pros make that choice. `PokerEngine.spotRefs` gives a practice spot the same references a challenge decision at
that spot gets; `node tests/engine_check.js` checks this at every quiz spot and at the challenge decisions it plays.
Pluribus's preflop chart is used for the seats it was made from: facing an open, the big blind and the small blind
(out of position: 80% folds, 13% calls, 8% 3-bets) each have a chart, and so do HJ, CO and BTN, the seats with
position on the opener (together 86%, 8%, 6%). Those three are thin (335, 572 and 843 hands over 169 kinds of hand),
so a hand a seat saw fewer than 5 times is read from the three seats' chart together, and the page says so. This holds
in practice, the challenge, this report and My hands alike. A hand the chart used saw fewer than 5 times is graded by
the pros at that seat. The *opener facing a 3-bet* chart is used for the opener only. The engine check confirms that
each chart, averaged over the quiz spots it is used at, is what Pluribus did there (the three seats' chart, read only
for the hands one seat saw seldom, to within a point).

The report has:

- a head: how many answers over which days, how many at solved spots, the share graded best or good, how often you
  took Pluribus's kind of action, and GTO's EV loss per answer next to Pluribus's at the same spots;
- progress by day: the share graded best or good and the share like Pluribus, with each day's grades underneath (a day
  with fewer than 10 answers keeps its colours and is marked by dotted lines, hollow dots and a half-width bar);
- the GTO spots: the EV given up so far, yours and Pluribus's at the same spots, both of you grade by grade, and a
  table of the answers that gave up the most (the chart's biggest steps);
- grades by street, by GTO and by frequency apart;
- style in each of the challenge's 19 kinds of spot: your fold / check-call / bet-raise mix against what Pluribus did at
  the same spots, and GTO's mix where solved (with yours on those solved spots). A gap is flagged only when it is both
  large (10 points) and sure (|z| ≥ 2), and the looser / tighter, more / less aggressive verdict needs the same kind
  of evidence;
- bet sizes by street, yours against Pluribus's (median and middle half, % of the pot);
- leaks: kinds of spot where GTO says you give up at least 1% of the pot per answer more than Pluribus, then the surest
  frequency gaps (postflop against GTO's mix where at least 8 answers of the kind are solved, otherwise against what
  Pluribus did; a gap GTO says costs under 1% of the pot per answer beyond Pluribus comes last, marked as cheap), each
  with *Practise these*;
- every answer, newest first, with its grade, the reason and *Practise again*.

An answer at a spot you answered before (the mistakes book, *Practise again*, a spot dealt again) is a repeat: you may
have seen what Pluribus and GTO did there. The head's shares, progress by day and the GTO comparison count only your
first answer at each spot (repeats are counted per day); the grades and the list of answers keep every answer. In the
style section a spot answered k times still has only one action of Pluribus's, so its answers count together in z
(k + k² times one answer's variance) and repeats do not make a gap look surer.

Limits: Pluribus's action at a spot is one sample of a mixed strategy (its preflop chart gives the frequencies;
postflop there is only that one action), GTO covers heads-up postflop spots only (and a few of those have no solve),
and the solves have their own error (under 1% of the pot on average: 0.65% over the 4,082 solved spots). Practice not
in the log (from before it began, cleared, or beyond its limit) kept only totals per street, which the report shows
apart: the per-street totals less the answers in the log that this browser logged itself.

**Saving it.** *Print / save as PDF* prints the report alone, as the challenge's does. *Export (.json)* saves
`pokerlab-practice-<date>-<time>.json` in a versioned format (`"format": "pokerlab-practice", "version": 1`): the raw
`log` (`[time in ms, hand id, action index, kind, amount bet or raised to or null, "h" whole hand | "s" single spot]`,
and an optional seventh field `"i"` on an entry imported from another browser's file; this is what an import reads),
`answers` (one per logged answer: the spot, your action and Pluribus's, whether it is a repeat, GTO's options and EV
losses, the grade, its basis and reason, and Pluribus's own grade) and `summary` (the report's numbers). The optional
`device` is a random id of the exporting browser, so that a file imported back into the browser that exported it
(say after clearing) counts as that browser's own answers again. Every field is listed in `web/practice.js`
("files"). *Import (.json)* merges a file into this browser's log: it checks each entry against this site's data,
skips entries already there (same time, hand and action), marks the others from another browser `"i"`, keeps the
latest 20,000 and says what it did; a file it cannot read changes nothing. A bet logged at the big blind's option
(older versions of the trainer offered bets there; it now offers raises to at least 2bb) is read as a raise, or as a
check when it is no more than the big blind. *Clear the log* (two clicks) deletes the log only, not the per-street
totals or the mistakes.

## Two layers: theory and practice

GTO's answer assumes a balanced opponent, so catching a bluff that real opponents make more often than GTO can still
be graded a GTO mistake. For a call or a fold facing a bet after the flop, heads-up, the trainer therefore also judges
your choice against how opponents really play (`PokerEngine.practical` in [web/engine.js](web/engine.js)):

- every two cards the opponent could hold (not yours, not the board's) are weighted by how often the pros model plays
  each of the opponent's actions in the hand so far with them (preflop by the hand, postflop by its group on that
  board: straight or better, two pair to a set, top pair or overpair, a smaller pair, a draw, ace-high air, king-high
  air, other air), each at least 1%;
- your equity against that range is the chance the call is right (on the river exactly; on the turn and the flop over
  the cards to come only, not the betting after), and a call pays when it is at least the price, call / (pot + call);
- a call or fold is *right*, *close* (the two differ by under 2% of the pot, the bar GTO's grades call good) or
  *wrong*; and the opponent's real cards say how it went this time, which is one result and decides nothing.

Practice shows the two layers and this time's result under GTO's answer (in whole-hand practice the opponent's cards
only once the hand is over, as they would give later steps away). The practice report counts the two layers against
each other (theory right or wrong by GTO's grade, practice right or wrong), the river calls' expected and actual wins,
and lists the answers where the layers disagree, each with *Practise again*. The challenge's hand review shows the
practical layer under each call and fold facing a bet, on the hand as you played it. Multiway pots, raises and bets
are not covered yet.

## My hands: your own hand histories

The third tab, *我的手牌 / My hands*, reads the hands you played yourself and grades them with the same rules as
practice and the challenge. Everything happens in the browser: the hands are kept in this browser (IndexedDB) and
never uploaded. [web/handhistory.js](web/handhistory.js) reads the text and replays each hand on the challenge's table
(`web/engine.js`); [web/hands.js](web/hands.js) keeps the hands and draws the report.

- **Hand histories:** no-limit hold'em, cash games and tournaments, several files at once or pasted: text from
  PokerStars, Winamax and ACR (WPN, as written since 2019), PokerNow logs (`.csv`) and Open Hand History (`.ohh`).
  [web/formats.js](web/formats.js) turns the others into PokerStars' text, so every hand goes through the same reader
  and the same checks; many tools convert other sites' hands to PokerStars format as well. Amounts are kept exact
  (hundredths of the history's own unit), and every action must be the right player's turn and legal on the table.
  Hands that are not no-limit hold'em, have a straddle or blinds the table cannot show (no small blind, a big blind all
  in for less), have none of your hole cards, or are cut short are left out and counted by reason, and for the first one
  that cannot be followed the page says where it goes wrong. In the formats other than PokerStars', a hand whose money does
  not add up, or that the site added money to, is left out too. A PokerNow log does not say which player you are: the page
  takes whoever showed the cards the log gives as yours, or the only one who can have had them, and leaves the hands out
  when nothing tells. **GGPoker is not
  supported**, in Open Hand History either: since October 2026 GG bans third-party tools, and its policy forbids using
  them to import or convert hand histories.
- **A hand typed in** ([web/entry.js](web/entry.js)), for live hands and apps that export none: the number of players,
  your seat, the blinds, an ante and the stacks, then the hand on the trainer's table, action by action, with the cards
  to tap or type. Amounts are in the stakes' own unit, with big blinds beside them. *Everyone folds to…* skips the seats
  before the next one that matters; *Undo* goes back a step at a time; a hand half typed is kept for the next visit. Once
  you have folded, the rest is not asked for. Cards nobody showed can be left out: then you say who won. No straddles,
  the result leaves rake out, and there are no pot odds here: this is for hands that are over.
- **A hand told in words:** *Let an AI write it* makes a prompt out of your description for any chatbot (ChatGPT, Claude,
  DeepSeek, Kimi…), and you paste its answer back. The chatbot only sorts the story into a short form, which is easy to
  write by hand too (`HandHistory.TEXT`); the page works out the folds nobody mentioned, what a call costs, the pot and
  who won. Whatever it does not understand or cannot fit together (a word, a card twice, a call left out) it says, to send
  back to the chatbot, rather than guess:

  ```
  pokerlab hand
  players: 9
  blinds: 1/3
  ante: 0
  hero: BB 9h9d
  stacks: BB 450, others 300
  preflop: UTG raise 15, CO call, BB call
  flop 9c 4s 2d: BB check, UTG bet 30, CO fold, BB raise 90, UTG allin, BB call
  turn Kd:
  river 5h:
  show: UTG AsAc
  winner: BB
  ```
- **The report:** results in bb/100 for cash hands, all-in adjusted (a hand run out after an all-in counts the equity
  you had, as trackers do) with a 95% range; the running totals, split into showdown and non-showdown winnings;
  results, VPIP and PFR by position; 13 tracker stats (VPIP, PFR, open, limp, steal, 3-bet, fold to 3-bet, c-bet,
  fold to c-bet, WTSD, W$SD, WWSF, postflop aggression) next to Pluribus's and the pros', counted by the same code
  from the trainer's 10,000 hands (they match the [Pluribus report](analysis/pluribus/REPORT.md)); grades by street;
  style in each of the 19 kinds of spot against the reference; leaks, each with *Practise these*; bet sizes against
  Pluribus's; and every hand, which opens to its action street by street and your decisions with their grades.
- **Grading:** by frequency, with the challenge's `gradeDecision`: preflop by Pluribus's chart for the hand, else the
  pros model; postflop by the pros model. Your hands have no GTO solve, so nothing is graded worse than a mistake.
  The references come from 6-max cash at 100bb without antes. Seats at other tables are read as the 6-max seat they
  play like (the last four before the blinds as UTG, HJ, CO and BTN); hands at other tables, other depths, with antes
  or in tournaments are graded but marked *approx.*; heads-up tables, stacks under 25bb effective and an early
  full-ring seat's first move before the flop are not graded.
- **Sharing a hand:** *Share as a link* puts the whole hand in the address (`#hand=…`, about 90 characters), with no
  server: whoever opens it sees the table, the action and the graded decisions. *Share as a picture*
  ([web/handimage.js](web/handimage.js)) draws the same for chat groups. Neither has anybody's name, the hand's number,
  the site or the date, nor the cards of a hand that folded: seats go by position and you are Hero. The format is described at `toLink` in
  [web/handhistory.js](web/handhistory.js); links stay in chats, so version 1 must go on being read. Each hand can also
  be deleted.
- **Files:** *Export (.json)* saves `pokerlab-hands-<date>-<time>.json` (`"format": "pokerlab-hands", "version": 1`,
  the records as [web/handhistory.js](web/handhistory.js) describes them); choosing that file again imports it, and only
  records of exactly that shape that replay are kept. *Clear my hands* (two clicks) deletes them from the browser.

`node tests/hands_check.js` (also run by `tests/test_hands.py`) writes all 10,000 Pluribus hands out as PokerStars text
and checks that each reads back as the same hand, with the same decisions, references and stats as the record. It does
the same with all 10,000 as Winamax, ACR, PokerNow and Open Hand History write them, typed in step by step, told in the
short form, and sent as links; and it checks hands written by hand for antes, side pots, a 9-handed table, heads-up, run
it twice, cards nobody saw, each format's own oddities and the hands left out. Give it a folder of hand histories
(`.txt`, `.csv`, `.ohh`) to read them all and check that every hand adds up.

## Knowledge: concepts and drills

The fourth tab, *知识 / Knowledge* ([web/wiki.js](web/wiki.js), `#wiki`), has a short page for each of a few core
concepts, each with a drill of random spots (6-max, 100bb deep, bets from ¼ pot to 2× pot):

| Page | What it explains | The drill |
|---|---|---|
| MDF | minimum defence frequency, P ÷ (P + b), and the bettor's side, α = b ÷ (P + b): the folds a pure bluff needs to break even | a bet into a pot: give the MDF, or now and then α |
| Pot odds | the equity a call needs, c ÷ (P′ + c), with P′ the pot with the bet in it | a call: give the equity needed; the pot is given before the bet, with the bet in it, or after a bet and a raise, and the question says which |
| Call or fold | the two together on the river: call when your equity is above b ÷ (P + 2b) | a river bet and your equity (never within 4 points of the line): call or fold |

Answer with one of four choices or type a percentage; a typed answer within ±2 percentage points counts as right. The
choices include common mistakes (α for MDF, forgetting your own call in the pot, counting the bet twice), and picking
one says where it comes from. The worked solution then shows the formula with the spot's numbers. While a question is
open nothing on the page gives the answer away: the explanation (it has worked examples) closes, and the cheat sheet
of MDF, α and the equity a call needs at common sizes shows only after you answer. Answers, streak and best streak are
kept per drill in the browser. `node tests/wiki_check.js` (also run by `tests/test_wiki.py`) checks the formulas, the
cheat sheet, 20,000 spots of each drill and the reading of typed answers.

## Headline findings: Pluribus (6-max)

From [the report](analysis/pluribus/REPORT.md). "Pros" = the human players at the same tables.

1. **The pros were already close on big-picture frequencies.** VPIP/PFR 26.9/18.0 for the bot vs.
   26.8/17.8; c-bet 54% vs. 52%. The edge lies in the details below.
2. **Raise or fold preflop, except from the SB**, where Pluribus limps 29% (sometimes with QQ+/AK). Opens
   are small (2–2.5bb) with mixed sizes.
3. **A short menu of bet sizes**: half pot dominates the flop. The turn is polarized (¼ pot *and* overbets),
   and 18% of river bets are overbets.
4. **Turn donk bets** 11% of the time (pros 3%), usually ¼ pot.
5. **Pluribus folds less on the river:** it folds 50% to river bets (pros 60%) and 65% to overbets
   (pros 75%), close to the minimum-defence frequency.
6. **River bluff shares sit at the theoretical ratio** bet ÷ (pot + 2 × bet), about 1 in 3 for a pot-sized bet.
7. **10,000 hands is noise:** the raw result is −7 ± 17 bb/100, against +4.8 ± 2.5 with the paper's AIVAT
   variance reduction. You need about 120k hands to know your own win rate to ±5 bb/100.

## Headline findings: DeepStack (heads-up)

From [the report](analysis/deepstack/REPORT.md). It won +49 ± 4 bb/100 (AIVAT), matching the paper.

1. **It plays 92% of buttons**: raise 61%, limp 30% (sometimes with AA and KK), fold only the worst 8%.
2. **It c-bets less than the pros** (54% vs 68%), and also barrels the turn less (43% vs 54%).
3. **Two sizes on the flop and turn**, ½ pot and pot. On the river it adds 2× pot and all-in.
4. **River calls are selected better**: it calls as often as the pros (38%), but its calls held the best
   hand 54% of the time vs. their 38%.
5. **Both bots agree**: they limp about 30% in the blind-vs-blind spot, keep flop donk bets rare,
   check-raise rivers more than the pros, and bluff rivers near the bet ÷ (pot + 2 × bet) ratio.

## Layout

```
pokerlab/            small library, standard library only
  phh.py             PHH hand-history parser + replay engine (state snapshot at every decision)
  acpc.py            ACPC log converter (DeepStack logs)
  datasets.py        where each bot's data lives
  spots.py           which decisions the quiz asks, and their preflop chart
  stats.py           tracker-style stats: VPIP/PFR, RFI, 3-bet, c-bet, donk, check-raise, sizing, river value/bluff
  evaluator.py       7-card hand evaluator
  cards.py           hand classes (AKs/AKo) and the 13x13 grid
  display.py         text rendering of hands
  gto.py             GTO answers: preflop model, solver requests street by street, cache
  gto_passes.py      runs one hand's flop, turn and river passes (standard library only)
  handtype.py        what kind of hand a player holds: group, made hand, draws, outs
  oppmodel.py        model of the human pros, for the challenge mode's simulated seats
  styles.py          the challenge's opponent styles: kinds of player and their targets, from HandHQ hands
  charts.py, report.py  chart and Markdown helpers for the reports
scripts/
  fetch_data.sh      download the data
  pluribus_report.py build analysis/pluribus/ (REPORT.md, stats.json, charts)
  deepstack_report.py build analysis/deepstack/
  replay.py          print hands (by id, random, biggest pots, river overbets, turn donks); --bot deepstack
  quiz.py            interactive "what would the bot do?" trainer; --bot deepstack
  build_web.py       export quiz spots (and their GTO answers) to web/data/ for the web trainer
  preflop_equity.js  the pros model's preflop equity table (data/guard-preflop.json), with the page's own code
  build_styles.py    count the opponent styles' targets from HandHQ hands (data/styles-targets.json)
  calibrate_styles.js  move the pros model to each style by playing it (web/data/styles.json)
  build_solver.sh    build the solver (Rust)
  gto_batch.py       pre-solve hands; --status shows progress
  gto_remote.py      pack jobs, run them on another machine, merge the results; gto_fetch.sh fetches them
solver/              gto-solve: small Rust wrapper around postflop-solver (AGPL-3.0)
index.html, web/     the web trainer: static page, no build step (web/app.js, web/style.css, web/data/);
                     web/engine.js plays the challenge mode's hands and writes its report (web/tourney.js);
                     web/practice.js draws the practice report; My hands is web/hands.js, with
                     web/handhistory.js (reads and replays your hands), web/formats.js (other sites' formats),
                     web/entry.js (typing a hand in) and web/handimage.js (a hand as a picture);
                     Knowledge (concept pages and drills) is web/wiki.js
analysis/            generated reports, charts and stats.json for each bot
docs/                knowledge base
tests/               replay and evaluator checks against the recorded results; web data and GTO checks;
                     engine_check.js (Node) checks web/engine.js against all 10,000 hands; hands_check.js
                     (Node) checks your own hands: every format, typing in, links; wiki_check.js (Node)
                     checks the Knowledge drills
data/raw/            downloaded datasets (git-ignored)
data/gto/            cached GTO solutions (git-ignored)
```

## Visitor statistics

The public site counts visits with [GoatCounter](https://www.goatcounter.com): no cookies, no IP addresses
or other personal data kept, so no consent banner. Besides pageviews (with referrer, country, browser and
screen size) `web/analytics.js` counts a few events, each at most once per visit: answering 1, 10 or 50
spots, opening and starting the challenge, switching language, exporting or importing mistakes, and the
issue and homepage links. It sends nothing from a local copy or a fork's site. To leave your own visits
out, open <https://ziyang-arch.github.io/pokerlab/#toggle-goatcounter> once in each browser.

## Data and credits

- Hands: Brown & Sandholm, "Superhuman AI for multiplayer poker", *Science* 365 (2019), supplementary data,
  as converted to the PHH format by the University of Toronto Computer Poker Student Research Group:
  [uoftcprg/phh-dataset](https://github.com/uoftcprg/phh-dataset) (MIT) and
  [Zenodo 10.5281/zenodo.10796885](https://doi.org/10.5281/zenodo.10796885). The web trainer's
  `web/data/pluribus.json` is derived from it; its licence is in `web/data/LICENSE-phh-dataset.txt`. PHH format:
  [phh.readthedocs.io](https://phh.readthedocs.io/en/stable/).
- DeepStack hands: Moravčík et al., "DeepStack: Expert-level artificial intelligence in heads-up no-limit
  poker", *Science* 356 (2017), supplementary data from the
  [University of Alberta CPRG](http://poker.cs.ualberta.ca/17science.html) (no licence stated; research use).
- Opponent styles of the challenge: HandHQ hand histories (PokerStars, July 2009; hole cards hidden, players
  pseudonymous), as published in the PHH dataset above under CC BY 4.0. The 300 files used are from the
  repository's history (`data/handhq` at commit `a82bb6d5`; the full set is on Zenodo). `data/styles-targets.json`
  and `web/data/styles.json` are counted from them (frequencies and tracker stats only, no hands).
- Player names are as published in each release: pseudonyms for Pluribus, account names for DeepStack.
- Solver: [postflop-solver](https://github.com/b-inary/postflop-solver) by Wataru Inariba (AGPL-3.0-or-later),
  fetched by Cargo when `solver/` is built. The wrapper in `solver/` is AGPL-3.0-or-later as well.

## Licence and disclaimer

This is a personal study project. No real money is involved, and the trainer is not meant for use during
real-money games: almost every poker site bans real-time assistance. The project is not affiliated with the
authors of Pluribus or DeepStack, with their institutions (Meta, Carnegie Mellon University, the University
of Alberta and others), or with the University of Toronto group that converted the hands.

- Code (`pokerlab/`, `scripts/`, `tests/`, `index.html` and `web/` apart from `web/data/`): MIT, see
  [LICENSE](LICENSE).
- Writing and charts (`README.md`, `docs/`, `analysis/`): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/);
  credit "ziyang-arch/pokerlab" with a link.
- `solver/`: AGPL-3.0-or-later, because it links postflop-solver; see [solver/LICENSE](solver/LICENSE).
- The hand records are not covered by these licences. They keep the terms of their sources, listed above.
  `web/data/pluribus.json` and `web/data/pluribus-sim.json` are derived from phh-dataset and carry its MIT
  notice ([web/data/LICENSE-phh-dataset.txt](web/data/LICENSE-phh-dataset.txt)).
