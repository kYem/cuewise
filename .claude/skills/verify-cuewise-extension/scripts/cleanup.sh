#!/usr/bin/env bash
# Removes the scratch build and leftover temp profiles from this skill's runs. Keeps evidence.
set -uo pipefail
root="${TMPDIR:-/tmp}/cuewise-verify"
rm -rf "$root/ext" "$root/ext.build.log"
for dir in "${TMPDIR:-/tmp}"/cuewise-profile-*; do
  [ -d "$dir" ] || continue
  # Only profiles no Chrome still has open; drive.mts removes its own on exit.
  pgrep -f -- "$dir" >/dev/null || rm -rf "$dir"
done
echo "cleaned; evidence kept in $root/evidence"
