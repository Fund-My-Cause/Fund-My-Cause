#!/usr/bin/env bash
# scripts/rust-clippy-check.sh
# Runs `cargo clippy --all-targets` for each contract crate that has staged
# changes (#1942). Mirrors the CI command for just the crates being committed,
# so a commit is not blocked by lint debt in crates it does not touch.
# Called by lint-staged with the staged file paths as arguments.
set -euo pipefail

CRATES=()
for FILE in "$@"; do
  case "$FILE" in
    contracts/*/*)
      CRATE="${FILE#contracts/}"
      CRATE="${CRATE%%/*}"
      # benchmarks is excluded from the cargo workspace.
      [ "$CRATE" = "benchmarks" ] && continue
      case " ${CRATES[*]:-} " in
        *" $CRATE "*) ;;
        *) CRATES+=("$CRATE") ;;
      esac
      ;;
  esac
done

if [ ${#CRATES[@]} -eq 0 ]; then
  exit 0
fi

FAILED=0
for CRATE in "${CRATES[@]}"; do
  echo "🦀 cargo clippy -p $CRATE --all-targets"
  if ! cargo clippy -p "$CRATE" --all-targets; then
    echo "❌ clippy failed for $CRATE"
    FAILED=1
  fi
done

exit "$FAILED"
