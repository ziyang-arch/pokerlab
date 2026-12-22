# No-Limit Hold'em learning resources (checked 2026-12-21)

A curated map of free and paid resources for a beginner-to-intermediate NLHE player who plays mostly 6-max cash and some tournaments, and who can write Python. The study order and the 12-week plan are in [study-plan.md](study-plan.md). AI-bot hand datasets and the Pluribus/Libratus material are covered elsewhere in this repo: see [ai-hand-datasets.md](ai-hand-datasets.md), [lessons-from-poker-ai.md](lessons-from-poker-ai.md) and [learning-from-pluribus.md](learning-from-pluribus.md).

**How this was checked.** I fetched every link below on 2026-12-21. Sites that block automated clients (Cloudflare "403") were checked with a browser user agent, through the Wayback Machine, or through another primary source; each such case is noted. Podcast activity comes from the Apple Podcasts directory (latest-episode date). YouTube activity comes from each channel's RSS feed. GitHub activity comes from the GitHub API (date of the last commit on the default branch, not just the last push). Prices are what the vendor showed on the check date; they change often.

**Legend.** Free = no payment needed for the part described. Freemium = useful free tier plus paid tiers. Paid = you must pay (a trial may exist).

**Platform note for a Mac user.** Most desktop solvers and HUDs are Windows-only (PioSOLVER, GTO+, Simple Postflop, Flopzilla, HM3, DriveHUD). On macOS your realistic options are browser tools (GTO Wizard, WASM Postflop, PeakGTO, Deepsolver), cross-platform apps (TexasSolver, HRC, MonkerSolver, PokerTracker 4, Hand2Note, Poker Copilot), Python, or a Windows VM (Parallels).

> **Rule that matters:** almost every real-money site bans real-time assistance (RTA): solvers, charts or trainers used *while* you play. Use all of the tools below for study between sessions only.

---

## Contents

- [Start here: top 10](#start-here-top-10)
- [1. Fundamentals: free explanations](#1-fundamentals-free-explanations)
- [2. Books](#2-books)
- [3. Solvers and study software](#3-solvers-and-study-software)
- [4. Training sites, YouTube, podcasts, forums](#4-training-sites-youtube-podcasts-forums)
- [5. Free preflop range charts](#5-free-preflop-range-charts)
- [6. Open-source libraries for building tools](#6-open-source-libraries-for-building-tools)
- [7. Dead, moved, or stale](#7-dead-moved-or-stale)

---

## Start here: top 10

| # | Resource | Cost | Why start here |
|---|---|---|---|
| 1 | [GTO Wizard Blog](https://blog.gtowizard.com/) | Free | The best free library of modern, solver-based theory articles, from pot odds to ICM; updated weekly. |
| 2 | [PeakGTO](https://peakgto.com/) free tier | Freemium | The whole preflop library and preflop trainer are free, so you can drill charts instead of only reading them. |
| 3 | [Upswing Poker articles](https://upswingpoker.com/pot-odds-step-by-step/) + [Preflop Prodigy](https://upswingpoker.com/preflop/) | Free (charts need an email) | Clear beginner explanations with worked examples; the free charts cover 6-max online cash. |
| 4 | *Play Optimal Poker*, Andrew Brokos | Book | The most readable introduction to game theory for poker; read it before solver work. |
| 5 | *Modern Poker Theory*, Michael Acevedo | Book | The standard GTO-era reference for NLHE; use it as the backbone for preflop and postflop theory. |
| 6 | [WASM Postflop](https://wasm-postflop.pages.dev/) | Free | A real postflop solver that runs in your browser (no install, works on a Mac). Development stopped in 2023, but it still works. |
| 7 | [GTO Wizard](https://gtowizard.com/) free account | Freemium | Preflop solutions plus one free postflop spot and a few trainer hands per day; the paid tiers are the industry standard. |
| 8 | [PokerKit](https://github.com/uoftcprg/pokerkit) | Free (MIT) | Actively maintained Python library: game engine, equity calculator, range parser, and hand-history converters for your own tools. |
| 9 | [Thinking Poker podcast](https://podcasts.apple.com/us/podcast/thinking-poker/id564288259) | Free | Long-running strategy podcast by the author of *Play Optimal Poker*; still publishing (latest episode 2026-12-14). |
| 10 | [HRC free tools](https://www.holdemresources.net/free-tools) + *Endgame Poker Strategy* | Free tools + book | For the tournament side: free ICM/Nash calculators plus the best book on ICM. |

---

## 1. Fundamentals: free explanations

The ordered curriculum, with a competency check and an exercise for each concept, is in [study-plan.md](study-plan.md#part-a-fundamentals-in-order). This table is the link list.

| # | Concept | Best free explanations |
|---|---|---|
| 1 | Hand rankings | [Wikipedia: List of poker hands](https://en.wikipedia.org/wiki/List_of_poker_hands) · [PokerNews: Poker hand rankings](https://www.pokernews.com/poker-hands/) |
| 2 | Position | [Upswing: Poker positions explained](https://upswingpoker.com/poker-positions-101-explaining-what-you-must-know/) · [GTO Wizard: Equity realization](https://blog.gtowizard.com/equity-realization/) (why position is worth equity) |
| 3 | Pot odds, equity, EV | [GTO Wizard: What are pot odds?](https://blog.gtowizard.com/what-are-pot-odds-in-poker/) · [GTO Wizard: What is equity?](https://blog.gtowizard.com/what-is-equity-in-poker/) · [Upswing: Pot odds step by step](https://upswingpoker.com/pot-odds-step-by-step/) · [GTO Wizard: Expected value](https://blog.gtowizard.com/what-is-expected-value-in-poker/) · [Upswing: Implied odds](https://upswingpoker.com/implied-odds-poker-strategy/) |
| 4 | Ranges and combinatorics | [Upswing: Poker ranges and how to think about them](https://upswingpoker.com/poker-ranges-strategy/) · [GTO Wizard: Beginner's guide to combinatorics](https://blog.gtowizard.com/a-beginners-guide-to-poker-combinatorics/) |
| 5 | Preflop charts | [Upswing: Starting hands guide](https://upswingpoker.com/texas-holdem-starting-hands-guide/) · [GTO Wizard: Preflop raise sizing](https://blog.gtowizard.com/preflop-raise-sizing-examining-2-key-factors/) · free charts in [section 5](#5-free-preflop-range-charts) |
| 6 | C-betting (range and nut advantage, board texture, sizing) | [Upswing: C-betting in position vs out of position](https://upswingpoker.com/continuation-bet-c-bet-strategy-position/) · [GTO Wizard: The mechanics of c-bet sizing](https://blog.gtowizard.com/the-mechanics-of-c-bet-sizing/) · [GTO Wizard: IP c-betting heuristics (cash)](https://blog.gtowizard.com/flop-heuristics-ip-c-betting-in-cash-games/) |
| 6b | Supporting ideas: SPR, polarized vs linear ranges | [GTO Wizard: Stack-to-pot ratio](https://blog.gtowizard.com/stack-to-pot-ratio/) · [Upswing: Polarized vs linear ranges](https://upswingpoker.com/polarized-vs-linear-ranges/) |
| 7 | MDF and bluff-to-value ratios | [GTO Wizard: MDF & Alpha](https://blog.gtowizard.com/mdf-alpha/) · [Upswing: Bluff-to-value ratios](https://upswingpoker.com/what-is-bluff-to-value-ratio/) · [Upswing: MDF vs pot odds](https://upswingpoker.com/minimum-defense-frequency-vs-pot-odds/) |
| 8 | Blockers (card removal) | [GTO Wizard: Understanding blockers](https://blog.gtowizard.com/understanding-blockers-in-poker/) · [Upswing: Blockers in 3 common spots](https://upswingpoker.com/blockers-poker-card-removal-situations/) |
| 9 | ICM (tournaments) | [GTO Wizard: ICM basics](https://blog.gtowizard.com/icm-basics/) · [Upswing: Introduction to ICM](https://upswingpoker.com/introduction-icm-poker/) · [Wikipedia: Independent Chip Model](https://en.wikipedia.org/wiki/Independent_Chip_Model) |

**General primers (free):**

- [GTO Wizard: The 10 most important concepts for new players](https://blog.gtowizard.com/the-10-most-important-concepts-for-new-poker-players/): a one-page overview to read on day one.
- [GTO Wizard: How to solve toy games](https://blog.gtowizard.com/how-to-solve-toy-games/): the bridge from "what is GTO" to solving small games by hand, a good fit for a technical learner.
- [GTO Wizard glossary](https://gtowizard.com/en/glossary/): short definitions of solver vocabulary (MDF, alpha, EQR, and so on).
- [MIT OpenCourseWare 15.S50: Poker Theory and Analytics](https://ocw.mit.edu/courses/15-s50-poker-theory-and-analytics-january-iap-2015/): free course materials from 2015. The decision-theory and math parts still hold up; the strategy parts predate modern solvers.

---

## 2. Books

Titles, authors and years were checked against Open Library, the publisher (D&B Poker, Huntington Press) or retailer listings. "Year" is first publication of the edition named.

### Start here (beginner)

| Title | Author(s) | Year | Who it's for |
|---|---|---|---|
| *Mastering Small Stakes No-Limit Hold'em* | Jonathan Little | 2017 (D&B) | Beginners at low-stakes cash and tournaments who want a practical, exploit-first plan. |
| *Play Optimal Poker: Practical Game Theory for Every Poker Player* | Andrew Brokos | 2019 | Anyone who wants to understand *why* GTO works before touching a solver; very readable. |
| *Play Optimal Poker 2: Range Construction* | Andrew Brokos | 2020 | Readers of volume 1 who are ready to build betting and calling ranges. |
| *GTO Poker Simplified* | Dara O'Kearney & Barry Carter | 2022 | Players who want solver lessons turned into simple rules of thumb. |
| *Essential Poker Math* (expanded edition) | Alton Hardin | 2016 | Beginners who need pot odds, outs and EV drilled with exercises. |

### Modern GTO-era theory (intermediate)

| Title | Author(s) | Year | Who it's for |
|---|---|---|---|
| *Modern Poker Theory: Building an Unbeatable Strategy Based on GTO Principles* | Michael Acevedo | 2019 (D&B) | The main reference for solver-based NLHE: preflop, c-betting, turn and river. Dense; study it, don't skim it. |
| *Modern Poker Theory: The Tournament Workbook* | Michael Acevedo | D&B | MTT players who want practice problems on top of *Modern Poker Theory*. |
| *Applications of No-Limit Hold 'em: A Guide to Understanding Theoretically Sound Poker* | Matthew Janda | 2013 (Two Plus Two) | Players who want the first-principles theory (MDF, bluff ratios, range construction). Predates modern solvers, so some specific frequencies are dated. |
| *No-Limit Hold 'em for Advanced Players* | Matthew Janda | 2017 (Two Plus Two) | The sequel, built on early solver work; for players who finished *Applications*. |
| *Beyond GTO: Poker Exploits Simplified* | Dara O'Kearney & Barry Carter | 2024 | The follow-up to *GTO Poker Simplified*: how and when to deviate against real opponents. |
| *The Grinder's Manual: A Complete Course in Online No Limit Holdem 6-Max Cash Games* | Peter Clarke | 2016 | Online 6-max cash grinders; structured like a course with exercises. |
| *Expert Heads Up No Limit Hold'em* (Vols 1–2) | Will Tipton | Vol 2: 2014 (D&B) | Math-minded readers who want rigorous game theory worked through heads-up spots. |

### Classics and math

| Title | Author(s) | Year | Who it's for |
|---|---|---|---|
| *The Theory of Poker* | David Sklansky | 1987 final form; Two Plus Two edition 1999 | Everyone, once: the Fundamental Theorem of Poker, implied odds, semi-bluffing. The examples use limit and stud games. |
| *The Theory of Poker Applied to No-Limit* | David Sklansky | 2019 (Two Plus Two) | Readers who want Sklansky's framework restated for no-limit. |
| *No Limit Hold'em: Theory and Practice* | David Sklansky & Ed Miller | 2006 (Two Plus Two) | Historical context for NLHE thinking; good on SPR-style commitment ideas, but pre-solver. |
| *Harrington on Hold 'em* (Vols 1–3) | Dan Harrington & Bill Robertie | 2004 (Two Plus Two) | Tournament history: the "M" stack-size framework. Strategy is dated; read for concepts only. |
| *The Mathematics of Poker* | Bill Chen & Jerrod Ankenman | 2006 (ConJelCo) | Technical readers: toy games, optimal bluffing frequencies, and proofs. The best fit for a Python-literate learner. |
| *Poker Math That Matters* | Owen Gaines | 2010 | Players who want EV and fold-equity math with worked problems. |
| *Professional No-Limit Hold 'em* | Matt Flynn, Sunny Mehta & Ed Miller | 2007 (Two Plus Two) | Origin of the SPR planning framework; dated otherwise. |

### Cash-game practical and exploitative play

| Title | Author(s) | Year | Who it's for |
|---|---|---|---|
| *The Course: Serious Hold 'em Strategy for Smart Players* | Ed Miller | 2015 | Live low-stakes cash players moving from break-even to winning. |
| *Poker's 1%* | Ed Miller | 2014 | Players who want one big idea (frequencies and balance) explained without solvers. |
| *Exploitative Play in Live Poker* | Alexander Fitzgerald | 2018 (D&B) | Live players who want to punish common mistakes at small stakes. |
| *Mastering Small Stakes Cash Games* | Evan Jarvis | D&B | Small-stakes cash players who want a structured approach to beating weaker fields. |

### Tournaments

| Title | Author(s) | Year | Who it's for |
|---|---|---|---|
| *Endgame Poker Strategy: The ICM Book* | Dara O'Kearney & Barry Carter | 2021 | The best single book on ICM, bubbles and final tables. |
| *Secrets of Professional Tournament Poker* (revised one-volume edition) | Jonathan Little | 2021 (D&B); originally 2011–2012 | MTT players who want stage-by-stage tournament strategy. |
| *Kill Everyone* (2nd edition) | Lee Nelson, Tysen Streib & Steven Heston | 2009 (Huntington Press) | Late-stage tournament and SNG aggression, push/fold and ICM basics; pre-solver but still useful. |

### Mental game

| Title | Author(s) | Year | Who it's for |
|---|---|---|---|
| *The Mental Game of Poker* | Jared Tendler & Barry Carter | 2011 | Anyone who tilts. It gives a concrete method for tilt, fear and motivation. |
| *Elements of Poker* | Tommy Angelo | 2007 | A short, philosophical book on discipline and the "unseen" parts of winning. |

---

## 3. Solvers and study software

### 3a. Browser-based study platforms (solution libraries plus trainers)

| Tool | Cost | What it's for | Platform | Status (2026-12-21) |
|---|---|---|---|---|
| [GTO Wizard](https://gtowizard.com/) | Freemium. Free: preflop solutions (daily cap), 1 postflop spot/day, ~10 trainer hands/day, 5 analyzed hands/month ([help page](https://help.gtowizard.com/subscription/)). Paid (per [PokerNews, Mar 2026](https://www.pokernews.com/news/2026/03/gto-wizard-subscription-plans-new-features-pricing-50908.htm)): Starter $49/mo, Premium $99, Elite $169, Ultra $279 (about 20% less billed yearly). | Browse pre-solved spots, drill in the trainer, upload hand histories for leak reports, run custom solves with its AI solver; includes coaching videos from Starter up. Also PLO. | Web, iOS; Windows multi-tabling helper | Very active (blog and patch notes weekly; "Mega Release" 2026-12-21). The live pricing page redirects into the app, so the prices are from PokerNews, not the vendor. |
| [PeakGTO](https://peakgto.com/) (PokerCoaching.com) | Freemium. Free: full preflop library, preflop trainer, 5 postflop hands/day. Paid ~$79/mo (the page shows inconsistent figures). | Solver-based library and trainer with an EV-loss leak finder; cash, MTT, ICM. | Web | Active |
| [Deepsolver](https://deepsolver.com/) | Paid; 2-day free trial | Cloud solver: custom heads-up postflop solves, node locking, aggregate reports. | Web (no mobile) | Active (© 2026) |
| [DTO Poker](https://www.dtopoker.com/) | Freemium (pricing not shown on homepage) | Simplified-GTO trainer with separate cash and MTT apps. | Web | Active |
| [PokerSnowie](https://www.pokersnowie.com/) | Paid subscription | Neural-network "AI coach" that plays against you and grades decisions; not a true solver, so treat its advice as approximate. | Desktop download + iOS app | Active (new iPhone app) |

### 3b. Desktop solvers (commercial)

| Tool | Cost | What it's for | Platform | Status |
|---|---|---|---|---|
| [PioSOLVER 3](https://piosolver.com/products) | Paid, one-time: Pro €450 (flop/turn/river, scripting), Edge €800 (adds heads-up preflop solver). Lifetime license with 1 year of updates. | The long-time industry-standard postflop solver; deep custom work, node locking, scripting. | Windows; Mac via Parallels/Boot Camp ([Pio docs](https://piosolver.com/docs/technical_details)) | Active: v3.12 released 2026-10 |
| [GTO+](https://www.gtoplus.com/) | Paid, one-time: $75 (second PC $40) | Cheap, fast heads-up postflop solver; the best value for owning a desktop solver. | Windows 7+ | Active: v1.9.5 beta 2026-12-18 |
| [Simple Postflop](https://simplepoker.com/en/Solutions/Simple_Postflop) | Paid; free trial download | Heads-up preflop+postflop solver; sister product [Simple GTO Trainer](https://simplepoker.com/en/Solutions/Simple_GTO_Trainer) is PRO $99/3 mo or $149/6 mo. | Windows (Mac via VM per vendor) | Site maintained (© 2026) |
| [MonkerSolver](https://www.monkerware.com/solver.html) | Paid €499; free version limited to turn/river | Multiway and preflop solving for Hold'em and Omaha using abstractions. | Windows 64-bit, macOS | Still sold, but the product page was last modified July 2021. Treat as legacy. GTO Wizard added multiway preflop solving in Feb 2026 and HRC also covers preflop. |
| [Flopzilla](https://www.flopzilla.com/purchase/) | Paid, one-time $25 (includes FlopzillaPro) | Not a solver: shows how a range hits a board (sets, draws, top pair). Great for learning board texture. Same developer as GTO+. | Windows 7+ | Active |

### 3c. Tournament and ICM tools

| Tool | Cost | What it's for | Platform | Status |
|---|---|---|---|---|
| [HoldemResources Calculator (HRC)](https://www.holdemresources.net/) | Paid subscription, free trial; [free tools](https://www.holdemresources.net/free-tools) (HU push/fold tables, Nash ICM calculator, ICM calculator, MTT calculator) | Preflop and postflop solving with ICM; the reference engine behind several study sites. | Windows, macOS, Linux | Active (news posts Dec 2026) |
| [ICMIZER](https://www.icmizer.com/) | Paid subscription; 7-day free trial | Preflop ICM/FGS/bounty solver, MTT trainer, hand replayer for MTT, SNG, Spins, PKO. | ICMIZER 4: Windows, macOS; ICMIZER 3: browser | Active |
| [SnapShove](https://www.snapshove.com/) | Freemium: free 1 calculation/day + unlimited training; Core $3.99/mo; Unlimited $9.99/mo | Push/fold and reshove charts for short stacks (chip-EV Nash). | iOS, Android, web ICM calculator | Active (2026) |
| [Simple Nash](https://simplepoker.com/) | Free | SNG push/fold and raise/fold analysis. | Windows | Site maintained |

### 3d. Free and open-source solvers

| Tool | Cost | What it's for | Platform | Status |
|---|---|---|---|---|
| [WASM Postflop](https://wasm-postflop.pages.dev/) ([source](https://github.com/b-inary/wasm-postflop)) | Free, AGPL-3.0 | Heads-up postflop solver in the browser. Accurate and surprisingly fast. | Any modern browser | **Development suspended Oct 2023** ([announcement](https://github.com/b-inary/postflop-solver/issues/46)); the site still works. |
| [Desktop Postflop](https://github.com/b-inary/desktop-postflop) | Free, AGPL-3.0 | Desktop build of the same engine (faster, more memory). | Windows, macOS, Linux | Suspended Oct 2023 (last commit 2023-10-01) |
| [TexasSolver](https://github.com/bupticybee/TexasSolver) | Free, AGPL-3.0 | Open-source solver with GUI and console versions; can dump strategies to JSON (useful from Python). Also short deck. | Windows, macOS, Linux | Maintained lightly: last commit 2026-11-06, but the last binary release is v0.2.0 (Nov 2021). |
| [TexasSolver GPU](https://github.com/bupticybee/TexasSolverGPU) | Closed-source binary under an EULA; pricing not stated in README | GPU-accelerated successor by the same author. | Windows + NVIDIA GPU | Active (v0.4.0, 2026-11-24). The info page linked from the TexasSolver README returned 404. |
| [OpenSpiel](https://github.com/google-deepmind/open_spiel) | Free, Apache-2.0 | Research framework with CFR-family algorithms and Kuhn/Leduc/limit poker; ideal for solving toy games yourself. | Python/C++ (pip) | Active (last commit 2026-11-13) |

### 3e. Equity and range calculators

| Tool | Cost | What it's for | Platform | Status |
|---|---|---|---|---|
| [Equilab](https://www.pokerstrategy.com/poker-software-tools/equilab-holdem/) | Free | Classic hand-vs-range equity calculator with range editor and equity trainer. An **Equilab Online** browser version is on the same page. | Windows (classic), browser (Online) | Available (download files dated 2026) |
| [Flopzilla](https://www.flopzilla.com/) | $25 | See 3b. | Windows | Active |
| [PokerStove](https://github.com/andrewprock/pokerstove) | Free, BSD-3 | The original open-source equity enumerator (command-line). | Build from source | Last commit 2024-12-14 |
| PokerKit / eval7 (Python) | Free | Write your own equity calculator in a few lines; see [section 6](#6-open-source-libraries-for-building-tools). | Python | Active |
| ProPokerTools Odds Oracle | Was free | Powerful range-query equity tool (PQL). | — | **Down**: see [section 7](#7-dead-moved-or-stale). |

### 3f. Hand trackers and HUDs (for reviewing your own hands)

You need one of these to build a database of your online hands for review. Check your site's rules on HUDs; some sites ban them.

| Tool | Cost | Platform | Note |
|---|---|---|---|
| [PokerTracker 4](https://www.pokertracker.com/) | Paid, 14-day trial | Windows, macOS | Long-standing tracker with a native Mac version. |
| [Hand2Note](https://hand2note.com/) | Paid (see site) | Windows, macOS (Apple Silicon and Intel) | Powerful HUD and database. |
| [Poker Copilot](https://pokercopilot.com/) | One-time $39 / $69 / $99 by stake level; 14-day trial | macOS, Windows | Simple Mac-friendly tracker; latest update 2026-12-15. |
| [Hold'em Manager 3](https://www.holdemmanager.com/) | One-time $65–$160 (lifetime license, 1 year of updates) | Windows | Mainstream Windows tracker. |
| [DriveHUD](https://drivehud.com/) | Paid, 14-day trial | Windows 10+ (Mac via Parallels per vendor) | Tracker with built-in review tools. |

---

## 4. Training sites, YouTube, podcasts, forums

### 4a. Training sites

| Site | Free part | Paid part | Focus | Status |
|---|---|---|---|---|
| [GTO Wizard](https://gtowizard.com/) | [Blog](https://blog.gtowizard.com/), [YouTube](https://www.youtube.com/@GTOWizard), free tier | Coaching library included from Starter ($49/mo) | Solver-based, all formats | Very active |
| [Upswing Poker](https://upswingpoker.com/) | Articles, [Preflop Prodigy charts](https://upswingpoker.com/preflop/), podcast | Upswing Lab $99/mo; signature courses $999 each | Cash (online and live) + MTT; beginner-friendly | Active |
| [Run It Once Training](https://www.runitonce.com/) | Basic account: forums and sample videos | Essential $24.99/mo; Elite $199.99/mo or $1,400/yr ([plans](https://www.runitonce.com/register/plans-and-pricing/)) | Huge video library from strong pros; cash, MTT, PLO | Active (YouTube upload 2026-12-19). Note: the Run It Once *poker room* is gone; the training site is separate. |
| [PokerCoaching.com](https://pokercoaching.com/) (Jonathan Little) | Free tier (sample lessons, limited PeakGTO drills), free charts | Coaching + PeakGTO bundle (prices on their pricing page) | Beginner to intermediate, MTT-leaning, live cash | Active |
| [Red Chip Poker](https://redchippoker.com/) | Podcast, articles, Discord, [GTO Ranges app](https://redchippoker.com/gto-ranges-app) free tier | CORE $5/week; PRO $50/mo | Live low-stakes cash, beginner-friendly | Active (latest podcast 2026-09-29) |
| [Crush Live Poker](https://crushlivepoker.com/) (Bart Hanson) | Free podcast; 10 free preflop drills | Membership (prices not shown on homepage) | Live cash only | Active |
| [Raise Your Edge](https://raiseyouredge.com/) | Free 5-day tournament starter course, free cash starter, Discord (~40k members claimed) | Courses and RYE 2.0 membership (e.g., "Champion" monthly shown at $98/mo intro price); 10-day refund | MTT (plus some cash) | Up. It returned HTTP 502 on my first check and 200 a few hours later on 2026-12-21; the page footer still says © 2024. [YouTube](https://www.youtube.com/@RaiseYourEdge) posted 2026-12-21. |
| [MIT OCW: Poker Theory and Analytics](https://ocw.mit.edu/courses/15-s50-poker-theory-and-analytics-january-iap-2015/) | Everything | — | Math and decision theory | Archived course (2015) |

### 4b. YouTube channels (latest upload from each channel's RSS feed)

| Channel | Free | Latest upload | Why watch |
|---|---|---|---|
| [GTO Wizard](https://www.youtube.com/@GTOWizard) | Yes | 2026-12-17 | Solver-backed concept videos and hand breakdowns. |
| [Upswing Poker](https://www.youtube.com/@UpswingPoker) | Yes | 2026-12-21 | Beginner-friendly strategy explainers. |
| [Jonathan Little – Poker Coaching](https://www.youtube.com/@pokercoaching) | Yes | 2026-12-17 | Hand reviews and quizzes for small-stakes live and MTT players. |
| [Run It Once](https://www.youtube.com/@RunItOnce) | Yes | 2026-12-19 | Samples of elite-level training content. |
| [Red Chip Poker](https://www.youtube.com/@RedChipPoker) | Yes | 2026-09-29 | Live low-stakes cash strategy (posting less often lately). |
| [Raise Your Edge](https://www.youtube.com/@RaiseYourEdge) | Yes | 2026-12-21 | MTT strategy. |
| [Crush Live Poker](https://www.youtube.com/@CrushLivePoker) | Yes | 2026-12-21 | Live cash hand analysis. |
| [Hungry Horse Poker](https://www.youtube.com/@HungryHorsePoker) | Yes | 2026-12-20 | Live cash thought process, small stakes. |
| [Smart Poker Study](https://www.youtube.com/@SmartPokerStudy) | Yes | 2026-12-20 | How to study (process, review habits). |
| [Doug Polk Poker](https://www.youtube.com/@DougPolkPoker) | Yes | 2026-12-18 | Mostly news and entertainment now; some strategy. |
| [Brad Owen](https://www.youtube.com/@BradOwenPoker) · [Rampage](https://www.youtube.com/@RampagePoker) | Yes | 2026-12-17 · 2026-12-15 | Live-cash vlogs. Entertainment and table-feel, not instruction. |

### 4c. Podcasts (latest episode from the Apple Podcasts directory)

| Podcast | Free | Latest episode | Why listen |
|---|---|---|---|
| [Thinking Poker](https://podcasts.apple.com/us/podcast/thinking-poker/id564288259) (Andrew Brokos, Carlos Welch) | Yes | 2026-12-14 | Thoughtful theory and listener hand discussions. |
| [The Chip Race](https://podcasts.apple.com/us/podcast/the-chip-race/id977832304) (Dara O'Kearney, David Lappin) | Yes | 2026-12-15 | MTT strategy and ICM from the *Endgame Poker Strategy* co-author. |
| [Smart Poker Study Podcast](https://podcasts.apple.com/us/podcast/smart-poker-study-podcast/id1071620152) (Sky Matsuhashi) | Yes | 2026-12-09 | Study habits and small-stakes strategy. |
| [Free Crush Live Poker Podcast](https://podcasts.apple.com/us/podcast/free-crush-live-poker-podcast/id1578613315) (Bart Hanson) | Yes | 2026-12-04 | Live cash hand analysis. |
| [The Official Red Chip Poker Podcast](https://podcasts.apple.com/us/podcast/the-official-red-chip-poker-podcast/id1047430562) | Yes | 2026-09-29 | Live low-stakes cash. |
| [Upswing Poker Level-Up](https://podcasts.apple.com/us/podcast/upswing-poker-level-up/id1661000785) | Yes | 2026-07-31 (video feed 2026-09-10) | Short, focused strategy episodes. |
| [The Poker Coaching Podcast with Jonathan Little](https://podcasts.apple.com/us/podcast/the-poker-coaching-podcast-with-jonathan-little/id917516163) | Yes | 2026-07-24 | Huge back catalogue (870+ episodes); new episodes have slowed. |
| [Only Friends](https://podcasts.apple.com/us/podcast/only-friends/id1474311098) (Matt Berkey) | Yes | 2026-12-17 | High-stakes pro conversations; intermediate+, less structured. |

### 4d. Forums and communities

| Community | Free | Status | Why |
|---|---|---|---|
| [Two Plus Two forums](https://forumserver.twoplustwo.com/) | Yes | Blocks automated clients (403). A Wayback snapshot of twoplustwo.com from 2026-12-18 shows the forums live. | The historic strategy forum; the subforums by stake and format are still the best place for long-form hand discussion. |
| [r/poker](https://www.reddit.com/r/poker/) | Yes | Active (new-post feed updated 2026-12-21) | Large and general; quality varies. |
| [r/poker_theory](https://www.reddit.com/r/poker_theory/) | Yes | Active (new-post feed updated 2026-12-21) | Smaller, theory-focused discussion; better signal-to-noise than r/poker. |
| [CardsChat forum](https://www.cardschat.com/forum/) | Yes | Behind a Cloudflare check (homepage loads) | Beginner-friendly hand-history forum. |
| Run It Once forums | Free with a Basic account | Active | Higher-level discussion, coach participation. |
| Red Chip Poker Discord / Raise Your Edge Discord | Yes | Linked from each site | Study groups. |

---

## 5. Free preflop range charts

Charts are a starting default, not a strategy. Most are built for 100bb online cash with a 2–2.5bb open; live games with big opens and limpers need adjustments.

| Source | What you get | Format | Gate | Notes |
|---|---|---|---|---|
| [PeakGTO free tier](https://peakgto.com/) | Full preflop library + preflop trainer (cash, MTT) | Web app | Free account | The most complete free solver-based preflop set I found. |
| [GTO Wizard free tier](https://gtowizard.com/) | Preflop solutions for cash and MTT (daily cap on how many you can open) | Web app | Free account | Solver output; caps have changed over time. |
| [Upswing Preflop Prodigy](https://upswingpoker.com/preflop/) | Solver-backed charts: 6-max online cash, 9-handed live cash, MTT at three stack depths | Web app (mobile-first) | Email, name, phone | Free "for now", per the page. |
| [Red Chip GTO Ranges app](https://redchippoker.com/gto-ranges-app) | GTO open-raising ranges on the free tier | iOS, Android | App download | Full library is $12/mo or $99/yr. |
| [PokerCoaching.com charts](https://pokercoaching.com/charts) | Three live cash guides: $1/$2, $1/$3, $2/$5 | Download | Name + email | Built for live games. |
| [PokerNews shove charts](https://www.pokernews.com/poker-range-charts) | 10 push/fold charts (6-max and 9-max; 6–18bb) | Web + PDF | None | For short stacks in tournaments; updated 2026-08-25. |
| [HRC free tools](https://www.holdemresources.net/free-tools) | Heads-up push/fold tables; Nash ICM calculator | Web | None | Primary-source Nash/ICM math. |
| [SnapShove](https://www.snapshove.com/) | 1 free push/fold calculation per day + unlimited training | iOS, Android | App | Paid tiers from $3.99/mo. |

---

## 6. Open-source libraries for building tools

"Last commit" is the newest commit on the default branch, from the GitHub API on 2026-12-21. PyPI data is from the PyPI JSON API.

### Recommended stack

1. **Hand evaluation:** `phevaluator` (fast, maintained) or PokerKit's built-in evaluator.
2. **Equity and ranges:** PokerKit `calculate_equities` + `parse_range`, or `eval7`.
3. **Game engine / simulation:** PokerKit.
4. **Hand-history parsing:** PokerKit's `HandHistory.from_pokerstars()` and related converters, or the PHH format.
5. **Solving small games / CFR:** OpenSpiel. For full NLHE spots, drive TexasSolver's console build from Python.

Tested on 2026-12-21 with Python 3.13 on macOS (`pip install pokerkit phevaluator`):

```python
from concurrent.futures import ProcessPoolExecutor

from phevaluator import evaluate_cards
from pokerkit import Card, Deck, StandardHighHand, calculate_equities, parse_range

if __name__ == "__main__":
    with ProcessPoolExecutor() as ex:
        eq = calculate_equities(
            (parse_range("AKs"), parse_range("QQ,JJ")),  # hero range, villain range
            tuple(Card.parse("Td7s2c")),                  # flop
            2, 5, Deck.STANDARD, (StandardHighHand,),
            sample_count=20000, executor=ex,
        )
    print(eq)                       # about [0.27, 0.73]
    print(evaluate_cards("As", "Ks", "Qs", "Js", "Ts", "2c", "3d"))  # 1 = royal flush
```

### Python libraries

| Library | What it does | License | Latest release | Last commit | Status |
|---|---|---|---|---|---|
| [PokerKit](https://github.com/uoftcprg/pokerkit) (`pokerkit`) | Game engine for many variants, hand evaluation, Monte Carlo equity, range parsing, statistics (VPIP/PFR), PHH read/write, and converters from PokerStars, PartyPoker, iPoker, OnGame, Full Tilt, Absolute and ACPC logs. [Docs](https://pokerkit.readthedocs.io/). Needs Python ≥ 3.11. | MIT | 0.7.9 (2026-12-21) | 2026-12-21 | **Active** (University of Toronto research group) |
| [phevaluator](https://github.com/HenryRLee/PokerHandEvaluator) (`phevaluator`) | Very fast perfect-hash 5–7 card evaluator; also Omaha. C/C++ core with Python bindings and wheels. | Apache-2.0 | 0.6.0 (2026-07-11) | 2026-12-18 | **Maintained** |
| [eval7](https://github.com/julianandrews/pyeval7) (`eval7`) | Fast evaluator plus hand-vs-range Monte Carlo equity and range strings. | MIT | 0.1.11 (2026-07-29) | 2026-07-29 | Maintained. Note: no macOS wheel for Python 3.13+; use Python ≤ 3.12 on a Mac or install Cython to build it. |
| [treys](https://github.com/ihendley/treys) (`treys`) | Simple pure-Python evaluator (the Python 3 fork of deuces); easy to read and learn from. | MIT | 0.1.8 (2022-06-21) | 2023-03-09 | Stale but works |
| [texasholdem](https://github.com/SirRender00/texasholdem) (`texasholdem`) | Pure-Python NLHE engine with history format, simple agents and a text GUI. | MIT | 0.11.0 (2024-09-21) | 2024-09-21 | Slow / maintenance only |
| [OpenSpiel](https://github.com/google-deepmind/open_spiel) (`open_spiel`) | CFR, MCCFR, Deep CFR and more on Kuhn, Leduc and universal (ACPC-style) poker. | Apache-2.0 | 2.0.2 (2026-08-12) | 2026-11-13 | **Active** |
| [RLCard](https://github.com/datamllab/rlcard) (`rlcard`) | Reinforcement-learning environments for Leduc, limit and no-limit hold'em. | MIT | 1.2.0 (2023-04-19) | 2024-06-26 | Slow |
| [neuron_poker](https://github.com/dickreuter/neuron_poker) | Gym-style NLHE environment with Monte Carlo equity. | MIT | — | 2025-08-04 | Low activity |
| [holdem_calc](https://github.com/ktseng/holdem_calc) | Small exact/Monte Carlo equity calculator. | MIT | 1.0.0 on PyPI (2019, from a fork) | 2018-02-15 | Unmaintained; fine as reading material |
| [PyPokerEngine](https://github.com/ishikota/PyPokerEngine) | Bot-vs-bot game engine. | MIT | 1.0.1 (2017) | 2017-04-02 | Unmaintained |
| [poker (pokerregion)](https://github.com/pokerregion/poker) | Range parsing and old hand-history parsers (PokerStars, Full Tilt, PKR). | MIT | 0.30.0 (2019) | 2024-02-21 | **Archived** (read-only) |
| [deuces](https://github.com/worldveil/deuces) | The original pure-Python evaluator (Python 2 era). | none stated | 0.2.1 (2023) | 2023-11-29 | Legacy; use treys or phevaluator |

### Other languages and formats

| Project | What it does | License | Last commit | Status |
|---|---|---|---|---|
| [SKPokerEval](https://github.com/kennethshackleton/SKPokerEval) | Fast, small 7-card evaluator (C++). | See repo | 2026-09-26 | Active |
| [OMPEval](https://github.com/zekyll/OMPEval) | Fast evaluator and range-vs-range equity calculator (C++). | ISC | 2016-08-21 | Unmaintained but still a reference for speed |
| [PokerStove](https://github.com/andrewprock/pokerstove) | Exhaustive equity enumeration (C++). | BSD-3-Clause | 2024-12-14 | Low activity |
| [robopoker](https://github.com/krukah/robopoker) | Rust library with abstractions, MCCFR solver and data structures. | MIT | 2026-12-21 | Active, research-grade |
| [TexasSolver](https://github.com/bupticybee/TexasSolver) | C++ solver with console mode and JSON output; scriptable from Python. | AGPL-3.0 | 2026-11-06 | Lightly maintained |
| [postflop-solver](https://github.com/b-inary/postflop-solver) | Rust solver library behind WASM Postflop. | AGPL-3.0 | 2023-10-01 | Suspended |
| [PHH standard](https://github.com/uoftcprg/phh-std) | Poker Hand History (PHH) text format used by PokerKit and the PHH dataset. | MIT | 2026-11-28 | Active |
| [Open Hand History (OHH)](https://hh-specs.handhistory.org/) | JSON hand-history specification used by some tools. | — | — | Spec site online |

> **Caution about new GitHub "free trainer" repos.** A search for "poker range" surfaced a brand-new repository (created 2026-11-29) with 250 stars in three weeks, a README stuffed with keywords in six languages, a placeholder Discord link, and one prebuilt `.zip` offered as the download for Windows, macOS and Linux alike. That pattern matches known malware-distribution campaigns on GitHub, so I left it out. Prefer projects with source you can build, a real commit history, and PyPI or crates.io releases.

---

## 7. Dead, moved, or stale

| Resource | What I found on 2026-12-21 | What to use instead |
|---|---|---|
| **ProPokerTools** (propokertools.com, Odds Oracle, online simulator) | Server refuses connections. The last Wayback snapshot (2026-09-06) shows a "Migration in Progress" notice: online simulations are offline "not sure when, if ever" they return, licenses can't be bought, and a free Odds Oracle license is valid through January 2027. | Equilab / Equilab Online, PokerKit, Flopzilla |
| **WASM Postflop / Desktop Postflop / postflop-solver** | Development suspended in Oct 2023 when the author went commercial; the site still works. | Still fine to use; TexasSolver as the maintained open-source alternative |
| **TexasSolver GPU info page** | The page linked from the TexasSolver README (bupticybee.github.io/texassolver_gpu_page) returns 404. The GitHub release repo is active. | [TexasSolverGPU on GitHub](https://github.com/bupticybee/TexasSolverGPU) |
| **TexasSolver binary releases** | Code is maintained (2026 commits), but the last packaged release is v0.2.0 from Nov 2021. | Build from source for recent fixes |
| **MonkerSolver** | Still for sale, but the product page hasn't changed since July 2021. | GTO Wizard (multiway preflop since Feb 2026), HRC |
| **Chip Leader Coaching** (chipleadercoaching.com) | TLS certificate mismatch (the server presents a web host's default certificate); the site can't be loaded. Last good Wayback snapshot: July 2024. | Status unclear. For MTT training use Raise Your Edge, GTO Wizard MTT content or PokerCoaching.com |
| **Solve For Why Academy** (sfwacademy.com) | TLS handshake failure; the domain points at a generic host. Last Wayback snapshot July 2025. Matt Berkey's [Only Friends podcast](https://podcasts.apple.com/us/podcast/only-friends/id1474311098) is active. | Status unclear; excluded |
| **Raise Your Edge** website | HTTP 502 on the first check, back to 200 a few hours later the same day. Footer still says © 2024. | Fine to use; it just had a brief outage |
| **Run It Once Poker** (the poker room) | Gone; acquired by Rush Street Interactive in 2022. The training site at runitonce.com is a separate, active business. | — |
| **Chasing Poker Greatness** podcast | Latest episode 2025-06-12 (515 episodes); the site is up and sells coaching. | Back catalogue is still worth it |
| **SplitSuit** YouTube (James Sweeney) | No uploads since 2022-01-12. gripsed.com now belongs to Evan Jarvis, not SplitSuit. | — |
| **PyPokerEngine, holdem_calc, OMPEval, deuces** | No meaningful commits in 6–10 years. | PokerKit, phevaluator, eval7 |
| **pokerregion/poker** | Archived (read-only) since Feb 2024. | PokerKit hand-history converters |
| **GTO Wizard pricing page** | gtowizard.com/pricing/ redirects into the logged-in app, so prices couldn't be read from the vendor. Figures above are from PokerNews (Mar 2026, updated Jun 2026). | Check in-app before buying |
