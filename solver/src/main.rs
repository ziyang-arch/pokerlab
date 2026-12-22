//! gto-solve: solve one heads-up postflop spot and report the solver's strategy along a line.
//!
//! Reads one JSON request on stdin and writes one JSON response on stdout. The request gives both
//! players' ranges at the start of the flop, the flop, the pot and effective stack, a bet-size menu,
//! and the line that was actually played (actions and the turn/river cards). The actual bets and
//! raises are added to the tree with their exact amounts, so every step of the line exists in it;
//! each step may also list extra bet sizes to offer at that node.
//! The game is solved once from the flop; then, for each decision on the line, the response gives
//! the actions available, the strategy and EV of each action for the acting player's actual hand,
//! the whole range's action frequencies, and how much of each range still reaches that point.
//!
//! Amounts are in chips. Bet and raise amounts are the player's total for the current street,
//! as in postflop-solver (and in PHH `cbr`).

use postflop_solver::*;
use serde::{Deserialize, Serialize};
use std::io::Read;
use std::time::Instant;

#[derive(Deserialize)]
struct Sizes {
    oop_bet: String,
    oop_raise: String,
    ip_bet: String,
    ip_raise: String,
}

#[derive(Deserialize)]
struct StreetSizes {
    flop: Sizes,
    turn: Sizes,
    river: Sizes,
}

#[derive(Deserialize)]
struct Step {
    /// fold | check | call | bet | raise | allin; absent for a deal step
    #[serde(default)]
    act: Option<String>,
    #[serde(default)]
    amount: i32,
    /// a turn or river card, e.g. "Qc"
    #[serde(default)]
    deal: Option<String>,
    /// more bets/raises to offer at this node (the richer menu along the actual line)
    #[serde(default)]
    extra: Vec<Step>,
}

fn default_add_allin() -> f64 {
    1.5
}
fn default_force_allin() -> f64 {
    0.15
}
fn default_merging() -> f64 {
    0.1
}
fn default_max_mem() -> f64 {
    6.0
}

#[derive(Deserialize)]
struct Request {
    /// ranges as text ("AA,AKs:0.5,...")...
    #[serde(default)]
    oop_range: String,
    #[serde(default)]
    ip_range: String,
    /// ...or as (hand, weight) pairs, e.g. [["AdKd", 0.5], ...]; these take precedence
    #[serde(default)]
    oop_combos: Vec<(String, f32)>,
    #[serde(default)]
    ip_combos: Vec<(String, f32)>,
    /// 3 to 5 cards, e.g. "Td9d6h" or "Td9d6hQc": the solve starts on that street
    board: String,
    pot: i32,
    stack: i32,
    sizes: StreetSizes,
    #[serde(default = "default_add_allin")]
    add_allin_threshold: f64,
    #[serde(default = "default_force_allin")]
    force_allin_threshold: f64,
    #[serde(default = "default_merging")]
    merging_threshold: f64,
    path: Vec<Step>,
    /// actual hole cards, [OOP, IP], e.g. ["AdTd", "KsKh"]
    holes: [String; 2],
    /// target exploitability as a fraction of the starting pot
    target: f32,
    max_iter: u32,
    /// stop after this many seconds of solving even if the target is not reached (0 = no limit)
    #[serde(default)]
    max_seconds: f64,
    #[serde(default = "default_max_mem")]
    max_mem_gb: f64,
    /// off the played line, at most this many bets/raises per street [flop, turn, river]
    /// (all-in stays available); 0 = no cap
    #[serde(default)]
    offline_raise_cap: [usize; 3],
    /// report both players' range weights after each deal step (for re-solving the next street)
    #[serde(default)]
    report_ranges: bool,
    /// build the tree and report its size without solving
    #[serde(default)]
    dry_run: bool,
}

#[derive(Serialize)]
struct StreetRanges {
    /// index of the deal step in the request's path
    step: usize,
    /// (hand, weight) for every hand with a positive weight, OOP and IP
    oop: Vec<(String, f32)>,
    ip: Vec<(String, f32)>,
}

#[derive(Serialize)]
struct ActionOut {
    kind: &'static str,
    amount: i32,
}

#[derive(Serialize)]
struct NodeOut {
    /// index of this decision in the request's path
    step: usize,
    /// 0 = OOP, 1 = IP
    player: usize,
    board: String,
    actions: Vec<ActionOut>,
    /// index into `actions` of the action actually taken
    taken: usize,
    /// false if the actual amount was mapped to a different tree amount
    taken_exact: bool,
    /// the acting player's actual hand: frequency and EV (chips) of each action, equity vs. range
    hand: Option<String>,
    strategy: Vec<f32>,
    ev: Vec<f32>,
    equity: Option<f32>,
    /// the acting player's whole range: frequency of each action (combo-weighted)
    range_strategy: Vec<f32>,
    /// share of the acting hand's starting weight that the solver's strategy brings here
    hand_reach: Option<f32>,
    /// share of the opponent's starting range (in combos) that reaches this point
    opp_reach: f32,
}

#[derive(Serialize, Default)]
struct Response {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
    /// exploitability reached, as % of the starting pot
    exploitability_pct: f32,
    seconds: f64,
    iterations: u32,
    memory_gb: f64,
    compressed: bool,
    oop_hands: usize,
    ip_hands: usize,
    nodes: Vec<NodeOut>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    street_ranges: Vec<StreetRanges>,
}

fn kind_of(a: &Action) -> (&'static str, i32) {
    match *a {
        Action::Fold => ("fold", 0),
        Action::Check => ("check", 0),
        Action::Call => ("call", 0),
        Action::Bet(x) => ("bet", x),
        Action::Raise(x) => ("raise", x),
        Action::AllIn(x) => ("allin", x),
        _ => ("other", 0),
    }
}

fn wanted_action(step: &Step) -> Result<Action, String> {
    let act = step.act.as_deref().unwrap_or("");
    Ok(match act {
        "fold" => Action::Fold,
        "check" => Action::Check,
        "call" => Action::Call,
        "bet" => Action::Bet(step.amount),
        "raise" => Action::Raise(step.amount),
        "allin" => Action::AllIn(step.amount),
        _ => return Err(format!("unknown action '{act}'")),
    })
}

fn is_aggressive(a: &Action) -> bool {
    matches!(a, Action::Bet(_) | Action::Raise(_) | Action::AllIn(_))
}

/// The available action that best matches `want`: same action for fold/check/call, otherwise the
/// bet, raise or all-in with the closest amount.
fn nearest(avail: &[Action], want: &Action) -> Option<(usize, bool)> {
    if let Some(i) = avail.iter().position(|a| a == want) {
        return Some((i, true));
    }
    if !is_aggressive(want) {
        return None;
    }
    let target = kind_of(want).1;
    avail
        .iter()
        .enumerate()
        .filter(|(_, a)| is_aggressive(a))
        .min_by_key(|(_, a)| (kind_of(a).1 - target).abs())
        .map(|(i, a)| (i, kind_of(a).1 == target))
}

/// Removes non-all-in raises off the played line once a street already has its cap of bets/raises.
/// `line` is the rest of the played line if the current node is on it; `street` is 0/1/2.
fn cap_raises(
    tree: &mut ActionTree,
    line: Option<&[Action]>,
    caps: &[usize; 3],
    bets: usize,
    street: usize,
) -> Result<(), String> {
    if tree.is_terminal_node() {
        return Ok(());
    }
    let (bets, street) = if tree.is_chance_node() { (0, (street + 1).min(2)) } else { (bets, street) };
    let cap = caps[street];
    let on_line = matches!(line, Some(l) if !l.is_empty());
    if !on_line && cap > 0 && bets >= cap {
        for a in tree.available_actions().to_vec() {
            if matches!(a, Action::Raise(_)) {
                tree.remove_action(a)?;
            }
        }
    }
    for a in tree.available_actions().to_vec() {
        let rest = match line {
            Some(l) if !l.is_empty() && l[0] == a => Some(&l[1..]),
            _ => None,
        };
        tree.play(a)?;
        cap_raises(tree, rest, caps, if is_aggressive(&a) { bets + 1 } else { bets }, street)?;
        tree.undo()?;
    }
    Ok(())
}

fn parse_hole(s: &str) -> Result<(Card, Card), String> {
    if s.len() != 4 {
        return Err(format!("bad hole cards '{s}'"));
    }
    let a = card_from_str(&s[0..2])?;
    let b = card_from_str(&s[2..4])?;
    Ok((a.min(b), a.max(b)))
}

fn board_string(cards: &[u8]) -> String {
    cards.iter().map(|&c| card_to_string(c).unwrap_or_default()).collect()
}

fn run(req: Request) -> Result<Response, String> {
    let started = Instant::now();
    let parse = |s: &str, sizes: (&str, &str)| -> Result<BetSizeOptions, String> {
        BetSizeOptions::try_from(sizes).map_err(|e| format!("bet sizes {s}: {e}"))
    };
    let pair = |s: &Sizes, name: &str| -> Result<[BetSizeOptions; 2], String> {
        Ok([
            parse(name, (&s.oop_bet, &s.oop_raise))?,
            parse(name, (&s.ip_bet, &s.ip_raise))?,
        ])
    };

    let b = &req.board;
    if !(b.len() == 6 || b.len() == 8 || b.len() == 10) {
        return Err(format!("board must have 3 to 5 cards: '{b}'"));
    }
    let later = |i: usize| -> Result<Card, String> {
        if b.len() >= i + 2 { card_from_str(&b[i..i + 2]) } else { Ok(NOT_DEALT) }
    };
    let make_range = |text: &str, combos: &[(String, f32)], who: &str| -> Result<Range, String> {
        if combos.is_empty() {
            return text.parse().map_err(|e| format!("{who} range: {e}"));
        }
        let mut range = Range::new();
        for (hand, w) in combos {
            let (a, b) = parse_hole(hand)?;
            range.set_weight_by_cards(a, b, w.clamp(0.0, 1.0));
        }
        Ok(range)
    };
    let card_config = CardConfig {
        range: [
            make_range(&req.oop_range, &req.oop_combos, "OOP")?,
            make_range(&req.ip_range, &req.ip_combos, "IP")?,
        ],
        flop: flop_from_str(&b[0..6])?,
        turn: later(6)?,
        river: later(8)?,
    };
    let initial_state = match b.len() {
        6 => BoardState::Flop,
        8 => BoardState::Turn,
        _ => BoardState::River,
    };
    let tree_config = TreeConfig {
        initial_state,
        starting_pot: req.pot,
        effective_stack: req.stack,
        rake_rate: 0.0,
        rake_cap: 0.0,
        flop_bet_sizes: pair(&req.sizes.flop, "flop")?,
        turn_bet_sizes: pair(&req.sizes.turn, "turn")?,
        river_bet_sizes: pair(&req.sizes.river, "river")?,
        turn_donk_sizes: None,
        river_donk_sizes: None,
        add_allin_threshold: req.add_allin_threshold,
        force_allin_threshold: req.force_allin_threshold,
        merging_threshold: req.merging_threshold,
    };

    // Build the tree, then make sure every actual action on the line exists in it.
    let mut tree = ActionTree::new(tree_config)?;
    let mut chosen: Vec<Option<(Action, bool)>> = Vec::with_capacity(req.path.len());
    for step in &req.path {
        if step.deal.is_some() {
            chosen.push(None);
            continue;
        }
        if tree.is_terminal_node() {
            return Err("the line continues past the end of the tree".into());
        }
        let want = wanted_action(step)?;
        for e in &step.extra {
            let a = wanted_action(e)?;
            if is_aggressive(&a) && !tree.available_actions().contains(&a) {
                let _ = tree.add_action(a); // invalid amounts (e.g. past all-in) are skipped
            }
        }
        if !tree.available_actions().contains(&want) && is_aggressive(&want) {
            // ignore the error: the amount may be invalid (e.g. replaced by all-in); `nearest` copes
            let _ = tree.add_action(want);
        }
        let avail = tree.available_actions().to_vec();
        let (i, exact) = nearest(&avail, &want).ok_or_else(|| {
            format!("action {:?} not available; tree offers {:?}", want, avail)
        })?;
        tree.play(avail[i])?;
        chosen.push(Some((avail[i], exact)));
    }
    tree.back_to_root();
    if req.offline_raise_cap.iter().any(|&c| c > 0) {
        let line: Vec<Action> = chosen.iter().flatten().map(|&(a, _)| a).collect();
        cap_raises(&mut tree, Some(&line), &req.offline_raise_cap, 0, initial_state as usize)?;
        tree.back_to_root();
    }

    let mut game = PostFlopGame::with_config(card_config, tree)?;
    let (mem, mem_compressed) = game.memory_usage();
    let gb = |b: u64| b as f64 / (1u64 << 30) as f64;
    let limit = req.max_mem_gb;
    let compressed = gb(mem) > limit;
    if compressed && gb(mem_compressed) > limit {
        return Err(format!(
            "tree too large: {:.1} GB ({:.1} GB compressed), limit {:.1} GB",
            gb(mem),
            gb(mem_compressed),
            limit
        ));
    }
    let mut resp = Response {
        ok: true,
        memory_gb: if compressed { gb(mem_compressed) } else { gb(mem) },
        compressed,
        oop_hands: game.private_cards(0).len(),
        ip_hands: game.private_cards(1).len(),
        ..Default::default()
    };
    if req.dry_run {
        resp.seconds = started.elapsed().as_secs_f64();
        return Ok(resp);
    }

    game.allocate_memory(compressed);
    let target = req.pot as f32 * req.target;
    let solve_start = Instant::now();
    let mut exploitability = compute_exploitability(&game);
    let mut iterations = 0;
    while iterations < req.max_iter && exploitability > target {
        solve_step(&game, iterations);
        iterations += 1;
        if iterations % 10 == 0 || iterations == req.max_iter {
            exploitability = compute_exploitability(&game);
            if req.max_seconds > 0.0 && solve_start.elapsed().as_secs_f64() > req.max_seconds {
                break;
            }
        }
    }
    finalize(&mut game);
    exploitability = compute_exploitability(&game);
    resp.iterations = iterations;
    resp.exploitability_pct = 100.0 * exploitability / req.pot as f32;

    // Walk the actual line and report each decision.
    let holes = [parse_hole(&req.holes[0])?, parse_hole(&req.holes[1])?];
    game.back_to_root();
    game.cache_normalized_weights();
    let root_weights: [Vec<f32>; 2] = [game.weights(0).to_vec(), game.weights(1).to_vec()];
    let root_mass: [f64; 2] = [0, 1].map(|p| game.normalized_weights(p).iter().map(|&w| w as f64).sum());

    for (step_index, step) in req.path.iter().enumerate() {
        if let Some(card) = &step.deal {
            if !game.is_chance_node() {
                return Err(format!("expected a chance node before dealing {card}"));
            }
            let c = card_from_str(card)?;
            if game.possible_cards() & (1u64 << c) == 0 {
                return Err(format!("card {card} cannot be dealt here"));
            }
            game.play(c as usize);
            if req.report_ranges {
                let board_mask: u64 = game.current_board().iter().map(|&c| 1u64 << c).sum();
                let list = |p: usize| -> Vec<(String, f32)> {
                    game.private_cards(p)
                        .iter()
                        .zip(game.weights(p))
                        .filter(|(&(a, b), &w)| w > 0.0 && board_mask & ((1u64 << a) | (1u64 << b)) == 0)
                        .map(|(&h, &w)| (hole_to_string(h).unwrap_or_default(), w))
                        .collect()
                };
                resp.street_ranges.push(StreetRanges { step: step_index, oop: list(0), ip: list(1) });
            }
            continue;
        }
        let (action, exact) = chosen[step_index].expect("decision step");
        game.cache_normalized_weights();
        let player = game.current_player();
        let opp = player ^ 1;
        let actions = game.available_actions();
        let taken = actions
            .iter()
            .position(|a| *a == action)
            .ok_or_else(|| format!("action {:?} missing from the solved game", action))?;
        let cards = game.private_cards(player);
        let n = cards.len();
        let strategy = game.strategy();
        let weights = game.normalized_weights(player);
        let mass: f64 = weights.iter().map(|&w| w as f64).sum();
        let range_strategy: Vec<f32> = (0..actions.len())
            .map(|a| {
                if mass <= 0.0 {
                    return 0.0;
                }
                let s: f64 = (0..n).map(|h| weights[h] as f64 * strategy[a * n + h] as f64).sum();
                (s / mass) as f32
            })
            .collect();
        let opp_mass: f64 = game.normalized_weights(opp).iter().map(|&w| w as f64).sum();

        let mut node = NodeOut {
            step: step_index,
            player,
            board: board_string(&game.current_board()),
            actions: actions
                .iter()
                .map(|a| {
                    let (kind, amount) = kind_of(a);
                    ActionOut { kind, amount }
                })
                .collect(),
            taken,
            taken_exact: exact,
            hand: None,
            strategy: vec![],
            ev: vec![],
            equity: None,
            range_strategy,
            hand_reach: None,
            opp_reach: if root_mass[opp] > 0.0 { (opp_mass / root_mass[opp]) as f32 } else { 0.0 },
        };
        let hole = holes[player];
        if let Some(h) = cards.iter().position(|&(a, b)| (a.min(b), a.max(b)) == hole) {
            let ev = game.expected_values_detail(player);
            node.hand = Some(hole_to_string(hole)?);
            node.strategy = (0..actions.len()).map(|a| strategy[a * n + h]).collect();
            node.ev = (0..actions.len()).map(|a| ev[a * n + h]).collect();
            node.equity = Some(game.equity(player)[h]);
            let w0 = root_weights[player][h];
            node.hand_reach = Some(if w0 > 0.0 { game.weights(player)[h] / w0 } else { 0.0 });
        }
        resp.nodes.push(node);
        game.play(taken);
    }
    resp.seconds = started.elapsed().as_secs_f64();
    Ok(resp)
}

fn main() {
    let mut input = String::new();
    let resp = match std::io::stdin().read_to_string(&mut input) {
        Err(e) => Response { error: Some(format!("reading stdin: {e}")), ..Default::default() },
        Ok(_) => match serde_json::from_str::<Request>(&input) {
            Err(e) => Response { error: Some(format!("bad request: {e}")), ..Default::default() },
            Ok(req) => run(req).unwrap_or_else(|e| Response { error: Some(e), ..Default::default() }),
        },
    };
    println!("{}", serde_json::to_string(&resp).expect("serialise response"));
}
