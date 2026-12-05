#!/usr/bin/env bash
# Builds the extension into a scratch dir so the user's own dist/ (often a sync build) is untouched.
# Usage: build.sh [out-dir]   (default: $TMPDIR/cuewise-verify/ext)  Prints the out dir.
set -euo pipefail
repo="$(cd "$(dirname "$0")/../../../.." && pwd)"
out="${1:-${TMPDIR:-/tmp}/cuewise-verify/ext}"
mkdir -p "$out"
(cd "$repo/apps/browser-extension" && pnpm exec vite build --outDir "$out" --emptyOutDir >"$out.build.log" 2>&1) || {
  tail -30 "$out.build.log" >&2
  exit 1
}
test -f "$out/manifest.json" || { echo "no manifest.json in $out" >&2; exit 1; }
echo "$out"
