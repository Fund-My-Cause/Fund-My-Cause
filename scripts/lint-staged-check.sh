#!/usr/bin/env bash
# scripts/lint-staged-check.sh
# Runs type-check and affected tests for workspaces with staged changes.
# Called by lint-staged — receives staged file paths as arguments.
set -euo pipefail

STAGED_FILES=("$@")

if [ ${#STAGED_FILES[@]} -eq 0 ]; then
  exit 0
fi

# Detect which workspaces have staged changes (space-separated list)
WORKSPACES=""

add_workspace() {
  case " $WORKSPACES " in
    *" $1 "*) ;;
    *) WORKSPACES="$WORKSPACES $1" ;;
  esac
}

# A changed file belongs to the workspace named by its first two path
# segments (e.g. services/graphql-api/src/index.ts -> services/graphql-api).
# Only directories that own a tsconfig.json are type-checked.
for FILE in "${STAGED_FILES[@]}"; do
  case "$FILE" in
    apps/*/*|packages/*/*|services/*/*|sdks/*/*)
      WS="$(printf '%s' "$FILE" | cut -d/ -f1-2)"
      if [ -f "$WS/tsconfig.json" ]; then
        add_workspace "$WS"
      fi
      ;;
  esac
done

if [ -z "$(echo "$WORKSPACES" | tr -d ' ')" ]; then
  exit 0
fi

FAILED=0

for WS in $WORKSPACES; do
  if [ ! -d "$WS" ]; then
    continue
  fi

  echo "🔍 Type-checking $WS ..."

  # Run the workspace's typecheck script when it has one; otherwise run a
  # plain `tsc --noEmit` against its tsconfig.json (#1942).
  if grep -q '"typecheck"' "$WS/package.json" 2>/dev/null; then
    if ! npm run typecheck --workspace="$WS" 2>&1; then
      echo "❌ Type-check failed in $WS"
      FAILED=1
    fi
  elif [ -f "$WS/tsconfig.json" ]; then
    if ! (cd "$WS" && npx --no -- tsc --noEmit -p tsconfig.json 2>&1); then
      echo "❌ tsc --noEmit failed in $WS"
      FAILED=1
    fi
  fi

  # Run tests if the workspace has a test script and staged .test. files
  HAS_TESTS=false
  for FILE in "${STAGED_FILES[@]}"; do
    if [[ "$FILE" == *".test."* ]] && [[ "$FILE" == "$WS/"* ]]; then
      HAS_TESTS=true
      break
    fi
  done

  if [ "$HAS_TESTS" = true ] && grep -q '"test"' "$WS/package.json" 2>/dev/null; then
    echo "🧪 Running tests in $WS ..."
    if ! npm test --workspace="$WS" -- --run 2>&1; then
      echo "❌ Tests failed in $WS"
      FAILED=1
    fi
  fi
done

if [ "$FAILED" = "1" ]; then
  echo ""
  echo "❌ Pre-commit checks failed. Fix the issues above and try again."
  exit 1
fi

echo "✅ All pre-commit checks passed."
