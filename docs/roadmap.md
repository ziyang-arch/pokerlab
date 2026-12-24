# Roadmap

Planned work that is not built yet: what it is for, the design we have agreed on so far, and what other tools charge
for the same thing. Nothing in this file is live on the site.

## Upload your own hands (phases 1 and 2 built)

*Analysis and research done 2026-12-24. Phases 1 and 2 are built (see My hands in the README): PokerStars-format text and
four more formats, manual entry, a prompt for the player's own chatbot, the layer-1 report, a JSON file, sharing a hand
as a link or a picture, and days in a row on the practice page. Next is phase 3, which starts with measuring.*

Players upload the hands they really played, online or live, and get a report like the practice report: every
decision graded, their style against Pluribus and the pros, their leaks, and a way to drill each leak.

### Design principles

- **Browser only, no backend.** The site stays a static GitHub Pages site: hands are parsed in JavaScript, kept in the
  browser (IndexedDB) and exported or imported as JSON, as the practice report already does. No server cost, and the
  page keeps working in mainland China.
- **Hands never leave the device.** This is also a selling point: the tools that analyse uploaded hands upload them to
  their own servers, and every Chinese-language tool we found charges for it.
- **Reuse the engine.** An uploaded hand is converted to the quiz's own hand record (`id`, `p` players, `h` hole cards,
  `b` board, `s` stacks and `bl` blinds in bb, `hero`, `a` actions; see `web/data/pluribus.json`). Everything that
  grades a practice spot reads only that record: `spotSnapshot`, `categoryOf`, `prosMix` and `gridMix` in
  `web/engine.js`, `gradeDecision` in `web/tourney.js`, and the style, sizing and leak sections of `web/practice.js`.
  The all-in-adjusted result (`netEV`) is already computed by the engine. The new code is mostly the parsers and the
  page.

### Inputs, in order

1. **PokerStars-format text** (built). The de facto standard, and many converters write it.
2. **Manual entry, street by street,** reusing the trainer's table (built). For live hands and for apps that export
   nothing.
3. **"Ask your own AI"** (built). The player describes a hand in words; the page writes a prompt that asks any chatbot
   (Claude, ChatGPT, DeepSeek, Kimi…) to turn it into our format, and the player pastes the result back. It costs us
   nothing. Our format is a short form close to how a hand is told. A first version asked for PokerStars text, and small
   models got the seats, the folds and the pot wrong; with the short form the page works those out itself.
4. **ACR/WPN, Winamax, Open Hand History (OHH JSON), PokerNow CSV logs** (built; ACR's format before 2019 is not read).
5. **Later:** screenshots.

**GGPoker is not on the list for now.** GG banned third-party tools on 2026-10-15, enforced from 2026-12-01. Its
Security & Ecology Policy (v20261029, §7.2, as quoted by our research; not re-checked on GG's own site) says: "User is
strictly prohibited from using any 3rd party tools to import and/or convert hand histories from the poker tables or
PokerCraft", with penalties up to a permanent ban and confiscated funds. News reports confirm the ban but disagree on
whether reviewing hands after a session is covered. Supporting GG files could put a player's account at risk.

**Chinese club apps mostly export no text.** WePoker, PPPoker, ClubGG and X-Poker keep an in-app replay or share a
replay link; raw hand histories come out only through paid converters ($25–29) running on Android emulators. Players
there share replay links and images in chat groups, which is why manual entry, the AI path and a share image matter.

### Analysis, in three layers

| Layer | What | Speed and cost |
|---|---|---|
| 1. Instant | VPIP, PFR, 3-bet and other stats by position against Pluribus's (with a small-sample warning); results by position; all-in-adjusted graph; every preflop decision against Pluribus's chart; postflop style in the 19 kinds of spot against Pluribus and the pros; bet sizes; leaks ranked by cost, each with *Practise these* (Pluribus spots of the same kind); the biggest pots | Seconds, no solver |
| 2. One hand's GTO | Solve a heads-up postflop hand in the browser and show each decision's EV loss | Tens of seconds to minutes on a computer; not for phones |
| 3. AI explanation | A copied prompt with the hand and our numbers; perhaps the Claude API later | Free; the API needs a backend and a budget |

Layer 2 uses the WebAssembly build of postflop-solver (WASM Postflop, by the author of the solver in `solver/`). Both
are AGPL-3.0, like `solver/`, so the source must stay public, which it already is. GitHub Pages cannot send the
headers that multithreaded WebAssembly needs, so the solver runs single-threaded unless a service worker works around
it; speed and memory must be measured before promising it.

### Limits to state on the page

- The references are 6-max, 100bb cash games without antes. Nine-handed tables, straddles, antes, tournaments (ICM)
  and short stacks get "reference only" grades or none.
- Preflop has eight Pluribus charts: opening from each seat (`RFI UTG/HJ/CO/BTN/SB`), facing an open (`vs open: BB`,
  `vs open: all`) and the opener facing a 3-bet. There is nothing for 4-bets, squeezes or limped pots.
- A few hundred hands say almost nothing about a win rate. Leaks need the practice report's evidence rule (a large
  gap and |z| ≥ 2).
- Only the player's own decisions are graded: opponents' unshown cards are unknown, and some sites hash their names.
- Review after play only. Nothing that helps during a hand: almost every site bans real-time assistance.
- A short disclaimer that the site involves no real money, as the tools listed in China's App Store all carry.

### Phases

1. **MVP: a "My hands" page (built).** PokerStars-format text and manual entry, the layer-1 report, and sharing a hand
   as a link with the whole hand encoded in the URL (no server, as PokrShark does).
2. **(Built.)** A share image for chat groups, the AI prompt, more formats, daily streaks.
3. Layer-2 solving in the browser (measured on a computer first). An aggregated flop report: the flop's first decision
   in common 6-max 100bb single-raised and 3-bet pots across the 1,755 flops, solved in advance on our solving server.
   The files are small; the solving time is not yet measured.
4. Screenshots; tournaments and short stacks (push/fold charts).

### Open decisions

- GGPoker: no support (as built), or support behind a clear warning about GG's policy.
- Phase 3: whether an AGPL solver in the page is fine beside the MIT code, once its speed and memory are measured; and the
  time on the solving server for the flop report.

## What other tools offer

Researched 2026-12-24 from vendor pages, app stores and dated 2026 news. Prices are USD a month unless noted.

| Product | Kind | Free | Paid features | Price |
|---|---|---|---|---|
| GTO Wizard | GTO study and hand analysis | 100 preflop and 1 postflop solution a day, 10 practice hands a day, **5 analysed hands a month** | Full library, aggregated reports, your stats against GTO, custom solving, nodelocking; Analyzer quotas from 100 hands a month (Starter) to 150,000 (Elite) | Starter $49, Premium $99, Elite $169, Ultra $359 (about 20% less billed yearly) |
| RangeConverter | GTO study | Free sims and trainer | Hand imports (250 a month, then unlimited), flop reports, own solves | $49 / $99 |
| Poker Academy | GTO study | 10 trainer hands a day | Hand import and leak finder in Premium only | $299–799 a year |
| Postflop+, DTO | Phone trainers | A few drills a day | Full spot library, explanations, ELO and leaderboards | $15; DTO $10–30 |
| GTO Trainer, Deepsolver, PokerSnowie | Library, cloud solver, AI | Little | Library, solving, hand analysis (PokerSnowie) | $49–199; $49–69 billed yearly; $29.90 |
| PioSolver, GTO+ | Desktop solvers | — | One-time purchase | €450–800; $75 |
| PokerTracker 4, Hold'em Manager 3, Hand2Note, DriveHUD | Database and HUD | 14-day trial | Stats, HUD, all-in-adjusted graphs, leak finders | One-time $65–160 plus yearly maintenance; Hand2Note from about $16; DriveHUD $60–200 a year |
| GG PokerCraft | Built into the GG client | Everything | — | GG's own hands only |
| QuintAce, EdgeCore | 2026 AI coaches | Free for WPT Global players; closed beta | Grade per decision, leak dashboard by position and street, AI explanations | — |
| NTPoker, 德益记, PokerAlpha | Chinese-language apps | A daily cap | AI review, training, screenshot reading (PokerAlpha) | ¥68–148; ¥28–128 plus AI credits; about S$7–20 |

**Paid elsewhere that we can offer free, in the browser:**

1. Upload hands and grade every decision, with no hand limit. This is the main paywall at GTO Wizard, RangeConverter
   and Poker Academy.
2. Your stats against a baseline, by position, with a small-sample warning (GTO Wizard's Premium GTO Reports).
3. All-in-adjusted graph with showdown and non-showdown lines, results by position (the core of the trackers).
4. Leaks ranked by cost, each linked to Pluribus spots to drill. No other tool links a leak to drills from real hands.
5. Sharing: a link with the hand in the URL, and a share image.
6. Daily streaks and a daily question, kept in the browser. Leaderboards need a backend: later, if ever.
7. AI explanations in Chinese through a copied prompt.

**Possible, with limits:** one hand's GTO in the browser (heads-up, computers); a precomputed aggregated flop report;
screenshot reading (each app's layout differs; a vision model needs a backend).

**Not planned:** real-time HUDs or any help during play (against site rules); a full solution library on GTO
Wizard's scale; nodelocking and custom-solve screens; ICM solving (push/fold charts at most); accounts and cloud sync.

**Other findings**

- No maintained JavaScript parser exists for GGPoker. PokerKit's parsers cover PokerStars, Full Tilt, iPoker, OnGame,
  PartyPoker and ACPC, built for a 2009 corpus. fpdb-3 parses about 25 sites but is AGPL: use it as a format reference,
  not as code in this MIT repo.
- Chinese-language interfaces are missing from the major GTO tools we checked (Postflop+ and DTO are English only;
  GTO Wizard's is unconfirmed).
- Price anchors in China: AI review at about ¥1–8 a hand or ¥28–148 a month; a human review session at ¥300 an hour
  and up.
- Another free Chinese GTO trainer uses a similar name: pokerlab.live ("GTO Poker Lab"). It is not related to this
  repo.

### Sources

- GTO Wizard: [new pricing, 2026-03-31](https://blog.gtowizard.com/single-size-solutions-are-live-new-pricing-50x-more-solutions/) ·
  [Analyzer help](https://help.gtowizard.com/how-to-use-the-hand-history-analyzer/) ·
  [Ultra early-bird ended](https://www.pokernews.com/news/promotions/2026/10/gto-wizard-ultra-early-bird-offer-last-chance-52603.htm)
- [Poker Academy pricing](https://poker.academy/pricing) · [RangeConverter](https://rangeconverter.com) ·
  [GTO Trainer pricing](https://gtotrainer.com/pricing) · [Deepsolver pricing](https://deepsolver.com/pricing) ·
  [PokerSnowie pricing](https://pokersnowie.com/pricing) · [Postflop+](https://apps.apple.com/us/app/id1488850006) ·
  [DTO MTT](https://apps.apple.com/app/id1458491856) · [PioSolver](https://piosolver.com/products) ·
  [GTO+](https://gtoplus.com/purchase)
- [PokerTracker 4](https://www.pokertracker.com/products/PT4/purchase.php) · [Hand2Note](https://hand2note.com/Pricing) ·
  [DriveHUD](https://drivehud.com/pricing) · [GG PokerCraft](https://ggpoker.com/poker-games/pokercraft)
- [QuintAce at WPT Global](https://www.pokerlistings.com/news/quintace-ai-poker-coach-makes-its-wpt-global-debut) ·
  [EdgeCore](https://www.pokernews.com/poker-tools/edge-core/)
- GGPoker's ban: [PokerListings](https://www.pokerlistings.com/news/ggpoker-has-tightened-its-policy-on-third-party-software) ·
  [PokerStrategy](https://www.pokerstrategy.com/news/world-of-poker/ggpoker-reveal-how-their-third-party-tool-ban-will-work/) ·
  [Gambling.com](https://www.gambling.com/news/ggpoker-bans-all-third-party-poker-software-after-security-incident)
- Formats and code: [Open Hand History](https://hh-specs.handhistory.org/) ·
  [fpdb-3](https://github.com/jejellyroll-fr/fpdb-3) · [WASM Postflop](https://github.com/b-inary/wasm-postflop) ·
  [X-Poker replay links](https://deepfold.co/en/blog/hand-converter-guide)
- Chinese-language tools: [NTPoker](https://apps.apple.com/cn/app/id1630961215) ·
  [德益记](https://apps.apple.com/cn/app/id6460033253) · [PokerAlpha](https://poker-alpha.com/en/versions/) ·
  [德扑记](https://depuji.com/) · [pokerlab.live](https://pokerlab.live/)
