#!/usr/bin/env bash
# Assemble a minimal .app bundle so the menu-bar status item appears.
#
# A bare `swift run` binary is not a bundled app, and modern macOS won't give a
# non-bundled process a menu-bar (status) item. Wrapping it as an LSUIElement
# .app fixes that, and gives the camera prompt a proper app identity.
set -euo pipefail
cd "$(dirname "$0")"

CONFIG="${1:-debug}"
echo "Building ($CONFIG)…"
swift build -c "$CONFIG"

BIN="$(swift build -c "$CONFIG" --show-bin-path)/PostureSpike"
APP=".build/PostureSpike.app"
CONTENTS="$APP/Contents"

rm -rf "$APP"
mkdir -p "$CONTENTS/MacOS"
cp Info.plist "$CONTENTS/Info.plist"
cp "$BIN" "$CONTENTS/MacOS/PostureSpike"

# Ad-hoc sign so macOS gives the bundle a stable identity for the camera grant.
codesign --force --sign - "$APP" >/dev/null 2>&1 || echo "(codesign skipped)"

echo "Built $APP"
echo "Launch with:  open $APP"
