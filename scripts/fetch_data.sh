#!/usr/bin/env bash
# Download the bot hand histories.
#
#   bash scripts/fetch_data.sh              # Pluribus (+ 2023 WSOP final table), ~40 MB
#   bash scripts/fetch_data.sh --deepstack  # also DeepStack vs. 33 pros, ~16 MB zip / 180 MB unpacked
#
# Pluribus: uoftcprg/phh-dataset (MIT); only those folders are checked out.
# DeepStack: the authors' supplementary data (Moravčík et al., Science 2017),
#            served by the University of Alberta over plain HTTP.
set -euo pipefail
cd "$(dirname "$0")/.."

DEST=data/raw/phh-dataset
if [ -d "$DEST/.git" ]; then
  git -C "$DEST" pull --ff-only
else
  mkdir -p data/raw
  git clone --depth 1 --filter=blob:none --sparse https://github.com/uoftcprg/phh-dataset.git "$DEST"
  git -C "$DEST" sparse-checkout set data/pluribus data/wsop
fi
echo "Pluribus hands: $(find "$DEST/data/pluribus" -name '*.phh' | wc -l | tr -d ' ')"

if [ "${1:-}" = "--deepstack" ]; then
  DS=data/raw/deepstack
  mkdir -p "$DS"
  if [ ! -f "$DS/DeepStack_vs_IFP_pros/DeepStack_logs/ACPC/all_hands.log" ]; then
    curl -fL -o "$DS/DeepStack_vs_IFP_pros.zip" http://poker.cs.ualberta.ca/data/17science/DeepStack_vs_IFP_pros.zip
    unzip -q -o "$DS/DeepStack_vs_IFP_pros.zip" -d "$DS"
  fi
  echo "DeepStack hands: $(grep -c '^STATE' "$DS/DeepStack_vs_IFP_pros/DeepStack_logs/ACPC/all_hands.log")"
fi
