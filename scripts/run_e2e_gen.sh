#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

MODE="${1:-help}"
TARGET="${2:-}"
OUT_FILE="${3:-}"

case "$MODE" in
  audit)
    if [[ -z "$TARGET" ]]; then
      echo "Usage: $0 audit <html-or-test-file>" >&2
      exit 1
    fi
    python3 "$SCRIPT_DIR/selector_fragility_auditor.py" --input "$TARGET"
    ;;
  generate)
    if [[ -z "$TARGET" ]]; then
      echo "Usage: $0 generate <html-or-jsx-file> [out.spec.ts]" >&2
      exit 1
    fi
    if [[ -n "$OUT_FILE" ]]; then
      node "$SCRIPT_DIR/playwright_spec_generator.ts" --input "$TARGET" --out "$OUT_FILE"
    else
      node "$SCRIPT_DIR/playwright_spec_generator.ts" --input "$TARGET"
    fi
    ;;
  heal)
    if [[ -z "$TARGET" ]]; then
      echo "Usage: $0 heal <test-or-failure-log>" >&2
      exit 1
    fi
    node "$SCRIPT_DIR/locator_healer.js" --input "$TARGET"
    ;;
  demo)
    python3 "$SCRIPT_DIR/selector_fragility_auditor.py" --input "$REPO_ROOT/templates/sample-checkout-page.html"
    echo ""
    python3 "$SCRIPT_DIR/selector_fragility_auditor.py" --input "$REPO_ROOT/templates/sample-brittle-test.txt"
    echo ""
    node "$SCRIPT_DIR/locator_healer.js" --input "$REPO_ROOT/templates/sample-brittle-test.txt" --html "$REPO_ROOT/templates/sample-checkout-page.html"
    ;;
  *)
    echo "Usage: $0 {audit|generate|heal|demo} [target] [out]"
    exit 0
    ;;
esac
