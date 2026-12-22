"""Run one solver job: the flop, turn and river passes for a hand, street by street.

A job is plain JSON, made by pokerlab.gto.make_job: the hand id, the cache model, and one solver request
per street. The first request carries both ranges; each later one gets its ranges from what the
previous pass reports at the start of that street. This module uses only the standard library, so the
same code runs here and, copied on its own, on a remote machine (scripts/gto_remote.py).
"""

from __future__ import annotations

import atexit
import json
import os
import subprocess
import time

_RUNNING: set = set()


@atexit.register
def _stop_solvers() -> None:
    """Don't leave a solver running (and using every core) after the program that started it exits."""
    for proc in list(_RUNNING):
        proc.kill()


def run_solver(req: dict, solver: str, threads: int | None = None) -> dict:
    env = dict(os.environ)
    if threads:
        env["RAYON_NUM_THREADS"] = str(threads)
    proc = subprocess.Popen([str(solver)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True, env=env)
    _RUNNING.add(proc)
    try:
        stdout, stderr = proc.communicate(json.dumps(req))
    finally:
        _RUNNING.discard(proc)
    try:
        return json.loads(stdout)
    except json.JSONDecodeError:
        return {"ok": False, "error": f"solver crashed: {stderr.strip()[-300:] or proc.returncode}"}


def norm(hole: str) -> str:
    """'2sAc' and 'Ac2s' -> one spelling, so solver hands and actual hands compare equal."""
    a, b = hole[:2], hole[2:]
    return a + b if a > b else b + a


def combo_range(pairs: list, keep: list) -> list:
    """(hand, weight) pairs as reported by the solver, scaled so the largest weight is 1; the actual
    hands in `keep` stay in at a small weight so the solver reports a strategy for them."""
    top = max((w for _, w in pairs), default=0.0) or 1.0
    w = {norm(h): x / top for h, x in pairs}
    for h in keep:
        w[h] = max(w.get(h, 0.0), 0.001)
    return [[h, round(x, 6)] for h, x in w.items() if x >= 1e-5]


def run_job(job: dict, solver: str, threads: int | None = None, time_scale: float = 1.0) -> dict:
    """Solve a job and return its cache entry: {"hand", "model", "passes", "pot", "stack", "wall"},
    plus "error" if a pass failed (the passes before it are kept)."""
    t = time.time()
    entry: dict = {"hand": job["hand"], "model": job["model"], "passes": [], "pot": job["pot"],
                   "stack": job["stack"]}
    ranges = None
    for i, p in enumerate(job["passes"]):
        req = dict(p["request"])
        if i > 0:
            if ranges is None:
                break
            req["oop_combos"] = combo_range(ranges["oop"], job["keep"])
            req["ip_combos"] = combo_range(ranges["ip"], job["keep"])
        req["max_seconds"] = req.get("max_seconds", 0) * time_scale
        res = run_solver(req, solver, threads)
        if not res.get("ok"):
            entry["error"] = f"{('flop', 'turn', 'river')[p['street'] - 1]}: {res.get('error') or 'unknown solver error'}"
            break
        reported = res.pop("street_ranges", None)
        ranges = reported[-1] if reported else None
        entry["passes"].append({"street": p["street"], "steps": p["steps"], "result": res})
    entry["wall"] = round(time.time() - t, 1)
    return entry
