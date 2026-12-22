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

![Where Pluribus and the pros differ](analysis/pluribus/key_stats.png)

## Start here

| If you want to… | Read / run |
|---|---|
| Practise: sit in the bot's seat and compare your choice with its own | the web trainer (`index.html`): whole hands or single spots; or `python3 scripts/quiz.py` |
| See the GTO answer (solver mix and EV of each action) at every decision of a hand | `python3 scripts/replay.py 41b/187 --gto`; the quiz shows it after each answer ([below](#gto-answers)) |
| See what Pluribus does differently (6-max), and what to copy | [docs/learning-from-pluribus.md](docs/learning-from-pluribus.md) |
| See what DeepStack does differently (heads-up) | [docs/learning-from-deepstack.md](docs/learning-from-deepstack.md) |
| Look up any stat (preflop ranges, c-bets, sizes, river bluffs) | [analysis/pluribus/REPORT.md](analysis/pluribus/REPORT.md), [analysis/deepstack/REPORT.md](analysis/deepstack/REPORT.md) |
| Learn the history: Polaris → Libratus → Pluribus, and how they work | [docs/lessons-from-poker-ai.md](docs/lessons-from-poker-ai.md) |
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
  charts.py, report.py  chart and Markdown helpers for the reports
scripts/
  fetch_data.sh      download the data
  pluribus_report.py build analysis/pluribus/ (REPORT.md, stats.json, charts)
  deepstack_report.py build analysis/deepstack/
  replay.py          print hands (by id, random, biggest pots, river overbets, turn donks); --bot deepstack
  quiz.py            interactive "what would the bot do?" trainer; --bot deepstack
  build_web.py       export quiz spots (and their GTO answers) to web/data/ for the web trainer
  build_solver.sh    build the solver (Rust)
  gto_batch.py       pre-solve hands; --status shows progress
  gto_remote.py      pack jobs, run them on another machine, merge the results; gto_fetch.sh fetches them
solver/              gto-solve: small Rust wrapper around postflop-solver (AGPL-3.0)
index.html, web/     the web trainer: static page, no build step (web/app.js, web/style.css, web/data/)
analysis/            generated reports, charts and stats.json for each bot
docs/                knowledge base
tests/               replay and evaluator checks against the recorded results; web data and GTO checks
data/raw/            downloaded datasets (git-ignored)
data/gto/            cached GTO solutions (git-ignored)
```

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
- Player names are as published in each release: pseudonyms for Pluribus, account names for DeepStack.
- Solver: [postflop-solver](https://github.com/b-inary/postflop-solver) by Wataru Inariba (AGPL-3.0-or-later),
  fetched by Cargo when `solver/` is built. The wrapper in `solver/` is AGPL-3.0-or-later as well.
