#!/usr/bin/env bash
# Read-only: is there a built extension worth driving, and can Playwright launch Chrome with it?
# Usage: doctor.sh [ext-dir]
set -uo pipefail
repo="$(cd "$(dirname "$0")/../../../.." && pwd)"
ext="${1:-${TMPDIR:-/tmp}/cuewise-verify/ext}"
ok=1
if [ -f "$ext/manifest.json" ]; then
  echo "build: $ext (version $(node -p "require('$ext/manifest.json').version"), built $(stat -f %Sm "$ext/manifest.json"))"
  newer=$(cd "$repo" && git log -1 --format=%ct)
  built=$(stat -f %m "$ext/manifest.json")
  [ "$built" -ge "$newer" ] || echo "warn: build is older than the last commit; rebuild with build.sh"
else
  echo "missing: no build at $ext; run build.sh"; ok=0
fi
pw=$(cd "$repo/apps/browser-extension" && pnpm exec playwright --version 2>/dev/null) || { echo "missing: playwright in apps/browser-extension"; ok=0; }
[ -n "${pw:-}" ] && echo "playwright: $pw"
ls "$HOME/Library/Caches/ms-playwright" 2>/dev/null | grep -q '^chromium-' && echo "chromium: installed" || { echo "missing: run 'pnpm --filter @cuewise/browser-extension exec playwright install chromium'"; ok=0; }
stray=$(pgrep -fl "cuewise-profile-" | grep -v pgrep || true)
[ -n "$stray" ] && echo "warn: Chrome processes from an earlier run still hold temp profiles:" && echo "$stray"
[ "$ok" = 1 ] && echo "doctor: OK" || { echo "doctor: NOT READY"; exit 1; }
