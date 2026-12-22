#!/usr/bin/env bash
# Build the GTO solver (solver/, a small wrapper around postflop-solver) used by
# replay.py --gto, quiz.py and gto_batch.py. Needs Rust: brew install rust (or rustup).
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v cargo >/dev/null; then
  echo "cargo not found. Install Rust first: brew install rust   (or see https://rustup.rs)" >&2
  exit 1
fi
cargo build --release --manifest-path solver/Cargo.toml
echo "Built solver/target/release/gto-solve"
