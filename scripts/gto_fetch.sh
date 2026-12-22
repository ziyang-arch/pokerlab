#!/usr/bin/env bash
# Bring back GTO answers solved on another machine (see scripts/gto_remote.py) and add them to the
# local cache and the web trainer's data. Safe to run while the remote run is still going.
#
#   bash scripts/gto_fetch.sh myserver:/path/to/poker-gto
set -euo pipefail
cd "$(dirname "$0")/.."
src="${1:?usage: bash scripts/gto_fetch.sh host:/path/to/poker-gto}"
host="${src%%:*}"
dir="${src#*:}"
mkdir -p data/gto/remote
rsync -a "$src/results.jsonl" data/gto/remote/results.jsonl
echo "Remote progress: $(ssh "$host" "tail -n 1 '$dir/run.log'" 2>/dev/null || echo unknown)"
python3 scripts/gto_remote.py merge data/gto/remote/results.jsonl
python3 scripts/build_web.py
