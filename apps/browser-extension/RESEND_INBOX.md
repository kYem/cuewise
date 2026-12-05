# Resend inbox notifications

Cuewise can show a desktop notification when an email arrives in your Resend account, like a Gmail
notifier. It shows the sender and subject only, and clicking it opens the email in the Resend
dashboard. Cuewise does not read or store email bodies.

The feature is behind a build flag while it is new.

## Turn it on in a build

Add this to `apps/browser-extension/.env.local` and rebuild:

```sh
VITE_RESEND_INBOX=true
```

The flag adds the Resend settings section, an optional `https://api.resend.com/*` host permission and
that origin to `connect-src`. Without it, none of these ship.

## Connect

1. In Resend, make sure receiving is set up: either your `<id>.resend.app` address (Emails →
   Receiving → ⋯ → Receiving address) or an MX record on your own domain from the Domains page.
2. In Resend, open API Keys and create a key with **Full access**. Resend has no read-only key, and
   a sending-only key cannot list received mail.
3. In Cuewise, open Settings → Resend inbox, paste the key and click Connect. Chrome asks once for
   permission to reach `api.resend.com`.

The key is kept in `chrome.storage.local` on this device. It is not synced, and Cuewise's server never
sees it. Disconnect forgets it.

## How it behaves

- The extension asks Resend for the newest 50 received emails once a minute.
- Connecting records what is already in the inbox, so only mail that arrives afterwards is announced.
- Up to three new emails each get a notification. A larger burst gets one summary that opens the
  receiving list.
- If Resend starts refusing the key (revoked or replaced), polling stops and the settings section asks
  for a new one.
