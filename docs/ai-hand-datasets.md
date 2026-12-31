# AI poker hand records: what is public

> **In this repo:** Pluribus and DeepStack are both downloaded by `scripts/fetch_data.sh --deepstack` and
> analysed in [analysis/pluribus/REPORT.md](../analysis/pluribus/REPORT.md) and
> [analysis/deepstack/REPORT.md](../analysis/deepstack/REPORT.md). The DeepStack/LBR logs and the PokerBench
> spots are downloaded but not yet analysed.

Checked on 2026-12-21. I fetched every URL below that day, using `curl` (with a generic User-Agent) or a web fetcher. A few sites block or time out on automated fetches; the text says so where it matters.

Status labels:

- **downloadable (verified)**: a file URL returned HTTP 200 and the right content type or size.
- **viewable online**: the hands can be read on a web page, but there is no bulk file or licence.
- **exists but gated**: real and public, but you need an account, or it is too large to fetch here.
- **not publicly released**: the evidence is quoted.
- **couldn't determine**: I could not settle it.

## Summary table

| Source | Game | # hands | Opponents | Status | URL | License | Local path |
|---|---|---|---|---|---|---|---|
| Pluribus (2019) | 6-max NLHE, 100 BB | 10,000 | Elite pros, 5 humans + Pluribus per table | downloadable (verified); already local | [phh-dataset](https://github.com/uoftcprg/phh-dataset) | MIT (repo) | `data/raw/phh-dataset/data/pluribus/` |
| **DeepStack vs. IFP pros (2016–17)** | HUNL, 200 BB, blinds 50/100 | 45,037 in logs (paper counts 44,852) | 33 pros from 17 countries | **downloadable (verified), downloaded** | [DeepStack_vs_IFP_pros.zip](http://poker.cs.ualberta.ca/data/17science/DeepStack_vs_IFP_pros.zip) (15.7 MB) | None stated; released by the authors as the paper's supplementary data | `data/raw/deepstack/DeepStack_vs_IFP_pros/` |
| **DeepStack / Hyperborean vs. LBR (2017)** | HUNL | 930,000 (130k DeepStack, 400k Hyperborean14, 400k `full_cards`) | Local best response (an exploiting bot) | **downloadable (verified), downloaded** | [vs_LBR.zip](http://poker.cs.ualberta.ca/data/17science/vs_LBR.zip) (19.0 MB) | None stated; same release | `data/raw/deepstack/vs_LBR/` |
| Libratus, Brains vs. AI (Jan 2017) | HUNL, 200 BB | 120,000 | 4 HUNL specialists | not publicly released (paper: "Additional data can be obtained from the corresponding author upon request") | [Science paper PDF](https://noambrown.com/papers/17-Science-Superhuman.pdf) | n/a | — |
| Libratus endgames | HUNL turn/river subgames, not hands | 4 subgames | — | downloadable (verified); not downloaded (no licence, not hand records) | [Sandholm-Lab/LibratusEndgames](https://github.com/Sandholm-Lab/LibratusEndgames) | none | — |
| Claudico, Brains vs. AI (2015) | HUNL | 80,000 | 4 pros | not publicly released (CMU: "they now have 80,000 hands of data"; no download anywhere) | [CMU press release (archived)](http://web.archive.org/web/20160325113408/https://www.cs.cmu.edu/news/poker-pros-rake-more-chips-carnegie-mellons-artificial-intelligence-program-during-80000-hand-contest) | n/a | — |
| ReBeL vs. Dong Kim (2020) | HUNL | 7,500 | 1 pro | not publicly released (poker code withheld; no logs) | [arXiv 2007.13544](https://arxiv.org/abs/2007.13544) | n/a | — |
| Polaris, Man-Machine 2008 | Heads-up limit hold'em, duplicate | about 500 duplicate pairs on each of 5 linked match pages (partial) | Online pros (Stoxpoker team) | viewable online (HTML, partial) | [2008 Results](http://poker.cs.ualberta.ca/man-machine/Results/) | none stated | — |
| Polaris, Man-Machine 2007 | Heads-up limit hold'em, duplicate | 3,990 (1,995 duplicate pairs) | Phil Laak, Ali Eslami | not available (the page says the histories were on the Poker Academy site, which is defunct) | [2007 Results](http://poker.cs.ualberta.ca/man-machine/2007/Results/) | n/a | — |
| ACPC official logs 2009–2017 | HU limit, HU no-limit, 3-player limit, 3-player Kuhn | Hundreds of millions (see phh counts below) | Bots vs. bots | downloadable (verified); not downloaded | [downloads/competitions/](http://www.computerpokercompetition.org/downloads/competitions/) (HTTP only) | none stated | — |
| phh-dataset, full Zenodo version | ACPC + HandHQ + Pluribus + WSOP | about 656 M | Mixed | exists, too large here: one 13.92 GB `data.7z` | [doi:10.5281/zenodo.10796885](https://doi.org/10.5281/zenodo.10796885) (latest record 24632964, 2026-11-28) | CC-BY-4.0 | — |
| **PokerBench (AAAI-25)** | 6-max NLHE decision spots with solver answers (not full hands) | 11k test + 560k train spots | Solver labels | **downloadable (verified); test splits downloaded** | [RZ412/PokerBench](https://huggingface.co/datasets/RZ412/PokerBench) | Apache-2.0 | `data/raw/pokerbench/` |
| Kaggle Game Arena, "Heads Up Poker Gameplay" (2026) | HUNL, 100 BB, duplicate | about 900k in the paper's study | 10–11 frontier LLMs vs. each other | exists but gated (Kaggle login; 774 GB) | [kaggle/poker-heads-up-gameplay](https://www.kaggle.com/datasets/kaggle/poker-heads-up-gameplay) | CC BY 4.0 | — |
| PokerBattle.ai (Oct 2025) | NLHE cash, $10/$20 | 3,799 | 9 LLMs | viewable online (JS viewer, no bulk file) | [hand-history](https://pokerbattle.ai/hand-history) | none stated | — |
| Arena PokerKit Hands (dev.fun, May 2026) | 6-max NLHE | 500 tables, outcomes only (no action sequences) | LLMs + open-source bots, incl. Slumbot via API | downloadable (verified); not downloaded (no actions, weak field) | [dannyobito/arena-pokerkit-hands](https://huggingface.co/datasets/dannyobito/arena-pokerkit-hands) | CC-BY-4.0 | — |
| chipzen LLM-coded bots (2026) | HUNL | 247,946 | 11 bots, each written by an LLM | exists but gated (Kaggle login; 16.9 MB) | [kaggle dataset](https://www.kaggle.com/datasets/daveatchipzen/llm-poker-bots-248k-holdem-hands) | CC BY 4.0 | — |
| GTO Wizard AI vs. Slumbot (2022) | HUNL, 200 BB | 150,000 | Slumbot | couldn't determine (no release found; only the result, 19.4 ± 4.1 bb/100, is in the paper) | [arXiv 2603.23660](https://arxiv.org/abs/2603.23660) | n/a | — |

**Bottom line:** DeepStack is the only superhuman-bot vs. pro match besides Pluribus whose full hand histories are public and easy to get. Libratus and Claudico logs were never released. Everything newer from 2020–2026 with public hands is LLM play, which is weak poker and useful only as a benchmark.

---

## 1. DeepStack (University of Alberta, Science 2017). Downloaded.

**Where the file is.** The CPRG article page [poker.cs.ualberta.ca/17science.html](http://poker.cs.ualberta.ca/17science.html) links "DeepStack vs. IFP professionals data" to [`data/17science/DeepStack_vs_IFP_pros.zip`](http://poker.cs.ualberta.ca/data/17science/DeepStack_vs_IFP_pros.zip) (15,675,135 bytes, Last-Modified 2018-04-14). It links "LBR analysis data" to [`data/17science/vs_LBR.zip`](http://poker.cs.ualberta.ca/data/17science/vs_LBR.zip) (19,005,340 bytes), and the supplement to [`publications/17science-supplementary.pdf`](http://poker.cs.ualberta.ca/publications/17science-supplementary.pdf).

Dead or blocked locations:
- `deepstack.ai` now returns 404. There is an [archived copy](https://web.archive.org/web/2019/https://www.deepstack.ai/).
- The old `webdocs.cs.ualberta.ca/~games/poker/` paths redirect to a 404 page.
- science.org returns 403 to automated fetches, so I could not confirm the "Data S1" label there. The CPRG page is the authors' own mirror.

The supplement says (p. 4): "A total of 33 players from 17 countries played against DeepStack. DeepStack's performance against each individual is presented in Table S1, with complete game histories available as part of the supplementary online materials."

**License.** Neither zip contains a licence file. The authors published the data as the paper's supplementary material. Treat it as research data, cite Moravčík et al., *Science* 356:508 (2017), and don't redistribute it as your own.

**Local copy** (`data/raw/deepstack/`): 804 files, 282 MB on disk (both zips, the PDF and the extracted trees).
- SHA-256 of `DeepStack_vs_IFP_pros.zip`: `fb92b4b0…f9431a`
- SHA-256 of `vs_LBR.zip`: `68475917…b91925`

The archives were extracted with a path-checking script; there were no absolute paths, no `..`, and no symlinks. One player's name (Bös) was stored in the zip without the UTF-8 flag, and I decoded it correctly. `vs_LBR/aggregate3.sh` is a shell script from the archive. It was **not executed**.

### 1a. `DeepStack_vs_IFP_pros/` (171 files, 182 MB)

| Subfolder | Contents |
|---|---|
| `DeepStack_logs/ACPC/` (8.1 MB) | **Official logs.** One file per player (`all_hands.<last>.<first>.log`, 33 files) plus `all_hands.log` (45,037 lines, one per hand) and a README |
| `DeepStack_logs/PokerStars/full_info/` | Synthetic PokerStars-format text with both hands shown; 33 per-player files + aggregate |
| `DeepStack_logs/PokerStars/DeepStack_view/` | DeepStack's view; 33 + aggregate |
| `DeepStack_logs/PokerStars/participant_view/` | The human's view (DeepStack's cards only at showdown); 33 per-player files, **no** aggregate |
| `AIVAT_analysis/` (6.7 MB) | `results.<player>.csv`, 33 files, 45,037 rows total, with luck-adjusted AIVAT values per hand, plus a README |

**Hand counts.** The logs hold 45,037 hands. Table S1 of the paper totals 44,852, because a few players' logs run past the 3,000-hand match: for example, `shabalin.ivan` has 3,122 hands and `dmit.pol` has 3,026. If you want to reproduce the paper's numbers, cut each player at 3,000 hands in time order. Players ranged from 3,000 hands (the 11 who finished) down to 7.

**ACPC format** (from the bundled README):
```
STATE:<hand#>:<betting>:<cards>:<payoff>:<player positions> # <unix timestamp>
```
- **Seats.** Player 1 (listed first) is the **big blind**; player 2 is the small blind, who acts first preflop. The big blind acts first after the flop.
- **Betting.** `f` = fold, `c` = check/call, `rX` = **raise to X**, where X is the player's total chips in the pot for the whole hand, not just the street. `/` separates streets. The 50/100 blinds are not written.
- **Cards.** `BBhole|SBhole/flop/turn/river`.
- **Payoff.** `p1|p2` in chips. Stacks are 20,000 (200 BB) and reset every hand.
- **Names.** The human's name carries a table suffix, e.g. `qin.youwei.1`. Hand numbers reset per table, so sort by timestamp, not by hand number.

**Sample** (`ACPC/all_hands.log`, first 5 lines):
```
STATE:0:r300r900c/r2250f:AcJs|3d2d/Kc5sQc:900|-900:qin.youwei.1|DeepStack # 1478520223.88075
STATE:1:r200r600f:Ac9c|Ts5h:200|-200:DeepStack|qin.youwei.1 # 1478520273.99837
STATE:2:f:As8d|8c3h:50|-50:qin.youwei.1|DeepStack # 1478520305.48839
STATE:3:r20000f:Jd2c|2d2h:-100|100:DeepStack|qin.youwei.1 # 1478520319.01331
STATE:4:cr500c/cc/cc/cc:ThAs|Ac6c/Qd2h7c/5d/6d:-500|500:qin.youwei.1|DeepStack # 1478520357.77433
```

**AIVAT CSV.**
- Columns: `AIVAT, Chips, All Hands Chips, Chance Correction, Action Correction, Your Hand, Deepstack Hand, Flop Cards, Turn Card, River Card, Position, Pre-flop, Flop, Turn, River, Seconds to Act, Total Seconds, Start Time (UTC), Notes`.
- Fields are separated by a comma and a space.
- All values are from the human's point of view.
- In the betting fields, **big-blind actions are upper-case** and `rX` means raise to X.
- `Notes` flags the 9 hands where DeepStack disconnected and check/folded.

Sample (`results.sturc.martin.csv`):
```
AIVAT, Chips, All Hands Chips, Chance Correction, Action Correction, Your Hand, Deepstack Hand, Flop Cards, Turn Card, River Card, Position, Pre-flop, Flop, Turn, River, Seconds to Act, Total Seconds, Start Time (UTC), Notes
-236.966359, -3600.0, -1306.936117, -382.842724, -687.127034, 7hKh, JsTc, 8c3d9d, 7c, Ad, bb, r300C, Cc, R400r1200C, Cr3600C, 244.97455906868, 260.394707918167, 2016/11/14 20:08:52,
-224.744129, 600.0, 600.0, -38.493631, 863.23776, Qd6s, 5s8s, , , , sb, r200R600r1500F, , , , 30.1178619861603, 35.7040359973907, 2016/11/14 20:13:19,
340.199408, 4500.0, 4500.0, -855.660316, 5015.460908, 6cQs, KdJd, Ts8h9d, 8c, 4s, bb, r300C, Cr900R2000c, R4500c, R20000f, 97.6972749233246, 110.134794950485, 2016/11/14 20:14:03,
11.083739, 100.0, 100.0, -12.708212, 101.624473, As5c, 6sJh, , , , sb, r300F, , , , 10.9607338905334, 10.992495059967, 2016/11/14 20:16:03,
```

**PokerStars-format quirks** (the README calls these logs "synthetic"):
- Hand numbers are generated (1…N per player).
- Times are shown in ET.
- Post-flop bets are written as raises, e.g. `laak.phil: raises $250 to $250`.
- Use a separate database if you import into Hold'em Manager or PokerTracker.

These files are the easiest way to replay hands in a GUI tool. For parsing, use the ACPC logs.

### 1b. `vs_LBR/` (630 files, 66 MB)

These are logs of local best response (LBR), a bot that searches for exploitative actions, playing DeepStack (`deepstack/`, 220 files, 130,000 hands) and Hyperborean 2014 (`hyperborean14/`, 400 files, 400,000 hands). There is also `full_cards/` (8 files, 400,000 hands); the README does not describe it, and its game definition is 100 BB.

The README says file names encode the LBR action set (`fcpa`, `fc4`, `56bets`, `2r56bets`) and the seed and side (`sN` or `rN`). `ds` means DeepStack's default bet sizes; `dsFCPA` and `dsMORE` are restricted and expanded variants.

**Format.**
- Each file starts with `In config file: ...` header lines (the game definition and the bet fractions LBR tries per street), then one line per hand:
  ```
  <n>:<p1>,<p2>:0<betting>:<p1cards>,<p2cards>|/<flop>/<turn>/<river>:<payoff1>,<payoff2>(<variance-reduced payoff of p1>)
  ```
- `BR` is LBR. `k` is not used; `c` means check or call.
- **Unlike the ACPC logs, `rX` here is "raise by X" (an increment).** I checked this against the payoffs: `0r200c/cr300c/r1200f` pays 600, which matches raise-by.
- The leading `0` in the betting field is not documented.

Sample (`vs_LBR/deepstack/lbr_fcpa_ds_r1.out`):
```
In config file: GAME_DEF=game_def.fullholdem
1:BR,Player:0r200c/cr300c/r1200f:KhKc,6h9c|/2s5dTs/2d:600,-600(600.000000)
2:Player,BR:0cc/cc/cc/cc:7hJh,3cKd|/2s9sQc/4s/Ad:-100,100(37.168611)
3:BR,Player:0r200c/cc/cr600c/cr1800f:7dKh,9sJd|/5cQdAc/Tc/8s:-900,900(-900.000000)
4:Player,BR:0cr200c/r600c/r1800f:JcAh,TsKh|/4h5s6h/7h:900,-900(900.000000)
```

For learning, these logs are mostly useful to see *how* an exploiter attacks a bot. Prefer the vs-pros logs for studying strong play.

## 2. Libratus (CMU, Brains vs. AI, January 2017): not publicly released

- **The paper.** Brown & Sandholm, *Science* 359:418 (2018). The [author PDF](https://noambrown.com/papers/17-Science-Superhuman.pdf) states: "The data presented in this paper are shown in the main text and supplementary materials. Additional data can be obtained from the corresponding author upon request. Because HUNL poker is played commercially, the risk associated with releasing the code outweighs the benefits."
- **The supplement** lists only "Supplementary Text, Figs. S1 and S2, Table S1, References (62–68)". That is no data file, unlike Pluribus's Data S1.
- **GitHub.** The only Libratus data on the [Sandholm-Lab GitHub](https://github.com/Sandholm-Lab/LibratusEndgames) is 4 endgame files: board, pot, and 2×1,326 reach probabilities from the blueprint. There are no hands and no licence. The repo was last pushed in 2018.
- **Homepages.** [Noam Brown's homepage](https://noambrown.com/) has no data links. `cs.cmu.edu/~sandholm` timed out from here; the [Wayback copy from 2026-01-05](http://web.archive.org/web/20260105113044/http://www.cs.cmu.edu/~sandholm/) has no hand-history links.
- **During the match**, the players received the day's hand histories each evening (per CMU lecture slides). That was not a public release.
- **Getting them.** The only route I found is to ask the corresponding author.

## 3. Claudico (CMU, Brains vs. AI, April–May 2015): not publicly released

- The official event page ([archived 2015-05-30](http://web.archive.org/web/20150530082631/http://www.cs.cmu.edu/Brains-vs-AI)) has news, media contacts and links to press releases. It has no hand-history download.
- The CMU result press release ([archived](http://web.archive.org/web/20160325113408/https://www.cs.cmu.edu/news/poker-pros-rake-more-chips-carnegie-mellons-artificial-intelligence-program-during-80000-hand-contest)) says the team "now ha[s] 80,000 hands of data on how top professionals play the game — data that scientists can use to train, test and perfect the successors to Claudico." That describes data the team holds, not a release.
- Sandholm's homepage (archived 2026) lists only the NIPS 2015 demo paper for Claudico.
- Web searches found no mirror. Some "libratus/claudico hand history" pages on netlify.app domains are spam.

## 4. ACPC match logs: still online (HTTP only)

- **Index.** [http://www.computerpokercompetition.org/downloads/competitions/](http://www.computerpokercompetition.org/downloads/competitions/) has year folders 2006–2017, each with `logs/`. HTTPS fails with a self-signed certificate.
- **Check.** I fetched one file's headers and its first bytes. `2017/logs/logs_2pn_2017.tar.bz2` gave HTTP 200, 479,831,943 bytes, and a `BZh9` header.
- **2018.** The results page for 2018 returns "You are not authorised to view this resource", and there is no 2018 logs folder.
- **Licence.** None stated. These are bot-vs-bot games.

Archive sizes listed on the server:

| Year | Files (size) |
|---|---|
| 2009 | `limit2009logs.tgz` 422M, `nolimit2009logs.tgz` 56M, `ring2009logs.tgz` 248M, `tommydcurb.tgz` 186M |
| 2010 | `acpc_2010_2PLIMIT` 867M, `2PNOLIMIT` 187M, `3PLIMIT` 230M (`.tar.bz2`) |
| 2011 | `2p_limit` 563M, `2p_nolimit` 175M, `3p_limit` 305M |
| 2012 | `2p_limit` 506M, `2p_nolimit` 191M, `3p_limit` 38M |
| 2013 | `2pl_logs` 273M, `2pn_logs` 219M, `3pl_logs` 25M |
| 2014 | `2pl` 182M, `2pn` 232M, `2pn_processed` 233M, `3pk` 8.1M, `3pl` 62M |
| 2015 | `3pk_logs` 2.1M (3-player Kuhn only) |
| 2016 | `logs_2pn_2016` 152M, plus 3 partitions (103M, 35M, 23M) and `processed_*` copies |
| 2017 | `logs_2pn_2017` 458M, `processed_logs_2pn_2017` 458M |

The 2006–2008 `logs/` folders are empty. The line format is the same ACPC `STATE:` format as DeepStack's, without the timestamp.

**The same logs in PHH format.** The phh-dataset Zenodo concept DOI [10.5281/zenodo.10796885](https://doi.org/10.5281/zenodo.10796885) resolves to record 24632964 (published 2026-11-28, CC-BY-4.0). It is a **single `data.7z` of 13,924,073,951 bytes (13.9 GB compressed)**. It holds:
- ACPC 2009–2017: 341 M limit hands and 279 M no-limit hands, including duplicates.
- HandHQ 2009 online hands: 36 M.
- WSOP 2023 hands: 83.
- Pluribus hands: 10,000.

Not downloaded. If you want ACPC data, the per-year archives above are a smaller way in, e.g. 2017 HUNL at 458 MB.

**A HandHQ sample is used.** The repository's history still has a smaller way into HandHQ: `data/handhq` at commit
`a82bb6d5` of [uoftcprg/phh-dataset](https://github.com/uoftcprg/phh-dataset) (the folder was later taken out), in
`.phhs` files of about 1,000 hands each. `bash scripts/fetch_data.sh --handhq` downloads 100 of them at each of
PokerStars 25NL, 200NL and 1000NL (July 2009; about 220 MB). Every hole card is hidden (`????`) except those shown at
a showdown, so these hands cannot be quizzed: only the showdown hands could be, and showing them would give the
answer away. Players are consistent pseudonymous hashes, so their frequencies can be counted. The challenge's
opponent styles are built from those frequencies (README, "Opponent styles: real players of 2009").

## 5. Playing against or querying strong bots

### Slumbot (heads-up NLHE; 2018 ACPC winner): API live

- **Docs.** The docs are the "API" section inside the [slumbot.com](https://slumbot.com/) app. It is a JavaScript single-page app, so there is no separate docs URL. I read the text from the site's JS bundle.
- **Endpoints.** HTTPS POST with a JSON body to `https://slumbot.com/slumbot/api/new_hand`, `/slumbot/api/act` and `/slumbot/api/login`.
- **Sample client.** [https://slumbot.com/sample_api.py](https://slumbot.com/sample_api.py) (13 KB Python). I read it but did not run it.
- **Verified live.** On 2026-12-21, `curl -X POST -d '{}' -H 'Content-Type: application/json' https://slumbot.com/slumbot/api/new_hand` returned HTTP 200 with `{"old_action": "", "action": "b200", "client_pos": 0, "hole_cards": [...], "board": [], "token": "..."}`.
- **Rules.** Blinds 50/100, 200 BB stacks (20,000), reset every hand.
- **Protocol** (from `sample_api.py`):
  - Send `{"token": ..., "incr": "c"}` to act.
  - `client_pos` 0 means you are the BB, 1 means the SB.
  - Actions: `k` check, `c` call, `f` fold, `bN` bet or raise.
  - **N is the chips that player has put in on *this street only*.** This differs from ACPC's whole-hand "raise to".
  - Always reuse the newest `token` from the latest response.
  - Logging in (optional) puts you on the leaderboard.
- **Open source.** [ericgjackson/slumbot2019](https://github.com/ericgjackson/slumbot2019) (MIT; CFR for hold'em-like games) and [ericgjackson/slumbot2017](https://github.com/ericgjackson/slumbot2017) (MIT).

### Cepheus (heads-up limit hold'em, essentially solved): site up, query tool down

- [poker.srv.ualberta.ca](http://poker.srv.ualberta.ca/) loads over HTTP; HTTPS times out.
- The [strategy query page](http://poker.srv.ualberta.ca/strategy) shows a notice dated November 28, 2022: "This strategy query tool will continue to run for the time being as long as it remains functional but maintenance support has ceased."
- Its backend `GET /query?queryString=r:` (the format taken from `js/cepheus.js`) **timed out after 90 s** on two attempts. Treat the query tool as not working.
- The play client [poker-play.srv.ualberta.ca](http://poker-play.srv.ualberta.ca/) serves its JS shell. I did not verify that games work.
- The CFR+ source code that produced Cepheus is still at [poker.cs.ualberta.ca/software/CFR_plus.tar.bz2](http://poker.cs.ualberta.ca/software/CFR_plus.tar.bz2) (86 KB, HTTP 200).

### GTO Wizard AI Benchmark (2026): closed

- The [paper (arXiv 2603.23660)](https://arxiv.org/abs/2603.23660) describes a free REST API against GTO Wizard AI, which beat Slumbot by 19.4 ± 4.1 bb/100 over 150k hands. The API used ACPC rules and AIVAT scoring.
- The client repo [gtowizard-ai/researcher-api-client](https://github.com/gtowizard-ai/researcher-api-client) now says: "**The GTO Wizard AI Benchmark is closed.** V1 finished in December 2026. We are no longer accepting registrations or issuing API keys."
- The final leaderboard stays at [benchmark.gtowizard.com](https://benchmark.gtowizard.com/).
- I found no release of the GTO Wizard AI vs. Slumbot hands.

### Open-source agents and solvers (all checked through the GitHub API)

| Project | What it is | License | State |
|---|---|---|---|
| [google-deepmind/open_spiel](https://github.com/google-deepmind/open_spiel) | Game framework; `universal_poker` (ACPC game defs), Kuhn/Leduc, CFR/MCCFR/Deep CFR/NFSP | Apache-2.0 | Active (pushed 2026-12-17) |
| [facebookresearch/rebel](https://github.com/facebookresearch/rebel) | ReBeL | Apache-2.0 | Archived. **Liar's Dice only**; the paper says "we have decided not to release the code for poker" |
| Student of Games (Schmid et al., *Sci. Adv.* 2023) | Unified search + learning; beat Slumbot | — | **No code found.** The paper's availability statement only says the data are in the paper and supplement ([arXiv 2112.03178](https://arxiv.org/abs/2112.03178)) |
| [lifrordi/DeepStack-Leduc](https://github.com/lifrordi/DeepStack-Leduc) | DeepStack for no-limit Leduc | No licence file | Last push 2018 |
| [bupticybee/TexasSolver](https://github.com/bupticybee/TexasSolver) | Fast GTO postflop solver (GUI + console), benchmarked against PioSolver | AGPL-3.0 | Active (2026-11) |
| [b-inary/postflop-solver](https://github.com/b-inary/postflop-solver) / [wasm-postflop](https://github.com/b-inary/wasm-postflop) | Rust postflop solver / browser GUI | AGPL-3.0 | "Development suspended" (author went commercial, Oct 2023); code still usable |
| [EricSteinberger/PokerRL](https://github.com/EricSteinberger/PokerRL) | Deep CFR / NFSP framework | MIT | Last push 2023 |
| [datamllab/rlcard](https://github.com/datamllab/rlcard) | RL card-game environments incl. NLHE | MIT | Last push 2024 |
| [uoftcprg/pokerkit](https://github.com/uoftcprg/pokerkit) | Poker engine and PHH reader (the format of your Pluribus data) | MIT | Active |

## 6. Newer milestones and datasets (2020–2026)

The only new **AI-vs-pro** HUNL result in this period with a primary source is ReBeL. Since 2025 the activity is LLM benchmarks.

- **ReBeL (2020)** beat Dong Kim over 7,500 hands (variance-reduced), with results in Table 1 of [arXiv 2007.13544](https://arxiv.org/abs/2007.13544). No hands or poker code were released.
- **Student of Games (2021/2023)** beat Slumbot2019 ([arXiv 2112.03178](https://arxiv.org/abs/2112.03178)). There were no human matches, and no code or logs were released.
- **PokerBench (AAAI-25)** has 11,000 test spots, 1k preflop and 10k postflop, labelled with solver-optimal actions, plus 60k preflop and 500k postflop training spots ([arXiv 2501.08328](https://arxiv.org/abs/2501.08328), [HF dataset](https://huggingface.co/datasets/RZ412/PokerBench), Apache-2.0, 723 MB total). **I downloaded only the test splits (13.9 MB)**; the training JSON alone is 561 MB. See the format below. These are decision spots, not whole hands. They make a ready-made quiz with solver answers.
- **PokerBattle.ai (Oct–Nov 2025)** sat 9 LLMs at $10/$20 NLHE for 3,799 hands. The final standings are o3 +$36,691, Claude Sonnet 4.5 +$33,641, Grok +$28,796, and so on. The [hand-history viewer](https://pokerbattle.ai/hand-history) loads hands from a backend 200 at a time. There is no export link and no licence.
- **Husky Hold'em Bench ([NeurIPS 2025](https://neurips.cc/virtual/2025/122372))** has LLMs write 6-max bots that play round-robins. There is a code repo ([NousResearch/huskyholdem-bench](https://github.com/NousResearch/huskyholdem-bench), no licence), but **I couldn't determine** whether a packaged hand-log dataset exists.
- **Kaggle Game Arena ([arXiv 2609.31473](https://arxiv.org/abs/2609.31473), Sep 2026)**: frontier LLMs play HUNL (blinds 1-2, 100 BB, duplicate 100-hand episodes, 20,000 hands per pair, about 900k hands). The paper says the trajectories are "publicly released … hosted on Kaggle". The data is [kaggle/poker-heads-up-gameplay](https://www.kaggle.com/datasets/kaggle/poker-heads-up-gameplay): CC BY 4.0, version 12, **773,976,715,668 bytes**, one JSON replay per game, and it needs a Kaggle account. Not downloaded.
- **GTO Wizard Benchmark (Mar 2026)**: see section 5. A superhuman bot was available by API through December 2026; it is now closed.
- **Arena PokerKit Hands ([HF](https://huggingface.co/datasets/dannyobito/arena-pokerkit-hands), CC-BY-4.0, about 1 MB)** has 500 settled 6-max tables from dev.fun Arena, May 2026. The 19 agents include Slumbot (through its API), several CFR-on-Leduc bots, equity heuristics, GPT-5.5 and Claude Opus 4.7. It records hole cards, board and profits, **but no action sequences**, so it is of little use for strategy study.
- **chipzen ([Kaggle](https://www.kaggle.com/datasets/daveatchipzen/llm-poker-bots-248k-holdem-hands), CC BY 4.0, 16.9 MB)** has 247,946 HUNL hands from 11 static bots written by LLMs (June–Aug 2026). It needs a Kaggle login. Weak players.

I left out items I could not tie to a primary source, and commercial "AI bot" vendors that advertise hand histories from real-money rooms.

### PokerBench format (local copy: `data/raw/pokerbench/`, 5 files, 13 MB)

| File | Rows | Format |
|---|---|---|
| `preflop_1k_test_set_game_scenario_information.csv` | 1,000 | CSV: `,prev_line,hero_pos,hero_holding,correct_decision,num_players,num_bets,available_moves,pot_size` |
| `preflop_1k_test_set_prompt_and_label.json` | 1,000 | JSON list of `{"instruction": <English prompt>, "output": <action>}` |
| `postflop_10k_test_set_game_scenario_information.csv` | 10,000 | CSV: `,preflop_action,board_flop,board_turn,board_river,aggressor_position,postflop_action,evaluation_at,available_moves,pot_size,hero_position,holding,correct_decision` |
| `postflop_10k_test_set_prompt_and_label.json` | 10,000 | Same JSON schema |
| `README.md` | — | Dataset card |

- **Game.** 6-max, 100 BB stacks, blinds 0.5/1.
- **Preflop `prev_line`** reads `POS/size/POS/action/…`, with sizes in bb.
- **Postflop `postflop_action`** reads `OOP_CHECK/IP_BET_5/OOP_RAISE_14/IP_CALL/dealcards/Jc/…`, with amounts in chips.

Sample (preflop CSV):
```
,prev_line,hero_pos,hero_holding,correct_decision,num_players,num_bets,available_moves,pot_size
0,UTG/2.0bb/BTN/call/SB/13.0bb/BB/allin/UTG/fold/BTN/fold,SB,KdKc,call,4,3,"['call', 'fold']",117.0
1,UTG/2.0bb/CO/6.5bb/SB/18.0bb/BB/33.0bb/UTG/fold/CO/fold/SB/allin,BB,AdAc,call,4,5,"['call', 'fold']",141.5
2,UTG/2.0bb/CO/6.5bb/BTN/13.0bb/UTG/fold/CO/31.0bb/BTN/allin,CO,AhAc,call,3,5,"['call', 'fold']",134.5
3,,SB,QdJc,3.0bb,1,0,"['3.0bb', 'call', 'fold']",1.5
```
Sample (postflop CSV):
```
,preflop_action,board_flop,board_turn,board_river,aggressor_position,postflop_action,evaluation_at,available_moves,pot_size,hero_position,holding,correct_decision
0,HJ/2.0bb/BB/call,Ks7h2d,Jc,7c,OOP,OOP_CHECK/IP_CHECK/dealcards/Jc/OOP_CHECK/IP_BET_5/OOP_RAISE_14/IP_CALL/dealcards/7c/OOP_CHECK,River,"['Check', 'Bet 24']",32,IP,8h8c,Check
1,SB/3.0bb/BB/10.0bb/SB/call,Ks7h2d,Jc,7c,IP,OOP_CHECK/IP_BET_10/OOP_CALL/dealcards/Jc/OOP_CHECK/IP_BET_44/OOP_RAISE_80,Turn,"['Fold', 'Call']",164,IP,AhQd,Call
2,CO/2.3bb/BTN/call,QcAdKh,Ts,Tc,OOP,OOP_CHECK/IP_CHECK/dealcards/Ts/OOP_CHECK/IP_CHECK/dealcards/Tc/OOP_BET_3/IP_RAISE_11,River,"['Fold', 'Call', 'Raise 29']",20,OOP,Kc5c,Fold
3,BTN/2.5bb/BB/call,AcKs7d,2h,3c,OOP,OOP_CHECK/IP_CHECK/dealcards/2h/OOP_CHECK/IP_BET_4/OOP_RAISE_13,Turn,"['Fold', 'Call', 'Raise 33']",22,IP,Qs4s,Fold
```

## Bet-notation cheat sheet for parsers

| Source | Token | Meaning |
|---|---|---|
| ACPC logs (DeepStack, ACPC competitions) | `rX` | Raise **to** X, counting the player's total chips in the pot for the whole hand. `c` is check or call |
| DeepStack AIVAT CSV | `rX` / `RX` | Raise to X; upper case means the big blind acted |
| DeepStack vs_LBR logs | `rX` | Raise **by** X (an increment), checked against the payoffs |
| Slumbot API | `bX` | Total chips that player has put in **on this street**. `k` check, `c` call |
| PokerStars-format DeepStack logs | `raises $a to $b` | Also used for opening bets after the flop |
