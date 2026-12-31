#!/usr/bin/env bash
# Download the bot hand histories.
#
#   bash scripts/fetch_data.sh              # Pluribus (+ 2023 WSOP final table), ~40 MB
#   bash scripts/fetch_data.sh --deepstack  # also DeepStack vs. 33 pros, ~16 MB zip / 180 MB unpacked
#   bash scripts/fetch_data.sh --handhq     # also 300 files of HandHQ hands (PokerStars 2009), ~220 MB
#
# Pluribus: uoftcprg/phh-dataset (MIT); only those folders are checked out.
# DeepStack: the authors' supplementary data (Moravčík et al., Science 2017),
#            served by the University of Alberta over plain HTTP.
# HandHQ: PokerStars no-limit hold'em of July 2009 at 25NL, 200NL and 1000NL, hole cards hidden, players
#         pseudonymous, as the PHH dataset published them (CC BY 4.0) at commit a82bb6d5 of its repository
#         (the folder has since been taken out of the repository; the full set is on Zenodo). 100 files of about
#         1,000 hands per stake, the ones the challenge's opponent styles were counted from
#         (scripts/build_styles.py).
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

for arg in "$@"; do
if [ "$arg" = "--deepstack" ]; then
  DS=data/raw/deepstack
  mkdir -p "$DS"
  if [ ! -f "$DS/DeepStack_vs_IFP_pros/DeepStack_logs/ACPC/all_hands.log" ]; then
    curl -fL -o "$DS/DeepStack_vs_IFP_pros.zip" http://poker.cs.ualberta.ca/data/17science/DeepStack_vs_IFP_pros.zip
    unzip -q -o "$DS/DeepStack_vs_IFP_pros.zip" -d "$DS"
  fi
  echo "DeepStack hands: $(grep -c '^STATE' "$DS/DeepStack_vs_IFP_pros/DeepStack_logs/ACPC/all_hands.log")"
fi

if [ "$arg" = "--handhq" ]; then
  REF=a82bb6d5
  # folder, stake folder here, file numbers
  for spec in "PS-2009-07-01_2009-07-23_25NLH_OBFU/0.25|ps-25nl|1 $(seq -s ' ' 10 18) $(seq -s ' ' 100 189)" \
              "PS-2009-07-01_2009-07-23_200NLH_OBFU/2|ps-200nl|$(seq -s ' ' 1 8) $(seq -s ' ' 10 82) $(seq -s ' ' 100 118)" \
              "PS-2009-07-01_2009-07-23_1000NLH_OBFU/10|ps-1000nl|$(seq -s ' ' 1 100)"; do
    IFS='|' read -r src out nums <<< "$spec"
    mkdir -p "data/raw/handhq/$out"
    for n in $nums; do
      f="ps NLH handhq_$n-OBFUSCATED.phhs"
      [ -s "data/raw/handhq/$out/$f" ] || curl -fsSL -o "data/raw/handhq/$out/$f" \
        "https://raw.githubusercontent.com/uoftcprg/phh-dataset/$REF/data/handhq/$src/ps%20NLH%20handhq_$n-OBFUSCATED.phhs"
    done
    echo "HandHQ $out: $(ls "data/raw/handhq/$out" | wc -l | tr -d ' ') files"
  done
fi
done
