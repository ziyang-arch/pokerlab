"""Solve GTO jobs on another machine (e.g. an idle server), then bring the answers back.

1. Here: package the hands still to solve, with the runner and the solver's source.

       python3 scripts/gto_remote.py pack --bot pluribus --all
       python3 scripts/gto_remote.py pack --bot deepstack --hands 2000

   This writes data/gto/remote/: jobs-<bot>.jsonl (one self-contained job per hand: the solver
   requests street by street; no hand histories), this script, pokerlab/gto_passes.py and solver/.

2. There: copy the folder over, build the solver once (needs Rust), and run the jobs. The runner needs
   only Python 3.9+ and resumes where it stopped if it is restarted with the same --out file.

       rsync -a data/gto/remote/ server:/path/poker-gto/
       cd /path/poker-gto && cargo build --release --manifest-path solver/Cargo.toml
       nohup nice python3 gto_remote.py run jobs-*.jsonl --out results.jsonl \\
             --workers 6 --threads 8 --time-scale 5 > run.log 2>&1 &

   --workers solver processes run at once, each with --threads threads. --time-scale multiplies each
   pass's time limit (60 s on the flop), since a few server threads are slower than a laptop's cores.

3. Here: fetch the results and add them to the cache, then rebuild the web data.

       rsync server:/path/poker-gto/results.jsonl data/gto/remote/
       python3 scripts/gto_remote.py merge data/gto/remote/results.jsonl
       python3 scripts/build_web.py
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REMOTE = ROOT / "data" / "gto" / "remote"


def cmd_pack(args) -> None:
    sys.path.insert(0, str(ROOT))
    from pokerlab import gto
    from pokerlab.datasets import BOTS

    bot = BOTS[args.bot]
    hands = bot.load()
    g = gto.GTO(bot, hands)
    todo = [h for h in gto.eligible_hands(bot, hands) if not g.cached(h)]
    if args.hands:
        todo = todo[: args.hands]
    REMOTE.mkdir(parents=True, exist_ok=True)
    path = REMOTE / f"jobs-{bot.key}.jsonl"
    with path.open("w") as f:
        for h in todo:
            job = gto.make_job(h, g.preflop)
            job["bot"] = bot.key
            f.write(json.dumps(job, separators=(",", ":")) + "\n")
    shutil.copy2(ROOT / "scripts" / "gto_remote.py", REMOTE / "gto_remote.py")
    shutil.copy2(ROOT / "pokerlab" / "gto_passes.py", REMOTE / "gto_passes.py")
    dst = REMOTE / "solver"
    (dst / "src").mkdir(parents=True, exist_ok=True)
    for name in ("Cargo.toml", "Cargo.lock", "src/main.rs"):
        shutil.copy2(ROOT / "solver" / name, dst / name)
    print(f"{len(todo):,} {bot.name} jobs -> {path.relative_to(ROOT)} ({path.stat().st_size / 1e6:.1f} MB)")
    print(f"Bundle ready in {REMOTE.relative_to(ROOT)}/ (jobs, runner, solver source).")


def cmd_run(args) -> None:
    sys.path.insert(0, str(HERE))
    try:
        from gto_passes import run_job  # in the bundle, next to this script
    except ImportError:
        sys.path.insert(0, str(ROOT))
        from pokerlab.gto_passes import run_job

    solver = Path(args.solver)
    if not solver.exists():
        raise SystemExit(f"{solver} not found: cargo build --release --manifest-path solver/Cargo.toml")
    out = Path(args.out)
    done = set()
    if out.exists():
        for line in out.read_text().splitlines():
            try:
                e = json.loads(line)
            except json.JSONDecodeError:
                continue  # a line cut short when the runner was stopped
            done.add((e.get("bot"), e["hand"]))
    jobs = []
    for name in args.jobs:
        for line in Path(name).read_text().splitlines():
            job = json.loads(line)
            if (job["bot"], job["hand"]) not in done:
                jobs.append(job)
    print(f"{len(jobs):,} jobs to run ({len(done):,} already in {out}); {args.workers} workers x "
          f"{args.threads} threads, time limits x{args.time_scale}", flush=True)
    lock = threading.Lock()
    t0 = time.time()

    def work(job: dict) -> dict:
        e = run_job(job, str(solver), args.threads, args.time_scale)
        e["bot"] = job["bot"]
        with lock, out.open("a") as f:
            f.write(json.dumps(e, separators=(",", ":")) + "\n")
        return e

    with ThreadPoolExecutor(args.workers) as ex:
        futures = [ex.submit(work, j) for j in jobs]
        try:
            for i, fut in enumerate(as_completed(futures), 1):
                e = fut.result()
                acc = " ".join(f"{('flop', 'turn', 'river')[p['street'] - 1]} {p['result']['exploitability_pct']:.1f}%"
                               for p in e["passes"])
                eta = (time.time() - t0) / i * (len(jobs) - i) / 3600
                err = f"  ({e['error']})" if e.get("error") else ""
                print(f"[{i}/{len(jobs)}] {e['bot']} {e['hand']}  {e['wall']:.0f}s  {acc}  ETA {eta:.1f} h{err}",
                      flush=True)
        except KeyboardInterrupt:
            for fut in futures:
                fut.cancel()
            raise


def cmd_merge(args) -> None:
    sys.path.insert(0, str(ROOT))
    from pokerlab import gto
    from pokerlab.datasets import BOTS

    by_bot: dict = {}
    for name in args.results:
        for line in Path(name).read_text().splitlines():
            try:
                e = json.loads(line)
            except json.JSONDecodeError:
                continue
            by_bot.setdefault(e.pop("bot", "pluribus"), []).append(e)
    for key, entries in by_bot.items():
        g = gto.GTO(BOTS[key])
        new = [e for e in entries if e["hand"] not in g.entries]
        added = sum(g.add(e) for e in new)
        failed = sum(1 for e in new if e.get("error"))
        rough = sum(1 for e in new if not gto.good(e))
        print(f"{key}: added {added:,} hands ({failed:,} with an error in some pass), "
              f"left out {rough:,} less accurate than {gto.MAX_EXPL_PCT:g}% of the pot, "
              f"skipped {len(entries) - len(new):,} already cached")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("pack", help="write jobs for the hands not solved yet")
    p.add_argument("--bot", choices=["pluribus", "deepstack"], default="pluribus")
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument("--hands", type=int)
    g.add_argument("--all", action="store_true")
    p = sub.add_parser("run", help="run jobs (on the remote machine)")
    p.add_argument("jobs", nargs="+")
    p.add_argument("--out", default="results.jsonl")
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--threads", type=int, default=8)
    p.add_argument("--time-scale", type=float, default=1.0)
    p.add_argument("--solver", default=str(HERE / "solver" / "target" / "release" / "gto-solve"))
    p = sub.add_parser("merge", help="add results to the local cache")
    p.add_argument("results", nargs="+")
    args = ap.parse_args()
    {"pack": cmd_pack, "run": cmd_run, "merge": cmd_merge}[args.cmd](args)


if __name__ == "__main__":
    main()
