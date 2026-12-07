#!/usr/bin/env bash
# Registers Cuewise's confidential OAuth client with Resend, keeps the response, and stores the
# client secret in the macOS login keychain. Resend shows the secret only once.
set -euo pipefail

OUT="${1:-$HOME/.config/cuewise/resend-oauth-client.json}"
KEYCHAIN_SERVICE="app.cuewise.api"
KEYCHAIN_ACCOUNT="RESEND_CLIENT_SECRET"

# A second run would register a second client and orphan the first one's secret.
if [[ -e "$OUT" ]]; then
  echo "$OUT already exists; refusing to register another client." >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
umask 077

curl -sS --fail-with-body https://api.resend.com/oauth/register \
  -H 'Content-Type: application/json' \
  -d '{
    "client_name": "Cuewise",
    "client_uri": "https://cuewise.app",
    "logo_uri": "https://cuewise.app/favicon.png",
    "redirect_uris": [
      "https://api.cuewise.app/v1/integrations/resend/callback",
      "http://localhost:8787/v1/integrations/resend/callback"
    ],
    "scope": "full_access",
    "token_endpoint_auth_method": "client_secret_basic"
  }' > "$OUT"

client_id="$(jq -er .client_id "$OUT")"
client_secret="$(jq -er .client_secret "$OUT")"

# Fed through `security -i` on stdin so the secret never appears in the process list.
printf 'add-generic-password -U -s "%s" -a "%s" -l "Cuewise Resend OAuth client secret" -w "%s"\n' \
  "$KEYCHAIN_SERVICE" "$KEYCHAIN_ACCOUNT" "$client_secret" | security -i >/dev/null

echo "Saved the registration to $OUT"
echo "Stored the secret in the keychain as $KEYCHAIN_SERVICE / $KEYCHAIN_ACCOUNT"
echo "client_id: $client_id"
